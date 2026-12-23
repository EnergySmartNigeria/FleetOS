import {
    Injectable,
    Logger,
    OnModuleInit,
    NotFoundException,
    BadRequestException,
    Inject,
    forwardRef,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    Repository,
    Between,
    LessThanOrEqual,
    MoreThanOrEqual,
    DataSource,
} from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TelemetryLog } from './entities/telemetry-log.entity';
import { SafetyIncident, IncidentType, IncidentSeverity } from './entities/safety-incident.entity';
import { Vehicle } from './entities/vehicle.entity';
import { TelemetryAlarm } from './entities/telemetry-alarm.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { GeocodingService } from './geocoding.service';
import { AlertNotificationService } from '../email/alert-notification.service';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { WorkOrder, WorkOrderStatus } from './entities/work-order.entity';
import { Company } from '../users/entities/company.entity';
import { parseWatTimestamp } from '../common/utils/onafriq-time.util';
import { AiAgentsService } from '../ai-agents/ai-agents.service';
import { OdometerReading } from '../trips/entities/odometer-reading.entity';
import {
    FraudAlert,
    FraudAlertStatus,
    FraudCategory,
    FraudSeverity,
    FraudType,
} from './entities/fraud-alert.entity';
import { SecurityService, SecurityPolicyConfig } from './security.service';

export interface FraudRulesConfig {
    proximityRadiusMeters: number;
    volumeVariancePct: number;
    tankCapacityTolerancePct: number;
    splitWindowMinutes: number;
    velocityMaxSwipesPerHour: number;
    impossibleTravelMaxKmh: number;
    odometerDivergencePct: number;
    flagOffHours: boolean;
    flagNonFuelKeywords: boolean;
    flagUnverifiedMerchants: boolean;
    flagMaintenanceRefuel: boolean;
    autoFreezeOnCritical: boolean;
}

export const DEFAULT_FRAUD_RULES: FraudRulesConfig = {
    proximityRadiusMeters: 500,
    volumeVariancePct: 25,
    tankCapacityTolerancePct: 5,
    splitWindowMinutes: 30,
    velocityMaxSwipesPerHour: 3,
    impossibleTravelMaxKmh: 120,
    odometerDivergencePct: 8,
    flagOffHours: true,
    flagNonFuelKeywords: true,
    flagUnverifiedMerchants: true,
    flagMaintenanceRefuel: true,
    autoFreezeOnCritical: false,
};

const NON_FUEL_KEYWORDS = [
    'MART', 'SUPERMARKET', 'RESTAURANT', 'BAR', 'LOUNGE', 'PHARMACY',
    'ELECTRONICS', 'KIOSK', 'CAFE', 'BAKERY', 'PROVISION', 'HOTEL',
    'MALL', 'BOUTIQUE', 'LIQUOR', 'WINE', 'DRINKS', 'FAST FOOD',
    'CHICKEN REPUBLIC', 'DOMINOS', 'KFC', 'SHOPRITE', 'SPAR', 'JUST RITE',
    'BLENCO', 'EBEANO', 'HUBMART', 'PRINCE EBEANO', 'POS TRANSFER', 'BET',
];

const KNOWN_STATION_KEYWORDS = [
    'TOTAL', 'NNPC', 'MOBIL', '11PLC', 'ARDVOA', 'ARDOVA', 'CONOIL',
    'MRS', 'OANDO', 'RAINOIL', 'BOVAS', 'MATRIX', 'NIPCO', 'ETERNAL',
    'ETERNA', 'FATGBEMS', 'HEYDEN', 'NORTHWEST', 'FORTE', 'PETROL',
    'FILLING', 'FUEL', 'OIL', 'GAS', 'ENERGY', 'SERVICE STATION', 'DIESEL',
];

@Injectable()
export class FuelFraudService implements OnModuleInit {
    private readonly logger = new Logger(FuelFraudService.name);
    private cachedBenchmarkPrice = 1380; // NGN/L fallback
    private benchmarkLoadedAt = 0;
    private cachedStationNames: string[] = [];
    private stationsLoadedAt = 0;

    constructor(
        @InjectRepository(TelemetryLog)
        private readonly telemetryRepository: Repository<TelemetryLog>,
        @InjectRepository(SafetyIncident)
        private readonly incidentRepository: Repository<SafetyIncident>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        @InjectRepository(TelemetryAlarm)
        private readonly alarmRepository: Repository<TelemetryAlarm>,
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(FuelTransaction)
        private readonly fuelTransactionRepository: Repository<FuelTransaction>,
        @InjectRepository(OnafriqCard)
        private readonly cardRepository: Repository<OnafriqCard>,
        @InjectRepository(WorkOrder)
        private readonly workOrderRepository: Repository<WorkOrder>,
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
        @InjectRepository(OdometerReading)
        private readonly odometerRepository: Repository<OdometerReading>,
        @InjectRepository(FraudAlert)
        private readonly fraudAlertRepository: Repository<FraudAlert>,
        private readonly dataSource: DataSource,
        private readonly geocodingService: GeocodingService,
        private readonly alertNotificationService: AlertNotificationService,
        @Inject(forwardRef(() => SecurityService))
        private readonly securityService: SecurityService,
        @Optional()
        private readonly aiAgentsService?: AiAgentsService,
    ) { }

    async onModuleInit() {
        try {
            await this.ensureSchema();
        } catch (err: any) {
            this.logger.error(`Fraud schema ensure failed: ${err?.message || err}`);
        }
    }

    private async ensureSchema() {
        await this.dataSource.query(`
            CREATE TABLE IF NOT EXISTS fraud_alerts (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                "companyId" varchar NOT NULL,
                "vehicleId" varchar,
                "vehiclePlate" varchar(64),
                "driverName" varchar(160),
                "cardId" varchar,
                "cardReference" varchar(120),
                "transactionId" varchar(160),
                category varchar(32) NOT NULL,
                "fraudType" varchar(48) NOT NULL,
                severity varchar(16) NOT NULL DEFAULT 'HIGH',
                "riskScore" integer NOT NULL DEFAULT 70,
                status varchar(24) NOT NULL DEFAULT 'OPEN',
                title varchar(240) NOT NULL,
                description text NOT NULL,
                amount numeric(14,2) NOT NULL DEFAULT 0,
                "merchantName" varchar(200),
                "expectedLiters" double precision,
                "actualLiters" double precision,
                "distanceKm" double precision,
                evidence jsonb,
                "resolutionNotes" text,
                "resolvedBy" varchar(160),
                "resolvedAt" timestamp,
                "detectedAt" timestamp NOT NULL DEFAULT now(),
                "createdAt" timestamp NOT NULL DEFAULT now(),
                "updatedAt" timestamp NOT NULL DEFAULT now()
            );
        `);

        await this.dataSource.query(`
            CREATE INDEX IF NOT EXISTS idx_fraud_alerts_company_detected
            ON fraud_alerts ("companyId", "detectedAt" DESC);
        `);

        await this.dataSource.query(`
            CREATE INDEX IF NOT EXISTS idx_fraud_alerts_tx_type
            ON fraud_alerts ("transactionId", "fraudType");
        `);

        // Clear legacy false-positive zero-fuel-gain alerts on vehicles using Virtual Tank tracking (no hardware fuel probe)
        await this.dataSource.query(`
            UPDATE fraud_alerts fa
            SET status = 'FALSE_POSITIVE',
                "resolutionNotes" = 'Auto-cleared: vehicle uses Virtual Tank tracking (no physical fuel sensor installed)',
                "resolvedBy" = 'System',
                "resolvedAt" = NOW()
            FROM vehicles v
            WHERE fa."vehicleId" = v.id::text
              AND fa.status = 'OPEN'
              AND fa."fraudType" IN ('CASHBACK_KICKBACK', 'OVER_BILLING', 'SIDE_PUMPING')
              AND (v."useVirtualFuelTracking" = true OR v.imei IS NULL OR TRIM(v.imei) = '');
        `).catch(() => {});
    }

    // ── Reference Lookups (Regional Price & Approved Stations) ──────────────────

