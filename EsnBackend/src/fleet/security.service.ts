import {
    Injectable,
    Logger,
    NotFoundException,
    BadRequestException,
    OnModuleInit,
    Inject,
    forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThanOrEqual, Repository } from 'typeorm';
import { Geofence, BoundaryType } from './entities/geofence.entity';
import { SecurityAuditLog, SecurityAuditAction } from './entities/security-audit-log.entity';
import { Vehicle } from './entities/vehicle.entity';
import { TelemetryAlarm } from './entities/telemetry-alarm.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { Company } from '../users/entities/company.entity';
import { FleetService } from './fleet.service';
import { OnafriqService } from '../onafriq/onafriq.service';
import { EmailService } from '../email/email.service';
import { AlertNotificationService } from '../email/alert-notification.service';

export interface SecurityPolicyConfig {
    curfewEnabled: boolean;
    curfewStartHour: number; // 0-23 (WAT / UTC+1), default 22 (10 PM)
    curfewEndHour: number;   // 0-23 (WAT / UTC+1), default 5 (5 AM)
    curfewDays: number[];    // 0=Sun..6=Sat, default [0,1,2,3,4,5,6]
    notifyEmail: boolean;
    notifySms: boolean;
    fuelGeofenceProtection: boolean;
    autoLockCardOnTamper: boolean;
    autoLockCardOnRestrictedBreach: boolean;
}

const DEFAULT_SECURITY_POLICY: SecurityPolicyConfig = {
    curfewEnabled: true,
    curfewStartHour: 22,
    curfewEndHour: 5,
    curfewDays: [0, 1, 2, 3, 4, 5, 6],
    notifyEmail: true,
    notifySms: true,
    fuelGeofenceProtection: true,
    autoLockCardOnTamper: false,
    autoLockCardOnRestrictedBreach: false,
};

@Injectable()
export class SecurityService implements OnModuleInit {
    private readonly logger = new Logger(SecurityService.name);

    constructor(
        @InjectRepository(Geofence)
        private readonly geofenceRepo: Repository<Geofence>,
        @InjectRepository(SecurityAuditLog)
        private readonly auditRepo: Repository<SecurityAuditLog>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepo: Repository<Vehicle>,
        @InjectRepository(TelemetryAlarm)
        private readonly alarmRepo: Repository<TelemetryAlarm>,
        @InjectRepository(OnafriqCard)
        private readonly cardRepo: Repository<OnafriqCard>,
        @InjectRepository(Transaction)
        private readonly txRepo: Repository<Transaction>,
        @InjectRepository(Company)
        private readonly companyRepo: Repository<Company>,
        private readonly dataSource: DataSource,
        @Inject(forwardRef(() => FleetService))
        private readonly fleetService: FleetService,
        @Inject(forwardRef(() => OnafriqService))
        private readonly onafriqService: OnafriqService,
        private readonly emailService: EmailService,
        private readonly alertNotificationService: AlertNotificationService,
    ) { }

    async onModuleInit() {
        try {
            await this.ensureSchema();
        } catch (err: any) {
            this.logger.error(`Security schema ensure failed: ${err?.message || err}`);
        }
    }

