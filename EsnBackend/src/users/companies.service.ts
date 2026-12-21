import { Inject, Injectable, forwardRef, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Company } from './entities/company.entity';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UsersService } from './users.service';
import { UserStatus } from '../common/enums/user-status.enum';

@Injectable()
export class CompaniesService implements OnModuleInit {
    private readonly logger = new Logger(CompaniesService.name);

    constructor(
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
        @Inject(forwardRef(() => UsersService))
        private readonly usersService: UsersService,
        private readonly dataSource: DataSource,
    ) { }

    async onModuleInit() {
        try {
            await this.dataSource.query(`
                ALTER TABLE companies ADD COLUMN IF NOT EXISTS regions jsonb NOT NULL DEFAULT '[]'::jsonb;
                ALTER TABLE users ADD COLUMN IF NOT EXISTS region varchar(80);
                ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS region varchar(80);
                ALTER TABLE reports ADD COLUMN IF NOT EXISTS region varchar(80);
            `);
        } catch (err: any) {
            this.logger.warn(`Multi-region schema ensure warning: ${err?.message || err}`);
        }
    }

    private applyMaintenanceSetup(
        existingPreferences: any,
        dto: Partial<CreateCompanyDto>,
        legalName: string,
    ): any {
        const prefs = existingPreferences && typeof existingPreferences === 'object' ? { ...existingPreferences } : {};
        if (!dto.maintenanceMode) return prefs;

        const mode = dto.maintenanceMode;
        const partnerName =
            mode === 'in_house'
                ? (dto.preferredMaintenancePartnerName?.trim() || `${legalName} In-House Workshop`)
                : (dto.preferredMaintenancePartnerName?.trim() || '');

        prefs.maintenanceSetup = {
            mode,
            vendorId: mode === 'esn_partner' ? (dto.preferredMaintenanceVendorId || null) : null,
            partnerName: partnerName || (mode === 'in_house' ? 'In-House Workshop' : ''),
            phone: dto.preferredMaintenancePartnerPhone?.trim() || null,
            email: dto.preferredMaintenancePartnerEmail?.trim() || null,
            address: dto.preferredMaintenancePartnerAddress?.trim() || null,
            updatedAt: new Date().toISOString(),
        };

        if (partnerName) {
            const currentVendors: any[] = Array.isArray(prefs.maintenanceVendors)
                ? prefs.maintenanceVendors.map((v: any) => ({ ...v, isPreferred: false }))
                : [];

            const idx = currentVendors.findIndex(
                (v: any) => (v?.name || '').trim().toLowerCase() === partnerName.toLowerCase(),
            );

            const vendorEntry = {
                id:
                    (mode === 'esn_partner' && dto.preferredMaintenanceVendorId) ||
                    (idx >= 0 ? currentVendors[idx].id : `vnd-${mode}-${Date.now()}`),
                name: partnerName,
                specialty: mode === 'in_house' ? 'In-House Fleet Workshop' : 'Preferred Maintenance Partner',
                city: mode === 'in_house' ? 'In-House' : 'Nigeria',
                address: dto.preferredMaintenancePartnerAddress?.trim() || undefined,
                phone: dto.preferredMaintenancePartnerPhone?.trim() || undefined,
                email: dto.preferredMaintenancePartnerEmail?.trim() || undefined,
                isPreferred: true,
                source: mode === 'esn_partner' ? 'esn' : 'custom',
                createdAt: idx >= 0 && currentVendors[idx].createdAt ? currentVendors[idx].createdAt : new Date().toISOString(),
            };

            if (idx >= 0) {
                currentVendors.splice(idx, 1);
            }
            prefs.maintenanceVendors = [vendorEntry, ...currentVendors];
        }

        return prefs;
    }

