import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { GeofenceService } from './geofence.service';
import { SecurityService } from './security.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateGeofenceDto, UpdateGeofenceDto, BindGeofenceDto } from './dto/geofence.dto';
import { Geofence } from './entities/geofence.entity';

@ApiTags('Fleet Geofencing')
@ApiBearerAuth()
@Controller('api/v1/client/geofences')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT, Role.ADMIN)
export class GeofenceController {
    constructor(
        private readonly geofenceService: GeofenceService,
        private readonly securityService: SecurityService,
    ) { }

    @Post()
    @ApiOperation({ summary: 'Create a new geofence (Operating, Restricted, or Depot)' })
    @ApiResponse({ status: 201, description: 'Geofence created successfully', type: Geofence })
    async create(@CurrentUser() user: any, @Body() dto: CreateGeofenceDto) {
        const created = await this.geofenceService.create(user.companyId, dto);
        await this.securityService.logAudit({
            companyId: user.companyId,
            userId: user?.id,
            userEmail: user?.email,
            action: 'GEOFENCE_CREATED',
            targetType: 'GEOFENCE',
            targetId: created.id,
            targetLabel: `${created.name} (${created.zoneCategory})`,
            reason: `Created ${created.boundaryType} zone`,
        });
        return created;
    }

    @Get()
    @ApiOperation({ summary: 'List all geofences for the company' })
    @ApiResponse({ status: 200, description: 'Return all geofences', type: [Geofence] })
    async findAll(@CurrentUser() user: any) {
        return this.geofenceService.findAll(user.companyId);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Update a geofence (toggle active, edit vehicles, radius, category)' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the geofence' })
    async update(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: UpdateGeofenceDto) {
        const updated = await this.geofenceService.update(user.companyId, id, dto);
        await this.securityService.logAudit({
            companyId: user.companyId,
            userId: user?.id,
            userEmail: user?.email,
            action: 'GEOFENCE_UPDATED',
            targetType: 'GEOFENCE',
            targetId: updated.id,
            targetLabel: updated.name,
            reason: dto.isActive !== undefined ? (dto.isActive ? 'Activated geofence' : 'Paused geofence') : 'Updated geofence settings',
        });
        return updated;
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a geofence' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the geofence' })
    @ApiResponse({ status: 200, description: 'Geofence deleted' })
    async remove(@CurrentUser() user: any, @Param('id') id: string) {
        await this.geofenceService.remove(user.companyId, id);
        await this.securityService.logAudit({
            companyId: user.companyId,
            userId: user?.id,
            userEmail: user?.email,
            action: 'GEOFENCE_DELETED',
            targetType: 'GEOFENCE',
            targetId: id,
            targetLabel: id.slice(0, 8),
            reason: 'Deleted geofence',
        });
        return { deleted: true, id };
    }

    @Post(':id/bind')
    @ApiOperation({ summary: 'Bind devices to a Platform-level geofence' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the platform geofence' })
    async bind(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: BindGeofenceDto) {
        return this.geofenceService.bind(user.companyId, id, dto);
    }

    @Get('duration-report')
    @ApiOperation({ summary: 'Get geofence stay-time duration report' })
    @ApiQuery({ name: 'imeis', description: 'Comma separated IMEIs' })
    @ApiQuery({ name: 'startTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    @ApiQuery({ name: 'endTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    async getReport(
        @Query('imeis') imeis: string,
        @Query('startTime') startTime: string,
        @Query('endTime') endTime: string,
    ) {
        return this.geofenceService.getReport(imeis, startTime, endTime);
    }
}