    private async getRegionalBenchmarkPrice(): Promise<number> {
        if (Date.now() - this.benchmarkLoadedAt < 5 * 60 * 1000) {
            return this.cachedBenchmarkPrice;
        }
        try {
            const rows = await this.dataSource.query(
                `SELECT "pricePerLitre" FROM regional_fuel_prices WHERE (state ILIKE 'National%' OR state ILIKE 'Lagos%') AND "fuelType" = 'PMS' ORDER BY "updatedAt" DESC LIMIT 1`,
            );
            if (rows?.[0]?.pricePerLitre) {
                const p = Number(rows[0].pricePerLitre);
                if (!Number.isNaN(p) && p > 200) {
                    this.cachedBenchmarkPrice = p;
                }
            }
            this.benchmarkLoadedAt = Date.now();
        } catch {
            // Keep default fallback
        }
        return this.cachedBenchmarkPrice;
    }

    private async getKnownStationNames(): Promise<string[]> {
        if (Date.now() - this.stationsLoadedAt < 5 * 60 * 1000 && this.cachedStationNames.length > 0) {
            return this.cachedStationNames;
        }
        try {
            const [stations, brands] = await Promise.all([
                this.dataSource.query(`SELECT name FROM fuel_stations LIMIT 500`).catch(() => []),
                this.dataSource.query(`SELECT name FROM fuel_station_brands LIMIT 200`).catch(() => []),
            ]);
            const set = new Set<string>();
            for (const s of [...stations, ...brands]) {
                if (s?.name) set.add(String(s.name).toUpperCase().trim());
            }
            this.cachedStationNames = Array.from(set);
            this.stationsLoadedAt = Date.now();
        } catch {
            // fallback to keyword list
        }
        return this.cachedStationNames;
    }

    private isKnownFuelMerchant(merchantName: string | null | undefined, knownNames: string[]): boolean {
        if (!merchantName) return false;
        const upper = merchantName.toUpperCase();
        for (const kw of KNOWN_STATION_KEYWORDS) {
            if (upper.includes(kw)) return true;
        }
        for (const known of knownNames) {
            if (known.length >= 4 && (upper.includes(known) || known.includes(upper))) return true;
        }
        return false;
    }

    private matchesNonFuelKeyword(merchantName: string | null | undefined): string | null {
        if (!merchantName) return null;
        const upper = merchantName.toUpperCase();
        for (const kw of NON_FUEL_KEYWORDS) {
            if (upper.includes(kw)) return kw;
        }
        return null;
    }