    async create(dto: CreateCompanyDto): Promise<Company> {
        const preferences = this.applyMaintenanceSetup({}, dto, dto.legalName);
        const normalizedProductTier = dto.productTier === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
        preferences.productTier = normalizedProductTier;
        preferences.fuelTrackingMode =
            normalizedProductTier === 'FLEETOS_LITE' ? 'HARDWARE_SENSOR' : 'VIRTUAL_CARD';

        const normalizedRegions = Array.isArray(dto.regions)
            ? Array.from(new Set(dto.regions.map((r) => String(r || '').trim()).filter(Boolean)))
            : [];

        // 1. Create the company
        const company = this.companyRepository.create({
            legalName: dto.legalName,
            contactEmail: dto.contactEmail,
            contactPhone: dto.contactPhone?.trim() || undefined,
            lowBalanceThreshold: dto.lowBalanceThreshold ?? 25000,
            regions: normalizedRegions,
            preferences,
        });
        const savedCompany = await this.companyRepository.save(company);

        // 2. Create the initial admin user for this company
        await this.usersService.create(
            {
                firstName: 'Company',
                lastName: 'Admin',
                email: dto.contactEmail,
                password: dto.password,
                companyId: savedCompany.id,
                role: undefined, // Defaults to CLIENT which is what we want for client company admins
                status: UserStatus.ACTIVE,
            },
            { source: 'COMPANY_SIGNUP', actorEmail: 'Company Onboarding', actorRole: 'system' },
        );

        return savedCompany;
    }

    async update(id: string, updateCompanyDto: Partial<Company> & Partial<CreateCompanyDto>): Promise<Company> {
        const {
            maintenanceMode,
            preferredMaintenanceVendorId,
            preferredMaintenancePartnerName,
            preferredMaintenancePartnerPhone,
            preferredMaintenancePartnerEmail,
            preferredMaintenancePartnerAddress,
            productTier,
            password: _ignoredPassword,
            ...dbUpdates
        } = updateCompanyDto as any;

        if (maintenanceMode || productTier) {
            const existing = await this.companyRepository.findOne({ where: { id } });
            let nextPrefs = {
                ...(existing?.preferences && typeof existing.preferences === 'object' ? existing.preferences : {}),
                ...(dbUpdates.preferences && typeof dbUpdates.preferences === 'object' ? dbUpdates.preferences : {}),
            };
            if (maintenanceMode) {
                nextPrefs = this.applyMaintenanceSetup(
                    nextPrefs,
                    {
                        maintenanceMode,
                        preferredMaintenanceVendorId,
                        preferredMaintenancePartnerName,
                        preferredMaintenancePartnerPhone,
                        preferredMaintenancePartnerEmail,
                        preferredMaintenancePartnerAddress,
                    },
                    dbUpdates.legalName || existing?.legalName || 'Company',
                );
            }
            if (productTier === 'FLEETOS' || productTier === 'FLEETOS_LITE') {
                nextPrefs.productTier = productTier;
                nextPrefs.fuelTrackingMode = productTier === 'FLEETOS_LITE' ? 'HARDWARE_SENSOR' : 'VIRTUAL_CARD';
            }
            dbUpdates.preferences = nextPrefs;
        }

        await this.companyRepository.update(id, dbUpdates);
        return this.findOne(id);
    }

