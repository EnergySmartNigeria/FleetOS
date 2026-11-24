import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';
import {
  CompanyIntegration,
  IntegrationCategory,
  IntegrationStatus,
} from './entities/company-integration.entity';
import { IntegrationSyncLog } from './entities/integration-sync-log.entity';
import { CompanyApiKey } from './entities/company-api-key.entity';
import { IntegrationProvider } from './entities/integration-provider.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';

export interface IntegrationCatalogItem {
  providerKey: string;
  name: string;
  shortCode: string;
  brandColor: string;
  category: IntegrationCategory;
  tagline: string;
  description: string;
  authType: 'oauth2_client_credentials' | 'api_key' | 'webhook' | 'feed_key';
  supportsJournalExport: boolean;
  defaultActivities: string[];
  fields: Array<{
    key: string;
    label: string;
    placeholder: string;
    type?: 'text' | 'url' | 'password';
    required?: boolean;
    isSecret?: boolean;
  }>;
}

export const INTEGRATION_CATALOG: IntegrationCatalogItem[] = [
  // ── ERP & Accounting ──────────────────────────────────────────────────────
  {
    providerKey: 'dynamics365',
    name: 'Microsoft Dynamics 365',
    shortCode: 'D365',
    brandColor: '#002050',
    category: 'erp',
    tagline: 'Business Central & Finance/Operations',
    description: 'Auto-post fuel card journals, AP invoices, and cost centers via Microsoft Entra OAuth 2.0 & OData v4.',
    authType: 'oauth2_client_credentials',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups', 'work_orders'],
    fields: [
      { key: 'tenantId', label: 'Microsoft Entra Tenant ID', placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx', required: true },
      { key: 'clientId', label: 'App Registration Client ID', placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx', required: true },
      { key: 'secret', label: 'Client Secret', placeholder: 'Enter Entra client secret', type: 'password', required: true, isSecret: true },
      { key: 'baseUrl', label: 'OData / Business Central API Endpoint', placeholder: 'https://api.businesscentral.dynamics.com/v2.0/{tenant}/Production/api/v2.0', type: 'url', required: true },
      { key: 'erpCompanyName', label: 'Dynamics Company ID / Name', placeholder: 'CRONUS NG Ltd' },
    ],
  },
  {
    providerKey: 'sap',
    name: 'SAP Business One / S/4HANA',
    shortCode: 'SAP',
    brandColor: '#0FAAFF',
    category: 'erp',
    tagline: 'Service Layer & OData REST',
    description: 'Sync fuel spend journals, vendor bills, and fleet cost centers directly into SAP General Ledger.',
    authType: 'api_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups', 'work_orders'],
    fields: [
      { key: 'baseUrl', label: 'SAP Service Layer / OData Endpoint', placeholder: 'https://sap.company.com:50000/b1s/v1/JournalEntries', type: 'url', required: true },
      { key: 'erpCompanyName', label: 'Company DB / Entity', placeholder: 'SBO_COMPANY_NG' },
      { key: 'secret', label: 'API Key / Bearer Token', placeholder: 'Enter SAP API token', type: 'password', required: true, isSecret: true },
    ],
  },
  {
    providerKey: 'netsuite',
    name: 'Oracle NetSuite',
    shortCode: 'NS',
    brandColor: '#C74634',
    category: 'erp',
    tagline: 'SuiteTalk REST & RESTlet',
    description: 'Automate journal entries, subsidiary fuel expense allocations, and AP reconciliation in NetSuite.',
    authType: 'api_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups'],
    fields: [
      { key: 'baseUrl', label: 'NetSuite RESTlet / SuiteTalk URL', placeholder: 'https://{accountId}.suitetalk.api.netsuite.com/services/rest/record/v1/journalEntry', type: 'url', required: true },
      { key: 'erpCompanyName', label: 'Account ID / Subsidiary', placeholder: '1234567_SB1' },
      { key: 'secret', label: 'Integration Token / Bearer Secret', placeholder: 'Enter NetSuite token', type: 'password', required: true, isSecret: true },
    ],
  },
  {
    providerKey: 'odoo',
    name: 'Odoo ERP',
    shortCode: 'ODOO',
    brandColor: '#714B67',
    category: 'erp',
    tagline: 'JSON-RPC & Accounting Module',
    description: 'Push FleetOS fuel spend and maintenance bills directly into Odoo Accounting (account.move) & Fleet.',
    authType: 'api_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups', 'work_orders'],
    fields: [
      { key: 'baseUrl', label: 'Odoo Instance URL', placeholder: 'https://company.odoo.com', type: 'url', required: true },
      { key: 'erpCompanyName', label: 'Database Name', placeholder: 'company_prod', required: true },
      { key: 'username', label: 'Odoo User Email / Login', placeholder: 'finance@company.com', required: true },
      { key: 'secret', label: 'Odoo API Key', placeholder: 'Enter Odoo API key', type: 'password', required: true, isSecret: true },
    ],
  },
  {
    providerKey: 'sage',
    name: 'Sage 300 / Business Cloud',
    shortCode: 'SAGE',
    brandColor: '#00D639',
    category: 'erp',
    tagline: 'GL Batches & AP Invoices',
    description: 'Sync fleet fuel expenses and generate Sage-ready GL journal batches automatically.',
    authType: 'api_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups'],
    fields: [
      { key: 'baseUrl', label: 'Sage Web API / Connector URL', placeholder: 'https://api.accounting.sage.com/v3.1/journals', type: 'url', required: true },
      { key: 'erpCompanyName', label: 'Sage Company / Org ID', placeholder: 'ESN_CLIENT_01' },
      { key: 'secret', label: 'API Key / Access Token', placeholder: 'Enter Sage token', type: 'password', required: true, isSecret: true },
    ],
  },
  {
    providerKey: 'quickbooks',
    name: 'QuickBooks Online',
    shortCode: 'QBO',
    brandColor: '#2CA01C',
    category: 'erp',
    tagline: 'Expenses, Bills & Journal Entries',
    description: 'Post categorized fuel purchases and wallet top-ups directly into QuickBooks Online.',
    authType: 'api_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups'],
    fields: [
      { key: 'baseUrl', label: 'QuickBooks API / Webhook Proxy URL', placeholder: 'https://quickbooks.api.intuit.com/v3/company/{realmId}/journalentry', type: 'url', required: true },
      { key: 'erpCompanyName', label: 'Realm ID (Company ID)', placeholder: '9130351234567890' },
      { key: 'secret', label: 'OAuth Access Token / Secret', placeholder: 'Enter QuickBooks token', type: 'password', required: true, isSecret: true },
    ],
  },
  {
    providerKey: 'zoho_books',
    name: 'Zoho Books',
    shortCode: 'ZOHO',
    brandColor: '#E42527',
    category: 'erp',
    tagline: 'Automated Expense & Bill Sync',
    description: 'Keep Zoho Books synchronized with FleetOS fuel expenses, vehicle tags, and vendor bills.',
    authType: 'api_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups'],
    fields: [
      { key: 'baseUrl', label: 'Zoho Books API Endpoint', placeholder: 'https://www.zohoapis.com/books/v3/expenses', type: 'url', required: true },
      { key: 'erpCompanyName', label: 'Organization ID', placeholder: '60012345678' },
      { key: 'secret', label: 'Zoho OAuth Token', placeholder: 'Enter Zoho token', type: 'password', required: true, isSecret: true },
    ],
  },

  // ── Alerts & Messaging ────────────────────────────────────────────────────
  {
    providerKey: 'ms_teams',
    name: 'Microsoft Teams',
    shortCode: 'MT',
    brandColor: '#6264A7',
    category: 'alerts',
    tagline: 'Live Ops Channel Alerts',
    description: 'Send instant cards for device tamper, fuel fraud, low-balance cards, and daily fleet summaries to a Teams channel.',
    authType: 'webhook',
    supportsJournalExport: false,
    defaultActivities: ['low_balance_alerts', 'tamper_fraud_alerts', 'daily_digest'],
    fields: [
      { key: 'webhookUrl', label: 'Teams Incoming Webhook / Workflow URL', placeholder: 'https://company.webhook.office.com/webhookb2/...', type: 'url', required: true },
      { key: 'channelName', label: 'Channel Label (for reference)', placeholder: '#fleet-operations' },
    ],
  },
  {
    providerKey: 'slack',
    name: 'Slack',
    shortCode: 'SLK',
    brandColor: '#4A154B',
    category: 'alerts',
    tagline: 'Real-Time Fleet Incident Feed',
    description: 'Stream real-time fuel transactions, tamper alarms, and low balance warnings straight into Slack.',
    authType: 'webhook',
    supportsJournalExport: false,
    defaultActivities: ['low_balance_alerts', 'tamper_fraud_alerts', 'fuel_transactions'],
    fields: [
      { key: 'webhookUrl', label: 'Slack Incoming Webhook URL', placeholder: 'https://hooks.slack.com/services/T00000/B00000/XXXXXX', type: 'url', required: true },
      { key: 'channelName', label: 'Channel Name', placeholder: '#fleet-alerts' },
    ],
  },
  {
    providerKey: 'whatsapp_business',
    name: 'WhatsApp Business',
    shortCode: 'WA',
    brandColor: '#25D366',
    category: 'alerts',
    tagline: 'Instant Fleet Manager WhatsApp Alerts',
    description: 'Deliver real-time device tamper, fuel fraud, low-balance card alerts, and daily spend summaries directly via Meta WhatsApp Cloud API.',
    authType: 'api_key',
    supportsJournalExport: false,
    defaultActivities: ['low_balance_alerts', 'tamper_fraud_alerts', 'daily_digest'],
    fields: [
      { key: 'phoneNumberId', label: 'WhatsApp Phone Number ID', placeholder: 'e.g. 104567890123456', required: true },
      { key: 'recipientPhone', label: 'Recipient WhatsApp Number (with country code)', placeholder: 'e.g. 2348012345678', required: true },
      { key: 'secret', label: 'Meta Cloud API Access Token', placeholder: 'EAAG...', type: 'password', required: true, isSecret: true },
    ],
  },

  // ── BI & Spreadsheets ─────────────────────────────────────────────────────
  {
    providerKey: 'power_bi',
    name: 'Microsoft Power BI',
    shortCode: 'PBI',
    brandColor: '#F2C811',
    category: 'bi',
    tagline: 'Live Web / JSON Data Feed',
    description: 'Connect Power BI directly to your live FleetOS transactions and vehicles feed using a scoped API key.',
    authType: 'feed_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'vehicles_telemetry'],
    fields: [
      { key: 'workspaceName', label: 'Power BI Workspace Name (Optional)', placeholder: 'Executive Fleet Analytics' },
    ],
  },
  {
    providerKey: 'google_sheets',
    name: 'Google Sheets / Looker Studio',
    shortCode: 'GS',
    brandColor: '#0F9D58',
    category: 'bi',
    tagline: 'Live IMPORTDATA CSV Feed',
    description: 'Auto-refresh Google Sheets & Looker Studio dashboards using your live CSV feed URL.',
    authType: 'feed_key',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'vehicles_telemetry'],
    fields: [
      { key: 'workspaceName', label: 'Spreadsheet / Report Name (Optional)', placeholder: 'Monthly Fuel Audit Sheet' },
    ],
  },

  // ── Developer & Automation ────────────────────────────────────────────────
  {
    providerKey: 'power_automate',
    name: 'Microsoft Power Automate / Zapier',
    shortCode: 'PA',
    brandColor: '#0066FF',
    category: 'developer',
    tagline: 'No-Code ERP & Approval Flows',
    description: 'Trigger automated approvals, Dynamics workflows, or email digests via HMAC-signed HTTP webhooks.',
    authType: 'webhook',
    supportsJournalExport: false,
    defaultActivities: ['fuel_transactions', 'low_balance_alerts', 'tamper_fraud_alerts'],
    fields: [
      { key: 'webhookUrl', label: 'HTTP Trigger Webhook URL', placeholder: 'https://prod-xx.westeurope.logic.azure.com:443/workflows/...', type: 'url', required: true },
      { key: 'secret', label: 'HMAC Signing Secret (Optional)', placeholder: 'Used to sign X-FleetOS-Signature header', type: 'password', isSecret: true },
    ],
  },
  {
    providerKey: 'custom_webhook',
    name: 'Custom ERP / REST Webhook',
    shortCode: 'API',
    brandColor: '#0F172A',
    category: 'developer',
    tagline: 'Any In-House ERP or Middleware',
    description: 'Push HMAC-SHA256 signed JSON payloads of FleetOS activities to any custom endpoint.',
    authType: 'webhook',
    supportsJournalExport: true,
    defaultActivities: ['fuel_transactions', 'invoices_topups', 'low_balance_alerts', 'tamper_fraud_alerts'],
    fields: [
      { key: 'webhookUrl', label: 'Target HTTPS Endpoint URL', placeholder: 'https://erp.company.com/api/fleetos/webhook', type: 'url', required: true },
      { key: 'secret', label: 'HMAC Signing Secret / Bearer Token', placeholder: 'Enter signing secret', type: 'password', isSecret: true },
    ],
  },
];

