import { Injectable, UnauthorizedException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../../users/users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwt.secret'),
    });
  }

  async validate(payload: any) {
    this.logger.debug(`Validating JWT payload: ${JSON.stringify(payload)}`);

    let user: any;
    try {
      user = await this.usersService.findForAuth(payload.sub);
    } catch (err) {
      // DB connectivity error (timeout, pool exhaustion) — not a user auth failure
      this.logger.error(`DB error during JWT validation for user ${payload.sub}: ${err.message}`);
      throw new ServiceUnavailableException('Authentication service temporarily unavailable. Please retry.');
    }

    if (!user) {
      this.logger.warn(`User found in token (ID: ${payload.sub}) no longer exists`);
      throw new UnauthorizedException();
    }

    if (user.status !== 'active') {
      this.logger.warn(`User ${user.email} is not active (status: ${user.status})`);
      throw new UnauthorizedException('Account is not active');
    }

    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      companyId: user.companyId,
      region: user.region || null,
      accessRole: user.accessRole || null,
    };
  }
}
