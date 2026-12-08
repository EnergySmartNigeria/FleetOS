import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AiBillingService } from './ai-billing.service';

@ApiTags('Admin AI Credits')
@ApiBearerAuth()
@Controller('api/v1/admin/ai-agents')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AiAdminController {
    constructor(private readonly billingService: AiBillingService) {}

    @Get('credit-requests')
    @ApiOperation({ summary: 'List all client AI credit top-up requests' })
    async listCreditRequests(@Query('status') status?: string) {
        return this.billingService.listAllCreditRequests(status);
    }

    @Post('credit-requests/:id/approve')
    @ApiOperation({ summary: 'Approve bank transfer / extra AI credit request in 1 click' })
    async approveCreditRequest(@CurrentUser() admin: any, @Param('id') id: string) {
        return this.billingService.grantCreditsForRequest(id, admin.id);
    }

    @Post('credit-requests/:id/reject')
    @ApiOperation({ summary: 'Reject an AI credit request' })
    async rejectCreditRequest(@CurrentUser() admin: any, @Param('id') id: string) {
        return this.billingService.rejectCreditRequest(id, admin.id);
    }

    @Post('companies/:companyId/grant')
    @ApiOperation({ summary: 'Directly grant AI credits to a company' })
    async grantCredits(
        @Param('companyId') companyId: string,
        @Body() body: { credits: number },
    ) {
        return this.billingService.adminGrantCredits(companyId, Number(body.credits));
    }
}
