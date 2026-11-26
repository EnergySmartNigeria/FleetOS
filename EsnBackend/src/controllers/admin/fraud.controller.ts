import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Param,
    Query,
    Body,
    UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { FraudGovernanceService } from '../../fleet/fraud-governance.service';
import { FuelFraudService } from '../../fleet/fuel-fraud.service';
import { FraudAlertStatus } from '../../fleet/entities/fraud-alert.entity';

@ApiTags('Admin Fraud Oversight & KYB')
@ApiBearerAuth()
@Controller('api/v1/admin/fraud')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminFraudController {
    constructor(
        private readonly governanceService: FraudGovernanceService,
        private readonly fraudService: FuelFraudService,
    ) { }

    @Get('overview')
    @ApiOperation({ summary: 'Cross-client fraud alerts, skimming clusters, station blacklists, approvals, KYB risk, and login audits' })
    getOverview(
        @Query('category') category?: string,
        @Query('severity') severity?: string,
        @Query('status') status?: string,
        @Query('search') search?: string,
    ) {
        return this.governanceService.getAdminFraudOverview({ category, severity, status, search });
    }

    @Patch('alerts/:companyId/:id')
    @ApiOperation({ summary: 'Update any client fraud alert status from ESN Admin' })
    updateAlert(
        @CurrentUser() user: any,
        @Param('companyId') companyId: string,
        @Param('id') id: string,
        @Body() body: { status: FraudAlertStatus; resolutionNotes?: string },
    ) {
        return this.fraudService.updateAlertStatus(companyId, id, user, body.status, body.resolutionNotes);
    }

    @Post('stations/watchlist')
    @ApiOperation({ summary: 'Globally blacklist or whitelist a filling station across all FleetOS clients' })
    upsertGlobalStation(
        @CurrentUser() user: any,
        @Body() body: { merchantName: string; status: 'BLACKLISTED' | 'WHITELISTED' | 'WATCHLIST'; reason?: string },
    ) {
        return this.governanceService.upsertStationWatchlist({
            companyId: null,
            merchantName: body.merchantName,
            status: body.status || 'BLACKLISTED',
            reason: body.reason,
            addedBy: user.email || user.id,
        });
    }

    @Delete('stations/watchlist/:id')
    @ApiOperation({ summary: 'Remove a station from the global watchlist' })
    removeGlobalStation(@Param('id') id: string) {
        return this.governanceService.removeStationWatchlist(id, null);
    }

    @Patch('approvals/:id')
    @ApiOperation({ summary: 'Approve or reject a client Maker-Checker request as ESN Admin' })
    reviewApproval(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { decision: 'APPROVED' | 'REJECTED'; reviewNotes?: string },
    ) {
        return this.governanceService.reviewApprovalRequest(id, user, body.decision, body.reviewNotes, null);
    }

    @Patch('kyb/:companyId')
    @ApiOperation({ summary: 'Update KYB identity verification status for a company' })
    updateKyb(
        @CurrentUser() user: any,
        @Param('companyId') companyId: string,
        @Body() body: { status: 'VERIFIED' | 'FLAGGED' | 'SUSPENDED' | 'PENDING_REVIEW'; notes?: string },
    ) {
        return this.governanceService.updateCompanyKybStatus(companyId, user, body.status, body.notes);
    }

    @Get('security/2fa')
    @ApiOperation({ summary: 'Get Admin 2FA status and recent login audit trail' })
    get2FA(@CurrentUser() user: any) {
        return this.governanceService.get2FAStatus(user.id, user.email);
    }

    @Post('security/2fa/toggle')
    @ApiOperation({ summary: 'Enable or disable Email OTP 2FA for Admin account' })
    toggle2FA(@CurrentUser() user: any, @Body() body: { enabled: boolean; channel?: string }) {
        return this.governanceService.toggle2FA(user.id, user.email, body.enabled, body.channel || 'EMAIL');
    }
}
