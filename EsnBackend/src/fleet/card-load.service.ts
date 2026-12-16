import {
    Injectable,
    Logger,
    BadRequestException,
    ForbiddenException,
    NotFoundException,
    OnModuleInit,
    Inject,
    forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, In, Repository } from 'typeorm';
import * as crypto from 'crypto';
import {
    CardLoadBatch,
    CardLoadBatchItem,
    CardLoadMode,
} from './entities/card-load-batch.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Vehicle } from './entities/vehicle.entity';
import { Company } from '../users/entities/company.entity';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { Role } from '../common/enums/role.enum';
import { UserStatus } from '../common/enums/user-status.enum';
import { Transaction } from '../transactions/entities/transaction.entity';
import { WalletService } from '../wallet/wallet.service';
import { EmailService } from '../email/email.service';

export type CardLoadViewerRole = 'INITIATOR' | 'REVIEWER' | 'APPROVER' | 'HQ_ADMIN';
export type CardLoadAccessRole = 'CARD_LOAD_INITIATOR' | 'CARD_LOAD_REVIEWER' | 'CARD_LOAD_APPROVER';
const CARD_LOAD_TEAM_ROLES: CardLoadAccessRole[] = [
    'CARD_LOAD_INITIATOR',
    'CARD_LOAD_REVIEWER',
    'CARD_LOAD_APPROVER',
];
const ONAFRIQ_PORTAL_URL =
    'https://cards.onafriqpartners.com/Visa/MerchantLite/UserLogin.aspx?ReturnUrl=%2fVisa%2fMerchantLite%2fLoadAuthApprove.aspx';

@Injectable()
export class CardLoadService implements OnModuleInit {
    private readonly logger = new Logger(CardLoadService.name);

    constructor(
        @InjectRepository(CardLoadBatch)
        private readonly batchRepo: Repository<CardLoadBatch>,
        @InjectRepository(OnafriqCard)
        private readonly cardRepo: Repository<OnafriqCard>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepo: Repository<Vehicle>,
        @InjectRepository(Company)
        private readonly companyRepo: Repository<Company>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(Transaction)
        private readonly txRepo: Repository<Transaction>,
        @Inject(forwardRef(() => WalletService))
        private readonly walletService: WalletService,
        private readonly usersService: UsersService,
        private readonly emailService: EmailService,
        private readonly configService: ConfigService,
        private readonly dataSource: DataSource,
    ) { }

