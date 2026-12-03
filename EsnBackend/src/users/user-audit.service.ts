import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  UserAuditLog,
  UserAuditAction,
  UserRegistrationSource,
} from './entities/user-audit-log.entity';

export interface AuditRequestContext {
  source?: UserRegistrationSource;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, any> | null;
}

@Injectable()
export class UserAuditService implements OnModuleInit {
  private readonly logger = new Logger(UserAuditService.name);
  private readonly ipGeoCache = new Map<string, { location: string; cachedAt: number }>();
  private readonly GEO_TTL_MS = 24 * 60 * 60 * 1000;

  constructor(
    @InjectRepository(UserAuditLog)
    private readonly auditRepo: Repository<UserAuditLog>,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "user_audit_logs" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "targetUserId" varchar(64),
          "targetEmail" varchar(180) NOT NULL,
          "targetRole" varchar(40),
          "companyId" varchar(64),
          "action" varchar(40) NOT NULL,
          "registrationSource" varchar(48) NOT NULL DEFAULT 'SYSTEM_PROCESS',
          "actorUserId" varchar(64),
          "actorEmail" varchar(180),
          "actorRole" varchar(40),
          "ipAddress" varchar(64),
          "device" varchar(160),
          "userAgent" text,
          "location" varchar(180),
          "metadata" jsonb,
          "createdAt" timestamp NOT NULL DEFAULT NOW()
        )
      `);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "IDX_user_audit_target" ON "user_audit_logs" ("targetUserId")`);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "IDX_user_audit_email" ON "user_audit_logs" ("targetEmail")`);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "IDX_user_audit_created" ON "user_audit_logs" ("createdAt" DESC)`);

      // Additive provisioning summary columns on users (safe with DDL drop-column guard)
      const userCols = [
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "registrationSource" varchar(48)`,
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "createdByUserId" varchar(64)`,
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "createdByEmail" varchar(180)`,
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "registrationIp" varchar(64)`,
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "registrationDevice" varchar(160)`,
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "registrationLocation" varchar(180)`,
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLoginAt" timestamp`,
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLoginIp" varchar(64)`,
      ];
      for (const sql of userCols) {
        await this.dataSource.query(sql);
      }

      // Label pre-existing users cleanly
      await this.dataSource.query(
        `UPDATE "users" SET "registrationSource" = 'LEGACY_PRE_AUDIT' WHERE "registrationSource" IS NULL`,
      );
    } catch (err) {
      this.logger.warn(`UserAuditService schema init warning: ${err.message}`);
    }
  }

  static extractIp(req: any): string | null {
    if (!req) return null;
    const xff = req.headers?.['x-forwarded-for'] || req.headers?.['X-Forwarded-For'];
    if (typeof xff === 'string' && xff.trim()) {
      const first = xff.split(',')[0].trim();
      if (first) return first.replace(/^::ffff:/, '');
    }
    const realIp = req.headers?.['x-real-ip'] || req.headers?.['X-Real-IP'];
    if (typeof realIp === 'string' && realIp.trim()) {
      return realIp.trim().replace(/^::ffff:/, '');
    }
    const raw = req.ip || req.socket?.remoteAddress || null;
    return raw ? String(raw).replace(/^::ffff:/, '') : null;
  }

  static extractRequestContext(
    req: any,
    actor?: any,
    source?: UserRegistrationSource,
  ): AuditRequestContext {
    return {
      source,
      actorUserId: actor?.id || actor?.sub || null,
      actorEmail: actor?.email || null,
      actorRole: actor?.role || null,
      ipAddress: UserAuditService.extractIp(req),
      userAgent: (req?.headers?.['user-agent'] || req?.headers?.['User-Agent'] || null) as string | null,
    };
  }

  parseDevice(userAgent?: string | null): string {
    const ua = (userAgent || '').trim();
    if (!ua) return 'System / API Process';

    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
    else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
    else if (/Postman|insomnia|curl|python|axios/i.test(ua)) browser = 'API Client';

    let os = 'Unknown OS';
    if (/iPhone/i.test(ua)) os = 'iPhone (iOS)';
    else if (/iPad/i.test(ua)) os = 'iPad (iPadOS)';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Windows NT 10/i.test(ua)) os = 'Windows 10/11';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    return `${browser} • ${os}`;
  }

  private isPrivateIp(ip: string): boolean {
    return (
      !ip ||
      ip === '127.0.0.1' ||
      ip === '::1' ||
      ip.startsWith('10.') ||
      ip.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
    );
  }

  private async resolveIpLocation(ip?: string | null): Promise<string | null> {
    if (!ip) return null;
    if (this.isPrivateIp(ip)) return 'Internal Network';

    const cached = this.ipGeoCache.get(ip);
    if (cached && Date.now() - cached.cachedAt < this.GEO_TTL_MS) {
      return cached.location;
    }

    try {
      const resp = await fetch(
        `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,city,regionName,country`,
        { signal: AbortSignal.timeout(2500) },
      );
      if (!resp.ok) return null;
      const data: any = await resp.json();
      if (data?.status === 'success') {
        const parts = [data.city, data.regionName, data.country].filter(
          (p, i, arr) => p && arr.indexOf(p) === i,
        );
        const loc = parts.join(', ');
        if (loc) {
          this.ipGeoCache.set(ip, { location: loc, cachedAt: Date.now() });
          return loc;
        }
      }
    } catch {
      // Non-blocking fallback
    }
    return null;
  }

  async recordEvent(params: {
    action: UserAuditAction;
    targetUserId?: string | null;
    targetEmail: string;
    targetRole?: string | null;
    companyId?: string | null;
    context?: AuditRequestContext;
  }): Promise<void> {
    try {
      const ctx = params.context || {};
      const ip = ctx.ipAddress || null;
      const device = this.parseDevice(ctx.userAgent);
      const source: UserRegistrationSource = ctx.source || 'SYSTEM_PROCESS';

      const entry = this.auditRepo.create({
        targetUserId: params.targetUserId || null,
        targetEmail: String(params.targetEmail || '').toLowerCase(),
        targetRole: params.targetRole || null,
        companyId: params.companyId || null,
        action: params.action,
        registrationSource: source,
        actorUserId: ctx.actorUserId || null,
        actorEmail: ctx.actorEmail || (source === 'SELF_REGISTRATION' ? params.targetEmail : 'System'),
        actorRole: ctx.actorRole || (source === 'SELF_REGISTRATION' ? 'self' : 'system'),
        ipAddress: ip,
        device,
        userAgent: ctx.userAgent || null,
        location: ip && this.isPrivateIp(ip) ? 'Internal Network' : null,
        metadata: ctx.metadata || null,
      });

      const saved = await this.auditRepo.save(entry);

      // Update summary columns on users table for fast lookup
      if (params.targetUserId) {
        if (params.action === 'USER_CREATED') {
          await this.dataSource
            .query(
              `UPDATE "users"
               SET "registrationSource" = $1,
                   "createdByUserId" = $2,
                   "createdByEmail" = $3,
                   "registrationIp" = $4,
                   "registrationDevice" = $5
               WHERE id = $6`,
              [source, ctx.actorUserId || null, entry.actorEmail, ip, device, params.targetUserId],
            )
            .catch(() => {});
        } else if (params.action === 'LOGIN_SUCCESS') {
          await this.dataSource
            .query(
              `UPDATE "users" SET "lastLoginAt" = NOW(), "lastLoginIp" = $1 WHERE id = $2`,
              [ip, params.targetUserId],
            )
            .catch(() => {});
        }
      }

      // Non-blocking background IP -> City/Country geolocation enrichment
      if (ip && !this.isPrivateIp(ip)) {
        void this.resolveIpLocation(ip).then(async (loc) => {
          if (!loc) return;
          await this.auditRepo.update(saved.id, { location: loc }).catch(() => {});
          if (params.action === 'USER_CREATED' && params.targetUserId) {
            await this.dataSource
              .query(`UPDATE "users" SET "registrationLocation" = $1 WHERE id = $2`, [loc, params.targetUserId])
              .catch(() => {});
          }
        });
      }
    } catch (err) {
      this.logger.warn(`Failed to record user audit event (${params.action}): ${err.message}`);
    }
  }

  async listAuditTrail(filters?: {
    search?: string;
    source?: string;
    action?: string;
    targetUserId?: string;
    limit?: number;
  }) {
    const qb = this.auditRepo.createQueryBuilder('log').orderBy('log.createdAt', 'DESC');
    if (filters?.targetUserId) {
      qb.andWhere('log.targetUserId = :targetUserId', { targetUserId: filters.targetUserId });
    }
    if (filters?.source && filters.source !== 'ALL') {
      qb.andWhere('log.registrationSource = :source', { source: filters.source });
    }
    if (filters?.action && filters.action !== 'ALL') {
      qb.andWhere('log.action = :action', { action: filters.action });
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(log.targetEmail) LIKE :q OR LOWER(COALESCE(log.actorEmail, \'\')) LIKE :q OR LOWER(COALESCE(log.ipAddress, \'\')) LIKE :q OR LOWER(COALESCE(log.location, \'\')) LIKE :q OR LOWER(COALESCE(log.device, \'\')) LIKE :q)',
        { q },
      );
    }

    const limit = Math.min(Math.max(Number(filters?.limit) || 150, 10), 500);
    const items = await qb.take(limit).getMany();

    const [totalEvents, createdEvents, loginEvents, userSummary] = await Promise.all([
      this.auditRepo.count(),
      this.auditRepo.count({ where: { action: 'USER_CREATED' } }),
      this.auditRepo.count({ where: { action: 'LOGIN_SUCCESS' } }),
      this.dataSource
        .query(
          `SELECT "id", "email", "firstName", "lastName", "role", "status", "companyId",
                  "registrationSource", "createdByEmail", "registrationIp",
                  "registrationDevice", "registrationLocation", "lastLoginAt", "lastLoginIp", "createdAt"
           FROM "users"
           ORDER BY "createdAt" DESC
           LIMIT 200`,
        )
        .catch(() => []),
    ]);

    return {
      items,
      users: userSummary,
      stats: {
        totalEvents,
        createdEvents,
        loginEvents,
        totalUsers: userSummary.length,
      },
    };
  }
}
