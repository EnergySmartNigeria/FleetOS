import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { FleetService } from './fleet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SafetyIncident } from './entities/safety-incident.entity';

@ApiTags('Fleet Management')
@ApiBearerAuth()
@Controller('api/v1/client/fleet')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.CLIENT)
export class FleetIncidentsController {
    constructor(private readonly fleetService: FleetService) { }

    @Get('incidents')
    @ApiOperation({
        summary: 'Get all safety incidents for the company fleet',
        description: 'Returns hardware-logged alarms promoted to safety incidents (Speeding, Harsh Braking, etc.) for all vehicles in the company fleet.',
    })
    @ApiResponse({ status: 200, description: 'Return list of incidents', type: [SafetyIncident] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getFleetIncidents(@CurrentUser() user: any) {
        return this.fleetService.getCompanyIncidents(user.companyId);
    }
}