    private async getCompanyRules(companyId?: string | null): Promise<{
        rules: FraudRulesConfig;
        securityPolicy: SecurityPolicyConfig;
    }> {
        const defaultSecurity: SecurityPolicyConfig = {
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
        if (!companyId) return { rules: { ...DEFAULT_FRAUD_RULES }, securityPolicy: defaultSecurity };
        const company = await this.companyRepository.findOne({ where: { id: companyId } }).catch(() => null);
        return {
            rules: {
                ...DEFAULT_FRAUD_RULES,
                ...(company?.preferences?.fraudRules || {}),
            },
            securityPolicy: {
                ...defaultSecurity,
                ...(company?.preferences?.securityPolicy || {}),
            },
        };
    }

    private isInOffHoursWindow(date: Date, policy: SecurityPolicyConfig): boolean {
        if (!policy.curfewEnabled) return false;
        const lagos = new Date(date.getTime() + 60 * 60 * 1000);
        const hour = lagos.getUTCHours();
        const day = lagos.getUTCDay();
        const days = Array.isArray(policy.curfewDays) && policy.curfewDays.length > 0
            ? policy.curfewDays
            : [0, 1, 2, 3, 4, 5, 6];
        if (!days.includes(day)) return false;

        const start = Number(policy.curfewStartHour ?? 22);
        const end = Number(policy.curfewEndHour ?? 5);
        if (start === end) return false;
        return start > end ? (hour >= start || hour < end) : (hour >= start && hour < end);
    }

    /**
     * Parse stored transaction timestamp (WAT, UTC+1) into an exact UTC Date.
     */
    parseTxTimestamp(transaction: Transaction): Date {
        return parseWatTimestamp(
            transaction.transactionDate,
            transaction.transactionTime,
            transaction.createdAt,
        );
    }

    private async upsertFraudAlert(input: {
        companyId: string;
        vehicle?: Vehicle | null;
        card?: OnafriqCard | null;
        transaction?: Transaction | null;
        txKey: string;
        category: FraudCategory;
        fraudType: FraudType;
        severity: FraudSeverity;
        riskScore: number;
        title: string;
        description: string;
        amount?: number;
        merchantName?: string | null;
        expectedLiters?: number | null;
        actualLiters?: number | null;
        distanceKm?: number | null;
        evidence?: Record<string, any>;
        detectedAt: Date;
        autoFreezeOnCritical?: boolean;
    }): Promise<FraudAlert> {
        const existing = await this.fraudAlertRepository.findOne({
            where: {
                companyId: input.companyId,
                transactionId: input.txKey,
                fraudType: input.fraudType,
            },
        });
        if (existing) return existing;

        const row = this.fraudAlertRepository.create({
            companyId: input.companyId,
            vehicleId: input.vehicle?.id || null,
            vehiclePlate: input.vehicle?.plateNumber || null,
            driverName: input.vehicle?.assignedDriver || null,
            cardId: input.card?.id || null,
            cardReference: input.card?.cardReference || null,
            transactionId: input.txKey,
            category: input.category,
            fraudType: input.fraudType,
            severity: input.severity,
            riskScore: Math.max(0, Math.min(100, Math.round(input.riskScore))),
            status: 'OPEN',
            title: input.title,
            description: input.description,
            amount: Number(input.amount || 0),
            merchantName: input.merchantName || null,
            expectedLiters: input.expectedLiters ?? null,
            actualLiters: input.actualLiters ?? null,
            distanceKm: input.distanceKm ?? null,
            evidence: input.evidence || null,
            detectedAt: input.detectedAt,
        });

        const saved = await this.fraudAlertRepository.save(row);

        // Optional auto-freeze card on CRITICAL fraud when enabled
        if (
            input.autoFreezeOnCritical &&
            input.severity === 'CRITICAL' &&
            input.card?.id &&
            String(input.card.status || '').toUpperCase() !== 'LOCKED'
        ) {
            this.securityService
                .executeCardLockPlaybook(
                    input.companyId,
                    { id: null, email: 'fraud-engine@fleetos.internal' },
                    {
                        cardId: input.card.id,
                        action: 'LOCK',
                        reason: `Auto-locked by FleetOS Fraud Engine: ${input.title}`,
                    },
                )
                .catch((err) => this.logger.warn(`Auto-freeze failed for card ${input.card?.id}: ${err?.message}`));
        }

        return saved;
    }

    /**
     * Verifies if a fuel transaction is legitimate by running the full Phase 1 multi-rule engine:
     * 1. Vehicle proximity & maintenance status (Phantom / Ghost Refueling)
     * 2. Fuel level trend & Cash-Back Kickback check
     * 3. Volume variance, Tank Capacity Overflow & Over-Billing (Side-Pumping, Drum/Jerrycan, Over-Billing)
     * 4. Velocity burst & Split transaction detection (Lost/Stolen Card Abuse, Split Transactions)
     * 5. Off-Hours / Curfew refueling
     * 6. Non-Fuel Store Purchase & Fictitious/Unverified Merchant detection
     * 7. Card Cloning / Impossible Travel detection
     */
    async verifyTransaction(
        transaction: Transaction,
        vehicle: Vehicle,
        options?: { silentNotifications?: boolean },
    ): Promise<{ isLegitimate: boolean; reason: string; alertsCreated?: number }> {
        if (!vehicle) return { isLegitimate: true, reason: 'No vehicle linked to transaction.', alertsCreated: 0 };

        const companyId = vehicle.companyId;
        const txTimestamp = this.parseTxTimestamp(transaction);
        const now = new Date();
        const txKey = String(transaction.onafriqTransactionId || transaction.reference || transaction.id);
        const amount = Math.abs(Number(transaction.amount || 0));
        const merchantName =
            transaction.merchantName ||
            transaction.metadata?.onafriqData?.extendedInformation?.merchantName ||
            transaction.description ||
            null;

        const [{ rules, securityPolicy }, regionalPrice, knownStations, card] = await Promise.all([
            this.getCompanyRules(companyId),
            this.getRegionalBenchmarkPrice(),
            this.getKnownStationNames(),
            this.cardRepository.findOne({ where: { vehicleId: vehicle.id } }).catch(() => null),
        ]);

        const expectedLiters = regionalPrice > 0 && amount > 0 ? Number((amount / regionalPrice).toFixed(1)) : null;
        let alertsCreated = 0;
        let primaryReason = '';
        let isLegitimate = true;

        // 1. Fetch historical telemetry log closest to the transaction time
        let logAtTx = await this.telemetryRepository.findOne({
            where: {
                vehicleId: vehicle.id,
                timestamp: LessThanOrEqual(txTimestamp),
            },
            order: { timestamp: 'DESC' },
        });

        if (!logAtTx) {
            const fifteenMinsAfter = new Date(txTimestamp.getTime() + 15 * 60 * 1000);
            logAtTx = await this.telemetryRepository.findOne({
                where: {
                    vehicleId: vehicle.id,
                    timestamp: Between(txTimestamp, fifteenMinsAfter),
                },
                order: { timestamp: 'ASC' },
            });
        }

        // 2. Proximity Check (Vehicle vs Merchant) -> PHANTOM_REFUEL
        let merchantLat = transaction.metadata?.merchantLat || transaction.metadata?.merchant_latitude;
        let merchantLng = transaction.metadata?.merchantLng || transaction.metadata?.merchant_longitude;
        let geocoded = Boolean(merchantLat && merchantLng);

        if ((!merchantLat || !merchantLng) && merchantName) {
            const coords = await this.geocodingService.getCoordinates(merchantName).catch(() => null);
            if (coords) {
                merchantLat = coords.lat;
                merchantLng = coords.lng;
                geocoded = true;
            }
        }

        let distanceKm: number | null = null;
        const mLatNum = merchantLat != null ? Number(merchantLat) : NaN;
        const mLngNum = merchantLng != null ? Number(merchantLng) : NaN;
        const merchantInNigeria =
            Number.isFinite(mLatNum) &&
            Number.isFinite(mLngNum) &&
            mLatNum >= 4.0 &&
            mLatNum <= 14.2 &&
            mLngNum >= 2.5 &&
            mLngNum <= 15.0;

        if (merchantInNigeria && logAtTx?.latitude && logAtTx?.longitude) {
            const rawDist = this.haversineDistance(
                Number(logAtTx.latitude),
                Number(logAtTx.longitude),
                mLatNum,
                mLngNum,
            );
            // Ignore impossible fuzzy-geocoded distances (> 1,200 km) so bad POS name geocodes never get stored or trigger alerts
            if (rawDist <= 1200) {
                distanceKm = Number(rawDist.toFixed(2));
            }
            const maxKm = (rules.proximityRadiusMeters || 500) / 1000;
            if (distanceKm != null && distanceKm > maxKm) {
                const reason = `Phantom Refueling: Vehicle ${vehicle.plateNumber} was ${distanceKm.toFixed(2)}km away from "${merchantName || 'station'}" during ₦${amount.toLocaleString()} card spend.`;
                isLegitimate = false;
                primaryReason = reason;

                if (companyId) {
                    await this.upsertFraudAlert({
                        companyId,
                        vehicle,
                        card,
                        transaction,
                        txKey,
                        category: 'INTERNAL_DRIVER',
                        fraudType: 'PHANTOM_REFUEL',
                        severity: 'CRITICAL',
                        riskScore: Math.min(99, 82 + Math.round(distanceKm)),
                        title: `Phantom Refueling (${distanceKm.toFixed(1)}km away)`,
                        description: reason,
                        amount,
                        merchantName,
                        expectedLiters,
                        distanceKm: Number(distanceKm.toFixed(2)),
                        evidence: {
                            vehicleLat: logAtTx.latitude,
                            vehicleLng: logAtTx.longitude,
                            merchantLat,
                            merchantLng,
                            thresholdKm: maxKm,
                        },
                        detectedAt: txTimestamp,
                        autoFreezeOnCritical: rules.autoFreezeOnCritical,
                    });
                    alertsCreated++;
                }

                if (!options?.silentNotifications) {
                    await this.recordTheftAlarm(
                        vehicle,
                        transaction,
                        txTimestamp,
                        reason,
                        logAtTx?.fuelLevel != null ? Number(logAtTx.fuelLevel) : 0,
                        logAtTx?.fuelLevel != null ? Number(logAtTx.fuelLevel) : 0,
                        0,
                    );
                }
            }
        }

        // 2b. Maintenance / Workshop Check -> PHANTOM_REFUEL
        if (rules.flagMaintenanceRefuel && companyId) {
            const activeWorkOrder = await this.workOrderRepository.findOne({
                where: { vehicleId: vehicle.id, status: WorkOrderStatus.IN_PROGRESS },
            }).catch(() => null);
            if (activeWorkOrder) {
                const reason = `Card debited ₦${amount.toLocaleString()} while ${vehicle.plateNumber} has an active maintenance work order ("${activeWorkOrder.title}").`;
                isLegitimate = false;
                if (!primaryReason) primaryReason = reason;
                await this.upsertFraudAlert({
                    companyId,
                    vehicle,
                    card,
                    transaction,
                    txKey,
                    category: 'INTERNAL_DRIVER',
                    fraudType: 'PHANTOM_REFUEL',
                    severity: 'HIGH',
                    riskScore: 86,
                    title: 'Refueling During Active Maintenance',
                    description: reason,
                    amount,
                    merchantName,
                    expectedLiters,
                    evidence: {
                        workOrderId: activeWorkOrder.id,
                        workOrderTitle: activeWorkOrder.title,
                        serviceCenter: activeWorkOrder.serviceCenter,
                    },
                    detectedAt: txTimestamp,
                });
                alertsCreated++;
            }
        }

        // 3. Fuel Level Trend + Volume Variance + Tank Capacity Checks
        const initialFuelLevel = logAtTx?.fuelLevel != null
            ? Number(logAtTx.fuelLevel)
            : (logAtTx?.remainingFuelPercentage != null
                ? Number(logAtTx.remainingFuelPercentage)
                : (vehicle.fuelLevel != null && !isNaN(Number(vehicle.fuelLevel)) ? Number(vehicle.fuelLevel) : null));

        const windowEnd = new Date(Math.min(now.getTime(), txTimestamp.getTime() + 45 * 60 * 1000));
        const logsSinceTx = await this.telemetryRepository.find({
            where: {
                vehicleId: vehicle.id,
                timestamp: Between(txTimestamp, windowEnd),
            },
            order: { timestamp: 'ASC' },
        });

        const readings: number[] = [];
        for (const log of logsSinceTx) {
            const val = log.fuelLevel != null
                ? Number(log.fuelLevel)
                : (log.remainingFuelPercentage != null ? Number(log.remainingFuelPercentage) : null);
            if (val != null && !isNaN(val)) readings.push(val);
        }

        // Only fold live vehicle fuel level if transaction was within the last 45 mins
        if (now.getTime() - txTimestamp.getTime() <= 45 * 60 * 1000) {
            if (vehicle.fuelLevel != null && !isNaN(Number(vehicle.fuelLevel))) {
                readings.push(Number(vehicle.fuelLevel));
            }
            if (vehicle.remainingFuelPercentage != null && !isNaN(Number(vehicle.remainingFuelPercentage))) {
                readings.push(Number(vehicle.remainingFuelPercentage));
            }
        }

        const maxFuelLevelSinceTx = readings.length > 0 ? Math.max(...readings) : initialFuelLevel;
        const tankCap = vehicle.tankCapacity && vehicle.tankCapacity > 0 ? Number(vehicle.tankCapacity) : null;
        const isVirtualTank = Boolean(vehicle.useVirtualFuelTracking) || !vehicle.imei || vehicle.imei.trim() === '';
        let actualLitersAdded: number | null = null;
        let fuelDiff: number | null = null;
        let hasActiveFuelSensor = false;

        if (initialFuelLevel != null && maxFuelLevelSinceTx != null) {
            fuelDiff = maxFuelLevelSinceTx - initialFuelLevel;
            if (tankCap) {
                actualLitersAdded = Number(((Math.max(0, fuelDiff) / 100) * tankCap).toFixed(1));
            }
            const elapsedMinutes = (now.getTime() - txTimestamp.getTime()) / (60 * 1000);
            // Only treat fuel level as a physical hardware probe when the vehicle is NOT on Virtual Tank tracking
            hasActiveFuelSensor = !isVirtualTank && (initialFuelLevel > 0 || maxFuelLevelSinceTx > 0);

            if (hasActiveFuelSensor && fuelDiff <= 0 && elapsedMinutes >= 10 && amount >= 3000) {
                const reason = `Fuel vs. Spend Mismatch: ₦${amount.toLocaleString()} (~${expectedLiters ?? '?'}L) debited but tank fuel level did not increase (${initialFuelLevel.toFixed(1)}% → ${maxFuelLevelSinceTx.toFixed(1)}%).`;
                isLegitimate = false;
                if (!primaryReason) primaryReason = reason;

                if (companyId) {
                    await this.upsertFraudAlert({
                        companyId,
                        vehicle,
                        card,
                        transaction,
                        txKey,
                        category: 'COLLUSION_STATION',
                        fraudType: 'CASHBACK_KICKBACK',
                        severity: 'CRITICAL',
                        riskScore: 94,
                        title: `Zero Fuel Gain on ₦${amount.toLocaleString()} Spend`,
                        description: reason,
                        amount,
                        merchantName,
                        expectedLiters,
                        actualLiters: 0,
                        distanceKm,
                        evidence: {
                            initialFuelPct: initialFuelLevel,
                            maxFuelPct: maxFuelLevelSinceTx,
                            fuelDiffPct: fuelDiff,
                            regionalPrice,
                        },
                        detectedAt: txTimestamp,
                        autoFreezeOnCritical: rules.autoFreezeOnCritical,
                    });
                    alertsCreated++;
                }

                if (!options?.silentNotifications) {
                    await this.recordTheftAlarm(
                        vehicle,
                        transaction,
                        txTimestamp,
                        reason,
                        initialFuelLevel,
                        maxFuelLevelSinceTx,
                        fuelDiff,
                    );
                }
            } else if (
                hasActiveFuelSensor &&
                fuelDiff > 0 &&
                tankCap &&
                expectedLiters != null &&
                actualLitersAdded != null &&
                expectedLiters > 10
            ) {
                const shortfallLiters = expectedLiters - actualLitersAdded;
                const variancePct = (shortfallLiters / expectedLiters) * 100;
                if (variancePct > (rules.volumeVariancePct || 25) && shortfallLiters >= 8) {
                    const isOverbilling = variancePct <= 45;
                    const fraudType: FraudType = isOverbilling ? 'OVER_BILLING' : 'SIDE_PUMPING';
                    const category: FraudCategory = isOverbilling ? 'COLLUSION_STATION' : 'INTERNAL_DRIVER';
                    const reason = `${isOverbilling ? 'Over-Billing / Short-Fill' : 'Side-Pumping / Partial Divert'}: Paid for ~${expectedLiters}L (₦${amount.toLocaleString()} @ ₦${regionalPrice}/L) but tank only gained ${actualLitersAdded}L (+${fuelDiff.toFixed(1)}% of ${tankCap}L tank — ${variancePct.toFixed(0)}% shortfall).`;
                    isLegitimate = false;
                    if (!primaryReason) primaryReason = reason;

                    if (companyId) {
                        await this.upsertFraudAlert({
                            companyId,
                            vehicle,
                            card,
                            transaction,
                            txKey,
                            category,
                            fraudType,
                            severity: variancePct >= 45 ? 'CRITICAL' : 'HIGH',
                            riskScore: Math.min(95, Math.round(60 + variancePct * 0.6)),
                            title: `${isOverbilling ? 'Pump Over-Billing' : 'Side-Pumping'} (${variancePct.toFixed(0)}% Volume Shortfall)`,
                            description: reason,
                            amount,
                            merchantName,
                            expectedLiters,
                            actualLiters: actualLitersAdded,
                            distanceKm,
                            evidence: {
                                tankCapacityL: tankCap,
                                initialFuelPct: initialFuelLevel,
                                maxFuelPct: maxFuelLevelSinceTx,
                                shortfallLiters: Number(shortfallLiters.toFixed(1)),
                                variancePct: Number(variancePct.toFixed(1)),
                                regionalPrice,
                            },
                            detectedAt: txTimestamp,
                        });
                        alertsCreated++;
                    }
                }
            }
        }

        // 4. Drum & Jerrycan Filling -> Tank Capacity Overflow
        if (tankCap && expectedLiters != null && companyId) {
            const maxAllowedLiters = tankCap * (1 + (rules.tankCapacityTolerancePct || 5) / 100);
            if (expectedLiters > maxAllowedLiters) {
                const reason = `Tank Capacity Exceeded (Drum/Jerrycan Risk): ₦${amount.toLocaleString()} equals ~${expectedLiters}L, exceeding ${vehicle.plateNumber}'s ${tankCap}L tank capacity.`;
                isLegitimate = false;
                if (!primaryReason) primaryReason = reason;
                await this.upsertFraudAlert({
                    companyId,
                    vehicle,
                    card,
                    transaction,
                    txKey,
                    category: 'INTERNAL_DRIVER',
                    fraudType: 'DRUM_JERRYCAN',
                    severity: 'HIGH',
                    riskScore: 88,
                    title: `Tank Overflow (${expectedLiters}L > ${tankCap}L Tank)`,
                    description: reason,
                    amount,
                    merchantName,
                    expectedLiters,
                    actualLiters: actualLitersAdded,
                    evidence: {
                        tankCapacityL: tankCap,
                        expectedLiters,
                        excessLiters: Number((expectedLiters - tankCap).toFixed(1)),
                        regionalPrice,
                    },
                    detectedAt: txTimestamp,
                });
                alertsCreated++;
            }
        }

        // 5. Velocity Burst (Lost/Stolen Card) & Split Transactions
        if (companyId) {
            const oneHourBefore = new Date(txTimestamp.getTime() - 60 * 60 * 1000);
            const recentHourTxs = await this.transactionRepository.find({
                where: {
                    vehicleId: vehicle.id,
                    type: TransactionType.CARD_SPEND,
                    createdAt: Between(oneHourBefore, txTimestamp),
                },
                order: { createdAt: 'DESC' },
            });

            if (recentHourTxs.length >= (rules.velocityMaxSwipesPerHour || 3)) {
                const totalBurst = recentHourTxs.reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0);
                const reason = `High-Velocity Card Burst: ${recentHourTxs.length} card swipes totaling ₦${totalBurst.toLocaleString()} within 60 minutes on ${vehicle.plateNumber}.`;
                isLegitimate = false;
                if (!primaryReason) primaryReason = reason;
                await this.upsertFraudAlert({
                    companyId,
                    vehicle,
                    card,
                    transaction,
                    txKey,
                    category: 'EXTERNAL_CYBER',
                    fraudType: 'LOST_STOLEN_ABUSE',
                    severity: 'CRITICAL',
                    riskScore: 95,
                    title: `Velocity Burst (${recentHourTxs.length} Swipes in 1 Hour)`,
                    description: reason,
                    amount: totalBurst,
                    merchantName,
                    expectedLiters,
                    evidence: {
                        swipesInHour: recentHourTxs.length,
                        totalBurstAmount: totalBurst,
                        threshold: rules.velocityMaxSwipesPerHour,
                    },
                    detectedAt: txTimestamp,
                    autoFreezeOnCritical: rules.autoFreezeOnCritical,
                });
                alertsCreated++;
            } else if (recentHourTxs.length === 2) {
                const prev = recentHourTxs.find((t) => t.id !== transaction.id);
                if (prev) {
                    const minsApart = Math.abs(txTimestamp.getTime() - this.parseTxTimestamp(prev).getTime()) / 60000;
                    if (minsApart <= (rules.splitWindowMinutes || 30)) {
                        const reason = `Split Transaction Detected: 2 consecutive swipes (${minsApart.toFixed(0)} mins apart) on ${vehicle.plateNumber} — ₦${Math.abs(Number(prev.amount)).toLocaleString()} and ₦${amount.toLocaleString()}.`;
                        isLegitimate = false;
                        if (!primaryReason) primaryReason = reason;
                        await this.upsertFraudAlert({
                            companyId,
                            vehicle,
                            card,
                            transaction,
                            txKey,
                            category: 'INTERNAL_DRIVER',
                            fraudType: 'SPLIT_TRANSACTION',
                            severity: 'HIGH',
                            riskScore: 78,
                            title: `Split Transaction (${minsApart.toFixed(0)}m Apart)`,
                            description: reason,
                            amount,
                            merchantName,
                            expectedLiters,
                            evidence: {
                                minutesApart: Number(minsApart.toFixed(1)),
                                previousAmount: Math.abs(Number(prev.amount)),
                                previousMerchant: prev.merchantName,
                            },
                            detectedAt: txTimestamp,
                        });
                        alertsCreated++;
                    }
                }
            }
        }

        // 6. Off-Hours & Weekend Refueling
        if (rules.flagOffHours && companyId && this.isInOffHoursWindow(txTimestamp, securityPolicy)) {
            const lagos = new Date(txTimestamp.getTime() + 60 * 60 * 1000);
            const timeLabel = `${String(lagos.getUTCHours()).padStart(2, '0')}:${String(lagos.getUTCMinutes()).padStart(2, '0')} WAT`;
            const reason = `Off-Hours Refueling: ₦${amount.toLocaleString()} spent at ${timeLabel} during company curfew (${securityPolicy.curfewStartHour}:00–${securityPolicy.curfewEndHour}:00 WAT).`;
            await this.upsertFraudAlert({
                companyId,
                vehicle,
                card,
                transaction,
                txKey,
                category: 'INTERNAL_DRIVER',
                fraudType: 'OFF_HOURS_REFUEL',
                severity: 'MEDIUM',
                riskScore: 65,
                title: `Off-Hours Refueling (${timeLabel})`,
                description: reason,
                amount,
                merchantName,
                expectedLiters,
                evidence: {
                    localTimeWAT: timeLabel,
                    curfewStartHour: securityPolicy.curfewStartHour,
                    curfewEndHour: securityPolicy.curfewEndHour,
                },
                detectedAt: txTimestamp,
            });
            alertsCreated++;
        }

        // 7. Non-Fuel Store Purchases
        if (rules.flagNonFuelKeywords && companyId) {
            const matchedKw = this.matchesNonFuelKeyword(merchantName);
            const microZeroFuel = hasActiveFuelSensor && amount > 0 && amount < 8000 && fuelDiff != null && fuelDiff <= 0;
            if (matchedKw || microZeroFuel) {
                const reason = matchedKw
                    ? `Non-Fuel Merchant Detected: "${merchantName}" matched non-fuel retail keyword "${matchedKw}" (₦${amount.toLocaleString()}).`
                    : `Suspected Store Purchase: Small debit of ₦${amount.toLocaleString()} with 0% fuel tank increase.`;
                isLegitimate = false;
                if (!primaryReason) primaryReason = reason;
                await this.upsertFraudAlert({
                    companyId,
                    vehicle,
                    card,
                    transaction,
                    txKey,
                    category: 'INTERNAL_DRIVER',
                    fraudType: 'NON_FUEL_PURCHASE',
                    severity: 'MEDIUM',
                    riskScore: matchedKw ? 76 : 62,
                    title: matchedKw ? `Non-Fuel Store Purchase (${matchedKw})` : 'Micro-Spend With Zero Fuel Gain',
                    description: reason,
                    amount,
                    merchantName,
                    expectedLiters,
                    actualLiters: actualLitersAdded,
                    evidence: { matchedKeyword: matchedKw, microZeroFuel },
                    detectedAt: txTimestamp,
                });
                alertsCreated++;
            }
        }

        // 8. Fictitious / Unverified Merchant
        if (
            rules.flagUnverifiedMerchants &&
            companyId &&
            merchantName &&
            !this.matchesNonFuelKeyword(merchantName) &&
            !this.isKnownFuelMerchant(merchantName, knownStations) &&
            (!geocoded || (hasActiveFuelSensor && fuelDiff != null && fuelDiff <= 0))
        ) {
            const reason = `Unverified Merchant: "${merchantName}" is not in the approved ESN station directory${!geocoded ? ' and could not be geolocated' : ' and produced 0% fuel gain'}.`;
            await this.upsertFraudAlert({
                companyId,
                vehicle,
                card,
                transaction,
                txKey,
                category: 'COLLUSION_STATION',
                fraudType: 'FICTITIOUS_MERCHANT',
                severity: 'HIGH',
                riskScore: 74,
                title: `Unverified Merchant: ${merchantName.slice(0, 48)}`,
                description: reason,
                amount,
                merchantName,
                expectedLiters,
                evidence: { geocoded, fuelDiff },
                detectedAt: txTimestamp,
            });
            alertsCreated++;
        }

        // 9. Card Cloning / Impossible Travel & Foreign Terminal
        if (companyId) {
            const merchantCountry = String(transaction.metadata?.merchantCountry || '').toUpperCase().trim();
            if (merchantCountry && merchantCountry !== 'NG' && merchantCountry !== 'NGA') {
                const reason = `Foreign Terminal Spend (Card Cloning Risk): Card used in country "${merchantCountry}" at "${merchantName || 'Unknown'}" for ₦${amount.toLocaleString()}.`;
                isLegitimate = false;
                if (!primaryReason) primaryReason = reason;
                await this.upsertFraudAlert({
                    companyId,
                    vehicle,
                    card,
                    transaction,
                    txKey,
                    category: 'EXTERNAL_CYBER',
                    fraudType: 'CARD_CLONING',
                    severity: 'CRITICAL',
                    riskScore: 96,
                    title: `Cross-Border Card Spend (${merchantCountry})`,
                    description: reason,
                    amount,
                    merchantName,
                    evidence: { merchantCountry },
                    detectedAt: txTimestamp,
                    autoFreezeOnCritical: rules.autoFreezeOnCritical,
                });
                alertsCreated++;
            } else if (merchantLat && merchantLng) {
                const sixHoursBefore = new Date(txTimestamp.getTime() - 6 * 60 * 60 * 1000);
                const prevTx = await this.transactionRepository.findOne({
                    where: {
                        vehicleId: vehicle.id,
                        type: TransactionType.CARD_SPEND,
                        createdAt: Between(sixHoursBefore, new Date(txTimestamp.getTime() - 1000)),
                    },
                    order: { createdAt: 'DESC' },
                });
                const prevLat = prevTx?.metadata?.merchantLat || prevTx?.metadata?.merchant_latitude;
                const prevLng = prevTx?.metadata?.merchantLng || prevTx?.metadata?.merchant_longitude;
                if (prevTx && prevLat && prevLng) {
                    const hopKm = this.haversineDistance(
                        Number(prevLat),
                        Number(prevLng),
                        Number(merchantLat),
                        Number(merchantLng),
                    );
                    const hoursDiff = Math.max(0.05, (txTimestamp.getTime() - this.parseTxTimestamp(prevTx).getTime()) / 3600000);
                    const impliedKmh = hopKm / hoursDiff;
                    if (hopKm > 25 && impliedKmh > (rules.impossibleTravelMaxKmh || 120)) {
                        const reason = `Impossible Travel (Card Cloning Risk): Card swiped ${hopKm.toFixed(0)}km away in ${(hoursDiff * 60).toFixed(0)} mins (implied speed ${impliedKmh.toFixed(0)} km/h).`;
                        isLegitimate = false;
                        if (!primaryReason) primaryReason = reason;
                        await this.upsertFraudAlert({
                            companyId,
                            vehicle,
                            card,
                            transaction,
                            txKey,
                            category: 'EXTERNAL_CYBER',
                            fraudType: 'CARD_CLONING',
                            severity: 'CRITICAL',
                            riskScore: 95,
                            title: `Impossible Travel (${impliedKmh.toFixed(0)} km/h)`,
                            description: reason,
                            amount,
                            merchantName,
                            distanceKm: Number(hopKm.toFixed(1)),
                            evidence: {
                                hopKm: Number(hopKm.toFixed(1)),
                                minutesBetween: Math.round(hoursDiff * 60),
                                impliedKmh: Math.round(impliedKmh),
                                previousMerchant: prevTx.merchantName,
                            },
                            detectedAt: txTimestamp,
                            autoFreezeOnCritical: rules.autoFreezeOnCritical,
                        });
                        alertsCreated++;
                    }
                }
            }
        }

        if (!isLegitimate) {
            return { isLegitimate: false, reason: primaryReason || 'Flagged by Fraud Engine.', alertsCreated };
        }

        if (fuelDiff != null && fuelDiff > 0) {
            return {
                isLegitimate: true,
                reason: `Verified: Fuel level increased by ${fuelDiff.toFixed(1)}%${actualLitersAdded != null ? ` (~${actualLitersAdded}L)` : ''}.`,
                alertsCreated,
            };
        }

        return {
            isLegitimate: true,
            reason: 'Verification Note: No critical anomalies detected.',
            alertsCreated,
        };
    }