    async remove(id: string): Promise<void> {
        const m = this.companyRepository.manager;

        // ── Step 1: Collect vehicle IDs that belong to this company ────────
        const vehicleRows: { id: string }[] = await m.query(
            `SELECT id FROM vehicles WHERE "companyId" = $1`,
            [id],
        );
        const vehicleIds = vehicleRows.map((v) => v.id);

        if (vehicleIds.length > 0) {
            const vList = vehicleIds.map((_, i) => `$${i + 1}`).join(', ');

            // Step 1a: Delete everything that references vehicles
            await m.query(`DELETE FROM fuel_logs          WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM fuel_transactions  WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM odometer_readings  WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM safety_incidents   WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM telemetry_alarms   WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM telemetry_logs     WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM trips              WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM work_orders        WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM transactions       WHERE "vehicleId" IN (${vList})`, vehicleIds);
            await m.query(`DELETE FROM onafriq_cards      WHERE "vehicleId" IN (${vList})`, vehicleIds);
        }

        // ── Step 2: Delete the vehicles themselves ─────────────────────────
        await m.query(`DELETE FROM vehicles WHERE "companyId" = $1`, [id]);

        // ── Step 3: Collect user IDs that belong to this company ───────────
        const userRows: { id: string }[] = await m.query(
            `SELECT id FROM users WHERE "companyId" = $1`,
            [id],
        );
        const userIds = userRows.map((u) => u.id);

        if (userIds.length > 0) {
            const uList = userIds.map((_, i) => `$${i + 1}`).join(', ');

            // Step 3a: Delete everything that references users
            await m.query(`DELETE FROM wallets           WHERE "userId" IN (${uList})`, userIds);
            await m.query(`DELETE FROM transactions      WHERE "userId" IN (${uList})`, userIds);
            await m.query(`DELETE FROM onafriq_cards     WHERE "userId" IN (${uList})`, userIds);
            await m.query(`DELETE FROM report_schedules  WHERE "userId" IN (${uList})`, userIds);
            await m.query(`DELETE FROM reports           WHERE "userId" IN (${uList})`, userIds);
        }

        // ── Step 4: Delete users ───────────────────────────────────────────
        await m.query(`DELETE FROM users WHERE "companyId" = $1`, [id]);

        // ── Step 5: Delete remaining direct company children ──────────────
        await m.query(`DELETE FROM drivers      WHERE "companyId" = $1`, [id]);
        await m.query(`DELETE FROM geofences    WHERE "companyId" = $1`, [id]);
        await m.query(`DELETE FROM invoices     WHERE "companyId" = $1`, [id]);
        await m.query(`DELETE FROM onafriq_cards WHERE "companyId" = $1`, [id]);

        // ── Step 6: Delete the company itself ──────────────────────────────
        await this.companyRepository.delete(id);
    }

