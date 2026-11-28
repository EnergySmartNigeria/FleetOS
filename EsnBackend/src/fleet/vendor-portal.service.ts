import {
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import * as fs from 'fs';
import * as path from 'path';
import { MaintenanceVendor } from './entities/maintenance-vendor.entity';
import { WorkOrder, WorkOrderStatus } from './entities/work-order.entity';
import { Company } from '../users/entities/company.entity';

export interface VendorPortalJwtPayload {
  sub: string;
  vendorId: string;
  email: string;
  vendorName: string;
  type: 'VENDOR_PORTAL';
}

@Injectable()
export class VendorPortalService implements OnModuleInit {
  private readonly logger = new Logger(VendorPortalService.name);

  constructor(
    @InjectRepository(MaintenanceVendor)
    private readonly vendorRepo: Repository<MaintenanceVendor>,
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "vendor_portal_accounts" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "vendorId" uuid NOT NULL,
          "email" varchar(180) UNIQUE NOT NULL,
          "passwordHash" varchar(255) NOT NULL,
          "contactName" varchar(160),
          "branchCity" varchar(120),
          "isActive" boolean NOT NULL DEFAULT true,
          "lastLoginAt" timestamp,
          "createdAt" timestamp NOT NULL DEFAULT now()
        );
      `);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "vendorId" uuid`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "quoteItems" jsonb`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "quoteStatus" varchar(32)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "quoteApprovedBy" varchar(160)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "quoteApprovedAt" timestamp`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "quoteRevisionNote" text`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "photos" jsonb`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "invoiceFileUrl" varchar(500)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "settlementMode" varchar(32) NOT NULL DEFAULT 'DIRECT_CLIENT'`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "paymentStatus" varchar(32) NOT NULL DEFAULT 'UNPAID'`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "paymentReference" varchar(120)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "paidAt" timestamp`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "walletDebited" boolean NOT NULL DEFAULT false`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "walletDebitedAmount" numeric(12,2)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "walletDebitRef" varchar(120)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "esnServiceFee" numeric(12,2)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "vendorNetPayout" numeric(12,2)`);
      await this.dataSource.query(`ALTER TABLE "work_orders" ADD COLUMN IF NOT EXISTS "activityLog" jsonb DEFAULT '[]'::jsonb`);
      await this.dataSource.query(`ALTER TABLE "maintenance_vendors" ADD COLUMN IF NOT EXISTS "bankName" varchar(120)`);
      await this.dataSource.query(`ALTER TABLE "maintenance_vendors" ADD COLUMN IF NOT EXISTS "bankAccountNumber" varchar(32)`);
      await this.dataSource.query(`ALTER TABLE "maintenance_vendors" ADD COLUMN IF NOT EXISTS "bankAccountName" varchar(160)`);
      await this.dataSource.query(`ALTER TABLE "maintenance_vendors" ADD COLUMN IF NOT EXISTS "esnCommissionRate" numeric(5,2) NOT NULL DEFAULT 5`);
    } catch (err: any) {
      this.logger.warn(`Vendor portal schema auto-migration notice: ${err?.message}`);
    }
  }

  private getJwtSecret(): string {
    return this.configService.get<string>('jwt.secret') || process.env.JWT_SECRET || 'esn-vendor-fallback-secret';
  }

  verifyVendorToken(authHeader?: string): VendorPortalJwtPayload {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing vendor bearer token.');
    }
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, this.getJwtSecret()) as any;
      if (decoded?.type !== 'VENDOR_PORTAL' || !decoded?.vendorId) {
        throw new UnauthorizedException('Invalid vendor portal token.');
      }
      return decoded as VendorPortalJwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired vendor portal token.');
    }
  }

  // ── Admin Provisioning ────────────────────────────────────────────────────

  async provisionVendorAccount(
    vendorId: string,
    dto: { email: string; password: string; contactName?: string; branchCity?: string },
  ) {
    const vendor = await this.vendorRepo.findOne({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundException('Maintenance vendor not found.');

    const email = String(dto?.email || '').trim().toLowerCase();
    const password = String(dto?.password || '');
    if (!email || password.length < 8) {
      throw new BadRequestException('Valid email and password (min 8 chars) are required.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await this.dataSource.query(
      `SELECT id FROM "vendor_portal_accounts" WHERE LOWER("email") = $1 LIMIT 1`,
      [email],
    );

    if (existing.length > 0) {
      const rows = await this.dataSource.query(
        `UPDATE "vendor_portal_accounts"
         SET "vendorId" = $1, "passwordHash" = $2, "contactName" = COALESCE($3, "contactName"),
             "branchCity" = COALESCE($4, "branchCity"), "isActive" = true
         WHERE id = $5
         RETURNING id, "vendorId", email, "contactName", "branchCity", "isActive", "lastLoginAt", "createdAt"`,
        [vendor.id, passwordHash, dto.contactName?.trim() || null, dto.branchCity?.trim() || null, existing[0].id],
      );
      return { updated: true, account: rows[0] };
    }

    const rows = await this.dataSource.query(
      `INSERT INTO "vendor_portal_accounts" ("vendorId", "email", "passwordHash", "contactName", "branchCity")
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, "vendorId", email, "contactName", "branchCity", "isActive", "lastLoginAt", "createdAt"`,
      [vendor.id, email, passwordHash, dto.contactName?.trim() || vendor.contactPerson || vendor.name, dto.branchCity?.trim() || vendor.city],
    );
    return { created: true, account: rows[0] };
  }

  async listVendorAccounts(vendorId: string) {
    return this.dataSource.query(
      `SELECT id, "vendorId", email, "contactName", "branchCity", "isActive", "lastLoginAt", "createdAt"
       FROM "vendor_portal_accounts"
       WHERE "vendorId" = $1
       ORDER BY "createdAt" DESC`,
      [vendorId],
    );
  }

  // ── Vendor Authentication ─────────────────────────────────────────────────

  async login(emailRaw: string, passwordRaw: string) {
    const email = String(emailRaw || '').trim().toLowerCase();
    const password = String(passwordRaw || '');
    if (!email || !password) {
      throw new UnauthorizedException('Email and password are required.');
    }

    const rows = await this.dataSource.query(
      `SELECT * FROM "vendor_portal_accounts" WHERE LOWER("email") = $1 LIMIT 1`,
      [email],
    );
    if (!rows.length) {
      throw new UnauthorizedException('Invalid vendor portal credentials.');
    }
    const acc = rows[0];
    if (!acc.isActive) {
      throw new UnauthorizedException('This vendor portal account is disabled.');
    }

    const ok = await bcrypt.compare(password, acc.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Invalid vendor portal credentials.');
    }

    const vendor = await this.vendorRepo.findOne({ where: { id: acc.vendorId } });
    if (!vendor) {
      throw new UnauthorizedException('Associated maintenance vendor no longer exists.');
    }

    await this.dataSource.query(
      `UPDATE "vendor_portal_accounts" SET "lastLoginAt" = now() WHERE id = $1`,
      [acc.id],
    );

    const payload: VendorPortalJwtPayload = {
      sub: acc.id,
      vendorId: vendor.id,
      email: acc.email,
      vendorName: vendor.name,
      type: 'VENDOR_PORTAL',
    };
    const access_token = jwt.sign(payload, this.getJwtSecret(), { expiresIn: '7d' });

    return {
      access_token,
      account: {
        id: acc.id,
        email: acc.email,
        contactName: acc.contactName,
        branchCity: acc.branchCity,
      },
      vendor: {
        id: vendor.id,
        name: vendor.name,
        specialty: vendor.specialty,
        city: vendor.city,
        address: vendor.address,
        phone: vendor.phone,
        email: vendor.email,
        logoUrl: vendor.logoUrl,
      },
    };
  }

  // ── Vendor Jobs, Quotes, Photos & Payouts ─────────────────────────────────

  private async findVendorWorkOrders(vendor: MaintenanceVendor): Promise<WorkOrder[]> {
    const qb = this.workOrderRepo
      .createQueryBuilder('wo')
      .leftJoinAndSelect('wo.vehicle', 'vehicle')
      .where('wo.vendorId = :vid', { vid: vendor.id });

    if (vendor.email) {
      qb.orWhere('LOWER(wo.vendorEmail) = LOWER(:vemail)', { vemail: vendor.email });
    }
    if (vendor.name) {
      qb.orWhere('LOWER(wo.serviceCenter) = LOWER(:vname)', { vname: vendor.name });
    }
    return qb.orderBy('wo.createdAt', 'DESC').getMany();
  }

  private async verifyJobOwnership(vendorId: string, workOrderId: string): Promise<{ wo: WorkOrder; vendor: MaintenanceVendor }> {
    const vendor = await this.vendorRepo.findOne({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundException('Vendor not found');
    const wo = await this.workOrderRepo.findOne({ where: { id: workOrderId }, relations: ['vehicle'] });
    if (!wo) throw new NotFoundException('Work order not found');

    const matchId = wo.vendorId === vendor.id;
    const matchEmail = vendor.email && wo.vendorEmail && wo.vendorEmail.toLowerCase() === vendor.email.toLowerCase();
    const matchName = vendor.name && wo.serviceCenter && wo.serviceCenter.toLowerCase() === vendor.name.toLowerCase();
    if (!matchId && !matchEmail && !matchName) {
      throw new UnauthorizedException('This work order is not assigned to your workshop.');
    }
    return { wo, vendor };
  }

  async getDashboard(auth: VendorPortalJwtPayload) {
    const vendor = await this.vendorRepo.findOne({ where: { id: auth.vendorId } });
    if (!vendor) throw new NotFoundException('Vendor not found');
    const jobs = await this.findVendorWorkOrders(vendor);

    const companyIds = Array.from(new Set(jobs.map((j) => j.companyId).filter(Boolean)));
    const companies = companyIds.length > 0
      ? await this.companyRepo.findByIds(companyIds)
      : [];
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    const enriched = jobs.map((j) => {
      const comp = companyMap.get(j.companyId);
      return {
        ...j,
        companyName: comp?.legalName || 'Corporate Client',
        companyPhone: comp?.contactPhone || null,
        companyEmail: comp?.contactEmail || null,
      };
    });

    const summary = {
      totalJobs: enriched.length,
      newJobs: enriched.filter((j) => j.status === WorkOrderStatus.PENDING && (!j.quoteStatus || j.vendorStatus === 'DISPATCHED')).length,
      pendingQuoteApproval: enriched.filter((j) => j.quoteStatus === 'PENDING_APPROVAL').length,
      inProgress: enriched.filter((j) => j.status === WorkOrderStatus.IN_PROGRESS).length,
      completed: enriched.filter((j) => j.status === WorkOrderStatus.COMPLETED).length,
      escrowAmount: enriched
        .filter((j) => j.walletDebited && j.status !== WorkOrderStatus.COMPLETED && j.paymentStatus !== 'PAID')
        .reduce((acc, j) => acc + Number(j.vendorNetPayout || j.walletDebitedAmount || j.vendorQuotedCost || 0), 0),
      unpaidAmount: enriched
        .filter((j) => j.status === WorkOrderStatus.COMPLETED && j.paymentStatus !== 'PAID')
        .reduce((acc, j) => acc + Number(j.vendorNetPayout || j.cost || j.vendorQuotedCost || 0), 0),
      paidAmount: enriched
        .filter((j) => j.paymentStatus === 'PAID')
        .reduce((acc, j) => acc + Number(j.vendorNetPayout || j.cost || j.vendorQuotedCost || 0), 0),
    };

    return { vendor, summary, jobs: enriched };
  }

  async updateBankDetails(
    auth: VendorPortalJwtPayload,
    dto: { bankName: string; bankAccountNumber: string; bankAccountName: string },
  ) {
    const vendor = await this.vendorRepo.findOne({ where: { id: auth.vendorId } });
    if (!vendor) throw new NotFoundException('Vendor not found.');
    vendor.bankName = dto.bankName?.trim() || null;
    vendor.bankAccountNumber = dto.bankAccountNumber?.trim() || null;
    vendor.bankAccountName = dto.bankAccountName?.trim() || null;
    return this.vendorRepo.save(vendor);
  }

  private appendActivity(
    wo: WorkOrder,
    entry: {
      actor: string;
      actorRole: 'VENDOR' | 'CLIENT' | 'SYSTEM';
      type: string;
      title: string;
      details?: string;
      amount?: number | null;
    },
  ) {
    const log = Array.isArray((wo as any).activityLog) ? [...(wo as any).activityLog] : [];
    log.push({
      id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    (wo as any).activityLog = log.slice(-100);
  }

  async logActivity(
    auth: VendorPortalJwtPayload,
    workOrderId: string,
    dto: { title: string; details?: string; partChanged?: string; cost?: number },
  ) {
    const { wo, vendor } = await this.verifyJobOwnership(auth.vendorId, workOrderId);
    const title = String(dto?.title || '').trim();
    if (!title) throw new BadRequestException('Activity title is required.');

    const detailParts: string[] = [];
    if (dto.partChanged?.trim()) detailParts.push(`Item/Part: ${dto.partChanged.trim()}`);
    if (dto.details?.trim()) detailParts.push(dto.details.trim());

    this.appendActivity(wo, {
      actor: vendor.name || auth.vendorName || auth.email,
      actorRole: 'VENDOR',
      type: dto.partChanged?.trim() ? 'PART_CHANGED' : 'PROGRESS_UPDATE',
      title,
      details: detailParts.join(' • ') || undefined,
      amount: dto.cost != null && !isNaN(Number(dto.cost)) ? Number(dto.cost) : null,
    });
    wo.vendorRespondedAt = new Date();
    return this.workOrderRepo.save(wo);
  }

  async submitQuote(
    auth: VendorPortalJwtPayload,
    workOrderId: string,
    dto: {
      quoteItems: Array<{ description: string; category: 'PARTS' | 'LABOR'; qty: number; unitPrice: number }>;
      notes?: string;
      settlementMode?: 'DIRECT_CLIENT' | 'ESN_MANAGED';
    },
  ) {
    const { wo, vendor } = await this.verifyJobOwnership(auth.vendorId, workOrderId);
    const items = Array.isArray(dto?.quoteItems)
      ? dto.quoteItems
          .filter((it) => it && String(it.description || '').trim())
          .map((it) => ({
            description: String(it.description).trim(),
            category: (it.category === 'LABOR' ? 'LABOR' : 'PARTS') as 'PARTS' | 'LABOR',
            qty: Math.max(1, Number(it.qty || 1)),
            unitPrice: Math.max(0, Number(it.unitPrice || 0)),
          }))
      : [];

    if (items.length === 0) {
      throw new BadRequestException('Add at least one parts or labor line item to submit a quote.');
    }

    const total = items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
    wo.vendorId = vendor.id;
    wo.quoteItems = items;
    wo.vendorQuotedCost = total;
    wo.quoteStatus = 'PENDING_APPROVAL';
    wo.vendorStatus = 'QUOTED';
    if (dto.notes !== undefined) wo.vendorNotes = dto.notes.trim() || null;
    if (dto.settlementMode === 'DIRECT_CLIENT' || dto.settlementMode === 'ESN_MANAGED') {
      wo.settlementMode = dto.settlementMode;
    }
    wo.vendorRespondedAt = new Date();
    const itemSummary = items.slice(0, 4).map((i) => `${i.description} (x${i.qty})`).join(', ');
    this.appendActivity(wo, {
      actor: vendor.name || auth.vendorName || auth.email,
      actorRole: 'VENDOR',
      type: 'QUOTE_SUBMITTED',
      title: `Submitted itemized quote (${items.length} item${items.length === 1 ? '' : 's'})`,
      details: `${itemSummary}${items.length > 4 ? ` +${items.length - 4} more` : ''}${dto.notes?.trim() ? ` • Note: ${dto.notes.trim()}` : ''}`,
      amount: total,
    });
    return this.workOrderRepo.save(wo);
  }

  async uploadPhoto(
    auth: VendorPortalJwtPayload,
    workOrderId: string,
    dto: { fileDataUrl: string; label?: string; stage?: 'CHECK_IN' | 'DIAGNOSTIC' | 'COMPLETED' },
  ) {
    const { wo } = await this.verifyJobOwnership(auth.vendorId, workOrderId);
    const match = String(dto?.fileDataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      throw new BadRequestException('Invalid image format. Upload PNG, JPG, or WEBP.');
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 5 * 1024 * 1024) {
      throw new BadRequestException('Photo must be under 5 MB.');
    }

    const dir = path.join(process.cwd(), 'uploads', 'maintenance');
    fs.mkdirSync(dir, { recursive: true });
    const fileName = `wo-${wo.id}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(dir, fileName), buf);
    const url = `/uploads/maintenance/${fileName}`;

    const photos = Array.isArray(wo.photos) ? [...wo.photos] : [];
    const stage = dto.stage === 'CHECK_IN' || dto.stage === 'COMPLETED' ? dto.stage : 'DIAGNOSTIC';
    const label = dto.label?.trim() || 'Inspection Photo';
    photos.push({
      url,
      label,
      stage,
      uploadedAt: new Date().toISOString(),
    });
    wo.photos = photos;
    this.appendActivity(wo, {
      actor: auth.vendorName || auth.email,
      actorRole: 'VENDOR',
      type: 'PHOTO_UPLOADED',
      title: `Uploaded ${stage.replace('_', ' ').toLowerCase()} photo`,
      details: label,
    });
    return this.workOrderRepo.save(wo);
  }

  async updateJobStatus(
    auth: VendorPortalJwtPayload,
    workOrderId: string,
    dto: {
      action: 'ACCEPT' | 'START' | 'READY_FOR_PICKUP' | 'COMPLETE' | 'DECLINE';
      finalCost?: number;
      invoiceRef?: string;
      invoiceFileDataUrl?: string;
      notes?: string;
    },
  ) {
    const { wo, vendor } = await this.verifyJobOwnership(auth.vendorId, workOrderId);
    wo.vendorId = vendor.id;
    wo.vendorRespondedAt = new Date();
    if (dto.notes !== undefined && dto.notes.trim()) {
      wo.vendorNotes = dto.notes.trim();
    }

    if (dto.invoiceFileDataUrl) {
      const match = String(dto.invoiceFileDataUrl).match(/^data:(application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (match) {
        const mime = match[1];
        const ext = mime === 'application/pdf' ? 'pdf' : mime.split('/')[1] === 'jpeg' ? 'jpg' : mime.split('/')[1];
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length <= 5 * 1024 * 1024) {
          const dir = path.join(process.cwd(), 'uploads', 'maintenance');
          fs.mkdirSync(dir, { recursive: true });
          const fileName = `inv-${wo.id}-${Date.now()}.${ext}`;
          fs.writeFileSync(path.join(dir, fileName), buf);
          wo.invoiceFileUrl = `/uploads/maintenance/${fileName}`;
        }
      }
    }

    switch (dto.action) {
      case 'ACCEPT':
        wo.vendorStatus = 'ACCEPTED';
        this.appendActivity(wo, {
          actor: vendor.name || auth.vendorName || auth.email,
          actorRole: 'VENDOR',
          type: 'JOB_ACCEPTED',
          title: 'Workshop accepted work order',
          details: dto.notes?.trim() || undefined,
        });
        break;
      case 'START':
        wo.vendorStatus = 'IN_PROGRESS';
        wo.status = WorkOrderStatus.IN_PROGRESS;
        this.appendActivity(wo, {
          actor: vendor.name || auth.vendorName || auth.email,
          actorRole: 'VENDOR',
          type: 'REPAIR_STARTED',
          title: 'Repair work started',
          details: dto.notes?.trim() || undefined,
        });
        break;
      case 'READY_FOR_PICKUP':
        wo.vendorStatus = 'READY_FOR_PICKUP';
        wo.status = WorkOrderStatus.IN_PROGRESS;
        this.appendActivity(wo, {
          actor: vendor.name || auth.vendorName || auth.email,
          actorRole: 'VENDOR',
          type: 'READY_FOR_PICKUP',
          title: 'Vehicle marked ready for pickup',
          details: dto.notes?.trim() || undefined,
        });
        break;
      case 'COMPLETE':
        wo.vendorStatus = 'COMPLETED';
        wo.status = WorkOrderStatus.COMPLETED;
        wo.completedDate = new Date();
        if (dto.finalCost !== undefined && dto.finalCost !== null) {
          wo.cost = Number(dto.finalCost);
        } else if (wo.vendorQuotedCost != null && !wo.cost) {
          wo.cost = wo.vendorQuotedCost;
        }
        if (dto.invoiceRef?.trim()) {
          wo.vendorInvoiceRef = dto.invoiceRef.trim();
        }
        this.appendActivity(wo, {
          actor: vendor.name || auth.vendorName || auth.email,
          actorRole: 'VENDOR',
          type: 'JOB_COMPLETED',
          title: 'Work order completed & invoiced',
          details: [
            wo.vendorInvoiceRef ? `Invoice: ${wo.vendorInvoiceRef}` : null,
            dto.notes?.trim() || null,
          ].filter(Boolean).join(' • ') || undefined,
          amount: wo.cost ?? wo.vendorQuotedCost ?? null,
        });
        break;
      case 'DECLINE':
        wo.vendorStatus = 'DECLINED';
        this.appendActivity(wo, {
          actor: vendor.name || auth.vendorName || auth.email,
          actorRole: 'VENDOR',
          type: 'JOB_DECLINED',
          title: 'Workshop declined work order',
          details: dto.notes?.trim() || undefined,
        });
        break;
      default:
        throw new BadRequestException('Invalid vendor action.');
    }

    return this.workOrderRepo.save(wo);
  }

  // ── Client Quote Approval & Hybrid Settlement ─────────────────────────────

  async clientQuoteDecision(
    companyId: string,
    workOrderId: string,
    dto: { decision: 'APPROVE' | 'REQUEST_REVISION'; note?: string; settlementMode?: 'DIRECT_CLIENT' | 'ESN_MANAGED' },
    approverEmail?: string,
  ) {
    const wo = await this.workOrderRepo.findOne({ where: { id: workOrderId, companyId } });
    if (!wo) throw new NotFoundException('Work order not found.');

    if (dto.settlementMode === 'DIRECT_CLIENT' || dto.settlementMode === 'ESN_MANAGED') {
      wo.settlementMode = dto.settlementMode;
    }

    if (dto.decision === 'APPROVE') {
      // If ESN_MANAGED and not yet debited, atomically escrow-debit the company's FleetOS Corporate Wallet
      if (wo.settlementMode === 'ESN_MANAGED' && !wo.walletDebited && Number(wo.vendorQuotedCost || 0) > 0) {
        const amount = Number(wo.vendorQuotedCost);
        const walletRows = await this.dataSource.query(
          `SELECT w.id, w.balance, w."userId"
           FROM wallets w
           INNER JOIN users u ON u.id = w."userId"
           WHERE u."companyId" = $1
           ORDER BY w.balance DESC
           LIMIT 1`,
          [companyId],
        );
        if (!walletRows.length) {
          throw new BadRequestException('No FleetOS Corporate Wallet found for your company. Please fund your wallet or approve with Direct Pay.');
        }
        const wallet = walletRows[0];
        const available = Number(wallet.balance || 0);
        if (available < amount) {
          throw new BadRequestException(
            `Insufficient FleetOS Corporate Wallet balance (Available: ₦${available.toLocaleString()}, Required: ₦${amount.toLocaleString()}). Top up your wallet or choose Direct Pay.`,
          );
        }

        // Resolve ESN commission rate from vendor (default 5%)
        let feeRate = 5;
        if (wo.vendorId) {
          const v = await this.vendorRepo.findOne({ where: { id: wo.vendorId } });
          if (v && v.esnCommissionRate != null) feeRate = Number(v.esnCommissionRate);
        }
        const esnFee = Math.round((amount * feeRate) / 100);
        const netPayout = Math.max(0, amount - esnFee);
        const debitRef = `MNT-ESC-${Date.now().toString(36).toUpperCase()}`;

        const qr = this.dataSource.createQueryRunner();
        await qr.connect();
        await qr.startTransaction();
        try {
          await qr.query(`UPDATE wallets SET balance = balance - $1, "updatedAt" = now() WHERE id = $2`, [amount, wallet.id]);
          await qr.query(
            `INSERT INTO transactions ("userId", "vehicleId", amount, type, status, reference, description, "createdAt", "updatedAt")
             VALUES ($1, $2, $3, 'payment', 'completed', $4, $5, now(), now())`,
            [
              wallet.userId,
              wo.vehicleId,
              amount,
              debitRef,
              `ESN Managed Maintenance Escrow — ${wo.title} (${wo.serviceCenter || 'Partner Workshop'})`,
            ],
          ).catch(() => {
            // Fallback if transaction enum differs
          });
          await qr.commitTransaction();
        } catch (err) {
          await qr.rollbackTransaction();
          throw err;
        } finally {
          await qr.release();
        }

        wo.walletDebited = true;
        wo.walletDebitedAmount = amount;
        wo.walletDebitRef = debitRef;
        wo.esnServiceFee = esnFee;
        wo.vendorNetPayout = netPayout;
        wo.paymentStatus = 'ESCROW_FUNDED';
      }

      wo.quoteStatus = 'APPROVED';
      wo.quoteApprovedBy = approverEmail || null;
      wo.quoteApprovedAt = new Date();
      wo.quoteRevisionNote = null;
      wo.vendorStatus = 'ACCEPTED';
    } else if (dto.decision === 'REQUEST_REVISION') {
      wo.quoteStatus = 'REVISION_REQUESTED';
      wo.quoteRevisionNote = dto.note?.trim() || 'Please review quote pricing.';
    } else {
      throw new BadRequestException('decision must be APPROVE or REQUEST_REVISION.');
    }

    return this.workOrderRepo.save(wo);
  }

  async listAdminPayoutQueue() {
    const jobs = await this.workOrderRepo.find({
      where: { settlementMode: 'ESN_MANAGED' },
      relations: ['vehicle'],
      order: { updatedAt: 'DESC' },
      take: 100,
    });

    const companyIds = Array.from(new Set(jobs.map((j) => j.companyId).filter(Boolean)));
    const vendorIds = Array.from(new Set(jobs.map((j) => j.vendorId).filter(Boolean) as string[]));
    const [companies, vendors] = await Promise.all([
      companyIds.length ? this.companyRepo.findByIds(companyIds) : Promise.resolve([]),
      vendorIds.length ? this.vendorRepo.findByIds(vendorIds) : Promise.resolve([]),
    ]);
    const cMap = new Map(companies.map((c) => [c.id, c]));
    const vMap = new Map(vendors.map((v) => [v.id, v]));

    return jobs.map((j) => {
      const comp = cMap.get(j.companyId);
      const vend = j.vendorId ? vMap.get(j.vendorId) : undefined;
      const gross = Number(j.cost || j.walletDebitedAmount || j.vendorQuotedCost || 0);
      const feeRate = vend?.esnCommissionRate != null ? Number(vend.esnCommissionRate) : 5;
      const fee = j.esnServiceFee != null ? Number(j.esnServiceFee) : Math.round((gross * feeRate) / 100);
      const net = j.vendorNetPayout != null ? Number(j.vendorNetPayout) : Math.max(0, gross - fee);
      return {
        workOrderId: j.id,
        title: j.title,
        status: j.status,
        vendorStatus: j.vendorStatus,
        plateNumber: j.vehicle?.plateNumber || '—',
        companyName: comp?.legalName || 'Client',
        vendorName: vend?.name || j.serviceCenter || 'Workshop',
        bankName: vend?.bankName || null,
        bankAccountNumber: vend?.bankAccountNumber || null,
        bankAccountName: vend?.bankAccountName || null,
        grossAmount: gross,
        esnServiceFee: fee,
        vendorNetPayout: net,
        walletDebited: j.walletDebited,
        walletDebitRef: j.walletDebitRef,
        paymentStatus: j.paymentStatus,
        paymentReference: j.paymentReference,
        invoiceRef: j.vendorInvoiceRef,
        paidAt: j.paidAt,
        updatedAt: j.updatedAt,
      };
    });
  }

  async markWorkOrderPaid(
    workOrderId: string,
    dto: { paymentReference: string },
    companyId?: string,
  ) {
    const where: any = companyId ? { id: workOrderId, companyId } : { id: workOrderId };
    const wo = await this.workOrderRepo.findOne({ where });
    if (!wo) throw new NotFoundException('Work order not found.');

    wo.paymentStatus = 'PAID';
    wo.paymentReference = dto.paymentReference?.trim() || `PAY-${Date.now().toString(36).toUpperCase()}`;
    wo.paidAt = new Date();
    return this.workOrderRepo.save(wo);
  }
}