    /**
     * Scan manual odometer readings against Jimi GPS mileage for Odometer Manipulation.
     */
    async scanOdometerTampering(companyId: string, days = 30): Promise<number> {
        const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const [{ rules }, vehicles] = await Promise.all([
            this.getCompanyRules(companyId),
            this.vehicleRepository.find({ where: { companyId } }),
        ]);

        let created = 0;
        for (const v of vehicles) {
            const readings = await this.odometerRepository.find({
                where: { vehicleId: v.id, createdAt: MoreThanOrEqual(since) },
                order: { createdAt: 'ASC' },
                take: 30,
            }).catch(() => []);

            let prevValue: number | null = null;
            for (const r of readings) {
                const val = Number(r.reading ?? 0);
                if (!val || Number.isNaN(val)) continue;

                // Rollback detection
                if (prevValue != null && val < prevValue - 5) {
                    await this.upsertFraudAlert({
                        companyId,
                        vehicle: v,
                        txKey: `odo-rollback-${r.id}`,
                        category: 'INTERNAL_DRIVER',
                        fraudType: 'ODOMETER_MANIPULATION',
                        severity: 'HIGH',
                        riskScore: 84,
                        title: `Odometer Rollback Detected (${prevValue.toLocaleString()} → ${val.toLocaleString()} km)`,
                        description: `Manual odometer reading for ${v.plateNumber} dropped by ${(prevValue - val).toFixed(0)} km compared to previous reading.`,
                        evidence: { previousKm: prevValue, currentKm: val, deltaKm: prevValue - val },
                        detectedAt: r.createdAt || new Date(),
                    });
                    created++;
                }
                prevValue = val;
            }

            // Latest manual reading vs Jimi GPS mileage
            if (prevValue != null && v.currentMileage && v.currentMileage > 100) {
                const gpsKm = Number(v.baseOdometer || 0) + Number(v.currentMileage);
                const diffKm = Math.abs(prevValue - gpsKm);
                const diffPct = gpsKm > 0 ? (diffKm / gpsKm) * 100 : 0;
                if (diffKm > 50 && diffPct > (rules.odometerDivergencePct || 8)) {
                    await this.upsertFraudAlert({
                        companyId,
                        vehicle: v,
                        txKey: `odo-gps-${v.id}-${Math.round(prevValue)}`,
                        category: 'INTERNAL_DRIVER',
                        fraudType: 'ODOMETER_MANIPULATION',
                        severity: 'MEDIUM',
                        riskScore: 72,
                        title: `GPS vs. Odometer Mismatch (${diffPct.toFixed(1)}%)`,
                        description: `Logged odometer (${prevValue.toLocaleString()} km) diverges from Jimi GPS mileage (${Math.round(gpsKm).toLocaleString()} km) by ${Math.round(diffKm).toLocaleString()} km.`,
                        evidence: { loggedKm: prevValue, gpsKm: Math.round(gpsKm), diffKm: Math.round(diffKm), diffPct: Number(diffPct.toFixed(1)) },
                        detectedAt: new Date(),
                    });
                    created++;
                }
            }
        }
        return created;
    }

