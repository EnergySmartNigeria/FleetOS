import { Injectable, Logger, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Company } from '../users/entities/company.entity';
import { User } from '../users/entities/user.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Driver } from '../fleet/entities/driver.entity';
import { VehicleDocument, VehicleDocumentType } from '../fleet/entities/vehicle-document.entity';
import { CompaniesService } from '../users/companies.service';
import { UsersService } from '../users/users.service';
import { Role } from '../common/enums/role.enum';
import { UserStatus } from '../common/enums/user-status.enum';

export type StakeholderAccessRole =
    | 'HQ_ADMIN'
    | 'REGIONAL_MANAGER'
    | 'FINANCE'
    | 'COMPLIANCE_SAFETY'
    | 'OPERATIONS'
    | 'EXECUTIVE_VIEWER'
    | 'CARD_LOAD_INITIATOR'
    | 'CARD_LOAD_REVIEWER'
    | 'CARD_LOAD_APPROVER';

export interface OnboardingStakeholderInput {
    fullName: string;
    email: string;
    phoneNumber?: string;
    accessRole: StakeholderAccessRole;
    region?: string;
    password?: string;
}

export interface OnboardingHubInput {
    name: string;
    address?: string;
    managerName?: string;
    managerEmail?: string;
    managerPhone?: string;
    managerPassword?: string;
    maintenanceWorkshop?: string;
}

export interface OnboardingVehicleInput {
    plateNumber: string;
    make?: string;
    model?: string;
    year?: number;
    vin?: string;
    region?: string;
    department?: string;
    fuelType?: string;
    tankCapacity?: number;
    fuelBaseline?: number;
    speedLimit?: number;
    lastServiceOdometer?: number;
    lastServiceDate?: string;
    serviceInterval?: number;
    assignedDriver?: string;
    hardwareNeed?: string;
    imei?: string;
    cameraImei?: string;
    dailyLimit?: number;
    monthlyLimit?: number;
    perTxLimit?: number;
    maxSwipesPerDay?: number;
    insuranceExpiry?: string;
    roadworthinessExpiry?: string;
    licenseExpiry?: string;
    hackneyExpiry?: string;
    cmrExpiry?: string;
}

export interface OnboardingDriverInput {
    firstName: string;
    lastName?: string;
    phoneNumber?: string;
    email?: string;
    licenseNumber?: string;
    licenseExpiry?: string;
    staffId?: string;
    region?: string;
    assignedVehiclePlate?: string;
    isPoolDriver?: boolean;
}

export interface CompleteOnboardingPayload {
    // Step 1: Company, KYB & Billing
    legalName: string;
    industry?: string;
    serviceTier?: 'CARDS_ONLY' | 'CARDS_AND_IOT' | 'IOT_ONLY';
    rcNumber?: string;
    taxId?: string;
    address?: string;
    contactEmail: string;
    contactPhone?: string;
    password: string;
    financeContactName?: string;
    financeContactEmail?: string;
    financeContactPhone?: string;
    fundingModel?: 'PREPAID_WALLET' | 'CREDIT_LINE';
    billingCycle?: 'MONTHLY' | 'BIWEEKLY' | 'WEEKLY';
    lowBalanceThreshold?: number;
    cardDeliveryMode?: 'HQ_CENTRAL' | 'PER_REGION_HUB';
    maintenanceMode?: 'esn_partner' | 'in_house' | 'custom';
    preferredMaintenancePartnerName?: string;
    preferredMaintenancePartnerPhone?: string;
    preferredMaintenancePartnerEmail?: string;
    preferredMaintenancePartnerAddress?: string;

    // Step 2: Regional Hubs & Managers + Client Stakeholders (max 6)
    hubs?: OnboardingHubInput[];
    stakeholders?: OnboardingStakeholderInput[];
    inviteToken?: string;
    plan?: 'FLEETOS' | 'FLEETOS_LITE';
    energyTypes?: Array<'PMS' | 'DIESEL' | 'CNG' | 'EV'>;

    // Step 3 & 4: Fleet & Drivers
    vehicles?: OnboardingVehicleInput[];
    drivers?: OnboardingDriverInput[];

