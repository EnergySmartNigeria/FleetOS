import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiExtraModels } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { DashboardService } from '../../admin/dashboard.service';
import { DataIntelligenceService } from '../../admin/data-intelligence.service';
import {
    DashboardSummaryDto,
    DashboardAnalyticsDto,
    RealTimeActivityDto,
    TopCompanyDto,
    FuelTypeDistributionDto,
    ChartDataPointDto,
    LocationStatsDto,
    KeyPerformanceIndicatorsDto,
    FraudAnalyticsDto
} from '../../admin/dto/dashboard.dto';

@ApiTags('Admin Dashboard')
@ApiBearerAuth()
@ApiExtraModels(RealTimeActivityDto, TopCompanyDto, FuelTypeDistributionDto, ChartDataPointDto, LocationStatsDto, KeyPerformanceIndicatorsDto, FraudAnalyticsDto)
@Controller('api/v1/admin/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminDashboardController {
    constructor(
        private readonly dashboardService: DashboardService,
        private readonly dataIntelligenceService: DataIntelligenceService,
    ) { }

    @Get('summary')
    @ApiOperation({ summary: 'Get professional system-wide dashboard summary' })
    @ApiResponse({
        status: 200,
        description: 'Returns aggregated system statistics',
        type: DashboardSummaryDto
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getSummary() {
        return this.dashboardService.getSummary();
    }

    @Get('analytics')
    @ApiOperation({ summary: 'Get comprehensive dashboard analytics data' })
    @ApiResponse({
        status: 200,
        description: 'Returns all structured data required for complex charts and lists in the dashboard UI',
        type: DashboardAnalyticsDto
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getAnalytics() {
        return this.dashboardService.getAnalytics();
    }

    @Get('fraud-analytics')
    @ApiOperation({ summary: 'Get comprehensive fraud and security analytics data' })
    @ApiResponse({
        status: 200,
        description: 'Returns real-time fraud alerts, suspicious transactions, and risk patterns',
        type: FraudAnalyticsDto
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getFraudAnalytics() {
        return this.dashboardService.getFraudAnalytics();
    }

    @Get('intelligence')
    @ApiOperation({ summary: 'Get executive data science intelligence (30d forecast, heatmap, brand share, churn radar)' })
    async getExecutiveIntelligence() {
        return this.dataIntelligenceService.getExecutiveIntelligence();
    }
}
