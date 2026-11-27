import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Vehicle } from './entities/vehicle.entity';
import { Company } from '../users/entities/company.entity';
import { User } from '../users/entities/user.entity';
import { EmailService } from '../email/email.service';
import { AlertNotificationService } from '../email/alert-notification.service';

export interface MaintenanceDueItem {
  vehicleId: string;
  plateNumber: string;
  make: string;
  model: string;
  region: string | null;
  currentMileage: number;
  nextServiceOdometer: number;
  kmRemaining: number;
  daysSinceLastService: number | null;
  tier: 'OVERDUE' | 'DUE_SOON';
  reason: string;
}

@Injectable()
export class MaintenanceAlertsService implements OnModuleInit {
  private readonly logger = new Logger(MaintenanceAlertsService.name);
  private readonly DUE_SOON_KM = 500;
  private readonly TIME_INTERVAL_DAYS = 180;
  private readonly COOLDOWN_DAYS = 7;

  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly emailService: EmailService,
    private readonly alertNotificationService: AlertNotificationService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "maintenance_alert_logs" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "companyId" uuid NOT NULL,
          "vehicleId" uuid NOT NULL,
          "tier" varchar(24) NOT NULL,
          "emailsSent" integer NOT NULL DEFAULT 0,
          "smsSent" integer NOT NULL DEFAULT 0,
          "createdAt" timestamp NOT NULL DEFAULT now()
        );
      `);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "idx_maint_alerts_veh" ON "maintenance_alert_logs" ("vehicleId", "tier", "createdAt");`);
    } catch (err: any) {
      this.logger.warn(`maintenance_alert_logs auto-migration notice: ${err?.message}`);
    }
  }

  // Runs every day at 07:00 UTC (08:00 AM WAT)
  @Cron('0 7 * * *')
  async handleDailyMaintenanceCheck() {
    this.logger.log('Running daily 08:00 WAT vehicle maintenance due alert scan...');
    try {
      const result = await this.scanAndNotifyAllCompanies(false);
      this.logger.log(
        `Daily maintenance scan complete: ${result.vehiclesDue} vehicles due, ${result.emailsSent} emails, ${result.smsSent} SMS sent.`,
      );
    } catch (err: any) {
      this.logger.error(`Daily maintenance scan failed: ${err?.message}`);
    }
  }

  evaluateVehicle(v: Vehicle): MaintenanceDueItem | null {
    const interval = Number(v.serviceInterval || 5000);
    const lastOdo = Number(v.lastServiceOdometer || v.baseOdometer || 0);
    const currentOdo = Number(v.currentMileage || 0);
    const nextServiceOdo = lastOdo + interval;
    const kmRemaining = Math.round(nextServiceOdo - currentOdo);

    let daysSinceLastService: number | null = null;
    if (v.lastServiceDate) {
      const d = new Date(v.lastServiceDate);
      if (!Number.isNaN(d.getTime())) {
        daysSinceLastService = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
      }
    }

    const overdueByKm = currentOdo > 0 && kmRemaining <= 0;
    const dueSoonByKm = currentOdo > 0 && kmRemaining > 0 && kmRemaining <= this.DUE_SOON_KM;
    const overdueByTime = daysSinceLastService !== null && daysSinceLastService >= this.TIME_INTERVAL_DAYS;
    const dueSoonByTime = daysSinceLastService !== null && daysSinceLastService >= this.TIME_INTERVAL_DAYS - 14 && daysSinceLastService < this.TIME_INTERVAL_DAYS;

    if (!overdueByKm && !dueSoonByKm && !overdueByTime && !dueSoonByTime) {
      return null;
    }

    const tier: 'OVERDUE' | 'DUE_SOON' = overdueByKm || overdueByTime ? 'OVERDUE' : 'DUE_SOON';
    const reasons: string[] = [];
    if (overdueByKm) reasons.push(`Overdue by ${Math.abs(kmRemaining).toLocaleString()} km`);
    else if (dueSoonByKm) reasons.push(`Due in ${kmRemaining.toLocaleString()} km`);
    if (overdueByTime && daysSinceLastService !== null) reasons.push(`${daysSinceLastService} days since last service`);
    else if (dueSoonByTime && daysSinceLastService !== null) reasons.push(`${this.TIME_INTERVAL_DAYS - daysSinceLastService} days until 6-month service`);

    return {
      vehicleId: v.id,
      plateNumber: v.plateNumber,
      make: v.make || '',
      model: v.model || '',
      region: v.region || null,
      currentMileage: Math.round(currentOdo),
      nextServiceOdometer: Math.round(nextServiceOdo),
      kmRemaining,
      daysSinceLastService,
      tier,
      reason: reasons.join(' • '),
    };
  }

  private async isRecentlyAlerted(vehicleId: string, tier: string): Promise<boolean> {
    const cutoff = new Date(Date.now() - this.COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const rows = await this.dataSource.query(
      `SELECT id FROM "maintenance_alert_logs" WHERE "vehicleId" = $1 AND "tier" = $2 AND "createdAt" >= $3 LIMIT 1`,
      [vehicleId, tier, cutoff],
    );
    return rows.length > 0;
  }

  async scanAndNotifyCompany(companyId: string, force = false, dryRun = false) {
    const [company, vehicles, users] = await Promise.all([
      this.companyRepo.findOne({ where: { id: companyId } }),
      this.vehicleRepo.find({ where: { companyId } }),
      this.userRepo.find({ where: { companyId, isActive: true } }),
    ]);

    if (!company) {
      return { companyId, vehiclesDue: 0, emailsSent: 0, smsSent: 0, items: [] as any[] };
    }

    const { preferences } = await this.alertNotificationService.getPreferences(companyId);
    if (!force && preferences.maintenanceAlerts === false) {
      return { companyId, vehiclesDue: 0, emailsSent: 0, smsSent: 0, skipped: 'Maintenance alerts disabled', items: [] };
    }

    const dueItems: MaintenanceDueItem[] = [];
    for (const v of vehicles) {
      const item = this.evaluateVehicle(v);
      if (item) dueItems.push(item);
    }

    let emailsSent = 0;
    let smsSent = 0;
    const processed: Array<MaintenanceDueItem & { notified: boolean; recipientEmails: string[]; recipientPhones: string[] }> = [];
    const portalUrl = (this.configService.get<string>('FRONTEND_URL') || 'https://client.energysmartng.com').replace(/\/$/, '') + '/vehicle-maintenance';

    for (const item of dueItems) {
      if (!force && !dryRun && (await this.isRecentlyAlerted(item.vehicleId, item.tier))) {
        processed.push({ ...item, notified: false, recipientEmails: [], recipientPhones: [] });
        continue;
      }

      // Route to HQ Fleet Admins, Compliance & Safety, Operations, and matching Regional Manager
      const emailSet = new Set<string>();
      const phoneSet = new Set<string>();

      if (company.contactEmail) emailSet.add(company.contactEmail.trim().toLowerCase());
      if (company.contactPhone) phoneSet.add(company.contactPhone.trim());
      (preferences.alertEmails || []).forEach((e) => emailSet.add(e.trim().toLowerCase()));
      (preferences.alertPhones || []).forEach((p) => phoneSet.add(p.trim()));

      for (const u of users) {
        const role = (u as any).accessRole || 'HQ_ADMIN';
        const isHqOps = ['HQ_ADMIN', 'COMPLIANCE_SAFETY', 'OPERATIONS'].includes(role);
        const isMatchingRegional =
          role === 'REGIONAL_MANAGER' &&
          item.region &&
          u.region &&
          u.region.toLowerCase() === item.region.toLowerCase();

        if (isHqOps || isMatchingRegional) {
          if (u.email) emailSet.add(u.email.trim().toLowerCase());
          if (u.phoneNumber) phoneSet.add(u.phoneNumber.trim());
        }
      }

      const recipientEmails = Array.from(emailSet);
      const recipientPhones = Array.from(phoneSet);

      if (!dryRun) {
        let itemEmails = 0;
        let itemSms = 0;
        const label = `${item.make} ${item.model}`.trim() || 'Vehicle';
        const tag = item.tier === 'OVERDUE' ? 'OVERDUE' : 'DUE SOON';
        const subject = `[FleetOS ${tag}] Maintenance Alert: ${item.plateNumber}${item.region ? ` (${item.region})` : ''}`;
        const html = `
          <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
            <div style="background:${item.tier === 'OVERDUE' ? '#dc2626' : '#d97706'};color:#fff;padding:18px 24px;">
              <h2 style="margin:0;font-size:18px;">Vehicle Maintenance ${tag}</h2>
              <p style="margin:4px 0 0;font-size:13px;opacity:0.9;">${company.legalName}</p>
            </div>
            <div style="padding:24px;color:#111827;font-size:14px;line-height:1.6;">
              <p style="margin-top:0;"><strong>${item.plateNumber}</strong> (${label}${item.region ? ` • ${item.region}` : ''}) requires scheduled maintenance.</p>
              <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;">
                <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Status</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:700;">${item.reason}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Current Odometer</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${item.currentMileage.toLocaleString()} km</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280;">Next Service Target</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${item.nextServiceOdometer.toLocaleString()} km</td></tr>
              </table>
              <a href="${portalUrl}" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:13px;">Schedule Workshop Service in FleetOS →</a>
            </div>
          </div>
        `;

        if (preferences.emailEnabled !== false) {
          for (const email of recipientEmails) {
            const ok = await this.emailService.sendMail(email, subject, html).catch(() => false);
            if (ok !== false) {
              itemEmails++;
              emailsSent++;
            }
          }
        }

        const duePhrase = item.tier === 'OVERDUE' ? 'OVERDUE for maintenance' : 'DUE for maintenance';
        const smsText = `FleetOS Alert: Vehicle ${item.plateNumber} (${label}${item.region ? ', ' + item.region : ''}) is ${duePhrase} (${item.reason}). Odometer: ${item.currentMileage.toLocaleString()} km. Please schedule service on FleetOS.`;
        if (preferences.smsEnabled !== false && this.alertNotificationService.isSmsConfigured()) {
          for (const phone of recipientPhones) {
            const res = await this.alertNotificationService.sendSms(phone, smsText);
            if (res.ok) {
              itemSms++;
              smsSent++;
            }
          }
        }

        await this.dataSource.query(
          `INSERT INTO "maintenance_alert_logs" ("companyId", "vehicleId", "tier", "emailsSent", "smsSent") VALUES ($1, $2, $3, $4, $5)`,
          [companyId, item.vehicleId, item.tier, itemEmails, itemSms],
        ).catch(() => {});
      }

      processed.push({ ...item, notified: !dryRun, recipientEmails, recipientPhones });
    }

    return {
      companyId,
      vehiclesDue: dueItems.length,
      emailsSent,
      smsSent,
      dryRun,
      items: processed,
    };
  }

  async scanAndNotifyAllCompanies(force = false) {
    const companies = await this.companyRepo.find();
    let vehiclesDue = 0;
    let emailsSent = 0;
    let smsSent = 0;
    for (const c of companies) {
      const r = await this.scanAndNotifyCompany(c.id, force, false);
      vehiclesDue += r.vehiclesDue;
      emailsSent += r.emailsSent;
      smsSent += r.smsSent;
    }
    return { companiesScanned: companies.length, vehiclesDue, emailsSent, smsSent };
  }
}