    /**
     * On-demand full company fraud scan over the last N days.
     */
    async runCompanyAuditScan(companyId: string, days = 30): Promise<{
        scannedTransactions: number;
        alertsCreated: number;
        odometerAlerts: number;
    }> {
        const safeDays = Math.max(1, Math.min(90, Number(days) || 30));
        const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

        const txs = await this.transactionRepository
            .createQueryBuilder('t')
            .innerJoinAndSelect('t.vehicle', 'v', 'v.companyId = :companyId', { companyId })
            .where('t.type = :type', { type: TransactionType.CARD_SPEND })
            .andWhere('t.createdAt >= :since', { since })
            .orderBy('t.createdAt', 'DESC')
            .take(150)
            .getMany();

        let alertsCreated = 0;
        for (const tx of txs) {
            if (!tx.vehicle) continue;
            const res = await this.verifyTransaction(tx, tx.vehicle, { silentNotifications: true });
            alertsCreated += res.alertsCreated || 0;
        }

        const odometerAlerts = await this.scanOdometerTampering(companyId, safeDays);
        return {
            scannedTransactions: txs.length,
            alertsCreated: alertsCreated + odometerAlerts,
            odometerAlerts,
        };
    }

    /**
     * Fraud Center Overview: KPIs, alerts, top risk vehicles & stations, and company rules.
     */
    async getFraudOverview(
        companyId: string,
        filters?: { category?: string; status?: string; severity?: string; fraudType?: string; search?: string },
    ) {
        const [{ rules }, alerts, vehicles, cards] = await Promise.all([
            this.getCompanyRules(companyId),
            this.fraudAlertRepository.find({
                where: { companyId },
                order: { detectedAt: 'DESC' },
                take: 250,
            }),
            this.vehicleRepository.find({ where: { companyId } }),
            this.cardRepository.find({ where: { companyId } }),
        ]);

        const cardById = new Map(cards.map((c) => [c.id, c]));

        let filtered = alerts;
        if (filters?.category && filters.category !== 'ALL') {
            filtered = filtered.filter((a) => a.category === filters.category);
        }
        if (filters?.status && filters.status !== 'ALL') {
            filtered = filtered.filter((a) => a.status === filters.status);
        }
        if (filters?.severity && filters.severity !== 'ALL') {
            filtered = filtered.filter((a) => a.severity === filters.severity);
        }
        if (filters?.fraudType && filters.fraudType !== 'ALL') {
            filtered = filtered.filter((a) => a.fraudType === filters.fraudType);
        }
        if (filters?.search?.trim()) {
            const q = filters.search.trim().toLowerCase();
            filtered = filtered.filter(
                (a) =>
                    (a.vehiclePlate || '').toLowerCase().includes(q) ||
                    (a.driverName || '').toLowerCase().includes(q) ||
                    (a.merchantName || '').toLowerCase().includes(q) ||
                    (a.title || '').toLowerCase().includes(q) ||
                    (a.description || '').toLowerCase().includes(q),
            );
        }

        const openAlerts = alerts.filter((a) => a.status === 'OPEN' || a.status === 'INVESTIGATING');
        const criticalAlerts = openAlerts.filter((a) => a.severity === 'CRITICAL');
        const confirmedFraud = alerts.filter((a) => a.status === 'CONFIRMED_FRAUD');
        const amountAtRisk = openAlerts.reduce((sum, a) => sum + Number(a.amount || 0), 0);
        const avgRiskScore = openAlerts.length > 0
            ? Math.round(openAlerts.reduce((s, a) => s + Number(a.riskScore || 0), 0) / openAlerts.length)
            : 0;

        const byCategory: Record<string, number> = {
            INTERNAL_DRIVER: 0,
            COLLUSION_STATION: 0,
            EXTERNAL_CYBER: 0,
        };
        const byType: Record<string, number> = {};
        const vehicleMap = new Map<string, { plate: string; driver: string | null; count: number; amount: number; maxRisk: number }>();
        const stationMap = new Map<string, { merchant: string; count: number; amount: number; maxRisk: number }>();

        for (const a of alerts) {
            byCategory[a.category] = (byCategory[a.category] || 0) + 1;
            byType[a.fraudType] = (byType[a.fraudType] || 0) + 1;

            if (a.vehiclePlate) {
                const cur = vehicleMap.get(a.vehiclePlate) || {
                    plate: a.vehiclePlate,
                    driver: a.driverName,
                    count: 0,
                    amount: 0,
                    maxRisk: 0,
                };
                cur.count += 1;
                cur.amount += Number(a.amount || 0);
                cur.maxRisk = Math.max(cur.maxRisk, a.riskScore);
                vehicleMap.set(a.vehiclePlate, cur);
            }

            if (a.merchantName) {
                const cur = stationMap.get(a.merchantName) || {
                    merchant: a.merchantName,
                    count: 0,
                    amount: 0,
                    maxRisk: 0,
                };
                cur.count += 1;
                cur.amount += Number(a.amount || 0);
                cur.maxRisk = Math.max(cur.maxRisk, a.riskScore);
                stationMap.set(a.merchantName, cur);
            }
        }

        return {
            kpis: {
                totalAlerts: alerts.length,
                openAlerts: openAlerts.length,
                criticalAlerts: criticalAlerts.length,
                confirmedFraud: confirmedFraud.length,
                amountAtRisk: Math.round(amountAtRisk),
                avgRiskScore,
                monitoredVehicles: vehicles.length,
                lockedCards: cards.filter((c) => String(c.status || '').toUpperCase() === 'LOCKED').length,
            },
            byCategory,
            byType,
            topRiskVehicles: Array.from(vehicleMap.values()).sort((a, b) => b.count - a.count || b.amount - a.amount).slice(0, 6),
            topRiskStations: Array.from(stationMap.values()).sort((a, b) => b.count - a.count || b.amount - a.amount).slice(0, 6),
            alerts: filtered.map((a) => ({
                ...a,
                amount: Number(a.amount || 0),
                cardStatus: a.cardId ? (cardById.get(a.cardId)?.status || null) : null,
            })),
            rules,
        };
    }