    async onModuleInit() {
        try {
            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS "card_load_batches" (
                    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    "companyId" uuid NOT NULL,
                    "batchReference" varchar(48) UNIQUE NOT NULL,
                    "source" varchar(24) NOT NULL DEFAULT 'ONE_CARD',
                    "mode" varchar(24) NOT NULL DEFAULT 'THREE_LEVEL',
                    "status" varchar(32) NOT NULL DEFAULT 'PENDING_REVIEW',
                    "fileName" varchar(180),
                    "totalAmount" numeric(14,2) NOT NULL DEFAULT 0,
                    "totalCards" int NOT NULL DEFAULT 0,
                    "loadedCount" int NOT NULL DEFAULT 0,
                    "failedCount" int NOT NULL DEFAULT 0,
                    "items" jsonb NOT NULL DEFAULT '[]',
                    "initiatedByUserId" uuid,
                    "initiatedByEmail" varchar(180),
                    "initiatedAt" timestamp,
                    "reviewedByUserId" uuid,
                    "reviewedByEmail" varchar(180),
                    "reviewedAt" timestamp,
                    "reviewNotes" text,
                    "approvalCodeHash" varchar(128),
                    "approvalCodeHint" varchar(8),
                    "approvalCodeSentTo" varchar(180),
                    "approvalCodeExpiresAt" timestamp,
                    "approvedByUserId" uuid,
                    "approvedByEmail" varchar(180),
                    "approvedAt" timestamp,
                    "rejectedByEmail" varchar(180),
                    "rejectedAt" timestamp,
                    "rejectionReason" text,
                    "reconciliationStatus" varchar(24) NOT NULL DEFAULT 'UNRECONCILED',
                    "reconciliationNotes" text,
                    "lastReconciledAt" timestamp,
                    "createdAt" timestamp NOT NULL DEFAULT now(),
                    "updatedAt" timestamp NOT NULL DEFAULT now()
                );
                CREATE INDEX IF NOT EXISTS "IDX_card_load_batches_companyId" ON "card_load_batches" ("companyId");
            `);
        } catch (err: any) {
            this.logger.warn(`CardLoadBatch table init warning: ${err?.message}`);
        }
    }

    private hashCode(code: string): string {
        return crypto.createHash('sha256').update(code.trim()).digest('hex');
    }

    private generate8DigitCode(): string {
        return String(crypto.randomInt(10000000, 99999999));
    }

    private generateBatchReference(): string {
        const d = new Date();
        const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
        return `CLB-${ymd}-${rand}`;
    }

    private sanitizeBatch(batch: CardLoadBatch) {
        const { approvalCodeHash, ...safe } = batch as any;
        return {
            ...safe,
            totalAmount: Number(batch.totalAmount || 0),
        };
    }

    private async getCompanyMode(_companyId: string): Promise<CardLoadMode> {
        return 'THREE_LEVEL';
    }

    private resolveCardLoadRole(user: any): CardLoadViewerRole {
        const ar = String(user?.accessRole || '').toUpperCase();
        if (ar === 'CARD_LOAD_INITIATOR') return 'INITIATOR';
        if (ar === 'CARD_LOAD_REVIEWER') return 'REVIEWER';
        if (ar === 'CARD_LOAD_APPROVER') return 'APPROVER';
        return 'HQ_ADMIN';
    }

    private getClientPortalBaseUrl(): string {
        const raw = this.configService.get<string>('FRONTEND_URL') || 'https://client.energysmartng.com';
        return raw.replace(/\/+$/, '');
    }

    private getApiPublicBaseUrl(): string {
        const raw = this.configService.get<string>('API_PUBLIC_URL') || 'https://api.energysmartng.com';
        return raw.replace(/\/+$/, '');
    }

    private resolvePublicLogoUrl(logoUrl?: string | null): string | null {
        const raw = String(logoUrl || '').trim();
        if (!raw) return null;
        if (/^https?:\/\//i.test(raw)) return raw;
        return `${this.getApiPublicBaseUrl()}${raw.startsWith('/') ? '' : '/'}${raw}`;
    }

    private async getCompanyBranding(companyId: string): Promise<{ name: string; logoUrl: string | null }> {
        try {
            const company = await this.companyRepo.findOne({
                where: { id: companyId },
                select: ['id', 'legalName', 'logoUrl'],
            });
            return {
                name: company?.legalName || 'FleetOS Client',
                logoUrl: this.resolvePublicLogoUrl(company?.logoUrl),
            };
        } catch {
            return { name: 'FleetOS Client', logoUrl: null };
        }
    }

    private async getStageRecipients(
        companyId: string,
        targetRole: CardLoadAccessRole,
        extraEmails: (string | null | undefined)[] = [],
    ): Promise<string[]> {
        const set = new Set<string>();
        for (const e of extraEmails) {
            const clean = String(e || '').trim().toLowerCase();
            if (clean && clean.includes('@')) set.add(clean);
        }
        try {
            const users = await this.userRepo.find({
                where: {
                    companyId,
                    accessRole: targetRole,
                    status: UserStatus.ACTIVE,
                },
                select: ['id', 'email'],
            });
            for (const u of users) {
                const clean = String(u.email || '').trim().toLowerCase();
                if (clean && clean.includes('@')) set.add(clean);
            }
            if (set.size === 0) {
                const company = await this.companyRepo.findOne({
                    where: { id: companyId },
                    select: ['id', 'contactEmail'],
                });
                const fallback = String(company?.contactEmail || '').trim().toLowerCase();
                if (fallback && fallback.includes('@')) set.add(fallback);
            }
        } catch (err: any) {
            this.logger.warn(`Failed resolving ${targetRole} recipients: ${err?.message}`);
        }
        return Array.from(set);
    }

    private async sendStageEmailAsync(
        recipients: string[],
        subject: string,
        opts: {
            badge: string;
            badgeColor: string;
            headline: string;
            intro: string;
            batch: CardLoadBatch;
            actorLabel?: string;
            notes?: string | null;
            primaryCtaLabel: string;
            primaryCtaUrl: string;
            secondaryCtaLabel?: string;
            secondaryCtaUrl?: string;
        },
    ) {
        if (!recipients.length) return;
        const branding = await this.getCompanyBranding(opts.batch.companyId);
        const amountStr = `₦${Number(opts.batch.totalAmount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const safeCompanyName = branding.name.replace(/</g, '&lt;');
        const logoHeaderHtml = branding.logoUrl
            ? `<div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
                    <img src="${branding.logoUrl}" alt="${safeCompanyName}" style="max-height:42px;max-width:150px;object-fit:contain;background:#ffffff;padding:5px 10px;border-radius:8px;display:block;" />
                    <span style="font-size:13px;font-weight:700;color:#e2e8f0;">${safeCompanyName}</span>
               </div>`
            : `<div style="font-size:13px;font-weight:700;color:#cbd5e1;margin-bottom:10px;">${safeCompanyName}</div>`;
        const notesBlock = opts.notes
            ? `<div style="background:#f8fafc;border-left:4px solid ${opts.badgeColor};padding:12px 16px;margin:16px 0;border-radius:4px;font-size:13px;color:#334155;"><strong>Notes:</strong> ${opts.notes.replace(/</g, '&lt;')}</div>`
            : '';
        const secondaryBtn =
            opts.secondaryCtaLabel && opts.secondaryCtaUrl
                ? `<a href="${opts.secondaryCtaUrl}" style="background-color:#0f172a;color:#ffffff;padding:12px 22px;text-decoration:none;border-radius:6px;font-weight:600;display:inline-block;margin-left:10px;font-size:14px;">${opts.secondaryCtaLabel}</a>`
                : '';

        const html = `
            <div style="font-family:sans-serif;max-width:620px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
                <div style="background-color:#0f172a;padding:22px 24px;color:#ffffff;">
                    ${logoHeaderHtml}
                    <span style="display:inline-block;background:${opts.badgeColor};color:#ffffff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;text-transform:uppercase;letter-spacing:0.6px;">${opts.badge}</span>
                    <h2 style="margin:10px 0 0 0;font-size:20px;color:#ffffff;">${opts.headline}</h2>
                </div>
                <div style="padding:24px;line-height:1.6;color:#334155;font-size:14px;">
                    <p style="margin-top:0;">${opts.intro}</p>
                    <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:13px;background:#f8fafc;border-radius:6px;overflow:hidden;">
                        <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Company</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">${safeCompanyName}</td></tr>
                        <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Batch Reference</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">${opts.batch.batchReference}</td></tr>
                        <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Schedule Type</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${opts.batch.source === 'BATCH_CSV' ? `Batch CSV (${opts.batch.fileName || 'schedule.csv'})` : 'Single Card Load'}</td></tr>
                        <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Total Cards</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${opts.batch.totalCards} card(s)</td></tr>
                        <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Total Amount</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#059669;">${amountStr}</td></tr>
                        ${opts.actorLabel ? `<tr><td style="padding:10px 14px;color:#64748b;">Action By</td><td style="padding:10px 14px;font-weight:600;color:#0f172a;">${opts.actorLabel}</td></tr>` : ''}
                    </table>
                    ${notesBlock}
                    <div style="margin:26px 0 12px 0;">
                        <a href="${opts.primaryCtaUrl}" style="background-color:${opts.badgeColor};color:#ffffff;padding:12px 22px;text-decoration:none;border-radius:6px;font-weight:600;display:inline-block;font-size:14px;">${opts.primaryCtaLabel}</a>
                        ${secondaryBtn}
                    </div>
                    <p style="font-size:12px;color:#64748b;margin-top:20px;">You can inspect the full card schedule and download a copy of this correspondence directly on FleetOS.</p>
                </div>
                <div style="background:#f8fafc;padding:14px 24px;text-align:center;font-size:12px;color:#94a3b8;border-top:1px solid #e2e8f0;">
                    &copy; ${new Date().getFullYear()} ${safeCompanyName} &bull; Powered by Energy Smart Nigeria FleetOS
                </div>
            </div>
        `;

        for (const to of recipients) {
            this.emailService
                .sendMail(to, subject, html)
                .then(() => this.logger.log(`Card-load stage email sent to ${to}: ${subject}`))
                .catch((err: any) =>
                    this.logger.warn(`Card-load stage email failed for ${to}: ${err?.message}`),
                );
        }
    }

    async getApprovalTeam(companyId: string, user: any) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole !== 'HQ_ADMIN') {
            throw new ForbiddenException('Only HQ Admin can manage approval team logins.');
        }
        const members = await this.userRepo.find({
            where: {
                companyId,
                accessRole: In(CARD_LOAD_TEAM_ROLES),
                status: UserStatus.ACTIVE,
            },
            select: ['id', 'firstName', 'lastName', 'email', 'accessRole', 'status', 'createdAt'],
            order: { createdAt: 'ASC' },
        });
        return { members };
    }

    async createApprovalTeamMember(
        companyId: string,
        user: any,
        body: {
            fullName: string;
            email: string;
            password: string;
            accessRole: CardLoadAccessRole;
        },
    ) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole !== 'HQ_ADMIN') {
            throw new ForbiddenException('Only HQ Admin can create approval team logins.');
        }
        const email = String(body?.email || '').trim().toLowerCase();
        const password = String(body?.password || '').trim();
        const fullName = String(body?.fullName || '').trim();
        const accessRole = body?.accessRole;

