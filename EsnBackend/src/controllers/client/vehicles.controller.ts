import { Controller, Get, UseGuards, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { FleetService } from '../../fleet/fleet.service';

@ApiTags('Client Vehicles')
@ApiBearerAuth()
@Controller('api/v1/client/vehicles')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientVehiclesController {
    constructor(private readonly fleetService: FleetService) { }

    @Get('maintenance/overview')
    @ApiOperation({
        summary: 'Get fleet maintenance overview',
        description: 'Returns fleet health score, maintenance due counts, work order stats, monthly cost, and recent maintenance activity for the authenticated company.',
    })
    @ApiResponse({
        status: 200,
        description: 'Maintenance overview returned successfully',
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getMaintenanceOverview(@CurrentUser() user: any) {
        return this.fleetService.getFleetMaintenanceOverview(user.companyId);
    }

    @Get('analytics-summary')
    @ApiOperation({
        summary: 'Get fleet analytics summary',
        description: 'Returns high-level analytics summary including distances, efficiency, and costs for the company fleet.',
    })
    @ApiResponse({
        status: 200,
        description: 'Analytics summary returned successfully',
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getAnalyticsSummary(@CurrentUser() user: any) {
        return this.fleetService.getFleetAnalyticsSummary(user.companyId);
    }

    @Get(':id/predictive-analytics')
    @ApiOperation({
        summary: 'Get predictive analytics for a vehicle',
        description: 'Returns maintenance forecasting, fuel budget projections, lifecycle planning, and route efficiency analysis.',
    })
    @ApiResponse({
        status: 200,
        description: 'Predictive analytics returned successfully',
    })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getPredictiveAnalytics(@CurrentUser() user: any, @Param('id') id: string) {
        // Ensure vehicle belongs to company (handled inside service findOneById usually, but let's be safe)
        const vehicle = await this.fleetService.findOneById(id);
        if (vehicle.companyId !== user.companyId) {
            throw new Error('Unauthorized access to vehicle data');
        }
        return this.fleetService.getPredictiveAnalytics(id);
    }
}