    /**
     * Ready-to-use Fuel Log Audit Checklist table for reviewing recent transactions.
     */
    async getAuditChecklistLogs(companyId: string, days = 30) {
        const safeDays = Math.max(1, Math.min(90, Number(days) || 30));
        const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

        const [txs, alerts, regionalPrice, knownStations, { securityPolicy }] = await Promise.all([
            this.transactionRepository
                .createQueryBuilder('t')
                .innerJoinAndSelect('t.vehicle', 'v', 'v.companyId = :companyId', { companyId })
                .where('t.type = :type', { type: TransactionType.CARD_SPEND })
                .andWhere('t.createdAt >= :since', { since })
                .orderBy('t.createdAt', 'DESC')
                .take(100)
                .getMany(),
            this.fraudAlertRepository.find({
                where: { companyId, detectedAt: MoreThanOrEqual(since) },
            }),
            this.getRegionalBenchmarkPrice(),
            this.getKnownStationNames(),
            this.getCompanyRules(companyId),
        ]);

        const alertsByTx = new Map<string, FraudAlert[]>();
        for (const a of alerts) {
            if (!a.transactionId) continue;
            const list = alertsByTx.get(a.transactionId) || [];
            list.push(a);
            alertsByTx.set(a.transactionId, list);
        }

        const rows = txs.map((tx) => {
            const txKey = String(tx.onafriqTransactionId || tx.reference || tx.id);
            const txAlerts = alertsByTx.get(txKey) || [];
            const amount = Math.abs(Number(tx.amount || 0));
            const expectedLiters = regionalPrice > 0 ? Number((amount / regionalPrice).toFixed(1)) : null;
            const txDate = this.parseTxTimestamp(tx);
            const merchant = tx.merchantName || tx.description || 'Unknown Station';
            const offHours = this.isInOffHoursWindow(txDate, securityPolicy);
            const merchantVerified = this.isKnownFuelMerchant(merchant, knownStations);
            const actualLiters = txAlerts.find((a) => a.actualLiters != null)?.actualLiters ?? null;
            const distanceKm =
                txAlerts.find((a) => a.distanceKm != null && Number(a.distanceKm) <= 1200)?.distanceKm ?? null;

            const hasCritical = txAlerts.some((a) => a.severity === 'CRITICAL' || a.severity === 'HIGH');
            const auditStatus = hasCritical ? 'FLAGGED' : (txAlerts.length > 0 || offHours ? 'REVIEW' : 'PASS');

            return {
                id: tx.id,
                reference: tx.reference,
                timestamp: txDate.toISOString(),
                vehicleId: tx.vehicleId,
                plateNumber: tx.vehicle?.plateNumber || 'Unknown',
                driverName: tx.vehicle?.assignedDriver || 'Unassigned',
                tankCapacity: tx.vehicle?.tankCapacity || null,
                merchantName: merchant,
                merchantVerified,
                amount,
                expectedLiters,
                actualLiters,
                distanceKm,
                offHours,
                flags: txAlerts.map((a) => ({
                    id: a.id,
                    fraudType: a.fraudType,
                    severity: a.severity,
                    title: a.title,
                    status: a.status,
                })),
                auditStatus,
            };
        });

        return {
            regionalPrice,
            days: safeDays,
            summary: {
                total: rows.length,
                flagged: rows.filter((r) => r.auditStatus === 'FLAGGED').length,
                review: rows.filter((r) => r.auditStatus === 'REVIEW').length,
                pass: rows.filter((r) => r.auditStatus === 'PASS').length,
            },
            rows,
        };
    }