    private async ensureSchema() {
        await this.dataSource.query(`
            ALTER TABLE geofences
                ADD COLUMN IF NOT EXISTS "zoneCategory" varchar(24) NOT NULL DEFAULT 'OPERATING',
                ADD COLUMN IF NOT EXISTS "alertOn" varchar(16) NOT NULL DEFAULT 'out',
                ADD COLUMN IF NOT EXISTS "boundVehicleIds" jsonb NOT NULL DEFAULT '[]'::jsonb,
                ADD COLUMN IF NOT EXISTS "isActive" boolean NOT NULL DEFAULT true,
                ADD COLUMN IF NOT EXISTS "color" varchar(24) NOT NULL DEFAULT '#10b981',
                ADD COLUMN IF NOT EXISTS "notifyEmail" boolean NOT NULL DEFAULT true,
                ADD COLUMN IF NOT EXISTS "notifySms" boolean NOT NULL DEFAULT true,
                ADD COLUMN IF NOT EXISTS "autoLockCardOnBreach" boolean NOT NULL DEFAULT false;
        `);

        await this.dataSource.query(`
            CREATE TABLE IF NOT EXISTS security_audit_logs (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                "companyId" varchar NOT NULL,
                "userId" varchar,
                "userEmail" varchar(160),
                action varchar(48) NOT NULL,
                "targetType" varchar(32) NOT NULL DEFAULT 'VEHICLE',
                "targetId" varchar,
                "targetLabel" varchar(200),
                reason text,
                metadata jsonb,
                "createdAt" timestamp NOT NULL DEFAULT now()
            );
        `);

        await this.dataSource.query(`
            CREATE INDEX IF NOT EXISTS idx_security_audit_company_created
            ON security_audit_logs ("companyId", "createdAt" DESC);
        `);
    }

    // ── Geometry Math ───────────────────────────────────────────────────────────