@Injectable()
export class IntegrationsService {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    @InjectRepository(CompanyIntegration)
    private readonly integrationRepo: Repository<CompanyIntegration>,
    @InjectRepository(IntegrationSyncLog)
    private readonly syncLogRepo: Repository<IntegrationSyncLog>,
    @InjectRepository(CompanyApiKey)
    private readonly apiKeyRepo: Repository<CompanyApiKey>,
    @InjectRepository(IntegrationProvider)
    private readonly providerRepo: Repository<IntegrationProvider>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
  ) {}

  async seedDefaultProvidersIfEmpty(): Promise<void> {
    const existing = await this.providerRepo.find({ select: ['providerKey'] });
    const existingKeys = new Set(existing.map((p) => p.providerKey));
    const missing = INTEGRATION_CATALOG.filter((item) => !existingKeys.has(item.providerKey));
    if (missing.length === 0) return;

    const entities = missing.map((item) => {
      const idx = INTEGRATION_CATALOG.findIndex((c) => c.providerKey === item.providerKey);
      return this.providerRepo.create({
        providerKey: item.providerKey,
        name: item.name,
        shortCode: item.shortCode,
        brandColor: item.brandColor,
        logoUrl: null,
        category: item.category,
        tagline: item.tagline,
        description: item.description,
        authType: item.authType,
        supportsJournalExport: item.supportsJournalExport,
        defaultActivities: item.defaultActivities,
        fields: item.fields,
        isActive: true,
        sortOrder: (idx + 1) * 10,
      });
    });
    await this.providerRepo.save(entities);
  }

  async listProviders(includeInactive = false) {
    await this.seedDefaultProvidersIfEmpty();
    const providers = await this.providerRepo.find({
      where: includeInactive ? {} : { isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });

    if (!includeInactive) {
      return providers;
    }

    const connCounts = await this.integrationRepo
      .createQueryBuilder('ci')
      .select('ci.providerKey', 'providerKey')
      .addSelect('COUNT(*)::int', 'count')
      .groupBy('ci.providerKey')
      .getRawMany();

    const countMap = new Map<string, number>();
    connCounts.forEach((r) => countMap.set(r.providerKey, Number(r.count || 0)));

    return providers.map((p) => ({
      ...p,
      connectionCount: countMap.get(p.providerKey) || 0,
    }));
  }

  async createProvider(dto: {
    name: string;
    providerKey?: string;
    shortCode?: string;
    brandColor?: string;
    logoUrl?: string | null;
    category?: IntegrationCategory;
    tagline?: string;
    description?: string;
    supportsJournalExport?: boolean;
    isActive?: boolean;
  }) {
    await this.seedDefaultProvidersIfEmpty();
    const name = (dto.name || '').trim();
    if (!name) throw new BadRequestException('Provider name is required.');

    const key = (
      dto.providerKey ||
      name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
    ).slice(0, 60);

    const existing = await this.providerRepo.findOne({ where: { providerKey: key } });
    if (existing) {
      throw new BadRequestException(`An integration with key "${key}" already exists.`);
    }

    const category: IntegrationCategory = dto.category || 'erp';
    const shortCode = (
      dto.shortCode ||
      name
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 4)
    ).toUpperCase();

    const defaultFields =
      category === 'alerts'
        ? [
            { key: 'webhookUrl', label: 'Incoming Webhook URL', placeholder: 'https://...', type: 'url' as const, required: true },
            { key: 'channelName', label: 'Channel Name', placeholder: '#fleet-ops' },
          ]
        : category === 'bi'
        ? [{ key: 'workspaceName', label: 'Workspace / Dashboard Name', placeholder: 'Fleet Analytics' }]
        : [
            { key: 'baseUrl', label: 'API / Webhook Endpoint URL', placeholder: 'https://api.erp.com/v1/journals', type: 'url' as const, required: true },
            { key: 'erpCompanyName', label: 'Company / Tenant Identifier', placeholder: 'Company ID' },
            { key: 'secret', label: 'API Key / Bearer Secret', placeholder: 'Enter API key or secret', type: 'password' as const, required: true, isSecret: true },
          ];

    const created = this.providerRepo.create({
      providerKey: key,
      name,
      shortCode,
      brandColor: dto.brandColor || '#0F172A',
      logoUrl: dto.logoUrl?.trim() || null,
      category,
      tagline: dto.tagline?.trim() || 'Enterprise Integration',
      description: dto.description?.trim() || `Connect FleetOS activities and fuel data with ${name}.`,
      authType: category === 'alerts' ? 'webhook' : category === 'bi' ? 'feed_key' : 'api_key',
      supportsJournalExport: dto.supportsJournalExport ?? category === 'erp',
      defaultActivities:
        category === 'alerts'
          ? ['low_balance_alerts', 'tamper_fraud_alerts']
          : ['fuel_transactions', 'invoices_topups'],
      fields: defaultFields,
      isActive: dto.isActive ?? true,
      sortOrder: 200,
    });

    return this.providerRepo.save(created);
  }

  async updateProvider(
    id: string,
    dto: Partial<{
      name: string;
      shortCode: string;
      brandColor: string;
      logoUrl: string | null;
      category: IntegrationCategory;
      tagline: string;
      description: string;
      supportsJournalExport: boolean;
      isActive: boolean;
    }>,
  ) {
    const provider = await this.providerRepo.findOne({ where: { id } });
    if (!provider) throw new NotFoundException('Integration provider not found.');

    if (dto.name !== undefined && dto.name.trim()) provider.name = dto.name.trim();
    if (dto.shortCode !== undefined && dto.shortCode.trim()) provider.shortCode = dto.shortCode.trim().toUpperCase().slice(0, 12);
    if (dto.brandColor !== undefined) provider.brandColor = dto.brandColor || '#0F172A';
    if (dto.logoUrl !== undefined) provider.logoUrl = dto.logoUrl ? dto.logoUrl.trim() : null;
    if (dto.category !== undefined) provider.category = dto.category;
    if (dto.tagline !== undefined) provider.tagline = dto.tagline.trim();
    if (dto.description !== undefined) provider.description = dto.description.trim();
    if (dto.supportsJournalExport !== undefined) provider.supportsJournalExport = Boolean(dto.supportsJournalExport);
    if (dto.isActive !== undefined) provider.isActive = Boolean(dto.isActive);

    const saved = await this.providerRepo.save(provider);

    // Sync displayName to any existing company connections
    await this.integrationRepo.update({ providerKey: saved.providerKey }, { displayName: saved.name });
    return saved;
  }

  async deleteProvider(id: string) {
    const provider = await this.providerRepo.findOne({ where: { id } });
    if (!provider) throw new NotFoundException('Integration provider not found.');
    await this.providerRepo.remove(provider);
    return { success: true };
  }

  private getEncryptionKey(): Buffer {
    const raw = process.env.INTEGRATIONS_SECRET_KEY || process.env.JWT_SECRET || 'esn-fleetos-integrations-default-key';
    return crypto.createHash('sha256').update(raw).digest();
  }

  private encryptSecret(plain: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
  }

  private decryptSecret(payload: string | null): string | null {
    if (!payload) return null;
    try {
      const [ivHex, tagHex, encHex] = payload.split(':');
      if (!ivHex || !tagHex || !encHex) return null;
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.getEncryptionKey(),
        Buffer.from(ivHex, 'hex'),
      );
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      const dec = Buffer.concat([
        decipher.update(Buffer.from(encHex, 'hex')),
        decipher.final(),
      ]);
      return dec.toString('utf8');
    } catch {
      return null;
    }
  }

  async listForCompany(companyId: string) {
    const [catalog, connections, apiKeys, recentLogs] = await Promise.all([
      this.listProviders(false),
      this.integrationRepo.find({ where: { companyId }, order: { updatedAt: 'DESC' } }),
      this.apiKeyRepo.find({ where: { companyId }, order: { createdAt: 'DESC' } }),
      this.syncLogRepo.find({
        where: { companyId },
        order: { createdAt: 'DESC' },
        take: 40,
      }),
    ]);

    return {
      catalog,
      connections: connections.map((c) => ({
        id: c.id,
        providerKey: c.providerKey,
        category: c.category,
        displayName: c.displayName,
        status: c.status,
        config: c.config || {},
        hasSecret: Boolean(c.encryptedSecret),
        lastSyncAt: c.lastSyncAt,
        lastSyncStatus: c.lastSyncStatus,
        lastSyncMessage: c.lastSyncMessage,
        totalSyncedRecords: c.totalSyncedRecords,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      apiKeys: apiKeys.map((k) => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        scopes: k.scopes,
        isActive: k.isActive,
        lastUsedAt: k.lastUsedAt,
        createdAt: k.createdAt,
      })),
      recentLogs,
    };
  }

  async upsertConnection(
    companyId: string,
    payload: {
      providerKey: string;
      config?: Record<string, any>;
      secret?: string;
      status?: IntegrationStatus;
    },
  ) {
    await this.seedDefaultProvidersIfEmpty();
    const meta = await this.providerRepo.findOne({ where: { providerKey: payload.providerKey } });
    if (!meta) {
      throw new BadRequestException(`Unknown integration provider: ${payload.providerKey}`);
    }

    let existing = await this.integrationRepo.findOne({
      where: { companyId, providerKey: payload.providerKey },
    });

    const mergedConfig = {
      ...(existing?.config || {}),
      ...(payload.config || {}),
    };
    if (!Array.isArray(mergedConfig.activities) || mergedConfig.activities.length === 0) {
      mergedConfig.activities = meta.defaultActivities;
    }
    if (!mergedConfig.syncFrequency) {
      mergedConfig.syncFrequency = meta.category === 'alerts' ? 'realtime' : 'daily';
    }

    if (existing) {
      existing.config = mergedConfig;
      existing.status = payload.status || 'connected';
      if (payload.secret && payload.secret.trim()) {
        existing.encryptedSecret = this.encryptSecret(payload.secret.trim());
      }
      const saved = await this.integrationRepo.save(existing);
      return {
        ...saved,
        encryptedSecret: undefined,
        hasSecret: Boolean(saved.encryptedSecret),
      };
    }

    const created = this.integrationRepo.create({
      companyId,
      providerKey: meta.providerKey,
      category: meta.category,
      displayName: meta.name,
      status: payload.status || 'connected',
      config: mergedConfig,
      encryptedSecret: payload.secret && payload.secret.trim() ? this.encryptSecret(payload.secret.trim()) : null,
    });
    const saved = await this.integrationRepo.save(created);
    return {
      ...saved,
      encryptedSecret: undefined,
      hasSecret: Boolean(saved.encryptedSecret),
    };
  }

  async updateStatus(companyId: string, id: string, status: IntegrationStatus) {
    const conn = await this.integrationRepo.findOne({ where: { id, companyId } });
    if (!conn) throw new NotFoundException('Integration connection not found');
    conn.status = status;
    await this.integrationRepo.save(conn);
    return { success: true, id: conn.id, status: conn.status };
  }

  async deleteConnection(companyId: string, id: string) {
    const conn = await this.integrationRepo.findOne({ where: { id, companyId } });
    if (!conn) throw new NotFoundException('Integration connection not found');
    await this.integrationRepo.remove(conn);
    return { success: true };
  }

  async testConnection(companyId: string, id: string) {
    const conn = await this.integrationRepo.findOne({ where: { id, companyId } });
    if (!conn) throw new NotFoundException('Integration connection not found');

    const start = Date.now();
    const secret = this.decryptSecret(conn.encryptedSecret);
    const cfg = conn.config || {};

    let status: 'success' | 'failed' = 'success';
    let httpStatus: number | null = 200;
    let message = 'Connection verified.';

    try {
      if (conn.providerKey === 'dynamics365') {
        if (!cfg.tenantId || !cfg.clientId || !secret) {
          throw new Error('Tenant ID, Client ID, and Client Secret are required for Dynamics 365 OAuth 2.0.');
        }
        const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/token`;
        const scope = cfg.baseUrl?.includes('operations.dynamics.com')
          ? `${new URL(cfg.baseUrl).origin}/.default`
          : 'https://api.businesscentral.dynamics.com/.default';
        const body = new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: cfg.clientId,
          client_secret: secret,
          scope,
        });
        const resp = await fetch(tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
          signal: AbortSignal.timeout(10000),
        });
        httpStatus = resp.status;
        if (!resp.ok) {
          const errText = await resp.text();
          throw new Error(`Entra OAuth failed (${resp.status}): ${errText.slice(0, 180)}`);
        }
        message = 'Microsoft Entra OAuth 2.0 token acquired successfully for Dynamics 365.';
      } else if (conn.providerKey === 'slack' || conn.providerKey === 'ms_teams' || conn.providerKey === 'power_automate' || conn.providerKey === 'custom_webhook') {
        const url = cfg.webhookUrl;
        if (!url) throw new Error('Webhook URL is required.');
        const payloadObj =
          conn.providerKey === 'slack'
            ? { text: '✅ FleetOS Integration Test: Your Slack channel is now connected to EnergySmart FleetOS!' }
            : conn.providerKey === 'ms_teams'
            ? { text: '✅ FleetOS Integration Test: Your Microsoft Teams channel is now connected to EnergySmart FleetOS!' }
            : {
                event: 'integration.test',
                source: 'EnergySmart FleetOS',
                companyId,
                timestamp: new Date().toISOString(),
              };
        const rawBody = JSON.stringify(payloadObj);
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (secret) {
          headers['X-FleetOS-Signature'] = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
        }
        const resp = await fetch(url, {
          method: 'POST',
          headers,
          body: rawBody,
          signal: AbortSignal.timeout(10000),
        });
        httpStatus = resp.status;
        if (!resp.ok) {
          throw new Error(`Endpoint responded with HTTP ${resp.status}`);
        }
        message = `Test payload delivered cleanly (HTTP ${resp.status}).`;
      } else if (conn.providerKey === 'whatsapp_business') {
        if (!cfg.phoneNumberId || !cfg.recipientPhone || !secret) {
          throw new Error('Phone Number ID, Recipient WhatsApp Number, and Access Token are required.');
        }
        const to = String(cfg.recipientPhone).replace(/[^0-9]/g, '');
        const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: { body: '✅ FleetOS Integration Test: WhatsApp Business alerts are now connected to EnergySmart FleetOS!' },
          }),
          signal: AbortSignal.timeout(10000),
        });
        httpStatus = resp.status;
        if (!resp.ok) {
          const errText = await resp.text();
          throw new Error(`WhatsApp Cloud API failed (${resp.status}): ${errText.slice(0, 180)}`);
        }
        message = `Test WhatsApp alert delivered to +${to} (HTTP ${resp.status}).`;
      } else if (conn.providerKey === 'power_bi' || conn.providerKey === 'google_sheets') {
        message = 'Live BI feed is active. Use any active Company API Key in your feed URL.';
        httpStatus = 200;
      } else {
        // Generic ERP REST endpoint reachability test (SAP, Odoo, NetSuite, Sage, QuickBooks, Zoho)
        const url = cfg.baseUrl;
        if (!url) throw new Error('API Endpoint URL is required.');
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (secret) headers['Authorization'] = `Bearer ${secret}`;
        const resp = await fetch(url, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(10000),
        });
        httpStatus = resp.status;
        if (resp.status >= 500) {
          throw new Error(`ERP server returned HTTP ${resp.status}`);
        }
        message = `ERP endpoint reachable (HTTP ${resp.status}).`;
      }
    } catch (err: any) {
      status = 'failed';
      message = err?.message || 'Connection test failed.';
    }

    const durationMs = Date.now() - start;
    conn.lastSyncAt = new Date();
    conn.lastSyncStatus = status;
    conn.lastSyncMessage = message;
    conn.status = status === 'success' ? 'connected' : 'error';
    await this.integrationRepo.save(conn);

    await this.syncLogRepo.save(
      this.syncLogRepo.create({
        companyId,
        integrationId: conn.id,
        providerKey: conn.providerKey,
        trigger: 'test',
        status,
        recordsProcessed: 0,
        httpStatus,
        message,
        durationMs,
      }),
    );

    return { status, httpStatus, message, durationMs };
  }

  async fetchCompanyJournalLines(companyId: string, days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const rows = await this.transactionRepo.query(
      `
      SELECT
        t.id,
        t.reference,
        t.amount,
        t.currency,
        t.type,
        t.status,
        t.description,
        t."merchantName",
        t."transactionDate",
        t."createdAt",
        v."plateNumber",
        v.department
      FROM transactions t
      LEFT JOIN users u ON u.id = t."userId"
      LEFT JOIN vehicles v ON v.id = t."vehicleId"
      WHERE COALESCE(u."companyId", v."companyId") = $1
        AND t.status = 'completed'
        AND t."createdAt" >= $2
      ORDER BY t."createdAt" DESC
      LIMIT 250
      `,
      [companyId, since],
    );

    return rows;
  }

  async syncNow(companyId: string, id: string, trigger: 'manual' | 'scheduled' = 'manual') {
    const conn = await this.integrationRepo.findOne({ where: { id, companyId } });
    if (!conn) throw new NotFoundException('Integration connection not found');

    const start = Date.now();
    const cfg = conn.config || {};
    const secret = this.decryptSecret(conn.encryptedSecret);
    const rows = await this.fetchCompanyJournalLines(companyId, 30);

    const journalLines = rows.map((r: any) => ({
      externalId: r.id,
      postingDate: r.transactionDate || new Date(r.createdAt).toISOString().split('T')[0],
      documentNo: r.reference || `ESN-${String(r.id).slice(0, 8)}`,
      glAccount: cfg.glFuelAccount || '6100-FUEL',
      vendorCode: cfg.apVendorCode || 'ENERGYSMART-NG',
      costCenter: r.department || cfg.costCenter || 'FLEET-OPS',
      vehiclePlate: r.plateNumber || 'UNASSIGNED',
      merchant: r.merchantName || r.description || 'Fuel Purchase',
      amount: Math.abs(Number(r.amount || 0)),
      currency: r.currency || 'NGN',
      type: r.type,
    }));

    let status: 'success' | 'failed' = 'success';
    let httpStatus: number | null = 200;
    let message = `Prepared ${journalLines.length} FleetOS journal record(s).`;

    try {
      if (conn.providerKey === 'slack' || conn.providerKey === 'ms_teams') {
        const totalSpend = journalLines.reduce((s, l) => s + l.amount, 0);
        const text = `⛽ FleetOS Sync Summary (${journalLines.length} completed transactions, ₦${totalSpend.toLocaleString()} total spend over last 30 days).`;
        if (!cfg.webhookUrl) throw new Error('Webhook URL is missing.');
        const resp = await fetch(cfg.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
          signal: AbortSignal.timeout(10000),
        });
        httpStatus = resp.status;
        if (!resp.ok) throw new Error(`Webhook returned HTTP ${resp.status}`);
        message = `Delivered summary for ${journalLines.length} transaction(s) (HTTP ${resp.status}).`;
      } else if (conn.providerKey === 'power_automate' || conn.providerKey === 'custom_webhook') {
        if (!cfg.webhookUrl) throw new Error('Webhook URL is missing.');
        const rawBody = JSON.stringify({
          event: 'erp.journal.sync',
          provider: conn.providerKey,
          companyId,
          syncedAt: new Date().toISOString(),
          recordCount: journalLines.length,
          lines: journalLines,
        });
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (secret) {
          headers['X-FleetOS-Signature'] = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
        }
        const resp = await fetch(cfg.webhookUrl, {
          method: 'POST',
          headers,
          body: rawBody,
          signal: AbortSignal.timeout(15000),
        });
        httpStatus = resp.status;
        if (!resp.ok) throw new Error(`Webhook returned HTTP ${resp.status}`);
        message = `Pushed ${journalLines.length} journal line(s) to webhook (HTTP ${resp.status}).`;
      } else if (conn.providerKey === 'dynamics365') {
        if (!cfg.tenantId || !cfg.clientId || !secret || !cfg.baseUrl) {
          throw new Error('Dynamics 365 requires Tenant ID, Client ID, Client Secret, and OData Endpoint.');
        }
        const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/token`;
        const scope = cfg.baseUrl.includes('operations.dynamics.com')
          ? `${new URL(cfg.baseUrl).origin}/.default`
          : 'https://api.businesscentral.dynamics.com/.default';
        const tokenResp = await fetch(tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'client_credentials',
            client_id: cfg.clientId,
            client_secret: secret,
            scope,
          }).toString(),
          signal: AbortSignal.timeout(10000),
        });
        if (!tokenResp.ok) {
          httpStatus = tokenResp.status;
          throw new Error(`Dynamics OAuth failed (HTTP ${tokenResp.status})`);
        }
        const tokenData: any = await tokenResp.json();
        const postResp = await fetch(cfg.baseUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ lines: journalLines }),
          signal: AbortSignal.timeout(15000),
        });
        httpStatus = postResp.status;
        if (!postResp.ok) throw new Error(`Dynamics endpoint returned HTTP ${postResp.status}`);
        message = `Synced ${journalLines.length} journal line(s) to Microsoft Dynamics 365 (HTTP ${postResp.status}).`;
      } else if (conn.providerKey === 'whatsapp_business') {
        if (!cfg.phoneNumberId || !cfg.recipientPhone || !secret) {
          throw new Error('WhatsApp Phone Number ID, Recipient Number, and Access Token are required.');
        }
        const totalSpend = journalLines.reduce((s, l) => s + l.amount, 0);
        const to = String(cfg.recipientPhone).replace(/[^0-9]/g, '');
        const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: {
              body: `⛽ FleetOS Summary: ${journalLines.length} completed fuel transactions totaling ₦${totalSpend.toLocaleString()} over the last 30 days.`,
            },
          }),
          signal: AbortSignal.timeout(10000),
        });
        httpStatus = resp.status;
        if (!resp.ok) throw new Error(`WhatsApp Cloud API returned HTTP ${resp.status}`);
        message = `Sent WhatsApp summary for ${journalLines.length} transaction(s) to +${to} (HTTP ${resp.status}).`;
      } else if (conn.providerKey === 'power_bi' || conn.providerKey === 'google_sheets') {
        message = `Live BI feed refreshed (${journalLines.length} recent records available).`;
        httpStatus = 200;
      } else {
        // SAP, Odoo, NetSuite, Sage, QuickBooks, Zoho
        if (!cfg.baseUrl) throw new Error('ERP Endpoint URL is missing.');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (secret) headers['Authorization'] = `Bearer ${secret}`;
        const resp = await fetch(cfg.baseUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            provider: conn.providerKey,
            erpCompany: cfg.erpCompanyName || undefined,
            syncedAt: new Date().toISOString(),
            lines: journalLines,
          }),
          signal: AbortSignal.timeout(15000),
        });
        httpStatus = resp.status;
        if (!resp.ok) throw new Error(`ERP endpoint returned HTTP ${resp.status}`);
        message = `Pushed ${journalLines.length} journal line(s) to ${conn.displayName} (HTTP ${resp.status}).`;
      }
    } catch (err: any) {
      status = 'failed';
      message = err?.message || 'Sync failed.';
    }

    const durationMs = Date.now() - start;
    conn.lastSyncAt = new Date();
    conn.lastSyncStatus = status;
    conn.lastSyncMessage = message;
    if (status === 'success') {
      conn.totalSyncedRecords = (conn.totalSyncedRecords || 0) + journalLines.length;
      conn.status = 'connected';
    }
    await this.integrationRepo.save(conn);

    const log = await this.syncLogRepo.save(
      this.syncLogRepo.create({
        companyId,
        integrationId: conn.id,
        providerKey: conn.providerKey,
        trigger,
        status,
        recordsProcessed: status === 'success' ? journalLines.length : 0,
        httpStatus,
        message,
        durationMs,
      }),
    );

    return { status, httpStatus, message, recordsProcessed: log.recordsProcessed, durationMs };
  }

  async exportErpJournal(companyId: string, providerKey: string, format: 'csv' | 'json' = 'csv') {
    const start = Date.now();
    const conn = await this.integrationRepo.findOne({ where: { companyId, providerKey } });
    const cfg = conn?.config || {};
    const rows = await this.fetchCompanyJournalLines(companyId, 60);

    const lines = rows.map((r: any) => ({
      Posting_Date: r.transactionDate || new Date(r.createdAt).toISOString().split('T')[0],
      Document_No: r.reference || `ESN-${String(r.id).slice(0, 8)}`,
      Account_No: cfg.glFuelAccount || '6100-FUEL',
      Bal_Account_No: cfg.apVendorCode || 'ENERGYSMART-NG',
      Department_Cost_Center: r.department || cfg.costCenter || 'FLEET-OPS',
      Vehicle_Plate: r.plateNumber || 'UNASSIGNED',
      Description: `${r.merchantName || r.description || 'Fuel Spend'} (${r.plateNumber || 'Card'})`,
      Amount_NGN: Math.abs(Number(r.amount || 0)).toFixed(2),
      Currency: r.currency || 'NGN',
      Transaction_Type: r.type,
    }));

    await this.syncLogRepo.save(
      this.syncLogRepo.create({
        companyId,
        integrationId: conn?.id || null,
        providerKey,
        trigger: 'export',
        status: 'success',
        recordsProcessed: lines.length,
        httpStatus: 200,
        message: `Exported ${lines.length} ERP journal line(s) as ${format.toUpperCase()}.`,
        durationMs: Date.now() - start,
      }),
    );

    if (format === 'json') {
      return {
        contentType: 'application/json',
        filename: `fleetos_${providerKey}_journal_${new Date().toISOString().split('T')[0]}.json`,
        content: JSON.stringify({ provider: providerKey, generatedAt: new Date().toISOString(), count: lines.length, lines }, null, 2),
      };
    }

    const headers = [
      'Posting_Date',
      'Document_No',
      'Account_No',
      'Bal_Account_No',
      'Department_Cost_Center',
      'Vehicle_Plate',
      'Description',
      'Amount_NGN',
      'Currency',
      'Transaction_Type',
    ];
    const csvLines = [
      headers.join(','),
      ...lines.map((l) =>
        headers.map((h) => `"${String((l as any)[h] ?? '').replace(/"/g, '""')}"`).join(','),
      ),
    ];

    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `fleetos_${providerKey}_journal_${new Date().toISOString().split('T')[0]}.csv`,
      content: csvLines.join('\n'),
    };
  }

  async createApiKey(companyId: string, name: string, scopes?: string[]) {
    if (!name || !name.trim()) {
      throw new BadRequestException('API key name is required.');
    }
    const rawSecret = `esn_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
    const keyPrefix = `${rawSecret.slice(0, 15)}...`;

    const saved = await this.apiKeyRepo.save(
      this.apiKeyRepo.create({
        companyId,
        name: name.trim(),
        keyPrefix,
        keyHash,
        scopes: Array.isArray(scopes) && scopes.length > 0
          ? scopes
          : ['transactions:read', 'vehicles:read', 'invoices:read'],
        isActive: true,
      }),
    );

    return {
      id: saved.id,
      name: saved.name,
      keyPrefix: saved.keyPrefix,
      rawKey: rawSecret, // Returned ONCE upon creation
      scopes: saved.scopes,
      createdAt: saved.createdAt,
    };
  }

  async revokeApiKey(companyId: string, id: string) {
    const key = await this.apiKeyRepo.findOne({ where: { id, companyId } });
    if (!key) throw new NotFoundException('API key not found');
    await this.apiKeyRepo.remove(key);
    return { success: true };
  }

  async validateApiKey(rawKey: string): Promise<CompanyApiKey> {
    if (!rawKey || !rawKey.trim()) {
      throw new UnauthorizedException('Missing API key (provide x-api-key header or ?apiKey= query parameter).');
    }
    const keyHash = crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
    const key = await this.apiKeyRepo.findOne({ where: { keyHash, isActive: true } });
    if (!key) {
      throw new UnauthorizedException('Invalid or revoked FleetOS API key.');
    }
    key.lastUsedAt = new Date();
    await this.apiKeyRepo.save(key);
    return key;
  }

  async getFeedVehicles(companyId: string) {
    const vehicles = await this.vehicleRepo.find({
      where: { companyId },
      order: { plateNumber: 'ASC' },
    });
    return vehicles.map((v) => ({
      id: v.id,
      plateNumber: v.plateNumber,
      make: v.make,
      model: v.model,
      year: v.year,
      department: v.department || 'Unassigned',
      assignedDriver: v.assignedDriver || 'Unassigned',
      tankCapacity: v.tankCapacity || 70,
      fuelLevelPct: v.fuelLevel ?? v.remainingFuelPercentage ?? 0,
      mileageKm: v.deviceAccumulatedMileage || v.baseOdometer || 0,
      isOnline: Boolean(v.isOnline),
      lastHeartbeat: v.lastHeartbeat,
    }));
  }

  @Cron(CronExpression.EVERY_HOUR)
  async runScheduledSyncs() {
    const active = await this.integrationRepo.find({ where: { status: 'connected' } });
    const currentHour = new Date().getUTCHours();

    for (const conn of active) {
      const freq = conn.config?.syncFrequency || 'daily';
      if (freq === 'manual' || conn.category === 'bi') continue;
      if (freq === 'daily' && currentHour !== 0) continue;

      try {
        await this.syncNow(conn.companyId, conn.id, 'scheduled');
      } catch (err: any) {
        this.logger.error(`Scheduled sync failed for integration ${conn.id}: ${err?.message}`);
      }
    }
  }
}