    async updateAlertStatus(
        companyId: string,
        alertId: string,
        user: any,
        status: FraudAlertStatus,
        resolutionNotes?: string,
    ): Promise<FraudAlert> {
        const alert = await this.fraudAlertRepository.findOne({ where: { id: alertId, companyId } });
        if (!alert) throw new NotFoundException('Fraud alert not found');

        const allowed: FraudAlertStatus[] = ['OPEN', 'INVESTIGATING', 'CONFIRMED_FRAUD', 'FALSE_POSITIVE', 'RESOLVED'];
        if (!allowed.includes(status)) {
            throw new BadRequestException(`Invalid status: ${status}`);
        }

        alert.status = status;
        if (resolutionNotes !== undefined) alert.resolutionNotes = resolutionNotes;
        if (status === 'CONFIRMED_FRAUD' || status === 'FALSE_POSITIVE' || status === 'RESOLVED') {
            alert.resolvedBy = user?.email || user?.id || 'fleet-manager';
            alert.resolvedAt = new Date();
        }
        return this.fraudAlertRepository.save(alert);
    }

    async updateFraudRules(companyId: string, user: any, incoming: Partial<FraudRulesConfig>) {
        const company = await this.companyRepository.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        const current = company.preferences?.fraudRules || {};
        const merged: FraudRulesConfig = {
            ...DEFAULT_FRAUD_RULES,
            ...current,
            ...incoming,
        };

        company.preferences = {
            ...(company.preferences || {}),
            fraudRules: merged,
        };
        await this.companyRepository.save(company);

        await this.securityService.logAudit({
            companyId,
            userId: user?.id || null,
            userEmail: user?.email || null,
            action: 'POLICY_UPDATED' as any,
            targetType: 'FRAUD_RULES',
            targetId: companyId,
            targetLabel: 'Fraud Detection Rules',
            reason: 'Updated FleetOS Fraud Engine thresholds and automation rules',
            metadata: merged,
        });

        return { success: true, rules: merged };
    }

