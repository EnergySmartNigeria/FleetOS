import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { extname } from 'path';
import { MaintenanceVendor } from './entities/maintenance-vendor.entity';
import { WorkOrder, WorkOrderStatus, WorkOrderType } from './entities/work-order.entity';
import { Company } from '../users/entities/company.entity';
import { SupabaseStorageService } from '../common/services/supabase-storage.service';
import { EmailService } from '../email/email.service';
import { AlertNotificationService } from '../email/alert-notification.service';

export interface CreateMaintenanceVendorDto {
  name: string;
  specialty?: string;
  city?: string;
  address?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  website?: string;
  notes?: string;
  isActive?: boolean;
  isVerified?: boolean;
}

export interface DispatchWorkOrderDto {
  vendorName?: string;
  vendorEmail?: string;
  vendorPhone?: string;
  sendEmail?: boolean;
}

export interface VendorJobResponseDto {
  action:
    | 'ACCEPT'
    | 'START'
    | 'COMPLETE'
    | 'DECLINE'
    | 'TOW_EN_ROUTE'
    | 'TOW_ARRIVED'
    | 'TOW_LOADED'
    | 'TOW_DELIVERED';
  quotedCost?: number;
  finalCost?: number;
  invoiceRef?: string;
  notes?: string;
}

const DEFAULT_SEED_VENDORS: CreateMaintenanceVendorDto[] = [
  {
    name: 'AA Rescue Nigeria',
    specialty: 'Roadside Rescue & Towing',
    city: 'Lagos / Abuja / Port Harcourt',
    address: 'Plot 7 Block C, Alausa CBD, Ikeja, Lagos',
    contactPerson: 'Fleet Rescue Desk',
    phone: '+234 700 227 3728',
    email: 'dispatch@aarescuenigeria.com',
    website: 'https://aarescuenigeria.com',
    notes: '24/7 roadside assistance, towing, battery jump-start, and emergency fleet recovery.',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'Automedics Limited',
    specialty: 'Multi-Brand Auto Workshop',
    city: 'Lagos / Abuja / Ibadan',
    address: '466 Ikorodu Road, Ketu, Lagos',
    contactPerson: 'Corporate Fleet Desk',
    phone: '+234 809 049 0490',
    email: 'fleet@automedicsafrica.com',
    website: 'https://automedicsafrica.com',
    notes: 'Full preventive maintenance, diagnostics, AC, and corporate fleet SLA servicing.',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'Elizade Toyota Service Center',
    specialty: 'Authorized Dealer',
    city: 'Lagos / Abuja / Port Harcourt',
    address: '322A Ikorodu Road, Anthony, Lagos',
    phone: '+234 700 354 9233',
    email: 'service@elizade.net',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'Coscharis Motors Workshop',
    specialty: 'Authorized Dealer',
    city: 'Lagos / Abuja',
    address: 'Km 32 Lekki-Epe Expressway, Awoyaya, Lagos',
    phone: '+234 803 975 4000',
    email: 'aftersales@coscharisgroup.net',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'Fixit45 Fleet Maintenance',
    specialty: 'General Mechanical & Fleet',
    city: 'Lagos / Abuja / Kano',
    address: 'Multi-city Certified Workshop Network',
    phone: '+234 818 004 4545',
    email: 'fleet@fixit45.com',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'TotalEnergies Quartz Auto Services',
    specialty: 'Oil, Lube & Preventive Service',
    city: 'Nationwide',
    address: 'Selected TotalEnergies Service Stations',
    phone: '+234 1 461 7041',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'Bosch Car Service Center',
    specialty: 'Diagnostics, AC & Electrical',
    city: 'Lagos / Abuja',
    address: 'Plot 14 Oregun Industrial Estate, Ikeja, Lagos',
    phone: '+234 809 555 2672',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'R.T. Briscoe Service Center',
    specialty: 'Authorized Dealer & Bodywork',
    city: 'Lagos / Abuja / Kano',
    address: '18 Fatai Atere Way, Matori, Lagos',
    phone: '+234 809 800 5000',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'Mandilas Motors Workshop',
    specialty: 'General Mechanical & AC',
    city: 'Lagos / Port Harcourt',
    address: '35 Simpson Street, Lagos Island',
    phone: '+234 1 271 2140',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'CFAO Mobility Service Center',
    specialty: 'Heavy Duty & Commercial Fleet',
    city: 'Lagos / Abuja / Port Harcourt',
    address: 'Amuwo Odofin Industrial Layout, Lagos',
    phone: '+234 1 277 8000',
    isActive: true,
    isVerified: true,
  },
  {
    name: 'Stallion Motors Workshop',
    specialty: 'Authorized Dealer & Tyres',
    city: 'Lagos / Abuja',
    address: '302A Akin Adesola Street, Victoria Island, Lagos',
    phone: '+234 700 782 5546',
    isActive: true,
    isVerified: true,
  },
];

