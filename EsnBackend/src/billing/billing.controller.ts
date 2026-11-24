import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { BillingService } from './billing.service';
import { GenerateInvoiceDto, InvoiceQueryDto, BillingDashboardDto } from './dto/invoice.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { Invoice } from './entities/invoice.entity';

@ApiTags('Admin Billing & Invoices')
@ApiBearerAuth()
@Controller('api/v1/admin/billing')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class BillingController {
    constructor(private readonly billingService: BillingService) { }

    @Get('dashboard')
    @ApiOperation({ summary: 'Get aggregated billing dashboard stats' })
    @ApiResponse({ status: 200, description: 'Return billing dashboard summary', type: BillingDashboardDto })
    async getDashboard() {
        return this.billingService.getBillingDashboard();
    }

    @Get('invoices')
    @ApiOperation({ summary: 'List all invoices' })
    @ApiResponse({ status: 200, description: 'Return paginated invoices', type: [Invoice] })
    async getInvoices(@Query() query: InvoiceQueryDto) {
        return this.billingService.findAllInvoices(query);
    }

    @Post('invoices/generate')
    @ApiOperation({ summary: 'Generate invoices for a specified period' })
    @ApiResponse({ status: 201, description: 'Return newly generated invoices', type: [Invoice] })
    async generateInvoices(@Body() dto: GenerateInvoiceDto) {
        return this.billingService.generateInvoices(dto);
    }
}