    async findOne(id: string): Promise<Company | null> {
        const query = `
            SELECT 
              c.id,
              c."legalName",
              c."taxId",
              c."address",
              c."contactEmail",
              c."contactPhone",
              c."preferences",
              c."logoUrl",
              COALESCE(c."lowBalanceThreshold", 5000)::float AS "lowBalanceThreshold",
              c."createdAt",
              c."updatedAt",
              COALESCE(card_stats.card_count, 0)::int AS "cardCount",
              COALESCE(card_stats.card_balance, 0)::float AS "cardBalance",
              COALESCE(wallet_stats.wallet_balance, 0)::float AS "walletBalance",
              (COALESCE(wallet_stats.wallet_balance, 0) + COALESCE(card_stats.card_balance, 0))::float AS "balance",
              COALESCE(spend_stats.monthly_spend, 0)::float AS "monthlySpend",
              COALESCE(spend_stats.total_spend, 0)::float AS "totalSpend",
              COALESCE(vehicle_stats.vehicle_count, 0)::int AS "vehicleCount",
              COALESCE(vehicle_stats.iot_count, 0)::int AS "iotCount",
              COALESCE(user_stats.user_count, 0)::int AS "userCount"
            FROM companies c
            LEFT JOIN (
              SELECT
                v."companyId" AS company_id,
                COUNT(DISTINCT v.id) AS vehicle_count,
                COUNT(DISTINCT v.id) FILTER (WHERE v.imei IS NOT NULL AND TRIM(v.imei) != '') AS iot_count
              FROM vehicles v
              WHERE v."companyId" IS NOT NULL
              GROUP BY v."companyId"
            ) vehicle_stats ON vehicle_stats.company_id = c.id
            LEFT JOIN (
              SELECT
                u."companyId" AS company_id,
                COUNT(DISTINCT u.id) AS user_count
              FROM users u
              WHERE u."companyId" IS NOT NULL
              GROUP BY u."companyId"
            ) user_stats ON user_stats.company_id = c.id
            LEFT JOIN (
              SELECT 
                COALESCE(card."companyId", u."companyId", v."companyId") AS company_id,
                COUNT(DISTINCT card.id) AS card_count,
                SUM(
                  CASE 
                    WHEN card.metadata->>'balance' ~ '^[0-9.]+$' THEN (card.metadata->>'balance')::numeric 
                    ELSE 0 
                  END
                ) AS card_balance
              FROM onafriq_cards card
              LEFT JOIN users u ON u.id = card."userId"
              LEFT JOIN vehicles v ON v.id = card."vehicleId"
              WHERE card.status != 'cancelled' OR card.status IS NULL
              GROUP BY COALESCE(card."companyId", u."companyId", v."companyId")
            ) card_stats ON card_stats.company_id = c.id
            LEFT JOIN (
              SELECT 
                u."companyId" AS company_id,
                SUM(COALESCE(w.balance, 0)) AS wallet_balance
              FROM wallets w
              JOIN users u ON u.id = w."userId"
              WHERE u."companyId" IS NOT NULL
              GROUP BY u."companyId"
            ) wallet_stats ON wallet_stats.company_id = c.id
            LEFT JOIN (
              SELECT 
                COALESCE(u."companyId", v."companyId") AS company_id,
                SUM(
                  CASE 
                    WHEN t."createdAt" >= DATE_TRUNC('month', CURRENT_DATE) 
                         OR (t."transactionDate" IS NOT NULL AND t."transactionDate" >= DATE_TRUNC('month', CURRENT_DATE)::date)
                    THEN ABS(t.amount) 
                    ELSE 0 
                  END
                ) AS monthly_spend,
                SUM(ABS(t.amount)) AS total_spend
              FROM transactions t
              LEFT JOIN users u ON u.id = t."userId"
              LEFT JOIN vehicles v ON v.id = t."vehicleId"
              WHERE t.type = 'card_spend' AND t.status = 'completed'
              GROUP BY COALESCE(u."companyId", v."companyId")
            ) spend_stats ON spend_stats.company_id = c.id
            WHERE c.id = $1
            LIMIT 1
        `;
        const rows = await this.companyRepository.query(query, [id]);
        return rows[0] || null;
    }

    async findByLegalName(legalName: string): Promise<Company | null> {
        return this.companyRepository.findOne({ where: { legalName } });
    }

