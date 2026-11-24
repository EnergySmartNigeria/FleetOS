import {
    Controller,
    Post,
    Get,
    Body,
    Req,
    HttpCode,
    HttpStatus,
    ForbiddenException,
    Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JimiSyncService } from './jimi-sync.service';

// Public egress IPs documented by Tracksolid Pro (Jimi IoT) for Webhook Push
const JIMI_ALLOWED_IPS = new Set([
    '101.44.26.189',   // Mexico
    '101.46.140.34',   // Dublin
    '190.92.199.65',   // Singapore
    '127.0.0.1',
    '::1',
    '::ffff:127.0.0.1',
]);

@ApiTags('Webhooks')
@Controller('api/v1/webhooks/jimi')
export class JimiWebhookController {
    private readonly logger = new Logger(JimiWebhookController.name);

    constructor(private readonly jimiSyncService: JimiSyncService) { }

    @Get('alarm')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Tracksolid Pro (Jimi) Chapter 7.1 webhook verification probe' })
    verifyWebhook() {
        return { code: 200, msg: 'success' };
    }

    @Post('alarm')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Receive Tracksolid Pro (Jimi) Chapter 7.1 alarm push notifications' })
    async receiveAlarmPush(@Body() body: any, @Req() req: Request) {
        const forwarded = req.headers['x-forwarded-for'];
        const realIp = req.headers['x-real-ip'];
        const rawIp =
            (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]) ||
            (Array.isArray(realIp) ? realIp[0] : realIp) ||
            req.ip ||
            '';
        const clientIp = rawIp.trim().replace(/^::ffff:/, '');

        const isWhitelisted = JIMI_ALLOWED_IPS.has(clientIp);
        if (!isWhitelisted) {
            if (process.env.JIMI_WEBHOOK_STRICT_IP === 'true') {
                this.logger.warn(`🚫 Rejected Jimi webhook from non-whitelisted IP: ${clientIp}`);
                throw new ForbiddenException({ code: 403, msg: 'IP not whitelisted' });
            }
            this.logger.warn(`⚠️ Jimi webhook received from non-whitelisted IP: ${clientIp}`);
        }

        const msgType = body?.msgType || 'jimi.push.device.alarm';
        let parsedData: any = body?.data ?? body;

        if (typeof parsedData === 'string') {
            try {
                parsedData = JSON.parse(parsedData);
            } catch (err: any) {
                this.logger.warn(`⚠️ Failed to parse Jimi webhook data JSON: ${err?.message}`);
                return { code: 400, msg: 'invalid data json' };
            }
        }

        const items = Array.isArray(parsedData) ? parsedData : [parsedData];
        let recorded = 0;

        for (const item of items) {
            if (item && typeof item === 'object' && item.imei) {
                try {
                    const saved = await this.jimiSyncService.handlePushAlarm(item);
                    if (saved) recorded += 1;
                } catch (err: any) {
                    this.logger.error(`❌ Error processing Jimi push alarm for ${item.imei}: ${err?.message}`);
                }
            }
        }

        this.logger.log(
            `📩 Jimi Webhook (${msgType}) from ${clientIp}: ${items.length} item(s), ${recorded} recorded.`,
        );

        return { code: 200, msg: 'success' };
    }
}
