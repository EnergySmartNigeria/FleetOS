import { Controller, Get, Post, Put, Body, Query, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { BillingService } from '../../billing/billing.service';
import { WalletService } from '../../wallet/wallet.service';
import { GenerateInvoiceDto, InvoiceQueryDto } from '../../billing/dto/invoice.dto';

@ApiTags('Admin Billing')
@ApiBearerAuth()
@Controller('api/v1/admin/billing')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminBillingController {
    constructor(
        private readonly billingService: BillingService,
        private readonly walletService: WalletService,
    ) { }

    @Get('dashboard')
    @ApiOperation({ summary: 'Get aggregate billing dashboard stats' })
    @ApiResponse({
        status: 200,
        description: 'Returns billing dashboard statistics',
        schema: {
            type: 'object',
            properties: {
                monthlyRevenue: { type: 'number', example: 15800000 },
                outstanding: { type: 'number', example: 2400000 },
                paidThisMonth: { type: 'number', example: 13400000 },
                avgPaymentTimeDays: { type: 'number', example: 12 }
            }
        }
    })
    async getDashboardStats() {
        return this.billingService.getBillingDashboard();
    }

    @Get('invoices')
    @ApiOperation({ summary: 'Get all invoices with filters and pagination' })
    async getInvoices(@Query() query: InvoiceQueryDto) {
        return this.billingService.findAllInvoices(query);
    }

    @Post('invoices/generate')
    @ApiOperation({ summary: 'Generate invoices for a given period' })
    async generateInvoices(@Body() dto: GenerateInvoiceDto) {
        return this.billingService.generateInvoices(dto);
    }

    @Put('invoices/:id/pay')
    @ApiOperation({ summary: 'Mark an invoice as paid' })
    async markInvoicePaid(@Param('id') id: string) {
        return this.billingService.markAsPaid(id);
    }

    @Post('invoices/:id/remind')
    @ApiOperation({ summary: 'Send a payment reminder email to the company' })
    async sendInvoiceReminder(@Param('id') id: string) {
        return this.billingService.sendReminder(id);
    }

    // ── Hybrid Wallet Funding Approvals ───────────────────────────────────────

    @Get('funding-requests')
    @ApiOperation({ summary: 'List all client corporate wallet funding requests' })
    async listFundingRequests() {
        return this.walletService.listAdminFundingRequests();
    }

    @Post('funding-requests/:id/approve')
    @ApiOperation({ summary: 'Approve a pending bank-transfer funding request and credit the client wallet' })
    async approveFundingRequest(@CurrentUser() user: any, @Param('id') id: string) {
        return this.walletService.approveFundingRequest(id, user?.email);
    }

    @Post('funding-requests/:id/reject')
    @ApiOperation({ summary: 'Reject a pending wallet funding request' })
    async rejectFundingRequest(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { reason?: string },
    ) {
        return this.walletService.rejectFundingRequest(id, body?.reason || '', user?.email);
    }
}
