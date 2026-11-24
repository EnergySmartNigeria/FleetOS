import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import axios from 'axios';
import * as crypto from 'crypto';
import { ApiDirection, ApiProvider, ApiRequestLog } from '../entities/api-request-log.entity';

export interface RecordApiLogInput {
  direction: ApiDirection;
  provider: ApiProvider;
  method: string;
  url: string;
  statusCode: number;
  durationMs: number;
  userEmail?: string | null;
  companyId?: string | null;
  ipAddress?: string | null;
  errorMessage?: string | null;
}

@Injectable()
export class ApiMonitorService implements OnModuleInit {
  private readonly logger = new Logger(ApiMonitorService.name);
  private static axiosHooked = false;

  constructor(
    @InjectRepository(ApiRequestLog)
    private readonly logRepo: Repository<ApiRequestLog>,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "api_request_logs" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "direction" varchar(16) NOT NULL,
          "provider" varchar(32) NOT NULL DEFAULT 'INTERNAL',
          "method" varchar(12) NOT NULL,
          "url" text NOT NULL,
          "statusCode" int NOT NULL DEFAULT 200,
          "durationMs" int NOT NULL DEFAULT 0,
          "isError" boolean NOT NULL DEFAULT false,
          "userEmail" varchar(180),
          "companyId" uuid,
          "ipAddress" varchar(64),
          "errorMessage" text,
          "createdAt" timestamp NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS "IDX_api_logs_createdAt" ON "api_request_logs" ("createdAt" DESC);
        CREATE INDEX IF NOT EXISTS "IDX_api_logs_direction" ON "api_request_logs" ("direction");
        CREATE INDEX IF NOT EXISTS "IDX_api_logs_isError" ON "api_request_logs" ("isError");
        CREATE INDEX IF NOT EXISTS "IDX_api_logs_provider" ON "api_request_logs" ("provider");

        CREATE TABLE IF NOT EXISTS "qa_health_runs" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "environment" varchar(32) NOT NULL DEFAULT 'staging',
          "triggeredBy" varchar(180),
          "passed" int NOT NULL DEFAULT 0,
          "failed" int NOT NULL DEFAULT 0,
          "total" int NOT NULL DEFAULT 0,
          "durationMs" int NOT NULL DEFAULT 0,
          "results" jsonb NOT NULL DEFAULT '[]'::jsonb,
          "createdAt" timestamp NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS "IDX_qa_health_runs_createdAt" ON "qa_health_runs" ("createdAt" DESC);
      `);
    } catch (err: any) {
      this.logger.warn(`api_request_logs table init warning: ${err?.message}`);
    }

    this.hookGlobalAxios();
  }

  private sanitizeUrl(rawUrl: string): string {
    try {
      const s = String(rawUrl || '').slice(0, 600);
      return s.replace(
        /([?&](?:access_token|app_key|app_secret|sign|password|token|api_key|key)=)[^&]+/gi,
        '$1***',
      );
    } catch {
      return String(rawUrl || '').slice(0, 300);
    }
  }

  private detectProvider(url: string): ApiProvider {
    const u = (url || '').toLowerCase();
    if (u.includes('jimi') || u.includes('tracksolid') || u.includes('iot-hub')) return 'JIMI_IOT';
    if (u.includes('onafriq') || u.includes('mfsafrica') || u.includes('beyond')) return 'ONAFRIQ';
    if (u.includes('termii')) return 'TERMII_SMS';
    if (u.includes('zoho') || u.includes('smtp')) return 'ZOHO_EMAIL';
    return 'OTHER';
  }

  private hookGlobalAxios() {
    if (ApiMonitorService.axiosHooked) return;
    ApiMonitorService.axiosHooked = true;

    axios.interceptors.request.use((config: any) => {
      config._monitorStart = Date.now();
      return config;
    });

    axios.interceptors.response.use(
      (response: any) => {
        const start = response.config?._monitorStart || Date.now();
        const url = response.config?.url || '';
        const method = String(response.config?.method || 'GET').toUpperCase();
        this.record({
          direction: 'OUTGOING',
          provider: this.detectProvider(url),
          method,
          url,
          statusCode: Number(response.status || 200),
          durationMs: Math.max(0, Date.now() - start),
        });
        return response;
      },
      (error: any) => {
        const start = error?.config?._monitorStart || Date.now();
        const url = error?.config?.url || 'unknown';
        const method = String(error?.config?.method || 'GET').toUpperCase();
        const status = Number(error?.response?.status || 0);
        const msg =
          error?.response?.data?.message ||
          error?.response?.data?.error ||
          error?.message ||
          'Outbound request failed';
        this.record({
          direction: 'OUTGOING',
          provider: this.detectProvider(url),
          method,
          url,
          statusCode: status,
          durationMs: Math.max(0, Date.now() - start),
          errorMessage: typeof msg === 'string' ? msg.slice(0, 500) : JSON.stringify(msg).slice(0, 500),
        });
        return Promise.reject(error);
      },
    );
  }

  record(input: RecordApiLogInput): void {
    const statusCode = Number(input.statusCode || 0);
    const isError = statusCode === 0 || statusCode >= 400;
    const entity = this.logRepo.create({
      direction: input.direction,
      provider: input.provider || 'INTERNAL',
      method: String(input.method || 'GET').toUpperCase().slice(0, 12),
      url: this.sanitizeUrl(input.url),
      statusCode,
      durationMs: Math.max(0, Math.round(Number(input.durationMs || 0))),
      isError,
      userEmail: input.userEmail || null,
      companyId: input.companyId || null,
      ipAddress: input.ipAddress ? String(input.ipAddress).slice(0, 64) : null,
      errorMessage: input.errorMessage ? String(input.errorMessage).slice(0, 800) : null,
    });

    this.logRepo.save(entity).catch(() => {
      // never throw on telemetry logging
    });

    // Optional real-time forwarding of outgoing third-party calls to ESN-Admin (log-api-call.php)
    const forwardUrl = process.env.ESN_ADMIN_LOG_URL;
    if (
      forwardUrl &&
      input.direction === 'OUTGOING' &&
      !String(input.url || '').includes(forwardUrl)
    ) {
      const providerMap: Record<string, { name: string; type: string }> = {
        JIMI_IOT: { name: 'Jimi IoT (Tracksolid Pro)', type: 'GPS & JC181 Camera' },
        ONAFRIQ: { name: 'Card Provider (Onafriq)', type: 'Fuel Card Payments' },
        TERMII_SMS: { name: 'Termii SMS', type: 'SMS Alerts' },
        ZOHO_EMAIL: { name: 'Zoho Mail', type: 'Email Delivery' },
        OTHER: { name: 'FleetOS External HTTP', type: 'External API' },
      };
      const meta = providerMap[input.provider || 'OTHER'] || providerMap.OTHER;
      const isStaging = (process.env.DB_NAME || '').includes('staging');
      fetch(forwardUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendor_name: meta.name,
          service_type: meta.type,
          endpoint: this.sanitizeUrl(input.url).slice(0, 250),
          method: String(input.method || 'POST').toUpperCase(),
          status_code: statusCode,
          latency_ms: Math.max(0, Math.round(Number(input.durationMs || 0))),
          source_app: isStaging ? 'FleetOS-Staging' : 'FleetOS-Production',
          error_message: input.errorMessage ? String(input.errorMessage).slice(0, 500) : null,
        }),
      }).catch(() => {
        // never block or fail primary request
      });
    }
  }

  async getOverview(hours = 24) {
    const since = new Date(Date.now() - Math.max(1, Math.min(168, hours)) * 3600 * 1000);

    const [totals] = await this.dataSource.query(
      `
      SELECT
        COUNT(*)::int AS "totalRequests",
        COUNT(*) FILTER (WHERE "direction" = 'INCOMING')::int AS "incomingCount",
        COUNT(*) FILTER (WHERE "direction" = 'OUTGOING')::int AS "outgoingCount",
        COUNT(*) FILTER (WHERE "isError" = true)::int AS "errorCount",
        COALESCE(ROUND(AVG("durationMs")), 0)::int AS "avgLatencyMs"
      FROM "api_request_logs"
      WHERE "createdAt" >= $1
      `,
      [since],
    );

    const providerRows = await this.dataSource.query(
      `
      SELECT
        "provider",
        COUNT(*)::int AS "total",
        COUNT(*) FILTER (WHERE "isError" = true)::int AS "errors",
        COALESCE(ROUND(AVG("durationMs")), 0)::int AS "avgLatencyMs",
        MAX("createdAt") AS "lastSeen"
      FROM "api_request_logs"
      WHERE "createdAt" >= $1
      GROUP BY "provider"
      ORDER BY "total" DESC
      `,
      [since],
    );

    const totalRequests = Number(totals?.totalRequests || 0);
    const errorCount = Number(totals?.errorCount || 0);
    const errorRate = totalRequests > 0 ? Number(((errorCount / totalRequests) * 100).toFixed(2)) : 0;

    return {
      windowHours: hours,
      kpis: {
        totalRequests,
        incomingCount: Number(totals?.incomingCount || 0),
        outgoingCount: Number(totals?.outgoingCount || 0),
        errorCount,
        errorRate,
        avgLatencyMs: Number(totals?.avgLatencyMs || 0),
      },
      providers: providerRows.map((p: any) => ({
        provider: p.provider,
        total: Number(p.total || 0),
        errors: Number(p.errors || 0),
        avgLatencyMs: Number(p.avgLatencyMs || 0),
        status: Number(p.errors || 0) === 0 ? 'HEALTHY' : Number(p.errors) / Math.max(1, Number(p.total)) > 0.2 ? 'DEGRADED' : 'WARNING',
        lastSeen: p.lastSeen,
      })),
    };
  }

  async getLogs(params: {
    direction?: string;
    provider?: string;
    errorsOnly?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(100, Math.max(10, Number(params.limit || 30)));

    const qb = this.logRepo.createQueryBuilder('l').orderBy('l.createdAt', 'DESC');

    if (params.direction === 'INCOMING' || params.direction === 'OUTGOING') {
      qb.andWhere('l.direction = :direction', { direction: params.direction });
    }
    if (params.provider && params.provider !== 'ALL') {
      qb.andWhere('l.provider = :provider', { provider: params.provider });
    }
    if (params.errorsOnly) {
      qb.andWhere('l.isError = true');
    }
    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim()}%`;
      qb.andWhere('(l.url ILIKE :q OR l.userEmail ILIKE :q OR l.errorMessage ILIKE :q OR l.method ILIKE :q)', { q });
    }

