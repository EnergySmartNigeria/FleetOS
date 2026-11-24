import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { ClientDashboardService } from './dashboard.service';
import { ClientDashboardResponseDto } from './dto/dashboard-response.dto';

@ApiTags('Client Dashboard')
@ApiBearerAuth()
@Controller('api/v1/client/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientDashboardController {
    constructor(private readonly dashboardService: ClientDashboardService) { }

    @Get()
    @ApiOperation({
        summary: 'Get full client dashboard data',
        description:
            'Returns all data required for the client dashboard: ' +
            'KPI summary (vehicles, cards, low balance cards, pending flagged transactions), ' +
            'fuel spend/consumption trends, top vehicle leaderboards, ' +
            'and the weekly physical fuel audit (Pumped vs. Consumed).',
    })
    @ApiResponse({
        status: 200,
        description: 'Dashboard data returned successfully',
        type: ClientDashboardResponseDto,
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getDashboard(@CurrentUser() user: any) {
        return this.dashboardService.getDashboard(user.companyId, user.id);
    }
}