@Injectable()
export class MaintenanceVendorsService implements OnModuleInit {
  private readonly logger = new Logger(MaintenanceVendorsService.name);

  constructor(
    @InjectRepository(MaintenanceVendor)
    private readonly vendorRepo: Repository<MaintenanceVendor>,
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly dataSource: DataSource,
    private readonly storageService: SupabaseStorageService,
    private readonly emailService: EmailService,
    private readonly alertNotificationService: AlertNotificationService,
  ) {}

  async onModuleInit() {
    try {
      await this.ensureSchemaAndSeed();
    } catch (err) {
      this.logger.error(`MaintenanceVendors schema/seed check failed: ${err?.message || err}`);
    }
  }

  private async ensureSchemaAndSeed() {
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS maintenance_vendors (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(160) NOT NULL,
        specialty varchar(120) NOT NULL DEFAULT 'General Mechanical & Fleet',
        city varchar(160) NOT NULL DEFAULT 'Lagos',
        address text,
        "contactPerson" varchar(120),
        phone varchar(64),
        email varchar(160),
        website varchar(200),
        "logoUrl" text,
        notes text,
        "isActive" boolean NOT NULL DEFAULT true,
        "isVerified" boolean NOT NULL DEFAULT true,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now()
      );
    `);

    await this.dataSource.query(`
      DO $$
      BEGIN
        ALTER TYPE "work_orders_type_enum" ADD VALUE IF NOT EXISTS 'BREAKDOWN';
      EXCEPTION
        WHEN undefined_object THEN NULL;
      END $$;
    `);

    await this.dataSource.query(`
      ALTER TABLE work_orders
        ADD COLUMN IF NOT EXISTS "vendorToken" varchar(96),
        ADD COLUMN IF NOT EXISTS "vendorTokenExpiresAt" timestamp,
        ADD COLUMN IF NOT EXISTS "vendorEmail" varchar(160),
        ADD COLUMN IF NOT EXISTS "vendorPhone" varchar(64),
        ADD COLUMN IF NOT EXISTS "vendorStatus" varchar(32),
        ADD COLUMN IF NOT EXISTS "vendorQuotedCost" double precision,
        ADD COLUMN IF NOT EXISTS "vendorNotes" text,
        ADD COLUMN IF NOT EXISTS "vendorInvoiceRef" varchar(120),
        ADD COLUMN IF NOT EXISTS "vendorDispatchedAt" timestamp,
        ADD COLUMN IF NOT EXISTS "vendorRespondedAt" timestamp,
        ADD COLUMN IF NOT EXISTS "isBreakdown" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "breakdownCategory" varchar(64),
        ADD COLUMN IF NOT EXISTS "breakdownLat" double precision,
        ADD COLUMN IF NOT EXISTS "breakdownLng" double precision,
        ADD COLUMN IF NOT EXISTS "breakdownAddress" text,
        ADD COLUMN IF NOT EXISTS "requiresTowing" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "towStatus" varchar(32),
        ADD COLUMN IF NOT EXISTS "dropoffWorkshop" varchar(180),
        ADD COLUMN IF NOT EXISTS "dropoffAddress" text,
        ADD COLUMN IF NOT EXISTS "driverPhone" varchar(64),
        ADD COLUMN IF NOT EXISTS "towDeliveredAt" timestamp,
        ADD COLUMN IF NOT EXISTS "linkedRepairWorkOrderId" uuid;
    `);

    await this.dataSource.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_work_orders_vendor_token
      ON work_orders ("vendorToken")
      WHERE "vendorToken" IS NOT NULL;
    `);

    await this.dataSource.query(`
      ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS "lastServiceDate" timestamp;
    `);