    // Step 5: Security, Curfew, Fraud & Ops
    speedLimitMode?: 'UNIFORM' | 'PER_VEHICLE';
    baseSpeedLimit?: number;
    curfewEnabled?: boolean;
    curfewStartHour?: number;
    curfewEndHour?: number;
    curfewDays?: number[];
    preferredStationBrands?: string[];
    autoFreezeOnCritical?: boolean;
    authorizedCutoffOfficers?: string;
    makerCheckerApproverEmail?: string;
    installPreferredDate?: string;
    installNotes?: string;
    logoDataUrl?: string;
    source?: 'ADMIN_WIZARD' | 'PUBLIC_WEBSITE';
}

@Injectable()
export class ClientOnboardingService implements OnModuleInit {
    private readonly logger = new Logger(ClientOnboardingService.name);

    constructor(
        @InjectRepository(Company)
        private readonly companyRepo: Repository<Company>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepo: Repository<Vehicle>,
        private readonly companiesService: CompaniesService,
        private readonly usersService: UsersService,
        private readonly dataSource: DataSource,
    ) { }

    async onModuleInit() {
        try {
            await this.dataSource.query(`ALTER TABLE "drivers" ADD COLUMN IF NOT EXISTS "licenseExpiry" varchar`);
            await this.dataSource.query(`ALTER TABLE "drivers" ADD COLUMN IF NOT EXISTS "staffId" varchar`);
            await this.dataSource.query(`ALTER TABLE "drivers" ADD COLUMN IF NOT EXISTS "region" varchar`);
            await this.dataSource.query(`ALTER TABLE "drivers" ADD COLUMN IF NOT EXISTS "isPoolDriver" boolean NOT NULL DEFAULT false`);
            await this.dataSource.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "accessRole" varchar(40)`);
            await this.dataSource.query(`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "speedLimit" double precision`);
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "onboarding_invites" (
                    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    "token" varchar(80) UNIQUE NOT NULL,
                    "clientName" varchar(200) NOT NULL,
                    "plan" varchar(32) NOT NULL DEFAULT 'FLEETOS',
                    "status" varchar(24) NOT NULL DEFAULT 'ACTIVE',
                    "expiresAt" timestamp NOT NULL,
                    "createdBy" varchar(160),
                    "usedAt" timestamp,
                    "companyId" uuid,
                    "createdAt" timestamp NOT NULL DEFAULT now()
                );
            `);
        } catch (err: any) {
            this.logger.warn(`Onboarding schema auto-migration notice: ${err?.message}`);
        }
    }

    async createInvite(dto: { clientName: string; plan?: 'FLEETOS' | 'FLEETOS_LITE'; expiresInDays?: number }, createdBy?: string) {
        const clientName = String(dto?.clientName || '').trim();
        if (!clientName) {
            throw new BadRequestException('Client name is required to generate a private onboarding link.');
        }
        const plan = dto.plan === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
        const days = Math.min(60, Math.max(1, Number(dto.expiresInDays || 14)));
        const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
        const token = `ESN-${crypto.randomBytes(9).toString('hex').toUpperCase()}`;

        const rows = await this.dataSource.query(
            `INSERT INTO "onboarding_invites" ("token", "clientName", "plan", "status", "expiresAt", "createdBy")
             VALUES ($1, $2, $3, 'ACTIVE', $4, $5)
             RETURNING *`,
            [token, clientName, plan, expiresAt.toISOString(), createdBy || null],
        );
        const invite = rows[0];
        return {
            ...invite,
            inviteUrl: `https://energysmartng.com/client-onboarding.html?invite=${token}`,
        };
    }

    async listInvites() {
        const rows = await this.dataSource.query(
            `SELECT * FROM "onboarding_invites" ORDER BY "createdAt" DESC LIMIT 100`,
        );
        return rows.map((r: any) => ({
            ...r,
            inviteUrl: `https://energysmartng.com/client-onboarding.html?invite=${r.token}`,
        }));
    }

    async revokeInvite(id: string) {
        await this.dataSource.query(
            `UPDATE "onboarding_invites" SET "status" = 'REVOKED' WHERE "id" = $1 AND "status" = 'ACTIVE'`,
            [id],
        );
        return { success: true };
    }

    async validateInvite(token: string) {
        const clean = String(token || '').trim();
        if (!clean) {
            return { valid: false, reason: 'Missing invitation token.' };
        }
        const rows = await this.dataSource.query(
            `SELECT * FROM "onboarding_invites" WHERE "token" = $1 LIMIT 1`,
            [clean],
        );
        if (!rows.length) {
            return { valid: false, reason: 'This onboarding link is invalid.' };
        }
        const inv = rows[0];
        if (inv.status === 'USED') {
            return { valid: false, reason: 'This onboarding link has already been completed.' };
        }
        if (inv.status !== 'ACTIVE') {
            return { valid: false, reason: 'This onboarding link has been revoked.' };
        }
        if (new Date(inv.expiresAt).getTime() < Date.now()) {
            return { valid: false, reason: 'This onboarding link has expired. Please contact Energy Smart Nigeria for a fresh link.' };
        }
        return {
            valid: true,
            id: inv.id,
            clientName: inv.clientName,
            plan: inv.plan,
            expiresAt: inv.expiresAt,
        };
    }

    async completeOnboarding(payload: CompleteOnboardingPayload) {
        if (!payload.legalName?.trim() || !payload.contactEmail?.trim() || !payload.password || payload.password.length < 8) {
            throw new BadRequestException('Company Name, Primary Contact Email, and Password (min 8 chars) are required.');
        }

        // Public website submissions require a valid, unused private invite token
        let validatedInvite: any = null;
        if (payload.source === 'PUBLIC_WEBSITE') {
            const check = await this.validateInvite(payload.inviteToken || '');
            if (!check.valid) {
                throw new BadRequestException(check.reason || 'A valid private onboarding invitation link is required.');
            }
            validatedInvite = check;
        }

        const stakeholders = Array.isArray(payload.stakeholders)
            ? payload.stakeholders.filter((s) => s && String(s.email || '').trim().length > 0)
            : [];
        if (stakeholders.length > 6) {
            throw new BadRequestException('A maximum of 6 client stakeholders can be onboarded per organization.');
        }

        const hubs = Array.isArray(payload.hubs)
            ? payload.hubs.filter((h) => h && String(h.name || '').trim().length > 0)
            : [];
        const regionNames = Array.from(new Set(hubs.map((h) => h.name.trim())));
        const warnings: string[] = [];

        // 1. Create Company + primary HQ Admin account via CompaniesService
        const company = await this.companiesService.create({
            legalName: payload.legalName.trim(),
            contactEmail: payload.contactEmail.trim().toLowerCase(),
            contactPhone: payload.contactPhone?.trim() || undefined,
            password: payload.password,
            lowBalanceThreshold: Number(payload.lowBalanceThreshold ?? 25000),
            maintenanceMode: payload.maintenanceMode || 'esn_partner',
            preferredMaintenancePartnerName: payload.preferredMaintenancePartnerName,
            preferredMaintenancePartnerPhone: payload.preferredMaintenancePartnerPhone,
            preferredMaintenancePartnerEmail: payload.preferredMaintenancePartnerEmail,
            preferredMaintenancePartnerAddress: payload.preferredMaintenancePartnerAddress,
            regions: regionNames,
        });

        // Update extra KYB, address, security policy, fraud rules & onboarding metadata
        const existingPrefs = company.preferences && typeof company.preferences === 'object' ? { ...company.preferences } : {};
        const nextPrefs = {
            ...existingPrefs,
            securityPolicy: {
                ...(existingPrefs.securityPolicy || {}),
                curfewEnabled: payload.curfewEnabled !== false,
                curfewStartHour: Number(payload.curfewStartHour ?? 22),
                curfewEndHour: Number(payload.curfewEndHour ?? 5),
                curfewDays: Array.isArray(payload.curfewDays) && payload.curfewDays.length > 0 ? payload.curfewDays : [0, 1, 2, 3, 4, 5, 6],
                notifyEmail: true,
                notifySms: true,
                fuelGeofenceProtection: true,
            },
            fraudRules: {
                ...(existingPrefs.fraudRules || {}),
                autoFreezeOnCritical: Boolean(payload.autoFreezeOnCritical),
                flagOffHours: payload.curfewEnabled !== false,
                flagNonFuelKeywords: true,
                flagUnverifiedMerchants: true,
                flagMaintenanceRefuel: true,
            },
            onboardingPack: {
                industry: payload.industry?.trim() || null,
                serviceTier: payload.serviceTier || (payload.plan === 'FLEETOS_LITE' ? 'IOT_ONLY' : 'CARDS_AND_IOT'),
                rcNumber: payload.rcNumber?.trim() || null,
                financeContact: {
                    name: payload.financeContactName?.trim() || null,
                    email: payload.financeContactEmail?.trim() || null,
                    phone: payload.financeContactPhone?.trim() || null,
                },
                fundingModel: payload.fundingModel || 'PREPAID_WALLET',
                billingCycle: payload.billingCycle || 'MONTHLY',
                energyTypes: (() => {
                    const allowed = new Set(['PMS', 'DIESEL', 'CNG', 'EV']);
                    const raw = Array.isArray(payload.energyTypes) ? payload.energyTypes : [];
                    const clean = Array.from(new Set(raw.map((e) => String(e || '').toUpperCase()).filter((e) => allowed.has(e))));
                    return clean.length > 0 ? clean : ['PMS'];
                })(),
                cardDeliveryMode: payload.cardDeliveryMode || 'HQ_CENTRAL',
                preferredStationBrands: Array.isArray(payload.preferredStationBrands) ? payload.preferredStationBrands : [],
                authorizedCutoffOfficers: payload.authorizedCutoffOfficers?.trim() || null,
                makerCheckerApproverEmail: payload.makerCheckerApproverEmail?.trim() || null,
                speedLimitMode: payload.speedLimitMode === 'PER_VEHICLE' ? 'PER_VEHICLE' : 'UNIFORM',
                baseSpeedLimit:
                    payload.baseSpeedLimit != null && Number(payload.baseSpeedLimit) >= 20
                        ? Number(payload.baseSpeedLimit)
                        : 100,
                installPreferredDate: payload.installPreferredDate || null,
                installNotes: payload.installNotes?.trim() || null,
                hubs: hubs.map((h) => ({
                    name: h.name.trim(),
                    address: h.address?.trim() || null,
                    managerName: h.managerName?.trim() || null,
                    managerEmail: h.managerEmail?.trim() || null,
                    managerPhone: h.managerPhone?.trim() || null,
                    maintenanceWorkshop: h.maintenanceWorkshop?.trim() || null,
                })),
                vehicleCompliance: {} as Record<string, any>,
                source: payload.source || 'ADMIN_WIZARD',
                onboardedAt: new Date().toISOString(),
            },
        };

        // Optional base64 logo upload (e.g. from public ESN website form)
        let savedLogoUrl: string | undefined;
        if (payload.logoDataUrl && typeof payload.logoDataUrl === 'string') {
            const match = payload.logoDataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
            if (match) {
                try {
                    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
                    const buf = Buffer.from(match[2], 'base64');
                    if (buf.length <= 3 * 1024 * 1024) {
                        const logosDir = path.join(process.cwd(), 'uploads', 'logos');
                        fs.mkdirSync(logosDir, { recursive: true });
                        const fileName = `company-${company.id}-${Date.now()}.${ext}`;
                        fs.writeFileSync(path.join(logosDir, fileName), buf);
                        savedLogoUrl = `/uploads/logos/${fileName}`;
                    }
                } catch (err: any) {
                    warnings.push(`Logo upload skipped: ${err?.message}`);
                }
            }
        }

        const normalizedBaseSpeedLimit =
            payload.baseSpeedLimit != null && Number(payload.baseSpeedLimit) >= 20
                ? Number(payload.baseSpeedLimit)
                : 100;
        const normalizedSpeedLimitMode =
            payload.speedLimitMode === 'PER_VEHICLE' ? 'PER_VEHICLE' : 'UNIFORM';
        const normalizedProductTier =
            payload.plan === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
        (nextPrefs as any).baseSpeedLimit = normalizedBaseSpeedLimit;
        (nextPrefs as any).speedLimitMode = normalizedSpeedLimitMode;
        (nextPrefs as any).productTier = normalizedProductTier;
        (nextPrefs as any).energyTypes = nextPrefs.onboardingPack.energyTypes;
        (nextPrefs as any).fuelTrackingMode =
            normalizedProductTier === 'FLEETOS_LITE' ? 'HARDWARE_SENSOR' : 'VIRTUAL_CARD';

        await this.companyRepo.update(company.id, {
            industry: payload.industry?.trim() || null,
            serviceTier: payload.serviceTier || (normalizedProductTier === 'FLEETOS_LITE' ? 'IOT_ONLY' : 'CARDS_AND_IOT'),
            taxId: payload.taxId?.trim() || undefined,
            address: payload.address?.trim() || undefined,
            logoUrl: savedLogoUrl || undefined,
            regions: regionNames,
            preferences: nextPrefs,
        });

        // Find the primary HQ user created by CompaniesService (used as owner for vehicles)
        const hqUser = await this.userRepo.findOne({
            where: { email: payload.contactEmail.trim().toLowerCase() },
        });
        const ownerUserId = hqUser?.id;
        if (hqUser) {
            await this.userRepo.update(hqUser.id, { accessRole: 'HQ_ADMIN' });
        }

        // 2. Create Regional Manager user accounts (scoped to each hub's region)
        let managersCreated = 0;
        const createdEmails = new Set<string>([payload.contactEmail.trim().toLowerCase()]);
        for (const hub of hubs) {
            const mgrEmail = (hub.managerEmail || '').trim().toLowerCase();
            if (!mgrEmail || createdEmails.has(mgrEmail)) continue;

            const nameParts = String(hub.managerName || `${hub.name} Manager`).trim().split(/\s+/);
            const firstName = nameParts[0] || hub.name;
            const lastName = nameParts.slice(1).join(' ') || 'Manager';
            const mgrPass = hub.managerPassword && hub.managerPassword.length >= 8 ? hub.managerPassword : payload.password;

            try {
                const mgr = await this.usersService.create(
                    {
                        firstName,
                        lastName,
                        email: mgrEmail,
                        phoneNumber: hub.managerPhone?.trim() || undefined,
                        password: mgrPass,
                        role: Role.CLIENT,
                        companyId: company.id,
                        region: hub.name.trim(),
                        status: UserStatus.ACTIVE,
                    },
                    {
                        source: 'CORPORATE_ONBOARDING',
                        actorEmail: payload.contactEmail || 'Corporate Onboarding',
                        actorRole: 'onboarding',
                        metadata: { hubName: hub.name.trim(), accessRole: 'REGIONAL_MANAGER' },
                    },
                );
                await this.userRepo.update(mgr.id, { accessRole: 'REGIONAL_MANAGER' });
                createdEmails.add(mgrEmail);
                managersCreated++;
            } catch (err: any) {
                warnings.push(`Regional manager "${mgrEmail}" skipped: ${err?.message || 'already exists'}`);
            }
        }

        // 2b. Create Client Stakeholders (up to 6 max) with Role-Based Access
        let stakeholdersCreated = 0;
        const allowedRoles = new Set([
            'HQ_ADMIN',
            'REGIONAL_MANAGER',
            'FINANCE',
            'COMPLIANCE_SAFETY',
            'OPERATIONS',
            'EXECUTIVE_VIEWER',
            'CARD_LOAD_INITIATOR',
            'CARD_LOAD_REVIEWER',
            'CARD_LOAD_APPROVER',
        ]);
        for (const s of stakeholders) {
            const email = String(s.email || '').trim().toLowerCase();
            if (!email || createdEmails.has(email)) continue;

            const nameParts = String(s.fullName || 'Client Stakeholder').trim().split(/\s+/);
            const firstName = nameParts[0] || 'Client';
            const lastName = nameParts.slice(1).join(' ') || 'User';
            const roleKey = allowedRoles.has(s.accessRole) ? s.accessRole : 'EXECUTIVE_VIEWER';
            const scopedRegion = (roleKey === 'REGIONAL_MANAGER' || roleKey === 'OPERATIONS') && s.region?.trim()
                ? s.region.trim()
                : null;
            const sPass = s.password && s.password.length >= 8 ? s.password : payload.password;

            try {
                const createdUser = await this.usersService.create(
                    {
                        firstName,
                        lastName,
                        email,
                        phoneNumber: s.phoneNumber?.trim() || undefined,
                        password: sPass,
                        role: Role.CLIENT,
                        companyId: company.id,
                        region: scopedRegion,
                        status: UserStatus.ACTIVE,
                    },
                    {
                        source: 'CORPORATE_ONBOARDING',
                        actorEmail: payload.contactEmail || 'Corporate Onboarding',
                        actorRole: 'onboarding',
                        metadata: { accessRole: roleKey, region: scopedRegion },
                    },
                );
                await this.userRepo.update(createdUser.id, { accessRole: roleKey });
                createdEmails.add(email);
                stakeholdersCreated++;
            } catch (err: any) {
                warnings.push(`Stakeholder "${email}" skipped: ${err?.message || 'already exists'}`);
            }
        }

        // 3. Create Drivers
        const driverRepo = this.dataSource.getRepository(Driver);
        const driverByPlate = new Map<string, Driver>();
        const driverByName = new Map<string, Driver>();
        let driversCreated = 0;

        for (const d of Array.isArray(payload.drivers) ? payload.drivers : []) {
            const firstName = String(d?.firstName || '').trim();
            if (!firstName) continue;
            const lastName = String(d?.lastName || '').trim() || '-';
            const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
            const slug = `${firstName}.${lastName}`.toLowerCase().replace(/[^a-z0-9]+/g, '.');
            try {
                const created = driverRepo.create({
                    firstName,
                    lastName,
                    phoneNumber: d.phoneNumber?.trim() || 'N/A',
                    email: d.email?.trim() || `${slug}.${suffix}@fleetos.local`,
                    licenseNumber: d.licenseNumber?.trim() || `LIC-${suffix.toUpperCase()}`,
                    licenseExpiry: d.licenseExpiry?.trim() || null,
                    staffId: d.staffId?.trim() || null,
                    region: d.region?.trim() || regionNames[0] || null,
                    isPoolDriver: Boolean(d.isPoolDriver),
                    companyId: company.id,
                });
                const saved = await driverRepo.save(created);
                driversCreated++;
                const fullName = `${firstName} ${lastName === '-' ? '' : lastName}`.trim().toLowerCase();
                driverByName.set(fullName, saved);
                if (d.assignedVehiclePlate?.trim()) {
                    driverByPlate.set(d.assignedVehiclePlate.trim().toUpperCase(), saved);
                }
            } catch (err: any) {
                warnings.push(`Driver "${firstName} ${lastName}" skipped: ${err?.message}`);
            }
        }

        // 4. Create Vehicles (grouped by region, with Last Odometer, Last Service Date, Tank Capacity, Fuel Type)
        let vehiclesCreated = 0;
        const vehicleComplianceMap: Record<string, any> = {};

        if (ownerUserId) {
            for (const v of Array.isArray(payload.vehicles) ? payload.vehicles : []) {
                const plate = String(v?.plateNumber || '').trim().toUpperCase();
                if (!plate) continue;

                const matchedDriver =
                    driverByPlate.get(plate) ||
                    (v.assignedDriver ? driverByName.get(v.assignedDriver.trim().toLowerCase()) : undefined);

                const baseOdo = Number(v.lastServiceOdometer || 0);
                const parsedServiceDate = v.lastServiceDate && !isNaN(new Date(v.lastServiceDate).getTime())
                    ? new Date(v.lastServiceDate)
                    : null;

                try {
                    const entity = this.vehicleRepo.create({
                        companyId: company.id,
                        userId: ownerUserId,
                        plateNumber: plate,
                        make: v.make?.trim() || undefined,
                        model: v.model?.trim() || undefined,
                        year: v.year ? Number(v.year) : undefined,
                        vin: v.vin?.trim() || undefined,
                        region: v.region?.trim() || regionNames[0] || null,
                        department: v.department?.trim() || undefined,
                        tankCapacity: v.tankCapacity ? Number(v.tankCapacity) : undefined,
                        fuelBaseline: v.fuelBaseline ? Number(v.fuelBaseline) : undefined,
                        speedLimit:
                            v.speedLimit != null && Number(v.speedLimit) >= 20
                                ? Number(v.speedLimit)
                                : null,
                        baseOdometer: baseOdo > 0 ? baseOdo : 0,
                        lastServiceOdometer: baseOdo > 0 ? baseOdo : undefined,
                        lastServiceDate: parsedServiceDate,
                        imei: v.imei?.trim() || undefined,
                        cameraImei: v.cameraImei?.trim() || undefined,
                        assignedDriver:
                            v.assignedDriver?.trim() ||
                            (matchedDriver ? `${matchedDriver.firstName} ${matchedDriver.lastName === '-' ? '' : matchedDriver.lastName}`.trim() : undefined),
                        driverId: matchedDriver?.id || undefined,
                    } as any);
                    const savedVehicle = (await this.vehicleRepo.save(entity)) as unknown as Vehicle;
                    vehiclesCreated++;

                    // Seed vehicle_documents rows for any statutory expiry dates provided at onboarding
                    const docRepo = this.dataSource.getRepository(VehicleDocument);
                    const statutorySeeds: Array<{ type: VehicleDocumentType; expiry?: string }> = [
                        { type: 'VEHICLE_LICENSE', expiry: v.licenseExpiry },
                        { type: 'INSURANCE', expiry: v.insuranceExpiry },
                        { type: 'ROADWORTHINESS', expiry: v.roadworthinessExpiry },
                        { type: 'HACKNEY_PERMIT', expiry: v.hackneyExpiry },
                        { type: 'CMR', expiry: v.cmrExpiry },
                    ];
                    for (const seed of statutorySeeds) {
                        if (seed.expiry && String(seed.expiry).trim()) {
                            await docRepo.save(
                                docRepo.create({
                                    companyId: company.id,
                                    vehicleId: savedVehicle.id,
                                    documentType: seed.type,
                                    expiryDate: String(seed.expiry).trim(),
                                    uploadedBy: payload.contactEmail.trim().toLowerCase(),
                                }),
                            ).catch(() => {});
                        }
                    }

                    vehicleComplianceMap[plate] = {
                        fuelType: v.fuelType || 'PMS',
                        serviceIntervalKm: Number(v.serviceInterval || 5000),
                        hardwareNeed: v.hardwareNeed || 'GPS_TRACKER',
                        cardLimits: {
                            dailyLimit: v.dailyLimit ? Number(v.dailyLimit) : null,
                            monthlyLimit: v.monthlyLimit ? Number(v.monthlyLimit) : null,
                            perTxLimit: v.perTxLimit ? Number(v.perTxLimit) : null,
                            maxSwipesPerDay: v.maxSwipesPerDay ? Number(v.maxSwipesPerDay) : 2,
                        },
                        documents: {
                            insuranceExpiry: v.insuranceExpiry || null,
                            roadworthinessExpiry: v.roadworthinessExpiry || null,
                            licenseExpiry: v.licenseExpiry || null,
                            hackneyExpiry: v.hackneyExpiry || null,
                            cmrExpiry: v.cmrExpiry || null,
                        },
                    };
                } catch (err: any) {
                    warnings.push(`Vehicle "${plate}" skipped: ${err?.message}`);
                }
            }
        }

        if (Object.keys(vehicleComplianceMap).length > 0) {
            nextPrefs.onboardingPack.vehicleCompliance = vehicleComplianceMap;
            const normalizedBaseSpeedLimit =
            payload.baseSpeedLimit != null && Number(payload.baseSpeedLimit) >= 20
                ? Number(payload.baseSpeedLimit)
                : 100;
        const normalizedSpeedLimitMode =
            payload.speedLimitMode === 'PER_VEHICLE' ? 'PER_VEHICLE' : 'UNIFORM';
        const normalizedProductTier =
            payload.plan === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
        (nextPrefs as any).baseSpeedLimit = normalizedBaseSpeedLimit;
        (nextPrefs as any).speedLimitMode = normalizedSpeedLimitMode;
        (nextPrefs as any).productTier = normalizedProductTier;
        (nextPrefs as any).energyTypes = nextPrefs.onboardingPack.energyTypes;
        (nextPrefs as any).fuelTrackingMode =
            normalizedProductTier === 'FLEETOS_LITE' ? 'HARDWARE_SENSOR' : 'VIRTUAL_CARD';

        await this.companyRepo.update(company.id, { preferences: nextPrefs });
        }

        if (validatedInvite?.id) {
            await this.dataSource.query(
                `UPDATE "onboarding_invites" SET "status" = 'USED', "usedAt" = now(), "companyId" = $1 WHERE "id" = $2`,
                [company.id, validatedInvite.id],
            ).catch(() => {});
        }

        this.logger.log(
            `Onboarded client "${company.legalName}": ${regionNames.length} regions, ${managersCreated} regional managers, ${stakeholdersCreated} stakeholders, ${vehiclesCreated} vehicles, ${driversCreated} drivers.`,
        );

        return {
            success: true,
            companyId: company.id,
            legalName: company.legalName,
            plan: validatedInvite?.plan || payload.plan || 'FLEETOS',
            regionsCreated: regionNames.length,
            managersCreated,
            stakeholdersCreated,
            vehiclesCreated,
            driversCreated,
            warnings,
        };
    }
}