    private haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
        const R = 6371000;
        const toRad = (deg: number) => (deg * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private pointInPolygon(lat: number, lng: number, polygon: Array<[number, number]>): boolean {
        if (polygon.length < 3) return false;
        let inside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const yi = polygon[i][0], xi = polygon[i][1];
            const yj = polygon[j][0], xj = polygon[j][1];
            const intersect = ((yi > lat) !== (yj > lat)) && (lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    private isPointInsideGeofence(lat: number, lng: number, gf: Geofence): { inside: boolean; distanceMeters?: number } {
        if (!gf.geom) return { inside: false };
        if (gf.boundaryType === BoundaryType.POLYGON) {
            const pts = gf.geom
                .split('#')
                .map((pair) => pair.split(',').map((v) => parseFloat(v.trim())))
                .filter((p) => p.length === 2 && !Number.isNaN(p[0]) && !Number.isNaN(p[1])) as Array<[number, number]>;
            return { inside: this.pointInPolygon(lat, lng, pts) };
        }
        const [cLat, cLng] = gf.geom.split(',').map((v) => parseFloat(v.trim()));
        if (Number.isNaN(cLat) || Number.isNaN(cLng)) return { inside: false };
        const dist = this.haversineMeters(lat, lng, cLat, cLng);
        const radius = Number(gf.radius) || 500;
        return { inside: dist <= radius, distanceMeters: Math.round(dist) };
    }

    private isInCurfewWindow(date: Date, policy: SecurityPolicyConfig): boolean {
        if (!policy.curfewEnabled) return false;
        // Convert to Africa/Lagos (WAT = UTC+1)
        const lagosMs = date.getTime() + 60 * 60 * 1000;
        const lagos = new Date(lagosMs);
        const hour = lagos.getUTCHours();
        const day = lagos.getUTCDay();
        const days = Array.isArray(policy.curfewDays) && policy.curfewDays.length > 0
            ? policy.curfewDays
            : [0, 1, 2, 3, 4, 5, 6];
        if (!days.includes(day)) return false;

        const start = Number(policy.curfewStartHour ?? 22);
        const end = Number(policy.curfewEndHour ?? 5);
        if (start === end) return false;
        if (start > end) {
            // Overnight window e.g. 22:00 -> 05:00
            return hour >= start || hour < end;
        }
        return hour >= start && hour < end;
    }

    // ── Audit Helper ────────────────────────────────────────────────────────────

    async logAudit(entry: {
        companyId: string;
        userId?: string | null;
        userEmail?: string | null;
        action: SecurityAuditAction;
        targetType: string;
        targetId?: string | null;
        targetLabel?: string | null;
        reason?: string | null;
        metadata?: Record<string, any> | null;
    }) {
        try {
            const row = this.auditRepo.create({
                companyId: entry.companyId,
                userId: entry.userId || null,
                userEmail: entry.userEmail || null,
                action: entry.action,
                targetType: entry.targetType,
                targetId: entry.targetId || null,
                targetLabel: entry.targetLabel || null,
                reason: entry.reason || null,
                metadata: entry.metadata || null,
            });
            return await this.auditRepo.save(row);
        } catch (err: any) {
            this.logger.warn(`Failed to write security audit log: ${err?.message}`);
            return null;
        }
    }

    // ── Security Overview & Live Evaluation ─────────────────────────────────────

    async getSecurityOverview(companyId: string) {
        const now = new Date();
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

        const [company, geofences, vehicles, cards, recentAlarms, recentTxs, auditLogs] = await Promise.all([
            this.companyRepo.findOne({ where: { id: companyId } }),
            this.geofenceRepo.find({ where: { companyId }, order: { createdAt: 'DESC' } }),
            this.vehicleRepo.find({ where: { companyId } }),
            this.cardRepo.find({ where: { companyId } }),
            this.alarmRepo
                .createQueryBuilder('a')
                .innerJoin('a.vehicle', 'v', 'v.companyId = :companyId', { companyId })
                .leftJoinAndSelect('a.vehicle', 'vehicle')
                .orderBy('a.alarmTime', 'DESC')
                .take(25)
                .getMany()
                .catch(() => []),
            this.txRepo
                .createQueryBuilder('t')
                .innerJoin('vehicles', 'v', 'v.id = t."vehicleId" AND v."companyId" = :companyId', { companyId })
                .where('t."createdAt" >= :since', { since: sevenDaysAgo })
                .orderBy('t."createdAt"', 'DESC')
                .take(40)
                .getMany()
                .catch(() => []),
            this.auditRepo.find({
                where: { companyId },
                order: { createdAt: 'DESC' },
                take: 40,
            }).catch(() => []),
        ]);

        const policy: SecurityPolicyConfig = {
            ...DEFAULT_SECURITY_POLICY,
            ...(company?.preferences?.securityPolicy || {}),
        };

        const cardByVehicleId = new Map<string, OnafriqCard>();
        for (const c of cards) {
            if (c.vehicleId) cardByVehicleId.set(c.vehicleId, c);
        }
        const vehicleById = new Map<string, Vehicle>(vehicles.map((v) => [v.id, v]));

        const activeGeofences = geofences.filter((g) => g.isActive !== false);
        const liveBreaches: any[] = [];
        const zoneStats = new Map<string, { insideCount: number; breachingPlates: string[] }>();
        let vehiclesInsideAnyZone = 0;
        let curfewViolations = 0;

        for (const gf of geofences) {
            zoneStats.set(gf.id, { insideCount: 0, breachingPlates: [] });
        }

        const inCurfewNow = this.isInCurfewWindow(now, policy);

        for (const v of vehicles) {
            const lat = Number(v.lastLatitude);
            const lng = Number(v.lastLongitude);
            const hasCoords = !Number.isNaN(lat) && !Number.isNaN(lng) && (lat !== 0 || lng !== 0);
            const card = cardByVehicleId.get(v.id);
            const isMovingOrOn = Boolean(v.ignitionStatus) || Number((v as any).speed || 0) > 3;

            let insideAny = false;

            if (hasCoords) {
                for (const gf of activeGeofences) {
                    const bound: string[] = Array.isArray(gf.boundVehicleIds) ? gf.boundVehicleIds : [];
                    if (bound.length > 0 && !bound.includes(v.id)) continue;

                    const check = this.isPointInsideGeofence(lat, lng, gf);
                    const st = zoneStats.get(gf.id)!;

                    if (check.inside) {
                        st.insideCount += 1;
                        insideAny = true;
                    }

                    // Evaluate breach rule based on zoneCategory
                    if (gf.zoneCategory === 'RESTRICTED' && check.inside) {
                        st.breachingPlates.push(v.plateNumber);
                        liveBreaches.push({
                            id: `breach-restricted-${gf.id}-${v.id}`,
                            type: 'RESTRICTED_ZONE_ENTRY',
                            severity: 'HIGH',
                            zoneId: gf.id,
                            zoneName: gf.name,
                            vehicleId: v.id,
                            plateNumber: v.plateNumber,
                            model: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim(),
                            hasIot: Boolean(v.imei && v.imei.trim()),
                            relaySupported: FleetService.isRelaySupported(v.trackerModel),
                            trackerModel: v.trackerModel || null,
                            isImmobilized: Boolean(v.isImmobilized),
                            immobilizationMode: v.immobilizationMode || null,
                            lat,
                            lng,
                            cardId: card?.id || null,
                            cardReference: card?.cardReference || null,
                            cardStatus: card?.status || null,
                            message: `${v.plateNumber} entered restricted zone "${gf.name}"`,
                            timestamp: v.lastLocationUpdate || now.toISOString(),
                        });
                    } else if (gf.zoneCategory === 'OPERATING' && !check.inside) {
                        st.breachingPlates.push(v.plateNumber);
                        liveBreaches.push({
                            id: `breach-operating-${gf.id}-${v.id}`,
                            type: 'OPERATING_ZONE_EXIT',
                            severity: 'MEDIUM',
                            zoneId: gf.id,
                            zoneName: gf.name,
                            vehicleId: v.id,
                            plateNumber: v.plateNumber,
                            model: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim(),
                            hasIot: Boolean(v.imei && v.imei.trim()),
                            relaySupported: FleetService.isRelaySupported(v.trackerModel),
                            trackerModel: v.trackerModel || null,
                            isImmobilized: Boolean(v.isImmobilized),
                            immobilizationMode: v.immobilizationMode || null,
                            lat,
                            lng,
                            distanceMeters: check.distanceMeters,
                            cardId: card?.id || null,
                            cardReference: card?.cardReference || null,
                            cardStatus: card?.status || null,
                            message: `${v.plateNumber} is outside operating zone "${gf.name}"${check.distanceMeters ? ` (${(check.distanceMeters / 1000).toFixed(1)} km from center)` : ''}`,
                            timestamp: v.lastLocationUpdate || now.toISOString(),
                        });
                    }
                }
            }

            if (insideAny) vehiclesInsideAnyZone += 1;

            // Curfew check
            if (inCurfewNow && isMovingOrOn) {
                curfewViolations += 1;
                liveBreaches.push({
                    id: `breach-curfew-${v.id}`,
                    type: 'CURFEW_VIOLATION',
                    severity: 'HIGH',
                    zoneId: null,
                    zoneName: 'After-Hours Curfew',
                    vehicleId: v.id,
                    plateNumber: v.plateNumber,
                    model: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim(),
                    hasIot: Boolean(v.imei && v.imei.trim()),
                    relaySupported: FleetService.isRelaySupported(v.trackerModel),
                    trackerModel: v.trackerModel || null,
                    isImmobilized: Boolean(v.isImmobilized),
                    immobilizationMode: v.immobilizationMode || null,
                    lat: hasCoords ? lat : null,
                    lng: hasCoords ? lng : null,
                    cardId: card?.id || null,
                    cardReference: card?.cardReference || null,
                    cardStatus: card?.status || null,
                    message: `${v.plateNumber} ignition/movement detected during curfew (${policy.curfewStartHour}:00 – ${policy.curfewEndHour}:00 WAT)`,
                    timestamp: v.lastLocationUpdate || now.toISOString(),
                });
            }
        }

        // Fuel-Card + Geofence / Curfew Cross-Protection Flags
        const fuelSecurityFlags: any[] = [];
        if (policy.fuelGeofenceProtection) {
            const breachVehicleIds = new Set(liveBreaches.map((b) => b.vehicleId));
            for (const tx of recentTxs) {
                const txDate = new Date(tx.createdAt);
                const offHours = this.isInCurfewWindow(txDate, policy);
                const veh = tx.vehicleId ? vehicleById.get(tx.vehicleId) : null;
                const card = veh ? cardByVehicleId.get(veh.id) : null;
                const activeBreach = veh && breachVehicleIds.has(veh.id);

                if (offHours || activeBreach) {
                    fuelSecurityFlags.push({
                        id: tx.id,
                        reference: tx.reference,
                        amount: Math.abs(Number(tx.amount || 0)),
                        merchant: (tx as any).merchantName || tx.description || 'Fuel Station',
                        vehicleId: veh?.id || null,
                        plateNumber: veh?.plateNumber || 'Unknown',
                        cardId: card?.id || null,
                        cardReference: card?.cardReference || null,
                        cardStatus: card?.status || null,
                        reason: offHours && activeBreach
                            ? 'Off-hours refueling while outside geofence'
                            : offHours
                                ? 'Refueling during curfew hours'
                                : 'Card used while vehicle has active geofence breach',
                        timestamp: tx.createdAt,
                    });
                }
            }
        }

        const tamperAlerts24h = recentAlarms.filter((a: any) => {
            const ts = new Date(a.alarmTime || a.createdAt).getTime();
            return ts >= oneDayAgo.getTime();
        }).length;

        const lockedCardsCount = cards.filter((c) => String(c.status || '').toLowerCase() === 'locked').length;

        return {
            kpis: {
                activeGeofences: activeGeofences.length,
                totalGeofences: geofences.length,
                vehiclesInsideZones: vehiclesInsideAnyZone,
                totalVehicles: vehicles.length,
                activeBreaches: liveBreaches.length,
                tamperAlerts24h,
                curfewViolations,
                fuelSecurityFlags: fuelSecurityFlags.length,
                lockedCards: lockedCardsCount,
            },
            geofences: geofences.map((gf) => ({
                ...gf,
                vehiclesInsideCount: zoneStats.get(gf.id)?.insideCount || 0,
                breachingPlates: zoneStats.get(gf.id)?.breachingPlates || [],
            })),
            vehicles: vehicles.map((v) => {
                const card = cardByVehicleId.get(v.id);
                return {
                    id: v.id,
                    plateNumber: v.plateNumber,
                    model: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim() || 'Fleet Vehicle',
                    imei: v.imei || null,
                    lat: v.lastLatitude != null ? Number(v.lastLatitude) : null,
                    lng: v.lastLongitude != null ? Number(v.lastLongitude) : null,
                    isOnline: Boolean(v.isOnline),
                    ignitionStatus: Boolean(v.ignitionStatus),
                    lastLocationUpdate: v.lastLocationUpdate || null,
                    cardId: card?.id || null,
                    cardReference: card?.cardReference || null,
                    cardStatus: card?.status || null,
                };
            }),
            liveBreaches,
            hardwareAlarms: recentAlarms.map((a: any) => ({
                id: a.id,
                vehicleId: a.vehicleId,
                plateNumber: a.vehicle?.plateNumber || 'Unknown',
                alarmType: a.alertTypeName || a.alarmType || 'Security Alarm',
                address: a.address || null,
                lat: a.latitude != null ? Number(a.latitude) : null,
                lng: a.longitude != null ? Number(a.longitude) : null,
                alarmTime: a.alarmTime || a.createdAt,
            })),
            fuelSecurityFlags: fuelSecurityFlags.slice(0, 15),
            policy,
            auditLogs,
        };
    }

    // ── Policy Update ───────────────────────────────────────────────────────────

    async updateSecurityPolicy(companyId: string, user: any, incoming: Partial<SecurityPolicyConfig>) {
        const company = await this.companyRepo.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        const prefs = company.preferences && typeof company.preferences === 'object' ? { ...company.preferences } : {};
        const updatedPolicy: SecurityPolicyConfig = {
            ...DEFAULT_SECURITY_POLICY,
            ...(prefs.securityPolicy || {}),
            ...incoming,
        };
        prefs.securityPolicy = updatedPolicy;
        await this.companyRepo.update(companyId, { preferences: prefs } as any);

        await this.logAudit({
            companyId,
            userId: user?.id,
            userEmail: user?.email,
            action: 'CURFEW_UPDATED',
            targetType: 'POLICY',
            targetLabel: `Curfew ${updatedPolicy.curfewEnabled ? `${updatedPolicy.curfewStartHour}:00–${updatedPolicy.curfewEndHour}:00` : 'Disabled'}`,
            reason: 'Updated security & curfew policy',
            metadata: updatedPolicy,
        });

        return { policy: updatedPolicy };
    }

    // ── One-Click Security Playbook ─────────────────────────────────────────────

    async executeEnginePlaybook(
        companyId: string,
        user: any,
        body: { vehicleId: string; action: 'cutoff' | 'restore'; mode?: string; safeSpeed?: number; reason?: string },
    ) {
        if (!body?.vehicleId) throw new BadRequestException('vehicleId is required');
        const action = body.action === 'restore' ? 'restore' : 'cutoff';
        const vehicle = await this.vehicleRepo.findOne({ where: { id: body.vehicleId, companyId } });
        if (!vehicle) throw new NotFoundException('Vehicle not found');

        const result = await this.fleetService.controlVehicleEngine(user.id, vehicle.id, action, companyId, {
            userEmail: user?.email,
            skipAudit: true,
            mode: body.mode,
            safeSpeed: body.safeSpeed,
        });

        await this.logAudit({
            companyId,
            userId: user?.id,
            userEmail: user?.email,
            action: action === 'cutoff' ? 'ENGINE_CUTOFF' : 'ENGINE_RESTORE',
            targetType: 'VEHICLE',
            targetId: vehicle.id,
            targetLabel: vehicle.plateNumber,
            reason: body.reason?.trim() || (action === 'cutoff' ? 'Security immobilization via Playbook' : 'Engine restored via Playbook'),
            metadata: {
                imei: vehicle.imei,
                mode: result.immobilizationMode || body.mode || 'SAFE_STOP',
                command: result.commandSent,
                message: result.message,
            },
        });

        return result;
    }

    async executeCardLockPlaybook(
        companyId: string,
        user: any,
        body: { cardId: string; action: 'LOCK' | 'UNLOCK'; reason?: string },
    ) {
        if (!body?.cardId) throw new BadRequestException('cardId is required');
        const action = body.action === 'UNLOCK' ? 'UNLOCK' : 'LOCK';
        const card = await this.cardRepo.findOne({ where: { id: body.cardId, companyId } });
        if (!card) throw new NotFoundException('Fuel card not found');

        let providerSynced = false;
        if (card.cardReference) {
            try {
                await this.onafriqService.updateCardStatus(card.cardReference, action);
                providerSynced = true;
            } catch (err: any) {
                this.logger.warn(`Onafriq card ${action} API warning (updating local status): ${err?.message}`);
            }
        }

        card.status = (action === 'LOCK' ? 'locked' : 'active') as any;
        await this.cardRepo.save(card);

        await this.logAudit({
            companyId,
            userId: user?.id,
            userEmail: user?.email,
            action: action === 'LOCK' ? 'CARD_LOCK' : 'CARD_UNLOCK',
            targetType: 'CARD',
            targetId: card.id,
            targetLabel: card.maskedCardNumber || card.cardReference || card.id.slice(0, 8),
            reason: body.reason?.trim() || `Fuel card ${action.toLowerCase()}ed via Security Playbook`,
            metadata: { providerSynced, cardReference: card.cardReference },
        });

        return {
            success: true,
            cardId: card.id,
            status: card.status,
            providerSynced,
            message: `Fuel card ${card.maskedCardNumber || card.cardReference || ''} is now ${card.status}${providerSynced ? ' (synced with card provider)' : ' (local card status updated)'}.`,
        };
    }

    async sendSecurityBreachNotification(
        companyId: string,
        user: any,
        body: { plateNumber: string; title: string; message: string; vehicleId?: string; lat?: number | null; lng?: number | null },
    ) {
        const company = await this.companyRepo.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        const notifPrefs = company.preferences?.notifications || {};
        const configuredEmails: string[] = Array.isArray(notifPrefs.alertEmails)
            ? notifPrefs.alertEmails.filter((e: any) => typeof e === 'string' && e.trim())
            : [];
        const configuredPhones: string[] = Array.isArray(notifPrefs.alertPhones)
            ? notifPrefs.alertPhones.filter((p: any) => typeof p === 'string' && p.trim())
            : [];

        const recipientEmails = Array.from(
            new Set([
                ...configuredEmails,
                ...(company.contactEmail ? [company.contactEmail.trim()] : []),
                ...(configuredEmails.length === 0 && !company.contactEmail && user?.email ? [String(user.email).trim()] : []),
            ]),
        );

        const recipientPhones = Array.from(
            new Set([
                ...configuredPhones,
                ...(company.contactPhone ? [company.contactPhone.trim()] : []),
            ]),
        );

        const portalUrl = body.vehicleId
            ? `https://client.energysmartng.com/command-center?vehicleId=${encodeURIComponent(body.vehicleId)}`
            : 'https://client.energysmartng.com/geofences-security';
        const mapsUrl =
            body.lat != null && body.lng != null && (body.lat !== 0 || body.lng !== 0)
                ? `https://www.google.com/maps?q=${body.lat},${body.lng}`
                : null;

        let emailSent = false;
        let smsSent = false;
        const details: string[] = [];

        const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #fecaca; border-radius: 12px; overflow: hidden;">
              <div style="background: #991b1b; color: #fff; padding: 20px 24px;">
                <p style="margin: 0 0 4px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #fecaca; font-weight: 700;">ESN FleetOS • Security Alert</p>
                <h2 style="margin: 0; font-size: 18px;">${body.title}</h2>
              </div>
              <div style="padding: 24px; color: #334155;">
                <p style="margin: 0 0 12px;"><strong>Vehicle:</strong> ${body.plateNumber}</p>
                <p style="margin: 0 0 16px;">${body.message}</p>
                <div style="margin: 18px 0;">
                  <a href="${portalUrl}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:13px;margin-right:8px;">Track Live in FleetOS</a>
                  ${mapsUrl ? `<a href="${mapsUrl}" style="display:inline-block;background:#f1f5f9;color:#0f172a;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:13px;">Open GPS Location ↗</a>` : ''}
                </div>
                <p style="font-size: 12px; color: #64748b;">Dispatched by ${user?.email || 'FleetOS Security Monitor'} at ${new Date().toLocaleString()}</p>
              </div>
            </div>
        `;

        for (const toEmail of recipientEmails) {
            try {
                await this.emailService.sendMail(
                    toEmail,
                    `[ESN Security Alert] ${body.title} — ${body.plateNumber}`,
                    html,
                );
                emailSent = true;
                details.push(`Email sent to ${toEmail}`);
            } catch (err: any) {
                this.logger.warn(`Security alert email failed (${toEmail}): ${err?.message}`);
                details.push(`Email failed (${toEmail}): ${err?.message || 'SMTP error'}`);
            }
        }

        if (recipientPhones.length > 0 && typeof (this.alertNotificationService as any).sendSms === 'function') {
            for (const phone of recipientPhones) {
                try {
                    const smsRes = await (this.alertNotificationService as any).sendSms(
                        phone,
                        `ESN Security Alert (${body.plateNumber}): ${body.message}`.slice(0, 260),
                    );
                    if (smsRes && smsRes.ok === true) {
                        smsSent = true;
                        details.push(smsRes.detail || `SMS sent to ${phone}`);
                    } else if (smsRes?.detail) {
                        details.push(smsRes.detail);
                    }
                } catch (err: any) {
                    this.logger.warn(`Security alert SMS failed (${phone}): ${err?.message}`);
                    details.push(`SMS failed (${phone}): ${err?.message || 'SMS error'}`);
                }
            }
        }

        await this.logAudit({
            companyId,
            userId: user?.id,
            userEmail: user?.email,
            action: 'BREACH_ALERT_SENT',
            targetType: 'VEHICLE',
            targetId: body.vehicleId || null,
            targetLabel: body.plateNumber,
            reason: body.message,
            metadata: { emailSent, smsSent, recipientEmails, recipientPhones, details },
        });

        return {
            success: true,
            emailSent,
            smsSent,
            recipientEmails,
            recipientPhones,
            details,
        };
    }
}