    const count = await this.vendorRepo.count();
    if (count === 0) {
      this.logger.log('Seeding default ESN Maintenance Vendors directory...');
      const entities = DEFAULT_SEED_VENDORS.map((v) => this.vendorRepo.create(v));
      await this.vendorRepo.save(entities);
    }
  }

  // ── Admin Directory CRUD ────────────────────────────────────────────────────

  async findAll(includeInactive = true): Promise<MaintenanceVendor[]> {
    return this.vendorRepo.find({
      where: includeInactive ? {} : { isActive: true },
      order: { isActive: 'DESC', isVerified: 'DESC', name: 'ASC' },
    });
  }

  async getActiveDirectory() {
    const rows = await this.findAll(false);
    return rows.map((v) => ({
      id: v.id,
      name: v.name,
      specialty: v.specialty,
      city: v.city,
      address: v.address || undefined,
      contactPerson: v.contactPerson || undefined,
      phone: v.phone || undefined,
      email: v.email || undefined,
      website: v.website || undefined,
      logoUrl: v.logoUrl || undefined,
      isVerified: v.isVerified,
      source: 'esn' as const,
    }));
  }

  async create(dto: CreateMaintenanceVendorDto): Promise<MaintenanceVendor> {
    if (!dto?.name?.trim()) {
      throw new BadRequestException('Vendor name is required');
    }
    const entity = this.vendorRepo.create({
      name: dto.name.trim(),
      specialty: dto.specialty?.trim() || 'General Mechanical & Fleet',
      city: dto.city?.trim() || 'Lagos',
      address: dto.address?.trim() || null,
      contactPerson: dto.contactPerson?.trim() || null,
      phone: dto.phone?.trim() || null,
      email: dto.email?.trim() || null,
      website: dto.website?.trim() || null,
      notes: dto.notes?.trim() || null,
      isActive: dto.isActive !== undefined ? Boolean(dto.isActive) : true,
      isVerified: dto.isVerified !== undefined ? Boolean(dto.isVerified) : true,
    });
    return this.vendorRepo.save(entity);
  }

  async update(id: string, dto: Partial<CreateMaintenanceVendorDto>): Promise<MaintenanceVendor> {
    const existing = await this.vendorRepo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException('Maintenance vendor not found');

    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.specialty !== undefined) existing.specialty = dto.specialty.trim() || existing.specialty;
    if (dto.city !== undefined) existing.city = dto.city.trim() || existing.city;
    if (dto.address !== undefined) existing.address = dto.address?.trim() || null;
    if (dto.contactPerson !== undefined) existing.contactPerson = dto.contactPerson?.trim() || null;
    if (dto.phone !== undefined) existing.phone = dto.phone?.trim() || null;
    if (dto.email !== undefined) existing.email = dto.email?.trim() || null;
    if (dto.website !== undefined) existing.website = dto.website?.trim() || null;
    if (dto.notes !== undefined) existing.notes = dto.notes?.trim() || null;
    if (dto.isActive !== undefined) existing.isActive = Boolean(dto.isActive);
    if (dto.isVerified !== undefined) existing.isVerified = Boolean(dto.isVerified);

    return this.vendorRepo.save(existing);
  }

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const existing = await this.vendorRepo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException('Maintenance vendor not found');
    if (existing.logoUrl) {
      await this.storageService.deleteLogo(existing.logoUrl).catch(() => {});
    }
    await this.vendorRepo.remove(existing);
    return { deleted: true, id };
  }

  async uploadLogo(id: string, file: { buffer: Buffer; originalname: string; mimetype: string }): Promise<{ logoUrl: string; vendor: MaintenanceVendor }> {
    const existing = await this.vendorRepo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException('Maintenance vendor not found');
    if (!file) throw new BadRequestException('No logo file uploaded');

    if (existing.logoUrl) {
      await this.storageService.deleteLogo(existing.logoUrl).catch(() => {});
    }
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const filename = `vendor-${uniqueSuffix}${extname(file.originalname)}`;
    const logoUrl = await this.storageService.uploadLogo(file.buffer, filename, file.mimetype);
    existing.logoUrl = logoUrl;
    const vendor = await this.vendorRepo.save(existing);
    return { logoUrl, vendor };
  }

  private getVendorPortalUrl(): string {
    if (process.env.VENDOR_PORTAL_URL) {
      return process.env.VENDOR_PORTAL_URL.replace(/\/$/, '');
    }
    const fe = (process.env.FRONTEND_URL || process.env.CLIENT_PORTAL_URL || '').toLowerCase();
    return fe.includes('staging')
      ? 'https://staging-vendor.energysmartng.com'
      : 'https://vendor.energysmartng.com';
  }

  /**
   * Automatically alert a maintenance vendor (SMS + Email) whenever a new work order
   * is created or assigned to them, calling their attention to Accept or Reject on the Vendor Portal.
   */
  async notifyVendorNewWorkOrder(
    companyId: string,
    workOrderId: string,
    opts?: { sendEmail?: boolean; sendSms?: boolean },
  ): Promise<{ smsSent: boolean; emailSent: boolean; vendorPhone: string | null; vendorEmail: string | null }> {
    const wo = await this.workOrderRepo.findOne({
      where: { id: workOrderId, companyId },
      relations: ['vehicle'],
    });
    if (!wo) return { smsSent: false, emailSent: false, vendorPhone: null, vendorEmail: null };

    const targetName = (wo.serviceCenter || '').trim();
    if (!targetName && !wo.vendorId && !wo.vendorEmail && !wo.vendorPhone) {
      return { smsSent: false, emailSent: false, vendorPhone: null, vendorEmail: null };
    }

    const company = await this.companyRepo.findOne({ where: { id: companyId } });
    let resolvedEmail = wo.vendorEmail?.trim() || null;
    let resolvedPhone = wo.vendorPhone?.trim() || null;
    let resolvedVendorId = (wo as any).vendorId || null;

    // Match against global maintenance_vendors directory
    let matchedVendor: MaintenanceVendor | null = null;
    if (resolvedVendorId) {
      matchedVendor = await this.vendorRepo.findOne({ where: { id: resolvedVendorId } });
    }
    if (!matchedVendor && targetName) {
      const globalVendors = await this.vendorRepo.find({ where: { isActive: true } });
      matchedVendor =
        globalVendors.find((v) => v.name.trim().toLowerCase() === targetName.toLowerCase()) || null;
    }
    if (matchedVendor) {
      resolvedVendorId = matchedVendor.id;
      if (!resolvedEmail && matchedVendor.email) resolvedEmail = matchedVendor.email.trim();
      if (!resolvedPhone && matchedVendor.phone) resolvedPhone = matchedVendor.phone.trim();
    }

    // Fallback to company's saved maintenanceVendors preferences
    if ((!resolvedEmail || !resolvedPhone) && targetName) {
      const savedVendors: any[] = Array.isArray((company?.preferences as any)?.maintenanceVendors)
        ? (company?.preferences as any).maintenanceVendors
        : [];
      const companyMatch = savedVendors.find(
        (v) => (v?.name || '').trim().toLowerCase() === targetName.toLowerCase(),
      );
      if (companyMatch) {
        if (!resolvedEmail && companyMatch.email) resolvedEmail = String(companyMatch.email).trim();
        if (!resolvedPhone && companyMatch.phone) resolvedPhone = String(companyMatch.phone).trim();
      }
    }

    // Also collect any active vendor_portal_accounts emails for this vendorId
    const emailTargets = new Set<string>();
    if (resolvedEmail) emailTargets.add(resolvedEmail.toLowerCase());
    if (resolvedVendorId) {
      const accRows = await this.dataSource
        .query(`SELECT email FROM "vendor_portal_accounts" WHERE "vendorId" = $1 AND "isActive" = true`, [resolvedVendorId])
        .catch(() => []);
      for (const r of accRows) {
        if (r?.email) emailTargets.add(String(r.email).trim().toLowerCase());
      }
    }

    // Persist resolved vendorId / contact & mark DISPATCHED if new
    let dirty = false;
    if (resolvedVendorId && !(wo as any).vendorId) {
      (wo as any).vendorId = resolvedVendorId;
      dirty = true;
    }
    if (resolvedEmail && !wo.vendorEmail) {
      wo.vendorEmail = resolvedEmail;
      dirty = true;
    }
    if (resolvedPhone && !wo.vendorPhone) {
      wo.vendorPhone = resolvedPhone;
      dirty = true;
    }
    if (!wo.vendorStatus) {
      wo.vendorStatus = 'DISPATCHED';
      wo.vendorDispatchedAt = new Date();
      dirty = true;
    }
    if (dirty) {
      await this.workOrderRepo.save(wo);
    }

    const vendorPortalUrl = this.getVendorPortalUrl();
    const plate = wo.vehicle?.plateNumber || 'Fleet Vehicle';
    const vehicleDesc = [wo.vehicle?.make, wo.vehicle?.model, wo.vehicle?.year].filter(Boolean).join(' ');
    const clientName = company?.legalName || 'An ESN FleetOS Client';

    // 1. Send SMS alert via Termii calling vendor's attention to Accept or Reject on Vendor Portal
    let smsSent = false;
    if (resolvedPhone && opts?.sendSms !== false && this.alertNotificationService.isSmsConfigured()) {
      const smsBody = `FleetOS New Work Order: ${clientName} assigned "${wo.title}" for ${plate}${vehicleDesc ? ` (${vehicleDesc})` : ''}. Log in to the Vendor Portal to Accept or Reject: ${vendorPortalUrl}`;
      const smsRes = await this.alertNotificationService.sendSms(resolvedPhone, smsBody);
      smsSent = Boolean(smsRes?.ok);
      if (!smsSent) {
        this.logger.warn(`Vendor work order SMS failed for ${resolvedPhone}: ${smsRes?.detail || 'unknown error'}`);
      }
    }

    // 2. Send Email alert directing vendor to Accept or Reject on Vendor Portal
    let emailSent = false;
    if (emailTargets.size > 0 && opts?.sendEmail !== false) {
      const sched = wo.scheduledDate
        ? new Date(wo.scheduledDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'As soon as possible';
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; background: #ffffff;">
          <div style="background: #0f172a; padding: 24px 28px; color: #ffffff;">
            <p style="margin: 0 0 4px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #fb923c; font-weight: 700;">ESN FleetOS • Vendor Portal Alert</p>
            <h1 style="margin: 0; font-size: 20px; font-weight: 700;">New Work Order — Action Required</h1>
          </div>
          <div style="padding: 28px; color: #334155; line-height: 1.6;">
            <p style="margin-top: 0;">Hello <strong>${targetName || matchedVendor?.name || 'Workshop Partner'}</strong>,</p>
            <p><strong>${clientName}</strong> has assigned a new vehicle maintenance work order to your workshop. Please review and <strong>Accept or Reject</strong> it on the Vendor Portal.</p>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; margin: 20px 0;">
              <p style="margin: 4px 0;"><strong>Work Order:</strong> ${wo.title}</p>
              <p style="margin: 4px 0;"><strong>Type:</strong> ${wo.type}</p>
              <p style="margin: 4px 0;"><strong>Vehicle:</strong> ${plate}${vehicleDesc ? ` (${vehicleDesc})` : ''}</p>
              <p style="margin: 4px 0;"><strong>Scheduled Date:</strong> ${sched}</p>
              ${wo.description ? `<p style="margin: 8px 0 0 0;"><strong>Details:</strong> ${wo.description}</p>` : ''}
            </div>
            <div style="text-align: center; margin: 28px 0;">
              <a href="${vendorPortalUrl}" style="background: #ea580c; color: #ffffff; padding: 13px 28px; border-radius: 8px; text-decoration: none; font-weight: 700; display: inline-block;">Open Vendor Portal to Accept / Reject</a>
            </div>
            <p style="font-size: 12px; color: #64748b; word-break: break-all;">Vendor Portal: <a href="${vendorPortalUrl}" style="color: #ea580c;">${vendorPortalUrl}</a></p>
          </div>
        </div>
      `;
      for (const email of emailTargets) {
        try {
          await this.emailService.sendMail(
            email,
            `[New Work Order] Accept or Reject: ${wo.title} — ${plate} (${clientName})`,
            html,
          );
          emailSent = true;
        } catch (err: any) {
          this.logger.warn(`Failed to send new work order alert email to ${email}: ${err?.message}`);
        }
      }
    }

    return { smsSent, emailSent, vendorPhone: resolvedPhone, vendorEmail: resolvedEmail };
  }

  // ── Magic-Link Work Order Dispatch ──────────────────────────────────────────

  async dispatchWorkOrder(companyId: string, workOrderId: string, dto: DispatchWorkOrderDto) {
    const wo = await this.workOrderRepo.findOne({
      where: { id: workOrderId, companyId },
      relations: ['vehicle'],
    });
    if (!wo) throw new NotFoundException('Work order not found');

    const company = await this.companyRepo.findOne({ where: { id: companyId } });
    const targetName = (dto.vendorName || wo.serviceCenter || '').trim();

    let resolvedEmail = dto.vendorEmail?.trim() || wo.vendorEmail || null;
    let resolvedPhone = dto.vendorPhone?.trim() || wo.vendorPhone || null;

    // Auto-resolve vendor contact from company's saved vendors or ESN global directory
    if ((!resolvedEmail || !resolvedPhone || !(wo as any).vendorId) && targetName) {
      const savedVendors: any[] = Array.isArray((company?.preferences as any)?.maintenanceVendors)
        ? (company?.preferences as any).maintenanceVendors
        : [];
      const companyMatch = savedVendors.find(
        (v) => (v?.name || '').trim().toLowerCase() === targetName.toLowerCase(),
      );
      if (companyMatch) {
        if (!resolvedEmail && companyMatch.email) resolvedEmail = companyMatch.email;
        if (!resolvedPhone && companyMatch.phone) resolvedPhone = companyMatch.phone;
      }

      const globalVendors = await this.vendorRepo.find({ where: { isActive: true } });
      const globalMatch = globalVendors.find(
        (v) => v.name.trim().toLowerCase() === targetName.toLowerCase(),
      );
      if (globalMatch) {
        (wo as any).vendorId = globalMatch.id;
        if (!resolvedEmail && globalMatch.email) resolvedEmail = globalMatch.email;
        if (!resolvedPhone && globalMatch.phone) resolvedPhone = globalMatch.phone;
      }
    }

    if (targetName) wo.serviceCenter = targetName;
    wo.vendorEmail = resolvedEmail;
    wo.vendorPhone = resolvedPhone;

    // Reuse unexpired token or generate a new 32-byte hex token
    const now = new Date();
    if (!wo.vendorToken || !wo.vendorTokenExpiresAt || wo.vendorTokenExpiresAt < now) {
      wo.vendorToken = crypto.randomBytes(24).toString('hex');
    }
    wo.vendorTokenExpiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000); // 14 days
    if (!wo.vendorStatus || wo.vendorStatus === 'DECLINED') {
      wo.vendorStatus = 'DISPATCHED';
    }
    wo.vendorDispatchedAt = now;

    const saved = await this.workOrderRepo.save(wo);
    const clientBase = (process.env.CLIENT_PORTAL_URL || 'https://client.energysmartng.com').replace(/\/$/, '');
    const magicLink = `${clientBase}/vendor-job/${saved.vendorToken}`;

    // Send SMS + Email calling vendor's attention to Accept or Reject on Vendor Portal
    const alertRes = await this.notifyVendorNewWorkOrder(companyId, saved.id, {
      sendEmail: dto.sendEmail !== false,
      sendSms: true,
    });

    return {
      workOrder: saved,
      magicLink,
      vendorPortalUrl: this.getVendorPortalUrl(),
      emailSent: alertRes.emailSent,
      smsSent: alertRes.smsSent,
      vendorEmail: alertRes.vendorEmail || resolvedEmail,
      vendorPhone: alertRes.vendorPhone || resolvedPhone,
    };
  }

  // ── Public Token-Gated Vendor Job Card ──────────────────────────────────────

  async getPublicVendorJob(token: string) {
    if (!token || token.length < 16) {
      throw new NotFoundException('Invalid job card link');
    }
    const wo = await this.workOrderRepo.findOne({
      where: { vendorToken: token },
      relations: ['vehicle'],
    });
    if (!wo) throw new NotFoundException('Job card not found or link has been revoked');

    const isExpired = Boolean(wo.vendorTokenExpiresAt && wo.vendorTokenExpiresAt < new Date());
    const company = await this.companyRepo.findOne({ where: { id: wo.companyId } });

    const pickupLat = wo.breakdownLat ?? (wo.vehicle?.lastLatitude != null ? Number(wo.vehicle.lastLatitude) : null);
    const pickupLng = wo.breakdownLng ?? (wo.vehicle?.lastLongitude != null ? Number(wo.vehicle.lastLongitude) : null);
    const googleMapsPickupUrl =
      pickupLat != null && pickupLng != null
        ? `https://www.google.com/maps/dir/?api=1&destination=${pickupLat},${pickupLng}`
        : null;

    return {
      id: wo.id,
      title: wo.title,
      type: wo.type,
      description: wo.description,
      status: wo.status,
      serviceCenter: wo.serviceCenter,
      scheduledDate: wo.scheduledDate,
      completedDate: wo.completedDate,
      cost: wo.cost,
      odometer: wo.odometer,
      vendorStatus: wo.vendorStatus || 'DISPATCHED',
      vendorQuotedCost: wo.vendorQuotedCost,
      vendorNotes: wo.vendorNotes,
      vendorInvoiceRef: wo.vendorInvoiceRef,
      vendorDispatchedAt: wo.vendorDispatchedAt,
      vendorRespondedAt: wo.vendorRespondedAt,
      isBreakdown: Boolean(wo.isBreakdown || wo.type === WorkOrderType.BREAKDOWN),
      breakdownCategory: wo.breakdownCategory || null,
      breakdownLat: pickupLat,
      breakdownLng: pickupLng,
      breakdownAddress: wo.breakdownAddress || (wo.vehicle as any)?.lastLocation || null,
      googleMapsPickupUrl,
      requiresTowing: Boolean(wo.requiresTowing),
      towStatus: wo.towStatus || null,
      dropoffWorkshop: wo.dropoffWorkshop || null,
      dropoffAddress: wo.dropoffAddress || null,
      driverPhone: wo.driverPhone || null,
      towDeliveredAt: wo.towDeliveredAt || null,
      linkedRepairWorkOrderId: wo.linkedRepairWorkOrderId || null,
      isExpired,
      expiresAt: wo.vendorTokenExpiresAt,
      vehicle: wo.vehicle
        ? {
            plateNumber: wo.vehicle.plateNumber,
            make: wo.vehicle.make,
            model: wo.vehicle.model,
            year: wo.vehicle.year,
            fuelType: (wo.vehicle as any).fuelType || null,
          }
        : null,
      company: company
        ? {
            name: company.legalName,
            logoUrl: company.logoUrl || null,
            contactEmail: company.contactEmail || null,
            contactPhone: company.contactPhone || null,
          }
        : null,
    };
  }

  async respondToVendorJob(token: string, dto: VendorJobResponseDto) {
    const wo = await this.workOrderRepo.findOne({
      where: { vendorToken: token },
      relations: ['vehicle'],
    });
    if (!wo) throw new NotFoundException('Job card not found');
    if (wo.vendorTokenExpiresAt && wo.vendorTokenExpiresAt < new Date()) {
      throw new BadRequestException('This job card link has expired. Please ask the fleet manager to re-dispatch.');
    }

    const action = dto?.action;
    const allowedActions = [
      'ACCEPT',
      'START',
      'COMPLETE',
      'DECLINE',
      'TOW_EN_ROUTE',
      'TOW_ARRIVED',
      'TOW_LOADED',
      'TOW_DELIVERED',
    ];
    if (!allowedActions.includes(action)) {
      throw new BadRequestException(
        'Invalid action. Must be ACCEPT, START, COMPLETE, DECLINE, TOW_EN_ROUTE, TOW_ARRIVED, TOW_LOADED, or TOW_DELIVERED.',
      );
    }

    const now = new Date();
    wo.vendorRespondedAt = now;

    if (dto.quotedCost !== undefined && dto.quotedCost !== null && !Number.isNaN(Number(dto.quotedCost))) {
      wo.vendorQuotedCost = Number(dto.quotedCost);
    }
    if (dto.invoiceRef !== undefined) {
      wo.vendorInvoiceRef = dto.invoiceRef?.trim() || null;
    }
    if (dto.notes !== undefined) {
      wo.vendorNotes = dto.notes?.trim() || null;
    }

    if (action === 'ACCEPT') {
      wo.vendorStatus = 'ACCEPTED';
      if (wo.requiresTowing && (!wo.towStatus || wo.towStatus === 'REQUESTED' || wo.towStatus === 'DISPATCHED')) {
        wo.towStatus = 'DISPATCHED';
      }
      if (wo.status === WorkOrderStatus.PENDING) {
        wo.status = WorkOrderStatus.IN_PROGRESS;
      }
      if (wo.vendorQuotedCost && !wo.cost) {
        wo.cost = wo.vendorQuotedCost;
      }
    } else if (action === 'START') {
      wo.vendorStatus = 'IN_PROGRESS';
      wo.status = WorkOrderStatus.IN_PROGRESS;
    } else if (action === 'TOW_EN_ROUTE') {
      wo.towStatus = 'EN_ROUTE';
      wo.vendorStatus = 'IN_PROGRESS';
      wo.status = WorkOrderStatus.IN_PROGRESS;
    } else if (action === 'TOW_ARRIVED') {
      wo.towStatus = 'ARRIVED';
      wo.vendorStatus = 'IN_PROGRESS';
      wo.status = WorkOrderStatus.IN_PROGRESS;
    } else if (action === 'TOW_LOADED') {
      wo.towStatus = 'LOADED';
      wo.vendorStatus = 'IN_PROGRESS';
      wo.status = WorkOrderStatus.IN_PROGRESS;
    } else if (action === 'TOW_DELIVERED') {
      wo.towStatus = 'DELIVERED';
      wo.towDeliveredAt = now;
      wo.vendorStatus = 'COMPLETED';
      wo.status = WorkOrderStatus.COMPLETED;
      wo.completedDate = now;
      if (dto.finalCost !== undefined && dto.finalCost !== null && !Number.isNaN(Number(dto.finalCost))) {
        wo.cost = Number(dto.finalCost);
      } else if (wo.vendorQuotedCost && !wo.cost) {
        wo.cost = wo.vendorQuotedCost;
      }

      // Auto-handoff: open a linked CORRECTIVE repair work order at the drop-off workshop
      if (wo.dropoffWorkshop && !wo.linkedRepairWorkOrderId) {
        try {
          const repairWo = this.workOrderRepo.create({
            vehicleId: wo.vehicleId,
            companyId: wo.companyId,
            type: WorkOrderType.CORRECTIVE,
            status: WorkOrderStatus.PENDING,
            title: `Post-Tow Repair: ${wo.breakdownCategory || wo.title}`,
            description: `Vehicle delivered via tow truck (${wo.serviceCenter || 'Tow Partner'}) on ${now.toLocaleString()}.\nBreakdown location: ${wo.breakdownAddress || 'GPS logged'}.\nOriginal report: ${wo.description || wo.title}`,
            serviceCenter: wo.dropoffWorkshop,
            scheduledDate: now,
            odometer: wo.odometer,
            isBreakdown: true,
            breakdownCategory: wo.breakdownCategory,
            breakdownLat: wo.breakdownLat,
            breakdownLng: wo.breakdownLng,
            breakdownAddress: wo.breakdownAddress,
          });
          const savedRepair = await this.workOrderRepo.save(repairWo);
          wo.linkedRepairWorkOrderId = savedRepair.id;
        } catch (handoffErr: any) {
          this.logger.warn(`Auto-handoff repair work order creation warning: ${handoffErr?.message}`);
        }
      }
    } else if (action === 'COMPLETE') {
      wo.vendorStatus = 'COMPLETED';
      wo.status = WorkOrderStatus.COMPLETED;
      wo.completedDate = now;
      if (dto.finalCost !== undefined && dto.finalCost !== null && !Number.isNaN(Number(dto.finalCost))) {
        wo.cost = Number(dto.finalCost);
      } else if (wo.vendorQuotedCost && !wo.cost) {
        wo.cost = wo.vendorQuotedCost;
      }
    } else if (action === 'DECLINE') {
      wo.vendorStatus = 'DECLINED';
      if (wo.requiresTowing) wo.towStatus = 'CANCELLED';
      wo.status = WorkOrderStatus.PENDING;
    }

    await this.workOrderRepo.save(wo);

    // Notify client company by email (non-blocking)
    const company = await this.companyRepo.findOne({ where: { id: wo.companyId } });
    if (company?.contactEmail) {
      const actionLabel: Record<string, string> = {
        ACCEPT: 'Accepted Work Order',
        START: 'Started Maintenance Work',
        COMPLETE: 'Marked Work Order Completed',
        DECLINE: 'Declined Work Order',
        TOW_EN_ROUTE: 'Tow Truck En Route to Breakdown',
        TOW_ARRIVED: 'Tow Truck Arrived at Vehicle',
        TOW_LOADED: 'Vehicle Loaded on Tow Truck',
        TOW_DELIVERED: 'Vehicle Delivered to Workshop',
      };
      const plate = wo.vehicle?.plateNumber || 'Fleet Vehicle';
      const costLine = wo.cost ? `<p style="margin: 4px 0;"><strong>Cost / Quote:</strong> ₦${Number(wo.cost).toLocaleString()}</p>` : '';
      const invLine = wo.vendorInvoiceRef ? `<p style="margin: 4px 0;"><strong>Invoice / Job Ref:</strong> ${wo.vendorInvoiceRef}</p>` : '';
      const notesLine = wo.vendorNotes ? `<p style="margin: 4px 0;"><strong>Vendor Notes:</strong> ${wo.vendorNotes}</p>` : '';

      this.emailService
        .sendMail(
          company.contactEmail,
          `[Maintenance Update] ${wo.serviceCenter || 'Vendor'} ${actionLabel[action]} — ${plate}`,
          `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
              <div style="background: #0f172a; color: #fff; padding: 20px 24px;">
                <p style="margin: 0 0 4px 0; font-size: 11px; text-transform: uppercase; color: #fb923c; font-weight: 700;">ESN FleetOS • Vendor Update</p>
                <h2 style="margin: 0; font-size: 18px;">${wo.serviceCenter || 'Maintenance Vendor'}: ${actionLabel[action]}</h2>
              </div>
              <div style="padding: 24px; color: #334155;">
                <p style="margin: 4px 0;"><strong>Work Order:</strong> ${wo.title}</p>
                <p style="margin: 4px 0;"><strong>Vehicle:</strong> ${plate}</p>
                <p style="margin: 4px 0;"><strong>Status:</strong> ${wo.vendorStatus}</p>
                ${costLine}
                ${invLine}
                ${notesLine}
              </div>
            </div>
          `,
        )
        .catch((err) => this.logger.warn(`Failed to notify client of vendor update: ${err?.message}`));
    }

    return this.getPublicVendorJob(token);
  }
}
