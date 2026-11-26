import { Controller, Post, Body, Headers } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { WalletService } from './wallet.service';

@ApiTags('Public Payment Webhooks')
@Controller('api/v1/public/webhooks')
export class PaystackWebhookController {
  constructor(private readonly walletService: WalletService) {}

  @Post('paystack')
  @ApiOperation({ summary: 'Paystack charge.success webhook for instant wallet top-ups' })
  handlePaystack(@Body() body: any, @Headers('x-paystack-signature') signature?: string) {
    return this.walletService.handlePaystackWebhook(body, signature);
  }
}
