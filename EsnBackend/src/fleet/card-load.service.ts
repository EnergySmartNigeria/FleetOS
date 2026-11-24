import {
    Injectable,
    Logger,
    BadRequestException,
    NotFoundException,
    OnModuleInit,
    Inject,
    forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import {
    CardLoadBatch,
    CardLoadBatchItem,
    CardLoadMode,
} from './entities/card-load-batch.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Vehicle } from './entities/vehicle.entity';
import { Company } from '../users/entities/company.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { WalletService } from '../wallet/wallet.service';
import { EmailService } from '../email/email.service';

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
        @InjectRepository(Transaction)
        private readonly txRepo: Repository<Transaction>,
        @Inject(forwardRef(() => WalletService))
        private readonly walletService: WalletService,
        private readonly emailService: EmailService,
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

    async getOverview(companyId: string) {
        const [mode, batches] = await Promise.all([
            this.getCompanyMode(companyId),
            this.batchRepo.find({
                where: { companyId },
                order: { createdAt: 'DESC' },
                take: 40,
            }),
        ]);

        const sanitized = batches.map((b) => this.sanitizeBatch(b));
        const reconciledBatches = batches.filter((b) => b.lastReconciledAt);
        const lastReconciledAt =
            reconciledBatches.length > 0
                ? reconciledBatches
                      .map((b) => b.lastReconciledAt as Date)
                      .sort((a, b) => b.getTime() - a.getTime())[0]
                : null;

        return {
            mode,
            batches: sanitized,
            lastReconciledAt,
            summary: {
                pendingReview: batches.filter((b) => b.status === 'PENDING_REVIEW').length,
                pendingApproval: batches.filter((b) => b.status === 'PENDING_APPROVAL').length,
                completedCount: batches.filter((b) => b.status === 'COMPLETED' || b.status === 'PARTIAL').length,
                discrepancies: batches.filter((b) => b.reconciliationStatus === 'DISCREPANCY').length,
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

        for (let r = 1; r < rows.length; r++) {
            const cols = rows[r];
            const rowNum = r + 1;
            const rawPlate = idxVehicle >= 0 ? (cols[idxVehicle] || '').trim() : '';
            const rawCid = idxCid >= 0 ? (cols[idxCid] || '').trim() : '';
            const rawLast4 = idxLast4 >= 0 ? (cols[idxLast4] || '').trim().replace(/\D/g, '') : '';
            const rawAmt = (cols[idxAmount] || '').replace(/[₦,\s]/g, '');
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
            const matchedCard = cards.find((c) => {
                const veh = c.vehicleId ? vehicleById.get(c.vehicleId) : null;
                const cPlate = (veh?.plateNumber || '').toUpperCase().replace(/\s+/g, '');
                const cRef = String(c.cardReference || c.onafriqAccountId || '').trim();
                const cLast4 = String(c.maskedCardNumber || c.cardReference || '').slice(-4);

                const plateMatch = !normPlate || cPlate === normPlate;
                const cidMatch = !rawCid || cRef === rawCid || c.id === rawCid;
                const last4Match = !rawLast4 || cLast4 === rawLast4;

                return plateMatch && cidMatch && last4Match && (Boolean(normPlate) || Boolean(rawCid) || Boolean(rawLast4));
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

        return {
            batch: this.sanitizeBatch(batch),
            message: `Batch ${batch.batchReference} (${items.length} cards, ₦${totalAmount.toLocaleString()}) submitted for Level 2 review.`,
        };
    }

    async reviseBatchCsv(
        companyId: string,
        user: any,
        batchId: string,
        body: { csvText: string; fileName?: string; notes?: string },
    ) {
        const batch = await this.batchRepo.findOne({ where: { id: batchId, companyId } });
        if (!batch) throw new NotFoundException('Card load batch not found');
        if (batch.status !== 'PENDING_REVIEW' && batch.status !== 'PENDING_APPROVAL') {
            throw new BadRequestException('Only batches awaiting review or approval can be revised.');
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
        const batch = await this.batchRepo.findOne({ where: { id: batchId, companyId } });
        if (!batch) throw new NotFoundException('Card load batch not found');
        if (batch.status !== 'PENDING_REVIEW') {
            throw new BadRequestException(`Batch is currently ${batch.status}, not awaiting review.`);
        }

        if (body?.decision === 'REJECT') {
            batch.status = 'REJECTED';
            batch.rejectedByEmail = user?.email || null;
            batch.rejectedAt = new Date();
            batch.rejectionReason = body.notes?.trim() || 'Rejected at Level 2 review';
            await this.batchRepo.save(batch);
            return {
                batch: this.sanitizeBatch(batch),
                message: `Batch ${batch.batchReference} rejected at Level 2 review.`,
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

        return {
            batch: this.sanitizeBatch(batch),
            message: `Level 2 review approved. ${batch.batchReference} is now ready for Level 3 final approval.`,
        };
    }

    async approveAndExecuteBatch(
        companyId: string,
        user: any,
        batchId: string,
        body: { decision?: 'APPROVE' | 'REJECT'; notes?: string },
    ) {
        const batch = await this.batchRepo.findOne({ where: { id: batchId, companyId } });
        if (!batch) throw new NotFoundException('Card load batch not found');
        if (batch.status !== 'PENDING_APPROVAL') {
            throw new BadRequestException(`Batch is currently ${batch.status}, not awaiting Level 3 approval.`);
        }

        if (body?.decision === 'REJECT') {
            batch.status = 'REJECTED';
            batch.rejectedByEmail = user?.email || null;
            batch.rejectedAt = new Date();
            batch.rejectionReason = body.notes?.trim() || 'Rejected at Level 3 approval';
            await this.batchRepo.save(batch);
            return {
                batch: this.sanitizeBatch(batch),
                message: `Batch ${batch.batchReference} rejected at Level 3 approval.`,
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

        return {
            batch: this.sanitizeBatch(executed),
            message: `Batch ${executed.batchReference} approved (${executed.loadedCount}/${executed.totalCards} cards signed off).`,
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
