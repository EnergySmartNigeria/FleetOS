import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Query } from '@nestjs/common';
import { FuelStatusResponseDto, FuelForecastResponseDto, VehicleRefuelingHistoryResponseDto } from './dto/fuel-response.dto';
import { FuelStatusDashboardDto } from './dto/fuel-status-dashboard.dto';
import { FuelLogQueryDto } from './dto/fuel-log-query.dto';
import { FuelLogHistoryResponseDto } from './dto/fuel-log-history.dto';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { FuelService } from './fuel.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateFuelLogDto, UpdateFuelLogDto } from './dto/fuel-log.dto';
import { FuelLog } from './entities/fuel-log.entity';
import { FuelConsumptionService } from './fuel-consumption.service';
import { CalculateFuelConsumptionDto, FuelConsumptionResultDto } from './dto/fuel-consumption.dto';

@ApiTags('Fuel Management')
@ApiBearerAuth()
@Controller('api/v1/client')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class FuelController {
    constructor(
        private readonly fuelService: FuelService,
        private readonly fuelConsumptionService: FuelConsumptionService,
    ) { }

    @Get('fuel-logs')
    @ApiOperation({ summary: 'Get all fuel logs' })
    @ApiResponse({ status: 200, description: 'Return all fuel logs for the current user fleet', type: [FuelLog] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getFuelLogs(@CurrentUser() user: any) {
        return this.fuelService.findAll(user.id, user.companyId);
    }

    @Post('fuel-logs')
    @ApiOperation({ summary: 'Create a new fuel log' })
    @ApiResponse({ status: 201, description: 'Fuel log created successfully', type: FuelLog })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async addFuelLog(@CurrentUser() user: any, @Body() createFuelLogDto: CreateFuelLogDto) {
        return this.fuelService.create(user.id, createFuelLogDto, user.companyId);
    }

    @Put('fuel-logs/:id')
    @ApiOperation({ summary: 'Update a fuel log' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the fuel log' })
    @ApiResponse({ status: 200, description: 'Fuel log updated successfully', type: FuelLog })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Fuel log not found' })
    async updateFuelLog(@CurrentUser() user: any, @Param('id') id: string, @Body() updateFuelLogDto: UpdateFuelLogDto) {
        return this.fuelService.update(user.id, id, updateFuelLogDto, user.companyId);
    }

    @Delete('fuel-logs/:id')
    @ApiOperation({ summary: 'Delete a fuel log' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the fuel log' })
    @ApiResponse({
        status: 200,
        description: 'Fuel log deleted successfully',
        schema: { properties: { success: { type: 'boolean' } } }
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Fuel log not found' })
    async removeFuelLog(@CurrentUser() user: any, @Param('id') id: string) {
        await this.fuelService.remove(user.id, id, user.companyId);
        return { success: true };
    }

    @Get('fuel-status')
    @ApiOperation({ summary: 'Get current fuel status across fleet' })
    @ApiResponse({ status: 200, description: 'Return rich fuel dashboard data matching UI requirements', type: FuelStatusDashboardDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getFuelStatus(@CurrentUser() user: any): Promise<FuelStatusDashboardDto> {
        return this.fuelService.getFuelStatusDashboard(user.companyId);
    }

    @Get('fuel-logs/history')
    @ApiOperation({ summary: 'Get rich transaction history for Fuel Logs UI' })
    @ApiResponse({ status: 200, description: 'Return paginated rich transaction history', type: FuelLogHistoryResponseDto })
    async getFuelLogHistory(
        @CurrentUser() user: any,
        @Query() query: FuelLogQueryDto
    ): Promise<FuelLogHistoryResponseDto> {
        return this.fuelService.getFuelLogs(user.companyId, query);
    }

    @Get('fuel-forecasts')
    @ApiOperation({
        summary: 'Get fuel consumption forecasts',
        description: 'Returns historical 12-month consumption, predicted 6-month trends, efficiency metrics, and cost optimization opportunities derived from fleet-wide transaction data.'
    })
    @ApiResponse({ status: 200, description: 'Return fuel consumption predictions', type: FuelForecastResponseDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getFuelForecasts(@CurrentUser() user: any): Promise<FuelForecastResponseDto> {
        return this.fuelService.getForecasts(user.companyId);
    }

    @Post('fuel-forecasts/generate')
    @ApiOperation({
        summary: 'Generate a fresh fuel consumption forecast',
        description: 'Triggers the predictive ML pipeline to generate a fresh fuel forecast.'
    })
    @ApiResponse({ status: 201, description: 'Forecast generated successfully', type: FuelForecastResponseDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async generateFuelForecasts(@CurrentUser() user: any): Promise<FuelForecastResponseDto> {
        return this.fuelService.getForecasts(user.companyId);
    }

    @Get('fuel-realtime')
    @ApiOperation({ summary: 'Get real-time fuel levels for fleet' })
    @ApiResponse({ status: 200, description: 'Return real-time fuel status for all vehicles', type: [FuelStatusResponseDto] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getRealTimeFuel(@CurrentUser() user: any): Promise<FuelStatusResponseDto[]> {
        return this.fuelService.getRealTimeFuel(user.companyId);
    }

    @Get('vehicles/:id/refueling-history')
    @ApiOperation({ summary: 'Get audit-grade refueling history for a vehicle' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return refueling history with odometer deltas', type: VehicleRefuelingHistoryResponseDto })
    async getVehicleRefuelingHistory(@CurrentUser() user: any, @Param('id') id: string): Promise<VehicleRefuelingHistoryResponseDto> {
        return this.fuelService.getVehicleRefuelingHistory(id);
    }

    @Post('fuel-consumption/calculate')
    @ApiOperation({ summary: 'Calculate fuel consumption between two telemetry snapshots' })
    @ApiBody({ type: CalculateFuelConsumptionDto })
    @ApiResponse({ status: 200, description: 'Calculated fuel consumption and classification', type: FuelConsumptionResultDto })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    async calculateFuelConsumption(
        @Body() body: CalculateFuelConsumptionDto
    ): Promise<FuelConsumptionResultDto | null> {
        return this.fuelConsumptionService.calculate(body.snapshotA, body.snapshotB);
    }
}
