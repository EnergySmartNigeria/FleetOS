import { Injectable, UnauthorizedException, ForbiddenException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import { UserAuditService } from '../users/user-audit.service';
import { WalletService } from '../wallet/wallet.service';
import { EmailService } from '../email/email.service';
import { LoginDto } from './dto/login.dto';
import { Role } from '../common/enums/role.enum';
import { UserStatus } from '../common/enums/user-status.enum';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly failedAttempts = new Map<string, { count: number; lockedUntil?: number }>();

  constructor(
    private readonly usersService: UsersService,
    private readonly userAuditService: UserAuditService,
    private readonly walletService: WalletService,
    private readonly jwtService: JwtService,
    private readonly dataSource: DataSource,
    private readonly emailService: EmailService,
  ) { }

  private async logLoginAttempt(entry: {
    userId?: string | null;
    companyId?: string | null;
    email: string;
    status: 'SUCCESS' | 'FAILED' | 'LOCKED' | 'OTP_REQUIRED';
    reason?: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }) {
    try {
      await this.dataSource.query(
        `INSERT INTO auth_login_audit ("userId", "companyId", email, "ipAddress", "userAgent", status, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          entry.userId || null,
          entry.companyId || null,
          entry.email.toLowerCase(),
          entry.ipAddress || null,
          entry.userAgent || null,
          entry.status,
          entry.reason || null,
        ],
      );
    } catch {
      // Never block login if audit table isn't ready yet
    }
  }

  async login(loginDto: LoginDto, role?: Role, reqMeta?: { ip?: string; userAgent?: string }) {
    const emailKey = String(loginDto.email || '').trim().toLowerCase();
    const now = Date.now();

    // 1. Brute-force lockout check
    const tracker = this.failedAttempts.get(emailKey);
    if (tracker?.lockedUntil && tracker.lockedUntil > now) {
      const minsLeft = Math.ceil((tracker.lockedUntil - now) / 60000);
      await this.logLoginAttempt({
        email: emailKey,
        status: 'LOCKED',
        reason: `Account locked (${minsLeft}m remaining)`,
        ipAddress: reqMeta?.ip,
        userAgent: reqMeta?.userAgent,
      });
      throw new UnauthorizedException(
        `Too many failed login attempts. Account temporarily locked for ${minsLeft} minute(s).`,
      );
    }

    const user = await this.usersService.validateUser(loginDto.email, loginDto.password);

    if (!user) {
      const nextCount = (tracker?.count || 0) + 1;
      const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_WINDOW_MS : undefined;
      this.failedAttempts.set(emailKey, { count: nextCount, lockedUntil });
      await this.logLoginAttempt({
        email: emailKey,
        status: lockedUntil ? 'LOCKED' : 'FAILED',
        reason: lockedUntil ? 'Exceeded 5 failed login attempts (locked 15m)' : `Invalid credentials (attempt ${nextCount}/${MAX_FAILED_ATTEMPTS})`,
        ipAddress: reqMeta?.ip,
        userAgent: reqMeta?.userAgent,
      });
      throw new UnauthorizedException(
        lockedUntil
          ? 'Too many failed login attempts. Account locked for 15 minutes.'
          : 'Invalid credentials',
      );
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Your account is pending approval or has been blocked. Please contact support.');
    }

    if (role && user.role !== role) {
      throw new UnauthorizedException('Invalid credentials for this portal');
    }

    // Strict Product Tier Isolation: prevent FleetOS Lite accounts from signing into Full Suite and vice versa
    // Exception: ESN's in-house test account (contact@energysmartng.com) is permitted on both tiers for testing.
    const isInternalDualTierTestAccount = emailKey === 'contact@energysmartng.com';
    const requestedPortalTier =
      loginDto.portalTier && String(loginDto.portalTier).toUpperCase() === 'FLEETOS_LITE'
        ? 'FLEETOS_LITE'
        : loginDto.portalTier && String(loginDto.portalTier).toUpperCase() === 'FLEETOS'
          ? 'FLEETOS'
          : null;

    if (role === Role.CLIENT && requestedPortalTier && !isInternalDualTierTestAccount) {
      const accountTier =
        (user.company?.preferences as any)?.productTier === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
      if (requestedPortalTier === 'FLEETOS' && accountTier === 'FLEETOS_LITE') {
        await this.logLoginAttempt({
          userId: user.id,
          companyId: user.companyId,
          email: user.email,
          status: 'FAILED',
          reason: 'Blocked: FleetOS Lite account attempted login on FleetOS Full Suite',
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.userAgent,
        });
        throw new ForbiddenException(
          'This account is registered for FleetOS Lite. Please switch to the FleetOS Lite tab to sign in.',
        );
      }
      if (requestedPortalTier === 'FLEETOS_LITE' && accountTier === 'FLEETOS') {
        await this.logLoginAttempt({
          userId: user.id,
          companyId: user.companyId,
          email: user.email,
          status: 'FAILED',
          reason: 'Blocked: FleetOS Full Suite account attempted login on FleetOS Lite',
          ipAddress: reqMeta?.ip,
          userAgent: reqMeta?.userAgent,
        });
        throw new ForbiddenException(
          'This account is registered for FleetOS Full Suite. Please switch to the FleetOS tab to sign in.',
        );
      }
    }

    // 2. Optional Email 2FA OTP check (only when user has explicitly enabled 2FA)
    try {
      const twoFaRows = await this.dataSource.query(
        `SELECT enabled, "otpCode", "otpExpiresAt" FROM auth_user_2fa WHERE "userId" = $1 LIMIT 1`,
        [user.id],
      );
      const twoFa = twoFaRows?.[0];
      if (twoFa?.enabled) {
        if (!loginDto.otpCode) {
          const code = String(Math.floor(100000 + Math.random() * 900000));
          const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
          await this.dataSource.query(
            `UPDATE auth_user_2fa SET "otpCode" = $1, "otpExpiresAt" = $2, "updatedAt" = NOW() WHERE "userId" = $3`,
            [code, expiresAt, user.id],
          );
          await this.logLoginAttempt({
            userId: user.id,
            companyId: user.companyId,
            email: user.email,
            status: 'OTP_REQUIRED',
            reason: '2FA Email OTP dispatched',
            ipAddress: reqMeta?.ip,
            userAgent: reqMeta?.userAgent,
          });
          // Send OTP via EmailService (best-effort)
          (this.emailService as any)?.sendMail?.({
            to: user.email,
            subject: 'Your FleetOS Login Verification Code (2FA)',
            html: `<p>Your FleetOS one-time verification code is <strong>${code}</strong>. It expires in 10 minutes.</p>`,
          })?.catch?.((err: any) => this.logger.warn(`2FA email dispatch warning: ${err?.message}`));

          return {
            requiresOtp: true,
            email: user.email,
            message: 'A 6-digit verification code has been sent to your email.',
          };
        }

        const expired = !twoFa.otpExpiresAt || new Date(twoFa.otpExpiresAt).getTime() < Date.now();
        if (expired || String(twoFa.otpCode) !== String(loginDto.otpCode).trim()) {
          await this.logLoginAttempt({
            userId: user.id,
            companyId: user.companyId,
            email: user.email,
            status: 'FAILED',
            reason: 'Invalid or expired 2FA OTP code',
            ipAddress: reqMeta?.ip,
            userAgent: reqMeta?.userAgent,
          });
          throw new UnauthorizedException('Invalid or expired 2FA verification code.');
        }

        await this.dataSource.query(
          `UPDATE auth_user_2fa SET "otpCode" = NULL, "otpExpiresAt" = NULL WHERE "userId" = $1`,
          [user.id],
        );
      }
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      // Ignore if 2FA table doesn't exist yet
    }

    // Clear failed-attempt counter on success
    this.failedAttempts.delete(emailKey);
    await this.logLoginAttempt({
      userId: user.id,
      companyId: user.companyId,
      email: user.email,
      status: 'SUCCESS',
      reason: 'Authenticated',
      ipAddress: reqMeta?.ip,
      userAgent: reqMeta?.userAgent,
    });
    await this.userAuditService.recordEvent({
      action: 'LOGIN_SUCCESS',
      targetUserId: user.id,
      targetEmail: user.email,
      targetRole: user.role,
      companyId: user.companyId || null,
      context: {
        source: user.role === Role.ADMIN ? 'ADMIN_PORTAL' : 'SELF_REGISTRATION',
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        ipAddress: reqMeta?.ip || null,
        userAgent: reqMeta?.userAgent || null,
      },
    });

    const payload = { email: user.email, sub: user.id, role: user.role };
    const access_token = this.jwtService.sign(payload);

    return {
      access_token,
      accessToken: access_token,
      token: access_token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        companyId: user.companyId,
        company: user.company,
        companyName: user.company?.legalName,
        region: user.region || null,
        accessRole: user.accessRole || null,
        productTier:
          isInternalDualTierTestAccount && requestedPortalTier
            ? requestedPortalTier
            : (user.company?.preferences as any)?.productTier || 'FLEETOS',
        companyRegions: Array.isArray(user.company?.regions) ? user.company.regions : [],
      },
    };
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findOne(userId);
    if (!user) {
      throw new UnauthorizedException();
    }
    return user;
  }

  async validateUser(email: string, password: string) {
    return this.usersService.validateUser(email, password);
  }
}
