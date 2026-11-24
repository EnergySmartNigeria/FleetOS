import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { FleetService } from '../../fleet/fleet.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateVehicleDto, UpdateVehicleDto } from '../../fleet/dto/vehicle.dto';
import { Vehicle } from '../../fleet/entities/vehicle.entity';

import { BindCardDto } from '../../fleet/dto/bind-card.dto';
import { UnbindCardDto } from '../../fleet/dto/unbind-card.dto';

@ApiTags('Admin Vehicles')
@ApiBearerAuth()
@Controller('api/v1/admin/vehicles')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminVehiclesController {
    constructor(private readonly fleetService: FleetService) { }

    @Get()
    @ApiOperation({ summary: 'Get all vehicles across all companies (optionally filter by companyId)' })
    @ApiQuery({ name: 'companyId', required: false, description: 'Filter vehicles by company ID' })
    @ApiResponse({ status: 200, description: 'Returns list of all vehicles', type: [Vehicle] })
    async getAllVehicles(@Query('companyId') companyId?: string) {
        return this.fleetService.findAllAdmin(companyId);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a vehicle by ID' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Returns vehicle details', type: Vehicle })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async getVehicle(@Param('id') id: string) {
        return this.fleetService.findOneById(id);
    }

    @Post()
    @ApiOperation({ summary: 'Add a new vehicle to a specific company fleet and bind a card' })
    @ApiResponse({ status: 201, description: 'Vehicle added successfully', type: Vehicle })
    @ApiResponse({ status: 400, description: 'Card is already assigned or has not been issued' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Card or company not found' })
    async addVehicle(@CurrentUser() adminUser: any, @Body() createVehicleDto: CreateVehicleDto) {
        return this.fleetService.create(createVehicleDto, adminUser.id);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Update vehicle metadata (plate, model, driver, etc.)' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Vehicle updated successfully', type: Vehicle })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async updateVehicle(@Param('id') id: string, @Body() updateVehicleDto: UpdateVehicleDto) {
        return this.fleetService.update(id, updateVehicleDto);
    }

    @Post('bind-card')
    @ApiOperation({
        summary: 'Bind a fuel card to a vehicle by VIN',
        description: 'Links an issued, unassigned card to the vehicle identified by its VIN number. The card must belong to the same company as the vehicle.',
    })
    @ApiResponse({ status: 201, description: 'Card bound successfully', type: Vehicle })
    @ApiResponse({ status: 400, description: 'Card already assigned, not yet issued, or belongs to a different company' })
    @ApiResponse({ status: 404, description: 'Vehicle with given VIN or card not found' })
    async bindCard(@Body() bindCardDto: BindCardDto) {
        return this.fleetService.bindCard(bindCardDto.vin, bindCardDto.cardId);
    }

    @Post('unbind-card')
    @ApiOperation({
        summary: 'Unbind a card from a vehicle by VIN',
        description: 'Removes all card-vehicle links for the vehicle identified by its VIN, freeing the card to be reassigned.',
    })
    @ApiResponse({ status: 201, description: 'Card unbound successfully', type: Vehicle })
    @ApiResponse({ status: 404, description: 'Vehicle with given VIN not found' })
    async unbindCard(@Body() unbindCardDto: UnbindCardDto) {
        return this.fleetService.unbindCard(unbindCardDto.vin);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Remove a vehicle from the system' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({
        status: 200,
        description: 'Vehicle removed successfully',
        schema: { properties: { success: { type: 'boolean' } } }
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async removeVehicle(@Param('id') id: string) {
        await this.fleetService.remove(id);
        return { success: true };
    }
}