        if (!fullName) throw new BadRequestException('Full name is required.');
        if (!email || !email.includes('@')) throw new BadRequestException('Valid email address is required.');
        if (password.length < 8) throw new BadRequestException('Password must be at least 8 characters.');
        if (!CARD_LOAD_TEAM_ROLES.includes(accessRole)) {
            throw new BadRequestException('accessRole must be CARD_LOAD_INITIATOR, CARD_LOAD_REVIEWER, or CARD_LOAD_APPROVER.');
        }

        // Enforce 2 seats per level (Primary + Backup / Alternate)
        const existingInRole = await this.userRepo.count({
            where: {
                companyId,
                accessRole,
                status: UserStatus.ACTIVE,
            },
        });
        if (existingInRole >= 2) {
            const roleLabel = accessRole.replace('CARD_LOAD_', '');
            throw new BadRequestException(
                `Maximum of 2 ${roleLabel} logins (Primary & Backup) already configured. Deactivate one before adding another.`,
            );
        }
        const slotLabel = existingInRole === 0 ? 'Primary' : 'Backup';

        const parts = fullName.split(/\s+/);
        const firstName = parts[0] || 'Team';
        const lastName = parts.slice(1).join(' ') || 'Member';

        const created = await this.usersService.create(
            {
                firstName,
                lastName,
                email,
                password,
                role: Role.CLIENT,
                status: UserStatus.ACTIVE,
                companyId,
            },
            {
                source: 'CLIENT_CARD_LOAD_TEAM',
                actorUserId: user?.id || null,
                actorEmail: user?.email || null,
                metadata: { accessRole },
            } as any,
        );

        await this.userRepo.update(created.id, { accessRole, status: UserStatus.ACTIVE });

