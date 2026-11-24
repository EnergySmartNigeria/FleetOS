import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { Company } from '../users/entities/company.entity';

export interface CompanyNotificationPreferences {
  emailEnabled: boolean;
  smsEnabled: boolean;
  lowBalanceAlerts: boolean;
  transactionAlerts: boolean;
  maintenanceAlerts: boolean;
  fuelTheftAlerts: boolean;
  fraudDetectionAlerts: boolean;
  deviceTamperAlerts: boolean;
  safetyAlarmAlerts: boolean;
  alertEmails: string[];
  alertPhones: string[];
}

export type AlertCategory =
  | 'device_tamper'
  | 'fuel_theft'
  | 'fraud'
  | 'low_balance'
  | 'safety_alarm'
  | 'maintenance'
  | 'transaction'
  | 'test';

export interface DispatchAlertPayload {
  companyId: string;
  category: AlertCategory;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  title: string;
  description: string;
  vehicleId?: string | null;
  vehiclePlate?: string | null;
  driverName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  timestamp?: Date;
  bypassCooldown?: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: CompanyNotificationPreferences = {
  emailEnabled: true,
  smsEnabled: false,
  lowBalanceAlerts: true,
  transactionAlerts: false,
  maintenanceAlerts: true,
  fuelTheftAlerts: true,
  fraudDetectionAlerts: true,
  deviceTamperAlerts: true,
  safetyAlarmAlerts: true,
  alertEmails: [],
  alertPhones: [],
};

@Injectable()
export class AlertNotificationService {
  private readonly logger = new Logger(AlertNotificationService.name);
  private readonly cooldownMap = new Map<string, number>();
  private readonly COOLDOWN_MS = 20 * 60 * 1000; // 20 minutes per vehicle + alert category

  constructor(
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  isSmsConfigured(): boolean {
    return Boolean(this.configService.get<string>('TERMII_API_KEY'));
  }

  private normalizePhone(raw: string): string | null {
    const digits = String(raw || '').replace(/[^0-9]/g, '');
    if (!digits) return null;
    if (digits.startsWith('0') && digits.length === 11) {
      return `234${digits.slice(1)}`;
    }
    if (digits.length >= 10) return digits;
    return null;
  }

  async getPreferences(companyId: string): Promise<{
    preferences: CompanyNotificationPreferences;
    defaultEmail: string | null;
    defaultPhone: string | null;
    smsProviderConfigured: boolean;
  }> {
    const company = await this.companyRepo.findOne({ where: { id: companyId } });
    const saved = company?.preferences?.notifications || {};
    const preferences: CompanyNotificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...saved,
      smsEnabled:
        saved.smsEnabled !== undefined
          ? Boolean(saved.smsEnabled)
          : Boolean(company?.contactPhone),
      alertEmails: Array.isArray(saved.alertEmails) ? saved.alertEmails : [],
      alertPhones: Array.isArray(saved.alertPhones) ? saved.alertPhones : [],
    };
    return {
      preferences,
      defaultEmail: company?.contactEmail || null,
      defaultPhone: company?.contactPhone || null,
      smsProviderConfigured: this.isSmsConfigured(),
    };
  }

  async savePreferences(
    companyId: string,
    patch: Partial<CompanyNotificationPreferences>,
  ): Promise<CompanyNotificationPreferences> {
    const company = await this.companyRepo.findOne({ where: { id: companyId } });
    const existingPrefs = company?.preferences || {};
    const current = { ...DEFAULT_NOTIFICATION_PREFS, ...(existingPrefs.notifications || {}) };

    const next: CompanyNotificationPreferences = {
      ...current,
      ...patch,
      alertEmails: Array.isArray(patch.alertEmails)
        ? patch.alertEmails.map((e) => e.trim()).filter(Boolean)
        : current.alertEmails,
      alertPhones: Array.isArray(patch.alertPhones)
        ? patch.alertPhones.map((p) => p.trim()).filter(Boolean)
        : current.alertPhones,
    };

    await this.companyRepo.update(companyId, {
      preferences: { ...existingPrefs, notifications: next },
    });
    return next;
  }

  private isCategoryEnabled(prefs: CompanyNotificationPreferences, category: AlertCategory): boolean {
    switch (category) {
      case 'test':
        return true;
      case 'device_tamper':
        return prefs.deviceTamperAlerts !== false;
      case 'fuel_theft':
        return prefs.fuelTheftAlerts !== false;
      case 'fraud':
        return prefs.fraudDetectionAlerts !== false;
      case 'low_balance':
        return prefs.lowBalanceAlerts !== false;
      case 'maintenance':
        return prefs.maintenanceAlerts !== false;
      case 'transaction':
        return prefs.transactionAlerts === true;
      case 'safety_alarm':
        return prefs.safetyAlarmAlerts !== false;
      default:
        return true;
    }
  }

