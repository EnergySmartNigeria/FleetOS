import {
    Controller, Post, Body, UseGuards, HttpCode, HttpStatus, Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiSecurity } from '@nestjs/swagger';
import { OnafriqService } from '../onafriq.service';
import { TransactionWebhookDto } from '../dto/transaction-webhook.dto';
import { PinChangeWebhookDto } from '../dto/pin-change-webhook.dto';
import { CardCreationWebhookDto } from '../dto/card-creation-webhook.dto';
import { WebhookBasicAuthGuard } from '../guards/webhook-basic-auth.guard';

@ApiTags('Webhooks')
@ApiSecurity('basic')
@Controller('v1')
export class OnafriqWebhookController {
    private readonly logger = new Logger(OnafriqWebhookController.name);

    constructor(private readonly onafriqService: OnafriqService) { }

    /**
     * Onafriq Transaction Notification Webhook
     * 
     * Receives real-time transaction events from Onafriq for card spend,
     * credits, and debits. Secured via Basic Authentication.
     */
    @Post('transaction')
    @UseGuards(WebhookBasicAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Onafriq Transaction Webhook',
        description: 'Receives transaction notification events from Onafriq. Secured with Basic Auth. Must return 200 with acknowledgment payload.',
    })
    @ApiResponse({
        status: 200,
        description: 'Webhook acknowledged successfully',
        schema: {
            properties: {
                requestId: { type: 'number' },
                responseId: { type: 'number' },
                errorCode: { type: 'string' },
                errorMessage: { type: 'string' },
                responseDate: { type: 'string', format: 'date-time' },
            },
        },
    })
    @ApiResponse({ status: 401, description: 'Unauthorized — invalid Basic Auth credentials' })
    async handleTransactionWebhook(@Body() payload: TransactionWebhookDto) {
        this.logger.log(
            `Received Onafriq webhook: txId=${payload.transactionId}, type=${payload.creditOrDebit}, amount=${payload.baseAmount} ${payload.currencyCode}`
        );

        // Process the transaction asynchronously (don't await — respond immediately)
        this.onafriqService.processWebhookTransaction(payload).catch((err) => {
            this.logger.error(`Webhook processing failed for txId=${payload.transactionId}:`, err.message);
        });

        // MUST return 200 with this exact structure per Onafriq spec
        return {
            requestId: payload.requestId,
            responseId: Math.floor(Math.random() * 1000000),
            errorCode: '0',
            errorMessage: 'Success',
            responseDate: new Date().toISOString(),
        };
    }

    /**
     * Onafriq Card PIN Change Webhook
     * 
     * Receives event when a card PIN is changed.
     * Secured via Basic Authentication.
     */
    @Post('pinchange')
    @UseGuards(WebhookBasicAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Onafriq Card PIN Change Webhook',
        description: 'Receives PIN change notification events from Onafriq. Must return 200 with acknowledgment.',
    })
    @ApiResponse({
        status: 200,
        description: 'Webhook acknowledged successfully',
        schema: {
            properties: {
                requestId: { type: 'number' },
                responseId: { type: 'number' },
                errorCode: { type: 'string' },
                errorMessage: { type: 'string' },
                responseDate: { type: 'string', format: 'date-time' },
            },
        },
    })
    @ApiResponse({ status: 401, description: 'Unauthorized — invalid Basic Auth credentials' })
    async handlePinChangeWebhook(@Body() payload: PinChangeWebhookDto) {
        this.logger.log(
            `Received PIN change webhook: lastFour=${payload.lastFourDigits}, phone=${payload.PhoneNumber?.number}`
        );

        // Process asynchronously
        this.onafriqService.processPinChangeWebhook(payload).catch((err) => {
            this.logger.error(`PIN change processing failed for card *${payload.lastFourDigits}:`, err.message);
        });

        // Return exact acknowledgment format
        return {
            requestId: payload.requestId,
            responseId: Math.floor(Math.random() * 1000000),
            errorCode: '0',
            errorMessage: 'Success',
            responseDate: new Date().toISOString(),
        };
    }

    /**
     * Onafriq Card Creation Webhook
     * 
     * Receives event when a new card is successfully created/issued.
     * Secured via Basic Authentication.
     */
    @Post('cardcreation')
    @UseGuards(WebhookBasicAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Onafriq Card Creation Webhook',
        description: 'Receives card creation notification events from Onafriq. Must return 200 with acknowledgment.',
    })
    @ApiResponse({
        status: 200,
        description: 'Webhook acknowledged successfully',
        schema: {
            properties: {
                requestId: { type: 'number' },
                responseId: { type: 'number' },
                errorCode: { type: 'string' },
                errorMessage: { type: 'string' },
                responseDate: { type: 'string', format: 'date-time' },
            },
        },
    })
    @ApiResponse({ status: 401, description: 'Unauthorized — invalid Basic Auth credentials' })
    async handleCardCreationWebhook(@Body() payload: CardCreationWebhookDto) {
        this.logger.log(
            `Received Card Creation webhook: lastFour=${payload.lastFourDigits}, customerId=${payload.customerId}`
        );

        // Process asynchronously
        this.onafriqService.processCardCreationWebhook(payload).catch((err) => {
            this.logger.error(`Card creation processing failed for card *${payload.lastFourDigits}:`, err.message);
        });

        // Return exact acknowledgment format
        return {
            requestId: payload.requestId,
            responseId: Math.floor(Math.random() * 1000000),
            errorCode: '0',
            errorMessage: 'Success',
            responseDate: new Date().toISOString(),
        };
    }
}