    async findAll(): Promise<Company[]> {
        const query = `
            SELECT 
              c.id,
              c."legalName",
              c."taxId",
              c."address",
              c."contactEmail",
              c."contactPhone",
              c."preferences",
              c."logoUrl",
              COALESCE(c."lowBalanceThreshold", 5000)::float AS "lowBalanceThreshold",
              c."createdAt",
              c."updatedAt",
              COALESCE(card_stats.card_count, 0)::int AS "cardCount",
              COALESCE(card_stats.card_balance, 0)::float AS "cardBalance",
              COALESCE(wallet_stats.wallet_balance, 0)::float AS "walletBalance",
              (COALESCE(wallet_stats.wallet_balance, 0) + COALESCE(card_stats.card_balance, 0))::float AS "balance",
              COALESCE(spend_stats.monthly_spend, 0)::float AS "monthlySpend",
              COALESCE(spend_stats.total_spend, 0)::float AS "totalSpend",
              COALESCE(vehicle_stats.vehicle_count, 0)::int AS "vehicleCount",
              COALESCE(vehicle_stats.iot_count, 0)::int AS "iotCount",
              COALESCE(user_stats.user_count, 0)::int AS "userCount"
            FROM companies c
            LEFT JOIN (
              SELECT
                v."companyId" AS company_id,
                COUNT(DISTINCT v.id) AS vehicle_count,
                COUNT(DISTINCT v.id) FILTER (WHERE v.imei IS NOT NULL AND TRIM(v.imei) != '') AS iot_count
              FROM vehicles v
              WHERE v."companyId" IS NOT NULL
              GROUP BY v."companyId"
            ) vehicle_stats ON vehicle_stats.company_id = c.id
            LEFT JOIN (
              SELECT
                u."companyId" AS company_id,
                COUNT(DISTINCT u.id) AS user_count
              FROM users u
              WHERE u."companyId" IS NOT NULL
              GROUP BY u."companyId"
            ) user_stats ON user_stats.company_id = c.id
            LEFT JOIN (
              SELECT 
                COALESCE(card."companyId", u."companyId", v."companyId") AS company_id,
                COUNT(DISTINCT card.id) AS card_count,
                SUM(
                  CASE 
                    WHEN card.metadata->>'balance' ~ '^[0-9.]+$' THEN (card.metadata->>'balance')::numeric 
                    ELSE 0 
                  END
                ) AS card_balance
              FROM onafriq_cards card
              LEFT JOIN users u ON u.id = card."userId"
              LEFT JOIN vehicles v ON v.id = card."vehicleId"
              WHERE card.status != 'cancelled' OR card.status IS NULL
              GROUP BY COALESCE(card."companyId", u."companyId", v."companyId")
            ) card_stats ON card_stats.company_id = c.id
            LEFT JOIN (
              SELECT 
                u."companyId" AS company_id,
                SUM(COALESCE(w.balance, 0)) AS wallet_balance
              FROM wallets w
              JOIN users u ON u.id = w."userId"
              WHERE u."companyId" IS NOT NULL
              GROUP BY u."companyId"
            ) wallet_stats ON wallet_stats.company_id = c.id
            LEFT JOIN (
              SELECT 
                COALESCE(u."companyId", v."companyId") AS company_id,
                SUM(
                  CASE 
                    WHEN t."createdAt" >= DATE_TRUNC('month', CURRENT_DATE) 
                         OR (t."transactionDate" IS NOT NULL AND t."transactionDate" >= DATE_TRUNC('month', CURRENT_DATE)::date)
                    THEN ABS(t.amount) 
                    ELSE 0 
                  END
                ) AS monthly_spend,
                SUM(ABS(t.amount)) AS total_spend
              FROM transactions t
              LEFT JOIN users u ON u.id = t."userId"
              LEFT JOIN vehicles v ON v.id = t."vehicleId"
              WHERE t.type = 'card_spend' AND t.status = 'completed'
              GROUP BY COALESCE(u."companyId", v."companyId")
            ) spend_stats ON spend_stats.company_id = c.id
            ORDER BY c."createdAt" DESC
        `;
        return this.companyRepository.query(query);
    }

