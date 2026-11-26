import { Controller, Get, UseGuards, Post, Body, Param } from '@nestjs/common';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiBody } from '@nestjs/swagger';
import { WalletService } from '../../wallet/wallet.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { TopUpDto, LoadCardDto, WithdrawDto } from '../../wallet/dto/wallet.dto';

@ApiTags('Client Wallet')
@ApiBearerAuth()
@Controller('api/v1/client/wallet')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientWalletController {
  constructor(private readonly walletService: WalletService) { }

  @Get('balance')
  @ApiOperation({ summary: 'Get current wallet balance' })
  @ApiResponse({
    status: 200,
    description: 'Returns wallet balance and currency',
    schema: {
      type: 'object',
      properties: {
        balance: { type: 'number', example: 15000.50 },
        currency: { type: 'string', example: 'NGN' },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getBalance(@CurrentUser() user: any) {
    const wallet = await this.walletService.getWalletByUserId(user.id);
    return {
      balance: wallet.balance,
      currency: wallet.currency,
    };
  }

  @Get('transactions')
  @ApiOperation({ summary: 'Get wallet specific transactions' })
  @ApiResponse({
    status: 200,
    description: 'Returns paginated wallet transactions',
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: { $ref: '#/components/schemas/Transaction' }
        },
        total: { type: 'number', example: 50 },
        page: { type: 'number', example: 1 },
        limit: { type: 'number', example: 10 }
      }
    }
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getWalletTransactions(@CurrentUser() user: any) {
    return this.walletService.getWalletTransactionsList(user.id);
  }

  @Get('funding-config')
  @ApiOperation({ summary: 'Get hybrid wallet funding options (ESN bank details & Paystack status)' })
  getFundingConfig() {
    return this.walletService.getFundingConfig();
  }

  @Get('funding-requests')
  @ApiOperation({ summary: 'List current client wallet funding requests' })
  getMyFundingRequests(@CurrentUser() user: any) {
    return this.walletService.listMyFundingRequests(user.id);
  }

  @Get('verify-paystack/:reference')
  @ApiOperation({ summary: 'Verify Paystack top-up callback and credit wallet idempotently' })
  verifyPaystack(@Param('reference') reference: string) {
    return this.walletService.verifyPaystackReference(reference);
  }

  @Post('top-up')
  @ApiOperation({ summary: 'Hybrid wallet top-up (Corporate Bank Transfer or Paystack instant checkout)' })
  @ApiBody({ type: TopUpDto })
  async topUp(@CurrentUser() user: any, @Body() dto: TopUpDto) {
    return this.walletService.topUp(user.id, dto.amount, {
      method: dto.method,
      transferReference: dto.transferReference,
      bankName: dto.bankName,
      receiptDataUrl: dto.receiptDataUrl,
      receiptFileName: dto.receiptFileName,
      notes: dto.notes,
      email: user.email,
      companyId: user.companyId,
    });
  }

  @Post('load-card')
  @ApiOperation({
    summary: 'Move funds from wallet to card',
    description: 'Deducts the specified amount from the internal system wallet and loads it onto the user\'s physical/virtual card via Onafriq. This operation is atomic.'
  })
  @ApiBody({ type: LoadCardDto })
  @ApiResponse({
    status: 201,
    description: 'Card loaded successfully',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'success' },
        reference: { type: 'string', example: 'LOAD-1678234567' },
        message: { type: 'string', example: 'Card loaded successfully' },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Insufficient wallet balance' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Wallet or card not found' })
  async loadCard(@CurrentUser() user: any, @Body() dto: LoadCardDto) {
    return this.walletService.loadCard(user.id, dto.vehicleId, dto.amount);
  }

  @Post('withdraw')
  @ApiOperation({ summary: 'Withdraw funds from wallet' })
  @ApiBody({ type: WithdrawDto })
  @ApiResponse({
    status: 201,
    description: 'Withdrawal initiated successfully',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'Withdrawal initiated successfully' },
        balance: { type: 'number', example: 0.00 },
        reference: { type: 'string', example: 'REF789012' },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Insufficient balance for withdrawal' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async withdraw(@CurrentUser() user: any, @Body() dto: WithdrawDto) {
    return this.walletService.withdraw(user.id, dto.amount, dto.bankDetails);
  }
  @Get()
  @ApiOperation({ summary: 'Get complete wallet record' })
  @ApiResponse({
    status: 200,
    description: 'Returns the full wallet record including balance, currency, and timestamps.',
    type: Wallet
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getWallet(@CurrentUser() user: any) {
    return this.walletService.getWalletByUserId(user.id);
  }
}
