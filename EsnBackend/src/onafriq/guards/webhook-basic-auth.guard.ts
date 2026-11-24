import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

/**
 * Validates incoming Onafriq webhook requests using HTTP Basic Authentication.
 * Credentials are stored in ONAFRIQ_WEBHOOK_USERNAME and ONAFRIQ_WEBHOOK_PASSWORD env vars.
 */
@Injectable()
export class WebhookBasicAuthGuard implements CanActivate {
    private readonly logger = new Logger(WebhookBasicAuthGuard.name);
    private readonly expectedUsername: string;
    private readonly expectedPassword: string;

    constructor(private readonly configService: ConfigService) {
        this.expectedUsername = this.configService.get<string>('ONAFRIQ_WEBHOOK_USERNAME');
        this.expectedPassword = this.configService.get<string>('ONAFRIQ_WEBHOOK_PASSWORD');
    }

    canActivate(context: ExecutionContext): boolean {
        const request = context.switchToHttp().getRequest<Request>();
        const authHeader = request.headers['authorization'];

        if (!authHeader || !authHeader.startsWith('Basic ')) {
            this.logger.warn('Webhook request missing or invalid Authorization header');
            throw new UnauthorizedException('Missing Basic Authorization header');
        }

        const base64Credentials = authHeader.split(' ')[1];
        const decoded = Buffer.from(base64Credentials, 'base64').toString('utf-8');
        const [username, password] = decoded.split(':');

        if (username !== this.expectedUsername || password !== this.expectedPassword) {
            this.logger.warn(`Webhook authentication failed for username: ${username}`);
            throw new UnauthorizedException('Invalid webhook credentials');
        }

        return true;
    }
}