    async getFullDetails(id: string): Promise<any> {
        const company = await this.findOne(id);
        if (!company) {
            return null;
        }

        const m = this.companyRepository.manager;

        const [vehicles, cards, users, recentTransactions, txCountRows] = await Promise.all([
            m.query(
                `
                SELECT
                  v.id,
                  v."plateNumber",
                  v.make,
                  v.model,
                  v.year,
                  v.imei,
                  v."trackerModel",
                  v."assignedDriver",
                  v.department,
                  v."tankCapacity",
                  v."useVirtualFuelTracking",
                  v."createdAt"
                FROM vehicles v
                WHERE v."companyId" = $1
                ORDER BY (CASE WHEN v.imei IS NOT NULL AND TRIM(v.imei) != '' THEN 0 ELSE 1 END), v."createdAt" DESC
                `,
                [id],
            ),
            m.query(
                `
                SELECT DISTINCT ON (card.id)
                  card.id,
                  card."cardReference",
                  card."maskedCardNumber",
                  card.status,
                  card.metadata,
                  card."printDetails",
                  card."activatedAt",
                  card."createdAt",
                  v."plateNumber" AS "vehiclePlate",
                  v.make AS "vehicleMake",
                  v.model AS "vehicleModel"
                FROM onafriq_cards card
                LEFT JOIN users u ON u.id = card."userId"
                LEFT JOIN vehicles v ON v.id = card."vehicleId"
                WHERE COALESCE(card."companyId", u."companyId", v."companyId") = $1
                  AND (card.status != 'cancelled' OR card.status IS NULL)
                ORDER BY card.id, card."createdAt" DESC
                `,
                [id],
            ),
            m.query(
                `
                SELECT
                  u.id,
                  u."firstName",
                  u."lastName",
                  u.email,
                  u."phoneNumber",
                  u.role,
                  u.status,
                  u."createdAt"
                FROM users u
                WHERE u."companyId" = $1
                ORDER BY u."createdAt" DESC
                `,
                [id],
            ),
            m.query(
                `
                SELECT
                  t.id,
                  t.reference,
                  t.type,
                  t.amount,
                  t.status,
                  t.description,
                  t."createdAt"
                FROM transactions t
                LEFT JOIN users u ON u.id = t."userId"
                LEFT JOIN vehicles v ON v.id = t."vehicleId"
                WHERE COALESCE(u."companyId", v."companyId") = $1
                ORDER BY t."createdAt" DESC
                LIMIT 20
                `,
                [id],
            ),
            m.query(
                `
                SELECT COUNT(DISTINCT t.id)::int AS total
                FROM transactions t
                LEFT JOIN users u ON u.id = t."userId"
                LEFT JOIN vehicles v ON v.id = t."vehicleId"
                WHERE COALESCE(u."companyId", v."companyId") = $1
                `,
                [id],
            ),
        ]);

        let integrations: any[] = [];
        try {
            integrations = await m.query(
                `
                SELECT
                  ci.id,
                  ci."providerKey",
                  ci.status,
                  ci."lastSyncedAt",
                  ci."createdAt"
                FROM company_integrations ci
                WHERE ci."companyId" = $1
                ORDER BY ci."createdAt" DESC
                `,
                [id],
            );
        } catch {
            integrations = [];
        }

        const activeCards = cards.filter((c: any) => String(c.status || '').toLowerCase() === 'active').length;
        const lockedCards = cards.filter((c: any) => ['locked', 'suspended', 'blocked'].includes(String(c.status || '').toLowerCase())).length;
        const requestedCards = cards.filter((c: any) => String(c.status || '').toLowerCase() === 'requested').length;
        const iotConnectedCount = vehicles.filter((v: any) => v.imei && String(v.imei).trim().length > 0).length;
        const connectedIntegrationsCount = integrations.filter((i: any) => String(i.status || '').toLowerCase() === 'connected').length;

        return {
            company,
            summary: {
                totalCards: cards.length,
                activeCards,
                lockedCards,
                requestedCards,
                totalVehicles: vehicles.length,
                iotConnectedCount,
                totalUsers: users.length,
                totalTransactions: txCountRows?.[0]?.total || 0,
                connectedIntegrationsCount,
            },
            vehicles,
            cards: cards.map((c: any) => {
                const holderFirst = c.printDetails?.firstName || c.metadata?.holderProfile?.firstName || '';
                const holderLast = c.printDetails?.lastName || c.metadata?.holderProfile?.lastName || '';
                const rawBal = c.metadata?.balance;
                const balNum = rawBal !== undefined && rawBal !== null && !Number.isNaN(Number(rawBal)) ? Number(rawBal) : 0;
                return {
                    id: c.id,
                    cardReference: c.cardReference,
                    maskedCardNumber: c.maskedCardNumber,
                    status: c.status,
                    balance: balNum,
                    holderName: `${holderFirst} ${holderLast}`.trim() || null,
                    vehiclePlate: c.vehiclePlate || null,
                    vehicleMake: c.vehicleMake || null,
                    vehicleModel: c.vehicleModel || null,
                    activatedAt: c.activatedAt,
                    createdAt: c.createdAt,
                };
            }),
            users,
            integrations,
            recentTransactions,
        };
    }
}