  async sendSms(phone: string, message: string): Promise<{ ok: boolean; detail: string }> {
    const apiKey = this.configService.get<string>('TERMII_API_KEY');
    if (!apiKey) {
      return { ok: false, detail: 'TERMII_API_KEY is not configured on the server yet.' };
    }
    const to = this.normalizePhone(phone);
    if (!to) {
      return { ok: false, detail: `Invalid phone number: ${phone}` };
    }
    const senderId = this.configService.get<string>('TERMII_SENDER_ID') || 'EnergySmart';
    const baseUrl = this.configService.get<string>('TERMII_BASE_URL') || 'https://api.ng.termii.com';
    const channel = this.configService.get<string>('TERMII_CHANNEL') || 'dnd';

    try {
      const resp = await fetch(`${baseUrl}/api/sms/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          from: senderId,
          sms: message.slice(0, 300),
          type: 'plain',
          channel,
          api_key: apiKey,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        return { ok: false, detail: `Termii HTTP ${resp.status}: ${errText.slice(0, 120)}` };
      }
      return { ok: true, detail: `SMS sent to +${to}` };
    } catch (err: any) {
      return { ok: false, detail: err?.message || 'SMS request failed' };
    }
  }

  async dispatchAlert(payload: DispatchAlertPayload): Promise<{
    emailsSent: number;
    smsSent: number;
    skippedReason?: string;
    details: string[];
  }> {
    const details: string[] = [];
    if (!payload.companyId) {
      return { emailsSent: 0, smsSent: 0, skippedReason: 'No companyId', details };
    }

    const { preferences, defaultEmail, defaultPhone } = await this.getPreferences(payload.companyId);

    if (!this.isCategoryEnabled(preferences, payload.category)) {
      return { emailsSent: 0, smsSent: 0, skippedReason: `Category ${payload.category} disabled`, details };
    }

    // Cooldown check to prevent alert storms
    if (!payload.bypassCooldown) {
      const key = `${payload.companyId}:${payload.vehiclePlate || 'fleet'}:${payload.category}`;
      const lastSent = this.cooldownMap.get(key) || 0;
      if (Date.now() - lastSent < this.COOLDOWN_MS) {
        return { emailsSent: 0, smsSent: 0, skippedReason: 'Cooldown active', details };
      }
      this.cooldownMap.set(key, Date.now());
    }

    const recipientsEmails = preferences.alertEmails.length > 0
      ? preferences.alertEmails
      : defaultEmail
      ? [defaultEmail]
      : [];

    const recipientsPhones = preferences.alertPhones.length > 0
      ? preferences.alertPhones
      : defaultPhone
      ? [defaultPhone]
      : [];

    let emailsSent = 0;
    let smsSent = 0;

    const when = (payload.timestamp || new Date()).toLocaleString('en-NG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const accentColor =
      payload.severity === 'Critical'
        ? '#dc2626'
        : payload.severity === 'High'
        ? '#ea580c'
        : '#d97706';

    const portalBase = this.configService.get<string>('FRONTEND_URL') || 'https://client.energysmartng.com';
    const vehicleUrl = payload.vehicleId
      ? `${portalBase.replace(/\/$/, '')}/vehicles/${payload.vehicleId}`
      : `${portalBase.replace(/\/$/, '')}/dashboard`;

    const mapsLink =
      payload.latitude != null && payload.longitude != null && (payload.latitude !== 0 || payload.longitude !== 0)
        ? `https://www.google.com/maps?q=${payload.latitude},${payload.longitude}`
        : null;

    if (preferences.emailEnabled && recipientsEmails.length > 0) {
      const subject = `[FleetOS ${payload.severity.toUpperCase()}] ${payload.title}${payload.vehiclePlate ? ` — ${payload.vehiclePlate}` : ''}`;
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; background: #ffffff;">
          <div style="background: ${accentColor}; padding: 20px 24px; color: #ffffff;">
            <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.9;">
              FleetOS ${payload.severity} Alert
            </div>
            <h2 style="margin: 6px 0 0; font-size: 20px; font-weight: 700;">${payload.title}</h2>
          </div>
          <div style="padding: 24px; color: #334155; font-size: 14px; line-height: 1.6;">
            <p style="margin-top: 0;">${payload.description}</p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border-radius: 8px; overflow: hidden;">
              ${payload.vehiclePlate ? `<tr><td style="padding: 10px 14px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Vehicle</td><td style="padding: 10px 14px; font-weight: 700; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${payload.vehiclePlate}</td></tr>` : ''}
              ${payload.driverName ? `<tr><td style="padding: 10px 14px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Driver</td><td style="padding: 10px 14px; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${payload.driverName}</td></tr>` : ''}
              <tr><td style="padding: 10px 14px; font-weight: 600; color: #64748b;">Detected At</td><td style="padding: 10px 14px; color: #0f172a;">${when}</td></tr>
            </table>
            <div style="margin-top: 20px;">
              <a href="${vehicleUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; font-size: 13px; margin-right: 10px;">
                View in FleetOS
              </a>
              ${mapsLink ? `<a href="${mapsLink}" style="display: inline-block; background: #f1f5f9; color: #0f172a; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; font-size: 13px;">Open GPS Location ↗</a>` : ''}
            </div>
          </div>
          <div style="padding: 14px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8;">
            Energy Smart Nigeria • FleetOS Automated Alerting • Manage preferences in Settings → Notifications
          </div>
        </div>
      `;

      for (const email of recipientsEmails) {
        try {
          await this.emailService.sendMail(email, subject, html);
          emailsSent++;
          details.push(`Email sent to ${email}`);
        } catch (err: any) {
          this.logger.warn(`Failed to send alert email to ${email}: ${err?.message}`);
          details.push(`Email failed (${email}): ${err?.message}`);
        }
      }
    }

    if (preferences.smsEnabled && recipientsPhones.length > 0) {
      const smsText = `[FleetOS ${payload.severity.toUpperCase()}] ${payload.title}${payload.vehiclePlate ? ` (${payload.vehiclePlate})` : ''}: ${payload.description}`.slice(0, 260);
      for (const phone of recipientsPhones) {
        const res = await this.sendSms(phone, smsText);
        if (res.ok) smsSent++;
        details.push(res.detail);
      }
    }

    return { emailsSent, smsSent, details };
  }
}