    async freezeCardForAlert(companyId: string, alertId: string, user: any, reason?: string) {
        const alert = await this.fraudAlertRepository.findOne({ where: { id: alertId, companyId } });
        if (!alert) throw new NotFoundException('Fraud alert not found');

        let cardId = alert.cardId;
        if (!cardId && alert.vehicleId) {
            const card = await this.cardRepository.findOne({ where: { vehicleId: alert.vehicleId, companyId } });
            cardId = card?.id || null;
        }
        if (!cardId) {
            throw new BadRequestException('No fuel card is linked to this vehicle/alert');
        }

        const result = await this.securityService.executeCardLockPlaybook(companyId, user, {
            cardId,
            action: 'LOCK',
            reason: reason || `Frozen from Fraud Center: ${alert.title}`,
        });

        if (alert.status === 'OPEN') {
            alert.status = 'INVESTIGATING';
            alert.resolutionNotes = `${alert.resolutionNotes ? alert.resolutionNotes + '\n' : ''}Card locked by ${user?.email || 'manager'}.`;
            await this.fraudAlertRepository.save(alert);
        }

        return { success: true, cardId, lockResult: result };
    }

    /**
     * Records a critical Fuel Theft Alarm in telemetry_alarms and safety_incidents,
     * and updates the fuel_transactions audit log.
     */
    async recordTheftAlarm(
        vehicle: Vehicle,
        transaction: Transaction,
        txTimestamp: Date,
        description: string,
        initialFuelLevel: number,
        currentFuelLevel: number,
        fuelChange: number,
    ): Promise<TelemetryAlarm> {
        const imei = vehicle.imei || vehicle.plateNumber || `VEHICLE_${vehicle.id.slice(0, 8)}`;
        const alertTypeId = '83';
        const formattedAmount = Number(transaction.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const alertTypeName = `Fuel Theft Alert: ₦${formattedAmount} spent with NO fuel increase`;

        let alarm = await this.alarmRepository.findOne({
            where: [
                { vehicleId: vehicle.id, alarmTime: txTimestamp, alertTypeId },
                { imei, alarmTime: txTimestamp, alertTypeId },
            ],
        });

        if (!alarm) {
            const alarmEntity = this.alarmRepository.create({
                vehicleId: vehicle.id,
                imei,
                alertTypeId,
                alertTypeName,
                alarmType: 'fuel-theft',
                alarmTime: txTimestamp,
                positioningTime: txTimestamp,
                latitude: vehicle.lastLatitude || undefined,
                longitude: vehicle.lastLongitude || undefined,
                speed: vehicle.currentSpeed || undefined,
                status: 'active',
                rawPayload: {
                    alertType: 'FUEL_THEFT',
                    alertTypeName,
                    category: 'THEFT',
                    severity: 'CRITICAL',
                    vehiclePlate: vehicle.plateNumber,
                    vehicleId: vehicle.id,
                    transactionId: transaction.onafriqTransactionId || transaction.reference,
                    amount: transaction.amount,
                    currency: transaction.currency || 'NGN',
                    initialFuelLevel,
                    currentFuelLevel,
                    fuelChange,
                    description,
                    detectedAt: new Date().toISOString(),
                },
            });
            alarm = await this.alarmRepository.save(alarmEntity);
            this.logger.log(`🚨 FUEL THEFT ALARM RECORDED in telemetry_alarms for ${vehicle.plateNumber}: ${description}`);
        }

        const existingIncident = await this.incidentRepository.findOne({
            where: {
                vehicleId: vehicle.id,
                timestamp: txTimestamp,
                type: IncidentType.FUEL_THEFT,
            },
        });

        if (!existingIncident) {
            const incident = this.incidentRepository.create({
                vehicleId: vehicle.id,
                driverId: vehicle.driverId,
                type: IncidentType.FUEL_THEFT,
                severity: IncidentSeverity.CRITICAL,
                timestamp: txTimestamp,
                description: `[THEFT ALARM] ${description}`,
            });
            await this.incidentRepository.save(incident);

            if (vehicle.companyId) {
                this.alertNotificationService
                    .dispatchAlert({
                        companyId: vehicle.companyId,
                        category: 'fraud',
                        severity: 'Critical',
                        title: 'Fuel Fraud / Theft Suspected',
                        description,
                        vehicleId: vehicle.id,
                        vehiclePlate: vehicle.plateNumber,
                        driverName: vehicle.assignedDriver || null,
                        latitude: vehicle.lastLatitude ?? null,
                        longitude: vehicle.lastLongitude ?? null,
                        timestamp: txTimestamp,
                    })
                    .catch((err) => this.logger.warn(`Fraud alert dispatch error: ${err?.message}`));
            }
        }

        const txId = transaction.onafriqTransactionId || transaction.reference;
        if (txId) {
            await this.fuelTransactionRepository.upsert({
                onafriqTransactionId: txId,
                vehicleId: vehicle.id,
                isLegitimate: false,
                verificationNotes: description,
                latitudeAtTransaction: vehicle.lastLatitude,
                longitudeAtTransaction: vehicle.lastLongitude,
                mileageAtTransaction: vehicle.currentMileage,
            }, ['onafriqTransactionId']).catch(err => {
                this.logger.warn(`Could not update fuel_transaction audit for ${txId}: ${err.message}`);
            });
        }

        if (this.aiAgentsService && vehicle.companyId) {
            this.aiAgentsService.generateFuelMonitorExplanation({
                companyId: vehicle.companyId,
                plateNumber: vehicle.plateNumber,
                amountNgn: Number(transaction.amount || 0),
                reason: description,
                vehicleId: vehicle.id,
                cardId: transaction.metadata?.cardId || vehicle.cards?.[0]?.id,
            }).catch(err => {
                this.logger.warn(`Fuel Monitor AI hook failed for ${vehicle.plateNumber}: ${err?.message}`);
            });
        }

        return alarm;
    }

    /**
     * Periodic verification cron running every 3 minutes.
     */
    @Cron('0 */3 * * * *')
    async recheckRecentTransactions(): Promise<void> {
        try {
            const now = new Date();
            const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
            const threeMinsAgo = new Date(now.getTime() - 3 * 60 * 1000);

            const recentSpends = await this.transactionRepository.find({
                where: {
                    type: TransactionType.CARD_SPEND,
                    createdAt: Between(oneDayAgo, threeMinsAgo),
                },
                relations: ['vehicle'],
                order: { createdAt: 'DESC' },
                take: 50,
            });

            if (recentSpends.length === 0) return;

            for (const tx of recentSpends) {
                if (!tx.vehicleId) continue;

                const vehicle = tx.vehicle || await this.vehicleRepository.findOne({ where: { id: tx.vehicleId } });
                if (!vehicle) continue;

                const txTimestamp = this.parseTxTimestamp(tx);
                const existingAlarm = await this.alarmRepository.findOne({
                    where: [
                        { vehicleId: vehicle.id, alarmTime: txTimestamp, alertTypeId: '83' },
                        { imei: vehicle.imei || vehicle.plateNumber, alarmTime: txTimestamp, alertTypeId: '83' },
                    ],
                });
                if (existingAlarm) continue;

                const audit = await this.fuelTransactionRepository.findOne({
                    where: { onafriqTransactionId: tx.onafriqTransactionId || tx.reference },
                });
                if (audit && audit.isLegitimate === true && audit.verificationNotes?.includes('Verified: Fuel level increased')) {
                    continue;
                }

                await this.verifyTransaction(tx, vehicle);
            }
        } catch (err: any) {
            this.logger.error(`Error during automated fuel theft transaction recheck: ${err.message}`);
        }
    }

    private haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
}
