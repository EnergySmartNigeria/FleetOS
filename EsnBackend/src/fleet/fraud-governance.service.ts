import {
    Injectable,
    Logger,
    OnModuleInit,
    NotFoundException,
    BadRequestException,
    ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { FraudAlert } from './entities/fraud-alert.entity';
import { Vehicle } from './entities/vehicle.entity';
import { Company } from '../users/entities/company.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { DriverCameraService } from './driver-camera.service';

const FREE_EMAIL_DOMAINS = new Set([
    'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'ymail.com',
    'live.com', 'icloud.com', 'aol.com', 'protonmail.com', 'mail.com',
]);

@Injectable()
export class FraudGovernanceService implements OnModuleInit {
    private readonly logger = new Logger(FraudGovernanceService.name);

    constructor(
        @InjectRepository(FraudAlert)
        private readonly fraudAlertRepo: Repository<FraudAlert>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepo: Repository<Vehicle>,
        @InjectRepository(Company)
        private readonly companyRepo: Repository<Company>,
        @InjectRepository(Transaction)
        private readonly txRepo: Repository<Transaction>,
        private readonly dataSource: DataSource,
        private readonly driverCameraService: DriverCameraService,
    ) { }

    async onModuleInit() {
        try {
            await this.ensureSchema();
        } catch (err: any) {
            this.logger.error(`Fraud governance schema init failed: ${err?.message || err}`);
        }
    }

    private async ensureSchema() {
        await this.dataSource.query(`
            CREATE TABLE IF NOT EXISTS fraud_station_watchlists (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                "companyId" varchar,
                "merchantName" varchar(200) NOT NULL,
                status varchar(24) NOT NULL DEFAULT 'BLACKLISTED',
                reason text,
                "addedBy" varchar(160),
                "createdAt" timestamp NOT NULL DEFAULT now()
            );
            CREATE INDEX IF NOT EXISTS idx_station_watchlist_company ON fraud_station_watchlists ("companyId", "merchantName");

            CREATE TABLE IF NOT EXISTS fraud_receipt_reconciliations (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                "companyId" varchar NOT NULL,
                "transactionId" varchar(160),
                "vehiclePlate" varchar(64),
                "merchantName" varchar(200),
                "receiptNumber" varchar(120) NOT NULL,
                "receiptAmount" numeric(14,2) NOT NULL DEFAULT 0,
                "webhookAmount" numeric(14,2),
                "receiptDate" varchar(40),
                "receiptUrl" text,
                status varchar(24) NOT NULL DEFAULT 'PENDING',
                "discrepancyNotes" text,
                "submittedBy" varchar(160),
                "createdAt" timestamp NOT NULL DEFAULT now()
            );
            CREATE INDEX IF NOT EXISTS idx_receipt_recon_company ON fraud_receipt_reconciliations ("companyId", "createdAt" DESC);

            CREATE TABLE IF NOT EXISTS fraud_approval_requests (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                "companyId" varchar NOT NULL,
                "actionType" varchar(48) NOT NULL,
                "targetLabel" varchar(200) NOT NULL,
                amount numeric(14,2) DEFAULT 0,
                payload jsonb,
                reason text,
                "requestedById" varchar,
                "requestedByEmail" varchar(160) NOT NULL,
                status varchar(24) NOT NULL DEFAULT 'PENDING',
                "reviewedById" varchar,
                "reviewedByEmail" varchar(160),
                "reviewNotes" text,
                "reviewedAt" timestamp,
                "createdAt" timestamp NOT NULL DEFAULT now()
            );
            CREATE INDEX IF NOT EXISTS idx_approval_company_status ON fraud_approval_requests ("companyId", status, "createdAt" DESC);

            CREATE TABLE IF NOT EXISTS auth_user_2fa (
                "userId" varchar PRIMARY KEY,
                email varchar(180) NOT NULL,
                enabled boolean NOT NULL DEFAULT false,
                channel varchar(16) NOT NULL DEFAULT 'EMAIL',
                "otpCode" varchar(12),
                "otpExpiresAt" timestamp,
                "updatedAt" timestamp NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS auth_login_audit (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                "userId" varchar,
                "companyId" varchar,
                email varchar(180) NOT NULL,
                "ipAddress" varchar(80),
                "userAgent" text,
                status varchar(24) NOT NULL,
                reason text,
                "createdAt" timestamp NOT NULL DEFAULT now()
            );
            CREATE INDEX IF NOT EXISTS idx_login_audit_email_created ON auth_login_audit (email, "createdAt" DESC);
        `);
    }

    // ── PHASE 2A: JC181 DASHCAM EVIDENCE FOR FRAUD ALERTS ───────────────────────

    async getAlertDashcamEvidence(companyId: string, alertId: string) {
        const alert = await this.fraudAlertRepo.findOne({ where: { id: alertId, companyId } });
        if (!alert) throw new NotFoundException('Fraud alert not found');
        if (!alert.vehicleId) {
            return {
                alertId: alert.id,
                hasCamera: false,
                message: 'No vehicle is linked to this alert.',
                events: [],
            };
        }

        const vehicle = await this.vehicleRepo.findOne({ where: { id: alert.vehicleId, companyId } });
        if (!vehicle) {
            return { alertId: alert.id, hasCamera: false, message: 'Vehicle not found.', events: [] };
        }

        const cameraImei = (vehicle.cameraImei || vehicle.imei || '').trim();
        const detected = new Date(alert.detectedAt || Date.now());
        const start = new Date(detected.getTime() - 15 * 60 * 1000).toISOString();
        const end = new Date(detected.getTime() + 15 * 60 * 1000).toISOString();

        if (!cameraImei) {
            return {
                alertId: alert.id,
                vehicleId: vehicle.id,
                plateNumber: vehicle.plateNumber,
                hasCamera: false,
                windowStart: start,
                windowEnd: end,
                message: 'No Jimi tracker or JC181 camera IMEI paired with this vehicle yet.',
                events: [],
            };
        }

        try {
            const media = await this.driverCameraService.getMediaEvents(companyId, vehicle.id, start, end);
            return {
                alertId: alert.id,
                vehicleId: vehicle.id,
                plateNumber: vehicle.plateNumber,
                driverName: vehicle.assignedDriver,
                cameraImei,
                hasCamera: true,
                windowStart: start,
                windowEnd: end,
                events: (media as any)?.events || (media as any)?.data || [],
                message: 'Queried Tracksolid Pro JC181 media events for ±15 minutes around transaction.',
            };
        } catch (err: any) {
            return {
                alertId: alert.id,
                vehicleId: vehicle.id,
                plateNumber: vehicle.plateNumber,
                driverName: vehicle.assignedDriver,
                cameraImei,
                hasCamera: true,
                windowStart: start,
                windowEnd: end,
                events: [],
                message: err?.message || 'No recorded JC181 clips returned for this 30-minute window.',
            };
        }
    }

    // ── PHASE 2B: STATION WATCHLIST & SKIMMING CLUSTER DETECTOR ─────────────────

    async listStationWatchlist(companyId?: string | null) {
        if (companyId) {
            return this.dataSource.query(
                `SELECT * FROM fraud_station_watchlists WHERE "companyId" = $1 OR "companyId" IS NULL ORDER BY "createdAt" DESC`,
                [companyId],
            );
        }
        return this.dataSource.query(`SELECT * FROM fraud_station_watchlists ORDER BY "createdAt" DESC LIMIT 200`);
    }

    async upsertStationWatchlist(input: {
        companyId?: string | null;
        merchantName: string;
        status: 'BLACKLISTED' | 'WHITELISTED' | 'WATCHLIST';
        reason?: string;
        addedBy: string;
    }) {
        const name = (input.merchantName || '').trim();
        if (!name) throw new BadRequestException('merchantName is required');

        const existing = await this.dataSource.query(
            `SELECT id FROM fraud_station_watchlists WHERE LOWER("merchantName") = LOWER($1) AND ("companyId" = $2 OR ($2 IS NULL AND "companyId" IS NULL)) LIMIT 1`,
            [name, input.companyId || null],
        );

        if (existing.length > 0) {
            await this.dataSource.query(
                `UPDATE fraud_station_watchlists SET status = $1, reason = $2, "addedBy" = $3 WHERE id = $4`,
                [input.status, input.reason || null, input.addedBy, existing[0].id],
            );
            return { success: true, id: existing[0].id, updated: true };
        }

        const rows = await this.dataSource.query(
            `INSERT INTO fraud_station_watchlists ("companyId", "merchantName", status, reason, "addedBy") VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [input.companyId || null, name, input.status, input.reason || null, input.addedBy],
        );
        return { success: true, item: rows[0] };
    }

    async removeStationWatchlist(id: string, companyId?: string | null) {
        if (companyId) {
            await this.dataSource.query(
                `DELETE FROM fraud_station_watchlists WHERE id = $1 AND "companyId" = $2`,
                [id, companyId],
            );
        } else {
            await this.dataSource.query(`DELETE FROM fraud_station_watchlists WHERE id = $1`, [id]);
        }
        return { success: true };
    }

    async detectSkimmingClusters(companyId?: string | null) {
        const params: any[] = [];
        let whereClause = `"merchantName" IS NOT NULL AND "detectedAt" >= NOW() - INTERVAL '14 days'`;
        if (companyId) {
            params.push(companyId);
            whereClause += ` AND "companyId" = $1`;
        }

        const clusters = await this.dataSource.query(
            `
            SELECT
                "merchantName",
                COUNT(*)::int AS "alertCount",
                COUNT(DISTINCT "vehiclePlate")::int AS "distinctVehicles",
                COALESCE(SUM(amount), 0)::float AS "totalAmount",
                MAX("detectedAt") AS "lastSeen"
            FROM fraud_alerts
            WHERE ${whereClause}
            GROUP BY "merchantName"
            HAVING COUNT(DISTINCT "vehiclePlate") >= 2 OR COUNT(*) >= 3
            ORDER BY "distinctVehicles" DESC, "alertCount" DESC
            LIMIT 20
            `,
            params,
        );

        return clusters;
    }

    // ── PHASE 2C: RECEIPT UPLOAD & WEBHOOK RECONCILIATION ───────────────────────

    async listReceiptReconciliations(companyId: string) {
        return this.dataSource.query(
            `SELECT * FROM fraud_receipt_reconciliations WHERE "companyId" = $1 ORDER BY "createdAt" DESC LIMIT 100`,
            [companyId],
        );
    }

    async submitReceiptReconciliation(
        companyId: string,
        user: any,
        body: {
            transactionId?: string;
            vehiclePlate?: string;
            merchantName?: string;
            receiptNumber: string;
            receiptAmount: number;
            webhookAmount?: number;
            receiptDate?: string;
            receiptUrl?: string;
        },
    ) {
        const receiptNumber = (body.receiptNumber || '').trim();
        if (!receiptNumber) throw new BadRequestException('Receipt number is required');
        const receiptAmount = Number(body.receiptAmount || 0);
        if (receiptAmount <= 0) throw new BadRequestException('Receipt amount must be positive');

        // Look up webhook amount if transactionId provided
        let webhookAmount = body.webhookAmount != null ? Number(body.webhookAmount) : null;
        let vehiclePlate = body.vehiclePlate || null;
        let merchantName = body.merchantName || null;

        if (body.transactionId && webhookAmount == null) {
            const tx = await this.txRepo.findOne({
                where: [{ id: body.transactionId }, { reference: body.transactionId }],
                relations: ['vehicle'],
            }).catch(() => null);
            if (tx) {
                webhookAmount = Math.abs(Number(tx.amount || 0));
                vehiclePlate = vehiclePlate || tx.vehicle?.plateNumber || null;
                merchantName = merchantName || tx.merchantName || null;
            }
        }

        // 1. Check duplicate receipt number
        const dupes = await this.dataSource.query(
            `SELECT id FROM fraud_receipt_reconciliations WHERE "companyId" = $1 AND LOWER("receiptNumber") = LOWER($2) LIMIT 1`,
            [companyId, receiptNumber],
        );

        let status: 'MATCHED' | 'MISMATCH' | 'DUPLICATE' | 'PENDING' = 'MATCHED';
        let discrepancyNotes = 'Receipt verified against transaction amount.';

        if (dupes.length > 0) {
            status = 'DUPLICATE';
            discrepancyNotes = `Duplicate receipt number "${receiptNumber}" was already submitted previously (Receipt Forgery risk).`;
        } else if (webhookAmount != null && Math.abs(receiptAmount - webhookAmount) > 100) {
            status = 'MISMATCH';
            const diff = receiptAmount - webhookAmount;
            discrepancyNotes = `Receipt amount (₦${receiptAmount.toLocaleString()}) differs from Onafriq webhook debit (₦${webhookAmount.toLocaleString()}) by ₦${Math.abs(diff).toLocaleString()}.`;
        } else if (webhookAmount == null) {
            status = 'PENDING';
            discrepancyNotes = 'Submitted without linked Onafriq transaction — requires manual verification.';
        }

        const inserted = await this.dataSource.query(
            `INSERT INTO fraud_receipt_reconciliations
                ("companyId", "transactionId", "vehiclePlate", "merchantName", "receiptNumber", "receiptAmount", "webhookAmount", "receiptDate", "receiptUrl", status, "discrepancyNotes", "submittedBy")
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
            [
                companyId,
                body.transactionId || null,
                vehiclePlate,
                merchantName,
                receiptNumber,
                receiptAmount,
                webhookAmount,
                body.receiptDate || null,
                body.receiptUrl || null,
                status,
                discrepancyNotes,
                user?.email || 'fleet-manager',
            ],
        );

        // Auto-raise RECEIPT_FORGERY fraud alert on DUPLICATE or MISMATCH
        if (status === 'DUPLICATE' || status === 'MISMATCH') {
            const alert = this.fraudAlertRepo.create({
                companyId,
                vehiclePlate,
                transactionId: body.transactionId || `receipt-${receiptNumber}`,
                category: 'COLLUSION_STATION',
                fraudType: 'RECEIPT_FORGERY',
                severity: status === 'DUPLICATE' ? 'CRITICAL' : 'HIGH',
                riskScore: status === 'DUPLICATE' ? 92 : 82,
                status: 'OPEN',
                title: status === 'DUPLICATE' ? `Duplicate Receipt #${receiptNumber}` : `Receipt Amount Mismatch (#${receiptNumber})`,
                description: discrepancyNotes,
                amount: receiptAmount,
                merchantName,
                evidence: {
                    receiptNumber,
                    receiptAmount,
                    webhookAmount,
                    reconciliationStatus: status,
                },
                detectedAt: new Date(),
            });
            await this.fraudAlertRepo.save(alert);
        }

        return { success: true, reconciliation: inserted[0] };
    }

    // ── PHASE 3A: MAKER-CHECKER DUAL APPROVAL QUEUE ─────────────────────────────

    async listApprovals(companyId?: string | null) {
        if (companyId) {
            return this.dataSource.query(
                `SELECT * FROM fraud_approval_requests WHERE "companyId" = $1 ORDER BY "createdAt" DESC LIMIT 100`,
                [companyId],
            );
        }
        return this.dataSource.query(
            `SELECT a.*, c."legalName" AS "companyName"
             FROM fraud_approval_requests a
             LEFT JOIN companies c ON c.id::text = a."companyId"
             ORDER BY a."createdAt" DESC LIMIT 150`,
        );
    }

    async createApprovalRequest(
        companyId: string,
        user: any,
        body: {
            actionType: 'CARD_LIMIT_RAISE' | 'BULK_CARD_LOAD' | 'NEW_CARD_ORDER' | 'CARD_UNLOCK' | 'POLICY_OVERRIDE';
            targetLabel: string;
            amount?: number;
            payload?: Record<string, any>;
            reason?: string;
        },
    ) {
        if (!body.actionType || !body.targetLabel) {
            throw new BadRequestException('actionType and targetLabel are required');
        }
        const rows = await this.dataSource.query(
            `INSERT INTO fraud_approval_requests
                ("companyId", "actionType", "targetLabel", amount, payload, reason, "requestedById", "requestedByEmail", status)
             VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,'PENDING') RETURNING *`,
            [
                companyId,
                body.actionType,
                body.targetLabel,
                Number(body.amount || 0),
                JSON.stringify(body.payload || {}),
                body.reason || null,
                user?.id || null,
                user?.email || 'unknown',
            ],
        );
        return { success: true, request: rows[0] };
    }

    async reviewApprovalRequest(
        requestId: string,
        reviewer: any,
        decision: 'APPROVED' | 'REJECTED',
        reviewNotes?: string,
        companyId?: string | null,
    ) {
        const rows = await this.dataSource.query(
            `SELECT * FROM fraud_approval_requests WHERE id = $1 ${companyId ? 'AND "companyId" = $2' : ''} LIMIT 1`,
            companyId ? [requestId, companyId] : [requestId],
        );
        const req = rows[0];
        if (!req) throw new NotFoundException('Approval request not found');
        if (req.status !== 'PENDING') {
            throw new BadRequestException(`Request is already ${req.status}`);
        }

        // Enforce Maker != Checker on approval (different user must approve, unless rejected by maker)
        if (
            decision === 'APPROVED' &&
            req.requestedByEmail &&
            reviewer?.email &&
            String(req.requestedByEmail).toLowerCase() === String(reviewer.email).toLowerCase()
        ) {
            throw new ForbiddenException(
                'Maker-Checker policy: A different manager or ESN admin must approve this request.',
            );
        }

        const updated = await this.dataSource.query(
            `UPDATE fraud_approval_requests
             SET status = $1, "reviewedById" = $2, "reviewedByEmail" = $3, "reviewNotes" = $4, "reviewedAt" = NOW()
             WHERE id = $5 RETURNING *`,
            [decision, reviewer?.id || null, reviewer?.email || 'reviewer', reviewNotes || null, requestId],
        );
        return { success: true, request: updated[0] };
    }

    // ── PHASE 3B: USER 2FA STATUS & LOGIN AUDIT ─────────────────────────────────

    async get2FAStatus(userId: string, email: string) {
        const [twoFaRows, recentLogins] = await Promise.all([
            this.dataSource.query(`SELECT * FROM auth_user_2fa WHERE "userId" = $1 LIMIT 1`, [userId]).catch(() => []),
            this.dataSource.query(
                `SELECT id, email, "ipAddress", "userAgent", status, reason, "createdAt"
                 FROM auth_login_audit
                 WHERE LOWER(email) = LOWER($1)
                 ORDER BY "createdAt" DESC LIMIT 15`,
                [email],
            ).catch(() => []),
        ]);

        return {
            enabled: Boolean(twoFaRows?.[0]?.enabled),
            channel: twoFaRows?.[0]?.channel || 'EMAIL',
            updatedAt: twoFaRows?.[0]?.updatedAt || null,
            recentLogins,
        };
    }

    async toggle2FA(userId: string, email: string, enabled: boolean, channel = 'EMAIL') {
        await this.dataSource.query(
            `INSERT INTO auth_user_2fa ("userId", email, enabled, channel, "updatedAt")
             VALUES ($1, $2, $3, $4, NOW())
             ON CONFLICT ("userId")
             DO UPDATE SET enabled = EXCLUDED.enabled, channel = EXCLUDED.channel, "updatedAt" = NOW()`,
            [userId, email, Boolean(enabled), channel],
        );
        return { success: true, enabled: Boolean(enabled), channel };
    }

    // ── PHASE 2D & 3C: ADMIN CROSS-CLIENT FRAUD OVERSIGHT + KYB REVIEW ──────────

    async getAdminFraudOverview(filters?: { category?: string; severity?: string; status?: string; search?: string }) {
        const [alerts, companies, watchlists, skimmingClusters, approvals, loginAudits] = await Promise.all([
            this.fraudAlertRepo.find({ order: { detectedAt: 'DESC' }, take: 250 }),
            this.companyRepo.find({ order: { createdAt: 'DESC' } }),
            this.listStationWatchlist(null),
            this.detectSkimmingClusters(null),
            this.listApprovals(null),
            this.dataSource.query(
                `SELECT id, email, "ipAddress", status, reason, "createdAt"
                 FROM auth_login_audit ORDER BY "createdAt" DESC LIMIT 30`,
            ).catch(() => []),
        ]);

        const companyNameById = new Map(companies.map((c) => [c.id, c.legalName]));

        let filtered = alerts;
        if (filters?.category && filters.category !== 'ALL') {
            filtered = filtered.filter((a) => a.category === filters.category);
        }
        if (filters?.severity && filters.severity !== 'ALL') {
            filtered = filtered.filter((a) => a.severity === filters.severity);
        }
        if (filters?.status && filters.status !== 'ALL') {
            filtered = filtered.filter((a) => a.status === filters.status);
        }
        if (filters?.search?.trim()) {
            const q = filters.search.trim().toLowerCase();
            filtered = filtered.filter(
                (a) =>
                    (a.vehiclePlate || '').toLowerCase().includes(q) ||
                    (a.merchantName || '').toLowerCase().includes(q) ||
                    (a.title || '').toLowerCase().includes(q) ||
                    (companyNameById.get(a.companyId) || '').toLowerCase().includes(q),
            );
        }

        const openAlerts = alerts.filter((a) => a.status === 'OPEN' || a.status === 'INVESTIGATING');
        const affectedCompanies = new Set(openAlerts.map((a) => a.companyId)).size;
        const amountAtRisk = openAlerts.reduce((s, a) => s + Number(a.amount || 0), 0);

        // KYB Identity Impersonation Risk Review across all companies
        const kybReviews = this.evaluateCompaniesKyb(companies);
        const kybFlaggedCount = kybReviews.filter((k) => k.riskFlags.length > 0 && k.kybStatus !== 'VERIFIED').length;

        return {
            kpis: {
                totalOpenAlerts: openAlerts.length,
                criticalAlerts: openAlerts.filter((a) => a.severity === 'CRITICAL').length,
                amountAtRisk: Math.round(amountAtRisk),
                affectedCompanies,
                blacklistedStations: watchlists.filter((w: any) => w.status === 'BLACKLISTED').length,
                skimmingClusters: skimmingClusters.length,
                pendingApprovals: approvals.filter((a: any) => a.status === 'PENDING').length,
                kybFlaggedCompanies: kybFlaggedCount,
            },
            alerts: filtered.map((a) => ({
                ...a,
                amount: Number(a.amount || 0),
                companyName: companyNameById.get(a.companyId) || 'Unknown Company',
            })),
            watchlists,
            skimmingClusters,
            approvals,
            kybReviews,
            recentLogins: loginAudits,
        };
    }

    private evaluateCompaniesKyb(companies: Company[]) {
        const phoneCounts = new Map<string, number>();
        const rcCounts = new Map<string, number>();

        for (const c of companies) {
            const phone = String((c as any).contactPhone || (c as any).phone || '').replace(/\D/g, '');
            const rc = String((c as any).rcNumber || (c as any).registrationNumber || '').trim().toUpperCase();
            if (phone.length >= 8) phoneCounts.set(phone, (phoneCounts.get(phone) || 0) + 1);
            if (rc.length >= 3) rcCounts.set(rc, (rcCounts.get(rc) || 0) + 1);
        }

        return companies.map((c) => {
            const email = String((c as any).contactEmail || '').toLowerCase();
            const domain = email.includes('@') ? email.split('@')[1] : '';
            const phone = String((c as any).contactPhone || (c as any).phone || '').replace(/\D/g, '');
            const rc = String((c as any).rcNumber || (c as any).registrationNumber || '').trim().toUpperCase();
            const tin = String((c as any).taxId || (c as any).tin || '').trim();
            const kybMeta = (c as any).preferences?.kybReview || {};

            const riskFlags: string[] = [];
            if (!email || FREE_EMAIL_DOMAINS.has(domain)) {
                riskFlags.push(`Free/unverified email domain (${domain || 'missing'})`);
            }
            if (!rc) riskFlags.push('Missing CAC / RC registration number');
            if (!tin) riskFlags.push('Missing Tax ID (TIN)');
            if (phone.length >= 8 && (phoneCounts.get(phone) || 0) > 1) {
                riskFlags.push('Duplicate phone number shared across multiple companies');
            }
            if (rc.length >= 3 && (rcCounts.get(rc) || 0) > 1) {
                riskFlags.push('Duplicate CAC / RC number across multiple accounts');
            }

            const score = Math.max(10, 100 - riskFlags.length * 22);
            return {
                companyId: c.id,
                legalName: c.legalName,
                contactEmail: email,
                contactPhone: (c as any).contactPhone || null,
                rcNumber: rc || null,
                taxId: tin || null,
                kybScore: score,
                kybStatus: kybMeta.status || (riskFlags.length === 0 ? 'VERIFIED' : 'PENDING_REVIEW'),
                verifiedBy: kybMeta.verifiedBy || null,
                verifiedAt: kybMeta.verifiedAt || null,
                notes: kybMeta.notes || null,
                riskFlags,
                createdAt: c.createdAt,
            };
        });
    }

    async updateCompanyKybStatus(
        companyId: string,
        adminUser: any,
        status: 'VERIFIED' | 'FLAGGED' | 'SUSPENDED' | 'PENDING_REVIEW',
        notes?: string,
    ) {
        const company = await this.companyRepo.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        company.preferences = {
            ...(company.preferences || {}),
            kybReview: {
                status,
                notes: notes || null,
                verifiedBy: adminUser?.email || 'admin',
                verifiedAt: new Date().toISOString(),
            },
        };
        await this.companyRepo.save(company);
        return { success: true, companyId, status };
    }
}