        return {
            member: {
                id: created.id,
                firstName: created.firstName,
                lastName: created.lastName,
                email: created.email,
                accessRole,
                status: UserStatus.ACTIVE,
            },
            message: `Created ${slotLabel} ${accessRole.replace('CARD_LOAD_', '')} login for ${email}. Login credentials have been emailed.`,
        };
    }

    async removeApprovalTeamMember(companyId: string, user: any, targetUserId: string) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole !== 'HQ_ADMIN') {
            throw new ForbiddenException('Only HQ Admin can remove approval team logins.');
        }
        const target = await this.userRepo.findOne({
            where: { id: targetUserId, companyId },
        });
        if (!target || !CARD_LOAD_TEAM_ROLES.includes(target.accessRole as CardLoadAccessRole)) {
            throw new NotFoundException('Approval team member not found.');
        }
        await this.userRepo.update(target.id, { status: UserStatus.BLOCKED });
        return { message: `Deactivated login for ${target.email}.` };
    }

    async getOverview(companyId: string, user?: any) {
        const viewerRole = this.resolveCardLoadRole(user);
        const [mode, batches, teamUsers, branding] = await Promise.all([
            this.getCompanyMode(companyId),
            this.batchRepo.find({
                where: { companyId },
                order: { createdAt: 'DESC' },
                take: 40,
            }),
            this.userRepo.find({
                where: {
                    companyId,
                    accessRole: In(CARD_LOAD_TEAM_ROLES),
                    status: UserStatus.ACTIVE,
                },
                select: ['id', 'firstName', 'lastName', 'email', 'accessRole', 'status', 'createdAt'],
                order: { createdAt: 'ASC' },
            }),
            this.getCompanyBranding(companyId),
        ]);

        // Strict stage isolation: each role sees what belongs to their stage.
        // Both Primary & Backup Initiators share visibility of company batches so the backup can step in seamlessly.
        let visibleBatches: any[] = [];
        if (viewerRole === 'REVIEWER') {
            visibleBatches = batches
                .filter((b) => b.status === 'PENDING_REVIEW')
                .map((b) => this.sanitizeBatch(b));
        } else if (viewerRole === 'APPROVER') {
            visibleBatches = batches
                .filter((b) => b.status === 'PENDING_APPROVAL' || b.status === 'COMPLETED' || b.status === 'PARTIAL')
                .map((b) => this.sanitizeBatch(b));
        } else if (viewerRole === 'INITIATOR') {
            visibleBatches = batches.map((b) => {
                const safe = this.sanitizeBatch(b);
                // Initiator doesn't see internal reviewer/approver activity while in-flight
                if (b.status === 'PENDING_REVIEW' || b.status === 'PENDING_APPROVAL') {
                    return {
                        ...safe,
                        reviewedByEmail: null,
                        reviewedAt: null,
                        reviewNotes: null,
                        approvedByEmail: null,
                        approvedAt: null,
                    };
                }
                return safe;
            });
        } else {
            visibleBatches = batches.map((b) => this.sanitizeBatch(b));
        }

        const reconciledBatches = batches.filter((b) => b.lastReconciledAt);
        const lastReconciledAt =
            reconciledBatches.length > 0
                ? reconciledBatches
                      .map((b) => b.lastReconciledAt as Date)
                      .sort((a, b) => b.getTime() - a.getTime())[0]
                : null;

        return {
            mode,
            viewerRole,
            company: branding,
            batches: visibleBatches,
            lastReconciledAt,
            teamSummary: {
                initiatorCount: teamUsers.filter((u) => u.accessRole === 'CARD_LOAD_INITIATOR').length,
                reviewerCount: teamUsers.filter((u) => u.accessRole === 'CARD_LOAD_REVIEWER').length,
                approverCount: teamUsers.filter((u) => u.accessRole === 'CARD_LOAD_APPROVER').length,
            },
            team: viewerRole === 'HQ_ADMIN' ? teamUsers : undefined,
            summary: {
                pendingReview:
                    viewerRole === 'REVIEWER' || viewerRole === 'HQ_ADMIN'
                        ? batches.filter((b) => b.status === 'PENDING_REVIEW').length
                        : 0,
                pendingApproval:
                    viewerRole === 'APPROVER' || viewerRole === 'HQ_ADMIN'
                        ? batches.filter((b) => b.status === 'PENDING_APPROVAL').length
                        : 0,
                completedCount:
                    viewerRole === 'APPROVER' || viewerRole === 'INITIATOR' || viewerRole === 'HQ_ADMIN'
                        ? visibleBatches.filter((b) => b.status === 'COMPLETED' || b.status === 'PARTIAL').length
                        : 0,
                discrepancies:
                    viewerRole === 'HQ_ADMIN'
                        ? batches.filter((b) => b.reconciliationStatus === 'DISCREPANCY').length
                        : 0,
            },
        };
    }

    async updateMode(companyId: string, mode: CardLoadMode) {
        if (mode !== 'DIRECT' && mode !== 'THREE_LEVEL') {
            throw new BadRequestException('mode must be DIRECT or THREE_LEVEL');
        }
        const company = await this.companyRepo.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        const prefs = company.preferences && typeof company.preferences === 'object' ? { ...company.preferences } : {};
        prefs.cardLoadMode = mode;
        await this.companyRepo.update(companyId, { preferences: prefs } as any);
        return { mode };
    }

    private async executeBatchItems(_user: any, batch: CardLoadBatch): Promise<CardLoadBatch> {
        const updatedItems: CardLoadBatchItem[] = (batch.items || []).map((item) => ({
            ...item,
            status: 'LOADED',
            reference: item.reference || `APR-${batch.batchReference}-${item.rowNumber}`,
            error: null,
        }));

        batch.items = updatedItems;
        batch.loadedCount = updatedItems.length;
        batch.failedCount = 0;
        batch.status = 'COMPLETED';
        batch.rejectionReason = null;
        return this.batchRepo.save(batch);
    }

    async submitOneCard(
        companyId: string,
        user: any,
        body: { cardId: string; amount: number; notes?: string },
    ) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole === 'REVIEWER' || viewerRole === 'APPROVER') {
            throw new ForbiddenException('Only the designated Initiator can submit card load schedules.');
        }

        const amount = Number(body?.amount);
        if (!body?.cardId) throw new BadRequestException('cardId is required');
        if (!Number.isFinite(amount) || amount < 100 || amount > 5000000) {
            throw new BadRequestException('Amount must be between ₦100 and ₦5,000,000');
        }

        const card = await this.cardRepo.findOne({
            where: { id: body.cardId, companyId },
            relations: ['vehicle'],
        });
        if (!card) throw new NotFoundException('Fuel card not found');
        if (!card.vehicleId) {
            throw new BadRequestException('This card must be assigned to a vehicle before loading funds.');
        }

        const vehicle = card.vehicle || (await this.vehicleRepo.findOne({ where: { id: card.vehicleId } }));
        const lastFour = (card.maskedCardNumber || card.cardReference || '').slice(-4);
        const mode = await this.getCompanyMode(companyId);

        const item: CardLoadBatchItem = {
            rowNumber: 1,
            vehicleId: card.vehicleId,
            plateNumber: vehicle?.plateNumber || 'Assigned Vehicle',
            cardId: card.id,
            cardReference: card.cardReference || card.onafriqAccountId || card.id.slice(0, 8),
            lastFour,
            amount,
            status: 'PENDING',
        };

        let batch = this.batchRepo.create({
            companyId,
            batchReference: this.generateBatchReference(),
            source: 'ONE_CARD',
            mode,
            status: mode === 'DIRECT' ? 'PENDING_APPROVAL' : 'PENDING_REVIEW',
            totalAmount: amount,
            totalCards: 1,
            loadedCount: 0,
            failedCount: 0,
            items: [item],
            initiatedByUserId: user?.id || null,
            initiatedByEmail: user?.email || null,
            initiatedAt: new Date(),
            reviewNotes: body.notes?.trim() || null,
        });

        batch = await this.batchRepo.save(batch);

        if (mode === 'DIRECT') {
            batch.approvedByUserId = user?.id || null;
            batch.approvedByEmail = user?.email || null;
            batch.approvedAt = new Date();
            batch = await this.executeBatchItems(user, batch);
        } else {
            const recipients = await this.getStageRecipients(companyId, 'CARD_LOAD_REVIEWER');
            const baseUrl = this.getClientPortalBaseUrl();
            this.sendStageEmailAsync(
                recipients,
                `[Action Required — Level 2 Review] Card Load ${batch.batchReference} (₦${amount.toLocaleString()})`,
                {
                    badge: 'Level 2 Review Required',
                    badgeColor: '#d97706',
                    headline: `New Card Load Awaiting Your Review`,
                    intro: `A single-card load request for <strong>${item.plateNumber}</strong> has been initiated and requires your Level 2 review before moving to Final Approval.`,
                    batch,
                    actorLabel: user?.email || 'Initiator',
                    notes: batch.reviewNotes,
                    primaryCtaLabel: 'Review Schedule On-Site →',
                    primaryCtaUrl: `${baseUrl}/cards?batch=${batch.id}`,
                },
            );
        }

        return {
            batch: this.sanitizeBatch(batch),
            message:
                mode === 'DIRECT'
                    ? batch.loadedCount > 0
                        ? `Direct load completed: ₦${amount.toLocaleString()} loaded onto ${item.plateNumber}.`
                        : `Direct load failed: ${batch.items[0]?.error || 'Check wallet balance'}`
                    : `Submitted ${batch.batchReference} (₦${amount.toLocaleString()}) for Level 2 review.`,
        };
    }

    private parseCsvLines(csvText: string): string[][] {
        const rows: string[][] = [];
        const lines = String(csvText || '')
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.length > 0);

        for (const line of lines) {
            const cols: string[] = [];
            let cur = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"') {
                    inQuotes = !inQuotes;
                } else if (ch === ',' && !inQuotes) {
                    cols.push(cur.trim());
                    cur = '';
                } else {
                    cur += ch;
                }
            }
            cols.push(cur.trim());
            rows.push(cols);
        }
        return rows;
    }

    private async parseAndValidateCsv(companyId: string, csvText: string): Promise<{ items: CardLoadBatchItem[]; totalAmount: number }> {
        const rows = this.parseCsvLines(csvText || '');
        if (rows.length < 2) {
            throw new BadRequestException(
                'CSV must include a header row (Vehicle, CID, Last Four Digit, Amount) and at least 1 data row.',
            );
        }

        const header = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
        let idxVehicle = header.findIndex((h) => h.includes('vehicle') || h.includes('plate') || h === 'c');
        const idxCid = header.findIndex((h) => h === 'cid' || h.includes('cardid') || h.includes('ref'));
        const idxLast4 = header.findIndex((h) => h.includes('lastfour') || h.includes('last4') || h.includes('dight') || h.includes('digit'));
        const idxAmount = header.findIndex((h) => h.includes('amount') || h.includes('ngn'));
        if (idxVehicle === -1 && header.length >= 4 && idxCid !== 0 && idxLast4 !== 0 && idxAmount !== 0) {
            idxVehicle = 0;
        }

        if (idxAmount === -1 || (idxVehicle === -1 && idxCid === -1 && idxLast4 === -1)) {
            throw new BadRequestException(
                'Invalid CSV headers. Expected columns: Vehicle, CID, Last Four Digit, Amount',
            );
        }

        const [cards, vehicles] = await Promise.all([
            this.cardRepo.find({ where: { companyId } }),
            this.vehicleRepo.find({ where: { companyId } }),
        ]);

        const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
        const errors: string[] = [];
        const items: CardLoadBatchItem[] = [];
        let totalAmount = 0;

        const cleanExcelCell = (val: string): string =>
            val
                .trim()
                .replace(/^=\s*"(.*)"$/, '$1')
                .replace(/^'+/, '')
                .replace(/\.0+$/, '')
                .trim();
        const stripLeadingZeros = (val: string): string => val.replace(/^0+/, '');

        for (let r = 1; r < rows.length; r++) {
            const cols = rows[r];
            const rowNum = r + 1;
            const rawPlate = idxVehicle >= 0 ? cleanExcelCell(cols[idxVehicle] || '') : '';
            const rawCid = idxCid >= 0 ? cleanExcelCell(cols[idxCid] || '') : '';
            const rawLast4 = idxLast4 >= 0 ? cleanExcelCell(cols[idxLast4] || '').replace(/\D/g, '') : '';
            const rawAmt = (cols[idxAmount] || '').replace(/[₦,\s]|NGN/gi, '');
            const amount = Number(rawAmt);

            // Skip trailing summary / total footer rows (e.g. ",,,480,000.00" or "Total,,,480,000.00")
            const plateLower = rawPlate.toLowerCase();
            if ((!rawPlate && !rawCid && !rawLast4) || plateLower === 'total' || plateLower === 'grand total') {
                continue;
            }

            if (!Number.isFinite(amount) || amount < 100 || amount > 5000000) {
                errors.push(`Row ${rowNum}: Invalid amount "${cols[idxAmount] || ''}" (must be ₦100 – ₦5,000,000)`);
                continue;
            }

            // Strip location suffix like "BDG 166 CW - Lagos" -> "BDG166CW"
            const basePlate = rawPlate.split(/\s*-\s*/)[0] || rawPlate;
            const normPlate = basePlate.toUpperCase().replace(/\s+/g, '');
            const normCid = stripLeadingZeros(rawCid.replace(/\s+/g, ''));
            const paddedLast4 = rawLast4 ? rawLast4.padStart(4, '0').slice(-4) : '';
            const matchedCard = cards.find((c) => {
                const veh = c.vehicleId ? vehicleById.get(c.vehicleId) : null;
                const cPlate = (veh?.plateNumber || '').toUpperCase().replace(/\s+/g, '');
                const cRef = String(c.cardReference || c.onafriqAccountId || '').trim();
                const cRefNorm = stripLeadingZeros(cRef.replace(/\s+/g, ''));
                const cLast4 = String(c.maskedCardNumber || c.cardReference || '').replace(/\D/g, '').slice(-4);

                const plateMatch = !normPlate || cPlate === normPlate;
                const cidMatch = !rawCid || cRef === rawCid || c.id === rawCid || (Boolean(normCid) && cRefNorm === normCid);
                const last4Match = !paddedLast4 || cLast4 === paddedLast4 || cLast4.padStart(4, '0') === paddedLast4;

                return plateMatch && cidMatch && last4Match && (Boolean(normPlate) || Boolean(rawCid) || Boolean(paddedLast4));
            });

            if (!matchedCard) {
                errors.push(`Row ${rowNum}: No assigned card matched (Vehicle="${rawPlate}", CID="${rawCid}", Last4="${rawLast4}")`);
                continue;
            }
            if (!matchedCard.vehicleId) {
                errors.push(`Row ${rowNum}: Matched card ${matchedCard.cardReference || matchedCard.id} is not assigned to a vehicle`);
                continue;
            }

            const veh = vehicleById.get(matchedCard.vehicleId);
            totalAmount += amount;
            items.push({
                rowNumber: rowNum,
                vehicleId: matchedCard.vehicleId,
                plateNumber: veh?.plateNumber || rawPlate || 'Assigned Vehicle',
                cardId: matchedCard.id,
                cardReference: matchedCard.cardReference || matchedCard.onafriqAccountId || matchedCard.id.slice(0, 8),
                lastFour: (matchedCard.maskedCardNumber || matchedCard.cardReference || '').slice(-4),
                amount,
                status: 'PENDING',
            });
        }

        if (errors.length > 0) {
            throw new BadRequestException(
                `Sheet rejected (${errors.length} invalid row${errors.length === 1 ? '' : 's'}): ${errors.slice(0, 5).join(' | ')}`,
            );
        }

        return { items, totalAmount };
    }

    async submitBatchCsv(
        companyId: string,
        user: any,
        body: { csvText: string; fileName?: string },
    ) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole === 'REVIEWER' || viewerRole === 'APPROVER') {
            throw new ForbiddenException('Only the designated Initiator can submit card load schedules.');
        }

        const { items, totalAmount } = await this.parseAndValidateCsv(companyId, body?.csvText || '');

        const mode = await this.getCompanyMode(companyId);
        let batch = this.batchRepo.create({
            companyId,
            batchReference: this.generateBatchReference(),
            source: 'BATCH_CSV',
            mode,
            status: 'PENDING_REVIEW',
            fileName: body.fileName?.trim() || 'card-load-schedule.csv',
            totalAmount,
            totalCards: items.length,
            loadedCount: 0,
            failedCount: 0,
            items,
            initiatedByUserId: user?.id || null,
            initiatedByEmail: user?.email || null,
            initiatedAt: new Date(),
        });

        batch = await this.batchRepo.save(batch);

        const recipients = await this.getStageRecipients(companyId, 'CARD_LOAD_REVIEWER');
        const baseUrl = this.getClientPortalBaseUrl();
        this.sendStageEmailAsync(
            recipients,
            `[Action Required — Level 2 Review] Batch ${batch.batchReference} (${items.length} cards, ₦${totalAmount.toLocaleString()})`,
            {
                badge: 'Level 2 Review Required',
                badgeColor: '#d97706',
                headline: `Card Load Schedule Ready for Level 2 Review`,
                intro: `A card load schedule (<strong>${batch.fileName}</strong>) has been submitted by the Initiator and awaits your Level 2 review.`,
                batch,
                actorLabel: user?.email || 'Initiator',
                primaryCtaLabel: 'View & Review Schedule →',
                primaryCtaUrl: `${baseUrl}/cards?batch=${batch.id}`,
            },
        );

        return {
            batch: this.sanitizeBatch(batch),
            message: `Batch ${batch.batchReference} (${items.length} cards, ₦${totalAmount.toLocaleString()}) submitted for Level 2 review. Reviewer notified via email.`,
        };
    }

    async reviseBatchCsv(
        companyId: string,
        user: any,
        batchId: string,
        body: { csvText: string; fileName?: string; notes?: string },
    ) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole === 'INITIATOR') {
            throw new ForbiddenException('Initiators cannot revise a batch already in review.');
        }

        const batch = await this.batchRepo.findOne({ where: { id: batchId, companyId } });
        if (!batch) throw new NotFoundException('Card load batch not found');
        if (batch.status !== 'PENDING_REVIEW' && batch.status !== 'PENDING_APPROVAL') {
            throw new BadRequestException('Only batches awaiting review or approval can be revised.');
        }
        if (viewerRole === 'REVIEWER' && batch.status !== 'PENDING_REVIEW') {
            throw new ForbiddenException('Reviewer can only revise batches awaiting Level 2 review.');
        }
        if (viewerRole === 'APPROVER' && batch.status !== 'PENDING_APPROVAL') {
            throw new ForbiddenException('Approver can only revise batches awaiting Level 3 approval.');
        }

        const { items, totalAmount } = await this.parseAndValidateCsv(companyId, body?.csvText || '');
        batch.items = items;
        batch.totalAmount = totalAmount;
        batch.totalCards = items.length;
        if (body.fileName?.trim()) batch.fileName = body.fileName.trim();
        const noteLine = `[Revised CSV uploaded by ${user?.email || 'User'}]${body.notes?.trim() ? ` ${body.notes.trim()}` : ''}`;
        batch.reviewNotes = batch.reviewNotes ? `${batch.reviewNotes}\n${noteLine}` : noteLine;

        await this.batchRepo.save(batch);
        return {
            batch: this.sanitizeBatch(batch),
            message: `Updated ${batch.batchReference} with revised CSV (${items.length} cards, ₦${totalAmount.toLocaleString()}).`,
        };
    }

    async reviewBatch(
        companyId: string,
        user: any,
        batchId: string,
        body: { decision: 'APPROVE' | 'REJECT'; notes?: string },
    ) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole === 'INITIATOR' || viewerRole === 'APPROVER') {
            throw new ForbiddenException('Only the designated Level 2 Reviewer can review card load schedules.');
        }

        const batch = await this.batchRepo.findOne({ where: { id: batchId, companyId } });
        if (!batch) throw new NotFoundException('Card load batch not found');
        if (batch.status !== 'PENDING_REVIEW') {
            throw new BadRequestException(`Batch is currently ${batch.status}, not awaiting review.`);
        }

        const baseUrl = this.getClientPortalBaseUrl();

        if (body?.decision === 'REJECT') {
            batch.status = 'REJECTED';
            batch.rejectedByEmail = user?.email || null;
            batch.rejectedAt = new Date();
            batch.rejectionReason = body.notes?.trim() || 'Rejected at Level 2 review';
            await this.batchRepo.save(batch);

            const initiatorEmails = await this.getStageRecipients(companyId, 'CARD_LOAD_INITIATOR', [
                batch.initiatedByEmail,
            ]);
            this.sendStageEmailAsync(
                initiatorEmails,
                `[Rejected at Level 2 Review] Card Load Schedule ${batch.batchReference}`,
                {
                    badge: 'Schedule Rejected',
                    badgeColor: '#dc2626',
                    headline: `Your Card Load Schedule Was Rejected`,
                    intro: `Batch <strong>${batch.batchReference}</strong> was rejected during Level 2 Review. Please review the reason below and submit a corrected schedule.`,
                    batch,
                    actorLabel: user?.email || 'Level 2 Reviewer',
                    notes: batch.rejectionReason,
                    primaryCtaLabel: 'Open Cards Portal →',
                    primaryCtaUrl: `${baseUrl}/cards?batch=${batch.id}`,
                },
            );

            return {
                batch: this.sanitizeBatch(batch),
                message: `Batch ${batch.batchReference} rejected at Level 2 review. Initiator notified.`,
            };
        }

        batch.status = 'PENDING_APPROVAL';
        batch.reviewedByUserId = user?.id || null;
        batch.reviewedByEmail = user?.email || null;
        batch.reviewedAt = new Date();
        if (body?.notes?.trim()) {
            const line = `[Reviewer ${user?.email || ''}]: ${body.notes.trim()}`;
            batch.reviewNotes = batch.reviewNotes ? `${batch.reviewNotes}\n${line}` : line;
        }
        await this.batchRepo.save(batch);

        const approverEmails = await this.getStageRecipients(companyId, 'CARD_LOAD_APPROVER');
        this.sendStageEmailAsync(
            approverEmails,
            `[Action Required — Level 3 Final Approval] Batch ${batch.batchReference} (₦${Number(batch.totalAmount || 0).toLocaleString()})`,
            {
                badge: 'Level 3 Final Approval Required',
                badgeColor: '#2563eb',
                headline: `Reviewed Schedule Awaiting Your Final Approval`,
                intro: `The Level 2 Reviewer has verified and approved batch <strong>${batch.batchReference}</strong>. Please inspect the schedule on-site and provide Level 3 Final Approval.`,
                batch,
                actorLabel: user?.email || 'Level 2 Reviewer',
                notes: body?.notes?.trim() || null,
                primaryCtaLabel: 'Inspect & Approve On-Site →',
                primaryCtaUrl: `${baseUrl}/cards?batch=${batch.id}`,
            },
        );

        return {
            batch: this.sanitizeBatch(batch),
            message: `Level 2 review approved. ${batch.batchReference} sent to Level 3 Approver (email notification dispatched).`,
        };
    }

    async approveAndExecuteBatch(
        companyId: string,
        user: any,
        batchId: string,
        body: { decision?: 'APPROVE' | 'REJECT'; notes?: string },
    ) {
        const viewerRole = this.resolveCardLoadRole(user);
        if (viewerRole === 'INITIATOR' || viewerRole === 'REVIEWER') {
            throw new ForbiddenException('Only the designated Level 3 Approver can give final approval.');
        }

        const batch = await this.batchRepo.findOne({ where: { id: batchId, companyId } });
        if (!batch) throw new NotFoundException('Card load batch not found');
        if (batch.status !== 'PENDING_APPROVAL') {
            throw new BadRequestException(`Batch is currently ${batch.status}, not awaiting Level 3 approval.`);
        }

        const baseUrl = this.getClientPortalBaseUrl();

        if (body?.decision === 'REJECT') {
            batch.status = 'REJECTED';
            batch.rejectedByEmail = user?.email || null;
            batch.rejectedAt = new Date();
            batch.rejectionReason = body.notes?.trim() || 'Rejected at Level 3 approval';
            await this.batchRepo.save(batch);

            const initiatorEmails = await this.getStageRecipients(companyId, 'CARD_LOAD_INITIATOR', [
                batch.initiatedByEmail,
            ]);
            this.sendStageEmailAsync(
                initiatorEmails,
                `[Rejected at Level 3 Approval] Card Load Schedule ${batch.batchReference}`,
                {
                    badge: 'Schedule Rejected',
                    badgeColor: '#dc2626',
                    headline: `Your Card Load Schedule Was Rejected at Final Approval`,
                    intro: `Batch <strong>${batch.batchReference}</strong> was rejected at Level 3 Final Approval. Please review the reason below and submit a corrected schedule.`,
                    batch,
                    actorLabel: user?.email || 'Level 3 Approver',
                    notes: batch.rejectionReason,
                    primaryCtaLabel: 'Open Cards Portal →',
                    primaryCtaUrl: `${baseUrl}/cards?batch=${batch.id}`,
                },
            );

            return {
                batch: this.sanitizeBatch(batch),
                message: `Batch ${batch.batchReference} rejected at Level 3 approval. Initiator notified.`,
            };
        }

        batch.approvedByUserId = user?.id || null;
        batch.approvedByEmail = user?.email || null;
        batch.approvedAt = new Date();
        if (body?.notes?.trim()) {
            const line = `[Approver ${user?.email || ''}]: ${body.notes.trim()}`;
            batch.reviewNotes = batch.reviewNotes ? `${batch.reviewNotes}\n${line}` : line;
        }

        const executed = await this.executeBatchItems(user, batch);

        // 1. Circle back to ALL Initiators (Primary & Backup) with the MerchantLite Card Load Portal link
        const initiatorRecipients = await this.getStageRecipients(companyId, 'CARD_LOAD_INITIATOR', [
            executed.initiatedByEmail,
        ]);
        this.sendStageEmailAsync(
            initiatorRecipients,
            `[Approved — Ready to Load on MerchantLite] Card Load Schedule ${executed.batchReference} (₦${Number(executed.totalAmount || 0).toLocaleString()})`,
            {
                badge: 'Final Approved — Action Required by Initiator',
                badgeColor: '#059669',
                headline: `Schedule Approved! Proceed to MerchantLite to Load Cards`,
                intro: `Batch <strong>${executed.batchReference}</strong> has passed Level 2 Review and Level 3 Final Approval. Please download the approved CSV on FleetOS and proceed directly to the MerchantLite Card Load Portal to execute the card load.`,
                batch: executed,
                actorLabel: user?.email || 'Level 3 Approver',
                notes: body?.notes?.trim() || null,
                primaryCtaLabel: 'Open MerchantLite Card Load Portal ↗',
                primaryCtaUrl: ONAFRIQ_PORTAL_URL,
                secondaryCtaLabel: 'View Approved Schedule on FleetOS →',
                secondaryCtaUrl: `${baseUrl}/cards?batch=${executed.id}`,
            },
        );

        // 2. Send a clean confirmation receipt to ALL Approvers (Primary & Backup) — NO MerchantLite link
        const approverRecipients = await this.getStageRecipients(companyId, 'CARD_LOAD_APPROVER', [
            user?.email,
        ]);
        const approverOnly = approverRecipients.filter((e) => !initiatorRecipients.includes(e));
        if (approverOnly.length > 0) {
            this.sendStageEmailAsync(
                approverOnly,
                `[Final Approval Recorded] Card Load Schedule ${executed.batchReference} (₦${Number(executed.totalAmount || 0).toLocaleString()})`,
                {
                    badge: 'Final Approval Recorded',
                    badgeColor: '#2563eb',
                    headline: `Final Approval Recorded & Routed to Initiator`,
                    intro: `Level 3 Final Approval has been recorded for batch <strong>${executed.batchReference}</strong>. The approved schedule has circled back to the Initiator team to execute on MerchantLite.`,
                    batch: executed,
                    actorLabel: user?.email || 'Level 3 Approver',
                    notes: body?.notes?.trim() || null,
                    primaryCtaLabel: 'View Approval Record on FleetOS →',
                    primaryCtaUrl: `${baseUrl}/cards?batch=${executed.id}`,
                },
            );
        }

        return {
            batch: this.sanitizeBatch(executed),
            message: `Final approval recorded for ${executed.batchReference}. Routed back to the Initiator team to load cards on MerchantLite.`,
        };
    }

    async generateBatchCorrespondenceHtml(companyId: string, batchId: string): Promise<{ filename: string; html: string }> {
        const batch = await this.batchRepo.findOne({ where: { id: batchId, companyId } });
        if (!batch) throw new NotFoundException('Card load batch not found');

        const branding = await this.getCompanyBranding(companyId);
        const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const fmtDate = (d?: Date | string | null) =>
            d ? new Date(d).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }) + ' WAT' : '—';
        const amountStr = `₦${Number(batch.totalAmount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const statusLabel =
            batch.status === 'COMPLETED'
                ? 'FINAL APPROVED — READY FOR INITIATOR EXECUTION'
                : batch.status === 'PENDING_APPROVAL'
                  ? 'LEVEL 2 REVIEWED — PENDING LEVEL 3 FINAL APPROVAL'
                  : batch.status === 'PENDING_REVIEW'
                    ? 'INITIATED — PENDING LEVEL 2 REVIEW'
                    : batch.status === 'REJECTED'
                      ? 'REJECTED'
                      : batch.status;
        const badgeColor =
            batch.status === 'COMPLETED'
                ? '#059669'
                : batch.status === 'REJECTED'
                  ? '#dc2626'
                  : batch.status === 'PENDING_APPROVAL'
                    ? '#2563eb'
                    : '#d97706';

        const logoHtml = branding.logoUrl
            ? `<img src="${esc(branding.logoUrl)}" alt="${esc(branding.name)}" style="max-height:48px;max-width:165px;object-fit:contain;background:#ffffff;padding:6px 12px;border-radius:8px;display:block;" />`
            : '';

        const itemRows = (batch.items || [])
            .map(
                (it, idx) => `
                <tr>
                    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">${it.rowNumber || idx + 1}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(it.plateNumber)}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-family:monospace;color:#334155;">${esc(it.cardReference)} •••• ${esc(it.lastFour)}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:#0f172a;">₦${Number(it.amount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#334155;">${esc(it.status)}</td>
                </tr>`,
            )
            .join('');

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Card Load Authorization Correspondence — ${esc(batch.batchReference)}</title>
<style>
  @media print { .no-print { display: none !important; } body { background: #fff !important; padding: 0 !important; } }
</style>
</head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:780px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
    <div style="background:#0f172a;padding:24px 28px;color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:14px;">
        ${logoHtml}
        <div>
          <div style="font-size:15px;font-weight:700;color:#ffffff;">${esc(branding.name)}</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px;">3-Level Card Load Authorization Correspondence</div>
        </div>
      </div>
      <button class="no-print" onclick="window.print()" style="background:#f97316;color:#ffffff;border:none;padding:9px 16px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">Print / Save as PDF</button>
    </div>

    <div style="padding:24px 28px;">
      <div style="margin-bottom:18px;">
        <span style="display:inline-block;background:${badgeColor};color:#ffffff;font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;letter-spacing:0.5px;">${esc(statusLabel)}</span>
        <h1 style="margin:10px 0 4px 0;font-size:20px;color:#0f172a;">Batch ${esc(batch.batchReference)}</h1>
        <p style="margin:0;font-size:12px;color:#64748b;">Official email correspondence copy generated on ${esc(fmtDate(new Date()))}</p>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:13px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
        <tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;width:34%;">Company</td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;">${esc(branding.name)}</td></tr>
        <tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Batch Reference</td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;font-family:monospace;">${esc(batch.batchReference)}</td></tr>
        <tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Schedule Source</td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;">${batch.source === 'BATCH_CSV' ? `Batch CSV (${esc(batch.fileName || 'schedule.csv')})` : 'Single Card Load'}</td></tr>
        <tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Total Cards / Amount</td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#059669;">${batch.totalCards} card(s) &bull; ${amountStr}</td></tr>
        <tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Level 1 — Initiated By</td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;"><strong>${esc(batch.initiatedByEmail || '—')}</strong> (${esc(fmtDate(batch.initiatedAt || batch.createdAt))})</td></tr>
        <tr><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Level 2 — Reviewed By</td><td style="padding:9px 14px;border-bottom:1px solid #e2e8f0;"><strong>${esc(batch.reviewedByEmail || 'Pending')}</strong>${batch.reviewedAt ? ` (${esc(fmtDate(batch.reviewedAt))})` : ''}</td></tr>
        <tr><td style="padding:9px 14px;color:#64748b;">Level 3 — Final Approved By</td><td style="padding:9px 14px;"><strong>${esc(batch.approvedByEmail || (batch.status === 'REJECTED' ? `Rejected by ${batch.rejectedByEmail || 'Approver'}` : 'Pending'))}</strong>${batch.approvedAt ? ` (${esc(fmtDate(batch.approvedAt))})` : ''}</td></tr>
      </table>

      ${batch.reviewNotes ? `<div style="background:#f8fafc;border-left:4px solid #334155;padding:12px 16px;margin-bottom:18px;border-radius:4px;font-size:13px;white-space:pre-line;"><strong>Audit Notes:</strong>\n${esc(batch.reviewNotes)}</div>` : ''}
      ${batch.rejectionReason ? `<div style="background:#fef2f2;border-left:4px solid #dc2626;padding:12px 16px;margin-bottom:18px;border-radius:4px;font-size:13px;color:#991b1b;"><strong>Rejection Reason:</strong> ${esc(batch.rejectionReason)}</div>` : ''}

      <h2 style="font-size:14px;margin:20px 0 10px 0;color:#0f172a;">Card Load Schedule (${batch.items?.length || 0} row(s))</h2>
      <table style="width:100%;border-collapse:collapse;font-size:12px;border:1px solid #e2e8f0;">
        <thead>
          <tr style="background:#f8fafc;text-align:left;color:#64748b;text-transform:uppercase;font-size:10px;letter-spacing:0.5px;">
            <th style="padding:9px 12px;border-bottom:1px solid #e2e8f0;">#</th>
            <th style="padding:9px 12px;border-bottom:1px solid #e2e8f0;">Vehicle</th>
            <th style="padding:9px 12px;border-bottom:1px solid #e2e8f0;">Card Ref / Last 4</th>
            <th style="padding:9px 12px;border-bottom:1px solid #e2e8f0;text-align:right;">Amount (₦)</th>
            <th style="padding:9px 12px;border-bottom:1px solid #e2e8f0;">Status</th>
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
        <tfoot>
          <tr style="background:#f8fafc;">
            <td colspan="3" style="padding:10px 12px;font-weight:700;text-align:right;">Total</td>
            <td style="padding:10px 12px;font-weight:800;text-align:right;color:#059669;">${amountStr}</td>
            <td style="padding:10px 12px;"></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div style="background:#f8fafc;padding:14px 28px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
      <span>&copy; ${new Date().getFullYear()} ${esc(branding.name)}</span>
      <span>Verified via Energy Smart Nigeria &bull; FleetOS 3-Level Card Load Governance</span>
    </div>
  </div>
</body>
</html>`;

        return {
            filename: `${batch.batchReference}-correspondence.html`,
            html,
        };
    }

    async runReconciliation(companyId: string) {
        const batches = await this.batchRepo.find({
            where: { companyId },
            order: { createdAt: 'DESC' },
            take: 50,
        });

        const completedBatches = batches.filter((b) => b.status === 'COMPLETED' || b.status === 'PARTIAL');
        const companyVehicles = await this.vehicleRepo.find({ where: { companyId }, select: ['id'] });
        const vehicleIds = companyVehicles.map((v) => v.id);
        const recentTxs =
            vehicleIds.length > 0
                ? await this.txRepo
                      .createQueryBuilder('t')
                      .where('t.vehicleId IN (:...vehicleIds)', { vehicleIds })
                      .orderBy('t.createdAt', 'DESC')
                      .take(500)
                      .getMany()
                : [];

        const txByRef = new Map<string, Transaction>();
        for (const tx of recentTxs) {
            if (tx.reference) txByRef.set(tx.reference, tx);
        }

        const now = new Date();
        let matchedItems = 0;
        let discrepancies = 0;

        for (const batch of completedBatches) {
            let batchDiscrepancies = 0;
            const updatedItems = (batch.items || []).map((item) => {
                if (item.status !== 'LOADED') return item;
                const matchedTx =
                    (item.reference && txByRef.get(item.reference)) ||
                    recentTxs.find(
                        (tx) =>
                            tx.vehicleId === item.vehicleId &&
                            Math.abs(Math.abs(Number(tx.amount || 0)) - Number(item.amount)) < 1,
                    );
                if (matchedTx) {
                    matchedItems++;
                    return { ...item, reconciled: true };
                } else {
                    batchDiscrepancies++;
                    discrepancies++;
                    return { ...item, reconciled: false };
                }
            });

            batch.items = updatedItems;
            batch.reconciliationStatus = batchDiscrepancies === 0 ? 'MATCHED' : 'DISCREPANCY';
            batch.reconciliationNotes =
                batchDiscrepancies === 0
                    ? `All ${batch.loadedCount} loaded card record(s) matched platform ledger.`
                    : `${batchDiscrepancies} loaded card record(s) could not be matched in ledger.`;
            batch.lastReconciledAt = now;
            await this.batchRepo.save(batch);
        }

        return {
            checkedBatches: completedBatches.length,
            matchedItems,
            discrepancies,
            lastReconciledAt: now.toISOString(),
            message:
                discrepancies === 0
                    ? `Reconciliation complete: ${completedBatches.length} batch(es), ${matchedItems} loaded item(s) matched with 0 discrepancies.`
                    : `Reconciliation complete: ${discrepancies} discrepancy(ies) found across ${completedBatches.length} batch(es).`,
        };
    }
}