    const [items, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getLatestQaRuns(limit = 5) {
    const rows = await this.dataSource.query(
      `SELECT "id", "environment", "triggeredBy", "passed", "failed", "total", "durationMs", "results", "createdAt"
       FROM "qa_health_runs"
       ORDER BY "createdAt" DESC
       LIMIT $1`,
      [Math.min(20, Math.max(1, limit))],
    );
    return {
      latest: rows[0] || null,
      history: rows,
    };
  }

  async runQaHealthChecks(authHeader?: string, triggeredBy?: string, monitorKey?: string) {
    const runStart = Date.now();
    const port = process.env.PORT || '3000';
    const localBase = `http://127.0.0.1:${port}`;
    const isStaging =
      (process.env.DB_NAME || '').includes('staging') ||
      (process.env.FRONTEND_URL || '').includes('staging') ||
      (process.env.NODE_ENV || '').includes('staging');
    const environment = isStaging ? 'staging' : 'production';
    const clientUrl = isStaging
      ? 'https://staging-client.energysmartng.com'
      : 'https://client.energysmartng.com';
    const adminUrl = isStaging
      ? 'https://staging-admin.energysmartng.com'
      : 'https://admin.energysmartng.com';

    type QaItem = {
      name: string;
      category: 'Infrastructure' | 'Jimi IoT & Camera' | 'Portals & Security' | 'Live APIs';
      passed: boolean;
      statusCode: number | null;
      durationMs: number;
      detail: string;
    };

    const results: QaItem[] = [];

    const runCheck = async (
      name: string,
      category: QaItem['category'],
      fn: () => Promise<{ passed: boolean; statusCode?: number | null; detail: string }>,
    ) => {
      const t0 = Date.now();
      try {
        const res = await fn();
        results.push({
          name,
          category,
          passed: res.passed,
          statusCode: res.statusCode ?? null,
          durationMs: Math.max(0, Date.now() - t0),
          detail: res.detail,
        });
      } catch (err: any) {
        results.push({
          name,
          category,
          passed: false,
          statusCode: err?.response?.status ?? 0,
          durationMs: Math.max(0, Date.now() - t0),
          detail: String(err?.message || 'Check failed').slice(0, 220),
        });
      }
    };

    // 1. Infrastructure & DB schema checks
    await runCheck('PostgreSQL Connection & Core Counts', 'Infrastructure', async () => {
      const [row] = await this.dataSource.query(
        `SELECT
          (SELECT COUNT(*)::int FROM "companies") AS companies,
          (SELECT COUNT(*)::int FROM "vehicles") AS vehicles,
          (SELECT COUNT(*)::int FROM "users") AS users`,
      );
      return {
        passed: true,
        statusCode: 200,
        detail: `${row.companies} companies · ${row.vehicles} vehicles · ${row.users} users`,
      };
    });

    await runCheck('Driver Camera & Camera IMEI Schema', 'Infrastructure', async () => {
      const [col] = await this.dataSource.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'vehicles' AND column_name = 'cameraImei'`,
      );
      const [msgs] = await this.dataSource.query(`SELECT COUNT(*)::int AS cnt FROM "driver_messages"`);
      return {
        passed: Boolean(col),
        statusCode: col ? 200 : 500,
        detail: col
          ? `vehicles.cameraImei ready · ${msgs.cnt} intercom message(s)`
          : 'vehicles.cameraImei column missing',
      };
    });

    // 2. Jimi IoT OAuth + JC181 Video API permission check
    await runCheck('Jimi IoT OAuth & JC181 Video API Access', 'Jimi IoT & Camera', async () => {
      const baseUrl = process.env.JIMI_BASE_URL;
      const appKey = process.env.JIMI_APP_KEY;
      const appSecret = process.env.JIMI_APP_SECRET;
      const userId = process.env.JIMI_USER_ID;
      const userPwdMd5 = process.env.JIMI_USER_PWD_MD5;
      if (!baseUrl || !appKey || !appSecret || !userId || !userPwdMd5) {
        return { passed: false, statusCode: 0, detail: 'Missing JIMI_* environment variables' };
      }
      const signParams = (p: Record<string, any>) => {
        const keys = Object.keys(p).sort();
        let s = '';
        for (const k of keys) if (k !== 'sign' && p[k] !== undefined && p[k] !== null) s += k + p[k];
        return crypto.createHash('md5').update(appSecret + s + appSecret).digest('hex').toUpperCase();
      };
      const ts = () => new Date().toISOString().replace('T', ' ').split('.')[0];
      const authParams: Record<string, any> = {
        method: 'jimi.oauth.token.get',
        timestamp: ts(),
        app_key: appKey,
        format: 'json',
        v: '1.0',
        sign_method: 'md5',
        user_id: userId,
        user_pwd_md5: userPwdMd5,
        expires_in: 7200,
      };
      authParams.sign = signParams(authParams);
      const authRes = await axios.post(baseUrl, new URLSearchParams(authParams).toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 12000,
      });
      if (String(authRes.data?.code) !== '0') {
        return { passed: false, statusCode: 401, detail: `Jimi OAuth failed: ${authRes.data?.message}` };
      }
      const token = authRes.data.result.accessToken;
      const mediaParams: Record<string, any> = {
        method: 'jimi.device.media.live.stream',
        timestamp: ts(),
        app_key: appKey,
        format: 'json',
        v: '1.0',
        sign_method: 'md5',
        access_token: token,
        imei: '000000000000000',
        channel: '1',
        appId: 'ESNQAHEALTH0001',
      };
      mediaParams.sign = signParams(mediaParams);
      const mediaRes = await axios.post(baseUrl, new URLSearchParams(mediaParams).toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 12000,
      });
      const code = String(mediaRes.data?.code);
      const ok = code === '0' || code === '1002';
      return {
        passed: ok,
        statusCode: 200,
        detail: ok
          ? `OAuth OK · JC181 Video API authorized (code=${code})`
          : `Unexpected Jimi response: code=${code} ${mediaRes.data?.message || ''}`,
      };
    });

    // 3. External HTTPS Portal & Security checks
    const httpProbe = async (url: string, expectedCodes: number[], headers?: Record<string, string>) => {
      const resp = await axios.get(url, {
        headers,
        timeout: 10000,
        validateStatus: () => true,
      });
      return {
        passed: expectedCodes.includes(resp.status),
        statusCode: resp.status,
        detail: `HTTP ${resp.status} (${url.replace(/^http:\/\/127\.0\.0\.1:\d+/, '')})`,
      };
    };

    await runCheck('Client Portal HTTPS', 'Portals & Security', () => httpProbe(clientUrl, [200]));
    await runCheck('Admin Portal HTTPS', 'Portals & Security', () => httpProbe(adminUrl, [200]));
    await runCheck('Dozzle Live Logs Auth Wall', 'Portals & Security', () =>
      httpProbe('https://logs.energysmartng.com', [401]),
    );
    await runCheck('Unauth Guard (/client/driver-camera/overview)', 'Portals & Security', () =>
      httpProbe(`${localBase}/api/v1/client/driver-camera/overview`, [401]),
    );

    // 4. Live internal API & RBAC checks
    const hdrs: Record<string, string> = {};
    if (authHeader) hdrs['Authorization'] = authHeader;
    if (monitorKey) hdrs['X-Monitor-Key'] = monitorKey;

    const apiChecks: Array<[string, string, number[]]> = [
      ['Admin Profile', '/api/v1/admin/auth/me', authHeader ? [200] : [401]],
      ['Admin Companies', '/api/v1/admin/companies', authHeader ? [200] : [401]],
      ['Admin Vehicles', '/api/v1/admin/vehicles', authHeader ? [200] : [401]],
      ['Admin Maintenance Vendors', '/api/v1/admin/maintenance-vendors', authHeader ? [200] : [401]],
      ['API Command Center Overview', '/api/v1/admin/api-monitor/overview', [200]],
      ['API Command Center Logs', '/api/v1/admin/api-monitor/logs?page=1&limit=10', [200]],
    ];

    for (const [label, path, expected] of apiChecks) {
      await runCheck(label, 'Live APIs', () => httpProbe(`${localBase}${path}`, expected, hdrs));
    }

    const passed = results.filter((r) => r.passed).length;
    const failed = results.length - passed;
    const durationMs = Math.max(0, Date.now() - runStart);

    const [saved] = await this.dataSource.query(
      `INSERT INTO "qa_health_runs" ("environment", "triggeredBy", "passed", "failed", "total", "durationMs", "results")
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       RETURNING "id", "environment", "triggeredBy", "passed", "failed", "total", "durationMs", "results", "createdAt"`,
      [environment, triggeredBy || 'admin', passed, failed, results.length, durationMs, JSON.stringify(results)],
    );

    return saved;
  }

  /**
   * Returns ALL IoT-equipped vehicles across ALL ESN client companies (with clientName)
   * plus recent alarms across all clients for the ESN-Admin Live Command Center.
   */
  async getAllIotFleetLive() {
    const vehicles = await this.dataSource.query(`
      SELECT
        v."id" AS "vehicleId",
        v."plateNumber",
        v."make",
        v."model",
        v."year",
        v."assignedDriver",
        v."department",
        v."imei",
        v."cameraImei",
        v."trackerModel",
        v."ignitionStatus",
        v."isOnline",
        v."currentSpeed",
        v."fuelLevel",
        v."remainingFuelPercentage",
        v."lastLatitude",
        v."lastLongitude",
        v."lastLocationUpdate",
        v."lastHeartbeat",
        v."companyId" AS "clientId",
        COALESCE(c."legalName", 'Unassigned Client') AS "clientName"
      FROM "vehicles" v
      LEFT JOIN "companies" c ON c."id" = v."companyId"
      WHERE (v."imei" IS NOT NULL AND TRIM(v."imei") <> '')
         OR (v."cameraImei" IS NOT NULL AND TRIM(v."cameraImei") <> '')
         OR (v."lastLatitude" IS NOT NULL AND v."lastLongitude" IS NOT NULL)
      ORDER BY c."legalName" ASC NULLS LAST, v."plateNumber" ASC
    `);

    const alarms = await this.dataSource.query(`
      SELECT
        a."id",
        a."vehicleId",
        COALESCE(a."alertTypeName", a."alarmType", 'Alert') AS "type",
        a."alarmTime" AS "time",
        a."speed",
        v."plateNumber" AS "vehicle",
        COALESCE(c."legalName", 'Unassigned Client') AS "clientName"
      FROM "telemetry_alarms" a
      LEFT JOIN "vehicles" v ON v."id" = a."vehicleId"
      LEFT JOIN "companies" c ON c."id" = v."companyId"
      ORDER BY a."alarmTime" DESC
      LIMIT 40
    `);

    const [cnt24] = await this.dataSource.query(`
      SELECT COUNT(*)::int AS "cnt"
      FROM "telemetry_alarms"
      WHERE "alarmTime" >= NOW() - INTERVAL '24 hours'
    `);

    const fleet = vehicles.map((v: any) => {
      const lat = v.lastLatitude != null ? Number(v.lastLatitude) : null;
      const lng = v.lastLongitude != null ? Number(v.lastLongitude) : null;
      const fuel =
        v.remainingFuelPercentage != null
          ? Math.round(Number(v.remainingFuelPercentage))
          : v.fuelLevel != null
            ? Math.round(Number(v.fuelLevel))
            : null;
      return {
        vehicleId: String(v.vehicleId),
        plateNumber: String(v.plateNumber || 'Unknown'),
        makeModel: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim(),
        assignedDriver: String(v.assignedDriver || ''),
        department: String(v.department || ''),
        clientId: v.clientId ? String(v.clientId) : '',
        clientName: String(v.clientName || 'Unassigned Client'),
        imei: v.imei ? String(v.imei) : null,
        cameraImei: v.cameraImei ? String(v.cameraImei) : null,
        trackerModel: v.trackerModel ? String(v.trackerModel) : null,
        ignitionStatus: Boolean(v.ignitionStatus),
        isOnline: Boolean(v.isOnline),
        currentSpeed: Math.round(Number(v.currentSpeed || 0)),
        fuelPercent: fuel,
        lastUpdate: v.lastLocationUpdate || v.lastHeartbeat || null,
        location: lat != null && lng != null && (lat !== 0 || lng !== 0) ? { lat, lng } : null,
      };
    });

    const formattedAlarms = alarms.map((a: any) => {
      const t = String(a.type || 'Alert');
      const isCrit = /power|tamper|crash|collision|sos|tow|theft|cut|removal|panic/i.test(t);
      return {
        type: t,
        vehicle: String(a.vehicle || a.vehicleId || 'Unknown'),
        clientName: String(a.clientName || 'Unassigned Client'),
        time: a.time,
        speed: a.speed != null ? Math.round(Number(a.speed)) : null,
        severity: isCrit ? 'critical' : 'warning',
      };
    });

    return {
      success: true,
      connected: true,
      fleet,
      alarms: formattedAlarms,
      alarms24h: Number(cnt24?.cnt || 0),
      online: fleet.filter((f: any) => f.isOnline).length,
      clientCount: new Set(fleet.map((f: any) => f.clientName)).size,
      timestamp: Math.floor(Date.now() / 1000),
    };
  }
}
