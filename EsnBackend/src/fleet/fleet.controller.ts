import { Controller, Get, Post, Put, Patch, Delete, Body, Param, UseGuards, Query } from '@nestjs/common';
import { VehicleLocationResponseDto, VehicleMaintenanceResponseDto, VehiclePerformanceResponseDto } from './dto/vehicle-response.dto';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiBody, ApiQuery } from '@nestjs/swagger';
import { FleetService } from './fleet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateVehicleDto, UpdateVehicleDto, AssignCardToVehicleDto } from './dto/vehicle.dto';
import { Vehicle } from './entities/vehicle.entity';
import { VehicleDashboardResponseDto } from './dto/vehicle-dashboard-response.dto';
import { PredictiveAnalyticsResponseDto } from './dto/predictive-analytics.dto';
import { DriverScorecardResponseDto } from './dto/driver-scorecard.dto';
import { DriverIntelligenceResponseDto, EnrolDriversDto } from './dto/driver-intelligence.dto';
import { FleetAnalyticsSummaryDto } from './dto/fleet-analytics-summary.dto';
import { CreateDriverDto, UpdateDriverDto } from './dto/driver.dto';
import { Driver } from './entities/driver.entity';
import { CreateWorkOrderDto, UpdateWorkOrderDto } from './dto/work-order.dto';
import { WorkOrder } from './entities/work-order.entity';
import { VehiclePlaybackResponseDto } from './dto/vehicle-playback-response.dto';

import { TelemetryAlarm } from './entities/telemetry-alarm.entity';
import { SafetyIncident } from './entities/safety-incident.entity';
import { Trip } from '../trips/entities/trip.entity';
import { TelemetryArchiveService } from './telemetry-archive.service';
import { MaintenanceVendorsService, DispatchWorkOrderDto } from './maintenance-vendors.service';
import { VendorPortalService } from './vendor-portal.service';
import { MaintenanceAlertsService } from './maintenance-alerts.service';


@ApiTags('Fleet Management')
@ApiBearerAuth()
@Controller('api/v1/client/vehicles')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.CLIENT)
export class FleetController {
    constructor(
        private readonly fleetService: FleetService,
        private readonly telemetryArchiveService: TelemetryArchiveService,
        private readonly maintenanceVendorsService: MaintenanceVendorsService,
        private readonly vendorPortalService: VendorPortalService,
        private readonly maintenanceAlertsService: MaintenanceAlertsService,
    ) { }

    @Get('telemetry/archive-test')
    @ApiOperation({ summary: 'Manually trigger telemetry archiving and pruning (for testing)' })
    async triggerTelemetryArchive() {
        await this.telemetryArchiveService.handleArchivingAndPruning();
        return { success: true, message: 'Telemetry archiving and pruning job triggered successfully.' };
    }

    @Get('alarms')
    @ApiOperation({
        summary: 'Get all recent fleet alarms for the company',
        description: 'Returns telemetry alarms promoted to safety incidents. Alarm types include: ' +
            'Speeding (ID 1), Harsh Braking (ID 31), Harsh Acceleration (ID 30), Idle Violation (ID 28), ' +
            'Fuel Theft (ID 83), Fuel Increase/Refuel (ID 113), Oil Sensor Fault (ID 115), Engine Overheating (ID 227).',
    })
    @ApiResponse({ status: 200, description: 'Return recent alarms', type: [TelemetryAlarm] })
    async getFleetAlarms(@CurrentUser() user: any) {
        return this.fleetService.getCompanyAlarms(user.companyId);
    }

    @Get('incidents')
    @ApiOperation({ summary: 'Get all recent safety incidents for the company fleet' })
    @ApiResponse({ status: 200, description: 'Return recent safety incidents', type: [SafetyIncident] })
    async getFleetIncidents(@CurrentUser() user: any) {
        return this.fleetService.getCompanyIncidents(user.companyId);
    }

    @Get('driver-scorecard')
    @ApiOperation({ summary: 'Get performance scorecard for all fleet drivers' })
    @ApiResponse({ status: 200, description: 'Return driver performance ratings', type: DriverScorecardResponseDto })
    async getDriverScorecard(@CurrentUser() user: any): Promise<DriverScorecardResponseDto> {
        return this.fleetService.getDriverScorecard(user.companyId);
    }

    @Get('driver-intelligence')
    @ApiOperation({ summary: 'Get comprehensive driver intelligence data' })
    @ApiResponse({ status: 200, description: 'Return driver intelligence metrics and list', type: DriverIntelligenceResponseDto })
    async getDriverIntelligence(@CurrentUser() user: any): Promise<DriverIntelligenceResponseDto> {
        return this.fleetService.getDriverIntelligence(user.companyId);
    }

    @Post('driver-intelligence/enrol')
    @ApiOperation({ summary: 'Enrol drivers in training programs based on poor intelligence scores' })
    @ApiResponse({ status: 201, description: 'Drivers enrolled successfully' })
    async enrolDrivers(@CurrentUser() user: any, @Body() enrolDto: EnrolDriversDto) {
        await this.fleetService.enrolDrivers(user.companyId, enrolDto.driverIds);
        return { success: true };
    }

    @Get('analytics-summary')
    @ApiOperation({ summary: 'Get high-fidelity fleet-wide analytics summary for the dashboard' })
    @ApiResponse({ status: 200, description: 'Return aggregated fleet metrics', type: FleetAnalyticsSummaryDto })
    async getFleetAnalyticsSummary(@CurrentUser() user: any): Promise<FleetAnalyticsSummaryDto> {
        return this.fleetService.getFleetAnalyticsSummary(user.companyId);
    }

    // --- Driver Management Endpoints ---

    @Get('drivers')
    @ApiOperation({ summary: 'Get all drivers for the company' })
    @ApiResponse({ status: 200, description: 'Return all drivers', type: [Driver] })
    async getDrivers(@CurrentUser() user: any, @Query('region') regionQuery?: string): Promise<Driver[]> {
        const list = await this.fleetService.findAllDrivers(user.companyId);
        const effectiveRegion = user.region || (regionQuery && regionQuery !== 'ALL' ? regionQuery : null);
        if (effectiveRegion && Array.isArray(list)) {
            const target = effectiveRegion.toLowerCase();
            return list.filter((d: any) => {
                if (String(d.region || '').toLowerCase() === target) return true;
                if (Array.isArray(d.vehicles) && d.vehicles.some((v: any) => String(v.region || '').toLowerCase() === target)) {
                    return true;
                }
                return false;
            });
        }
        return list;
    }

    @Post('drivers')
    @ApiOperation({ summary: 'Create a new driver' })
    @ApiResponse({ status: 201, description: 'Driver created successfully', type: Driver })
    async addDriver(@CurrentUser() user: any, @Body() createDto: CreateDriverDto): Promise<Driver> {
        const scopedDto: CreateDriverDto = {
            ...createDto,
            region: user.region || createDto.region,
        };
        return this.fleetService.createDriver(scopedDto, user.companyId);
    }

    @Put('drivers/:id')
    @ApiOperation({ summary: 'Update driver details' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the driver' })
    @ApiResponse({ status: 200, description: 'Driver updated successfully', type: Driver })
    async updateDriver(@CurrentUser() user: any, @Param('id') id: string, @Body() updateDto: UpdateDriverDto): Promise<Driver> {
        return this.fleetService.updateDriver(id, updateDto, user.companyId);
    }

    @Delete('drivers/:id')
    @ApiOperation({ summary: 'Remove a driver' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the driver' })
    @ApiResponse({ status: 200, description: 'Driver removed successfully' })
    async removeDriver(@CurrentUser() user: any, @Param('id') id: string) {
        await this.fleetService.removeDriver(id, user.companyId);
        return { success: true };
    }

    @Get('trips')
    @ApiOperation({ summary: 'Get all recent fleet journeys for the company' })
    @ApiResponse({ status: 200, description: 'Return recent trips', type: [Trip] })
    async getFleetTrips(@CurrentUser() user: any) {
        return this.fleetService.getCompanyTrips(user.companyId);
    }

    @Get('fleet-summary')
    @ApiOperation({
        summary: 'Get fleet summary with card details for all company vehicles',
        description:
            'Returns a list of all vehicles registered under the authenticated client\'s company, ' +
            'each enriched with its assigned fuel card details and live OBD diagnostics from JIMI.',
    })
    @ApiResponse({
        status: 200,
        description: 'Fleet summary returned successfully',
        schema: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    vehicleId: { type: 'string', example: 'uuid' },
                    plateNumber: { type: 'string', example: 'LND-123-AB' },
                    make: { type: 'string', example: 'Toyota' },
                    model: { type: 'string', example: 'Hilux' },
                    year: { type: 'number', example: 2022 },
                    assignedDriver: { type: 'string', example: 'John Doe' },
                    department: { type: 'string', example: 'Logistics' },
                    cardId: { type: 'string', example: 'uuid', nullable: true },
                    cardReference: { type: 'string', example: 'CRD-123456', nullable: true },
                    cardStatus: { type: 'string', example: 'ACTIVE', nullable: true },
                    runningBalance: { type: 'number', example: 18200.00, nullable: true },
                    litres: { type: 'number', example: 23.11, nullable: true },
                    // OBD Diagnostics
                    currentRPM: { type: 'number', example: 655, nullable: true, description: 'Instantaneous engine RPM from OBD (currentRPM)' },
                    coolantTemp: { type: 'number', example: 90, nullable: true, description: 'Engine coolant temperature in °C' },
                    batteryVoltage: { type: 'number', example: 13.5, nullable: true, description: 'Vehicle battery voltage in V' },
                    remainingFuel: { type: 'number', example: 45.5, nullable: true, description: 'Remaining fuel volume in litres (OBD)' },
                    fuelLevel: { type: 'number', example: 75.5, nullable: true, description: 'Fuel level as percentage of tank capacity' },
                    remainingFuelPercentage: { type: 'number', example: 75.5, nullable: true, description: 'Fuel remaining percentage from OBD' },
                    trackerOil: { type: 'number', example: 248.0, nullable: true, description: 'Engine total fuel used in litres (cumulative)' },
                    timeSinceEngineStart: { type: 'number', example: 14, nullable: true, description: 'Seconds since engine was started' },
                    airFlow: { type: 'number', example: 2.0, nullable: true, description: 'Mass air flow rate in g/s' },
                    intakeAirTemp: { type: 'number', example: 34, nullable: true, description: 'Engine inlet air temperature in °C' },
                    acceleratorPedalPosition: { type: 'number', example: 15, nullable: true, description: 'Accelerator pedal position percentage' },
                    relativeThrottleOpening: { type: 'number', example: 0, nullable: true, description: 'Relative throttle opening percentage' },
                    absoluteThrottleOpening: { type: 'number', example: 16, nullable: true, description: 'Absolute throttle opening percentage' },
                    // Device Info
                    fuelBaseline: { type: 'number', example: 10.5, nullable: true, description: 'Configured fuel consumption baseline L/100km (oilWear)' },
                    deviceAccumulatedMileage: { type: 'number', example: 1724.9, nullable: true, description: 'Hardware accumulated mileage in km' },
                    iccid: { type: 'string', example: '8986000000000000000', nullable: true },
                    trackerModel: { type: 'string', example: 'GT06', nullable: true },
                    serviceExpiry: { type: 'string', example: '2026-12-31T00:00:00Z', nullable: true },
                    activationDate: { type: 'string', example: '2023-01-01T00:00:00Z', nullable: true },
                    // Status fields
                    ignitionStatus: { type: 'boolean', example: true, description: 'Real-time ignition status (ACC)' },
                    isOnline: { type: 'boolean', example: true, description: 'Real-time device connectivity status' },
                    lastHeartbeat: { type: 'string', example: '2026-04-13T10:59:57Z', nullable: true },
                    currentFuelConsumption: { type: 'number', example: 8.5, nullable: true, description: 'Most recent calculated fuel consumption rate' },
                    currentConsumptionMethod: { type: 'string', example: 'L/100KM', nullable: true, description: 'Method used for most recent calculation' },
                },
            },
        },
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getFleetSummary(@CurrentUser() user: any, @Query('region') regionQuery?: string) {
        const list = await this.fleetService.getCompanyFleetSummary(user.companyId);
        const effectiveRegion = user.region || (regionQuery && regionQuery !== 'ALL' ? regionQuery : null);
        if (effectiveRegion && Array.isArray(list)) {
            return list.filter((v: any) => String(v.region || '').toLowerCase() === effectiveRegion.toLowerCase());
        }
        return list;
    }

    @Get('live-positions')
    @ApiOperation({ summary: 'Get real-time cached GPS positions and headings for Command Center (10s TTL)' })
    @ApiResponse({ status: 200, description: 'Real-time vehicle positions for the company' })
    async getLivePositions(@CurrentUser() user: any, @Query('region') regionQuery?: string) {
        const list = await this.fleetService.getCompanyLivePositions(user.companyId);
        const effectiveRegion = user.region || (regionQuery && regionQuery !== 'ALL' ? regionQuery : null);
        if (effectiveRegion && Array.isArray(list)) {
            return list.filter((v: any) => String(v.region || '').toLowerCase() === effectiveRegion.toLowerCase());
        }
        return list;
    }

    @Get()
    @ApiOperation({ summary: 'Get all vehicles in fleet' })
    @ApiResponse({ status: 200, description: 'Return all vehicles for the current user', type: [Vehicle] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getVehicles(@CurrentUser() user: any, @Query('region') regionQuery?: string) {
        const list = await this.fleetService.findAll(user.id, user.companyId);
        const effectiveRegion = user.region || (regionQuery && regionQuery !== 'ALL' ? regionQuery : null);
        if (effectiveRegion && Array.isArray(list)) {
            return list.filter((v: any) => String(v.region || '').toLowerCase() === effectiveRegion.toLowerCase());
        }
        return list;
    }
    
    // ==========================================================
    // MAINTENANCE OVERVIEW
    // ==========================================================

    @Get('maintenance/overview')
    @ApiOperation({
        summary: 'Get fleet-wide maintenance overview',
        description: 'Returns fleet health score, maintenance due counts, work order stats, monthly cost, and recent maintenance activity for the authenticated company.',
    })
    @ApiResponse({
        status: 200,
        description: 'Fleet maintenance overview',
        schema: {
            type: 'object',
            properties: {
                fleetHealthScore: { type: 'number', example: 82.5 },
                maintenanceDue: { type: 'number', example: 5 },
                overdueCount: { type: 'number', example: 2 },
                activeWorkOrders: { type: 'number', example: 8 },
                preventiveRatio: { type: 'number', example: 73 },
                monthlyMaintenanceCost: { type: 'number', example: 1250000 },
                estimatedCostSavings: { type: 'number', example: 850000 },
                totalVehicles: { type: 'number', example: 12 },
                recentActivity: { type: 'array', items: { type: 'object' } },
            },
        },
    })
    async getMaintenanceOverview(@CurrentUser() user: any) {
        return this.fleetService.getFleetMaintenanceOverview(user.companyId);
    }

    @Post('maintenance/check-alerts')
    @ApiOperation({ summary: 'Trigger or preview Maintenance Due SMS & Email alerts for fleet managers and stakeholders' })
    async triggerMaintenanceDueAlerts(
        @CurrentUser() user: any,
        @Body() body?: { force?: boolean; dryRun?: boolean },
    ) {
        return this.maintenanceAlertsService.scanAndNotifyCompany(
            user.companyId,
            Boolean(body?.force),
            Boolean(body?.dryRun),
        );
    }

    @Post('work-orders/:id/quote-decision')
    @ApiOperation({ summary: 'Client approves or requests revision on a vendor itemized maintenance quote' })
    async decideWorkOrderQuote(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { decision: 'APPROVE' | 'REQUEST_REVISION'; note?: string; settlementMode?: 'DIRECT_CLIENT' | 'ESN_MANAGED' },
    ) {
        return this.vendorPortalService.clientQuoteDecision(user.companyId, id, body, user.email);
    }

    @Post('work-orders/:id/mark-paid')
    @ApiOperation({ summary: 'Client marks a completed direct-settlement work order as PAID' })
    async markWorkOrderPaid(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { paymentReference: string },
    ) {
        return this.vendorPortalService.markWorkOrderPaid(id, body, user.companyId);
    }

    // ==========================================================
    // WORK ORDERS
    // ==========================================================

    @Get('work-orders')
    @ApiOperation({ summary: 'List all work orders for the company' })
    @ApiResponse({ status: 200, description: 'Work orders list', type: [WorkOrder] })
    async getWorkOrders(@CurrentUser() user: any) {
        return this.fleetService.getWorkOrders(user.companyId);
    }

    @Post('work-orders')
    @ApiOperation({ summary: 'Create a new work order' })
    @ApiBody({ type: CreateWorkOrderDto })
    @ApiResponse({ status: 201, description: 'Work order created', type: WorkOrder })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async createWorkOrder(@CurrentUser() user: any, @Body() dto: CreateWorkOrderDto) {
        return this.fleetService.createWorkOrder(user.companyId, dto);
    }

    @Patch('work-orders/:id')
    @ApiOperation({ summary: 'Update work order status/cost' })
    @ApiParam({ name: 'id', description: 'Work order ID' })
    @ApiBody({ type: UpdateWorkOrderDto })
    @ApiResponse({ status: 200, description: 'Work order updated', type: WorkOrder })
    @ApiResponse({ status: 404, description: 'Work order not found' })
    async updateWorkOrder(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() dto: UpdateWorkOrderDto,
    ) {
        return this.fleetService.updateWorkOrder(user.companyId, id, dto);
    }

    @Delete('work-orders/:id')
    @ApiOperation({ summary: 'Delete a work order' })
    @ApiParam({ name: 'id', description: 'Work order ID' })
    @ApiResponse({ status: 200, description: 'Work order deleted', schema: { properties: { success: { type: 'boolean' } } } })
    @ApiResponse({ status: 404, description: 'Work order not found' })
    async deleteWorkOrder(@CurrentUser() user: any, @Param('id') id: string) {
        return this.fleetService.deleteWorkOrder(user.companyId, id);
    }

    @Post('work-orders/:id/dispatch')
    @ApiOperation({ summary: 'Dispatch a work order to a maintenance vendor via one-click magic link' })
    @ApiParam({ name: 'id', description: 'Work order ID' })
    async dispatchWorkOrderToVendor(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() dto: DispatchWorkOrderDto,
    ) {
        return this.maintenanceVendorsService.dispatchWorkOrder(user.companyId, id, dto || {});
    }

    @Post(':id/engine-control')
    @ApiOperation({ summary: 'Send remote engine shutdown (relay cut-off) or restore command to vehicle tracker' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    async controlVehicleEngine(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { action?: 'cutoff' | 'restore'; mode?: string; safeSpeed?: number },
    ) {
        const action = body?.action === 'restore' ? 'restore' : 'cutoff';
        return this.fleetService.controlVehicleEngine(user.id, id, action, user.companyId, {
            userEmail: user?.email,
            mode: body?.mode,
            safeSpeed: body?.safeSpeed,
        });
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get specific vehicle details' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return the vehicle details', type: Vehicle })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async getVehicle(@CurrentUser() user: any, @Param('id') id: string) {
        return this.fleetService.findOne(user.id, id, user.companyId);
    }

    @Get(':id/location')
    @ApiOperation({ summary: 'Get real-time vehicle location' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return real-time location from JIMI API', type: VehicleLocationResponseDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async getVehicleLocation(@CurrentUser() user: any, @Param('id') id: string) {
        return this.fleetService.getRealTimeLocation(user.id, id, user.companyId);
    }

    @Get(':id/playback')
    @ApiOperation({ summary: 'Get historical movement breadcrumbs for map visualization' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiQuery({ name: 'startTime', required: false, description: 'Start time (YYYY-MM-DD HH:mm:ss). Defaults to last 24h.' })
    @ApiQuery({ name: 'endTime', required: false, description: 'End time (YYYY-MM-DD HH:mm:ss). Defaults to now.' })
    @ApiQuery({ name: 'fuelOnly', required: false, description: 'When true, returns only local telemetry points with fuel readings and UTC ISO timestamps (skips raw GPS breadcrumbs).' })
    @ApiResponse({ status: 200, description: 'Return historical GPS points', type: VehiclePlaybackResponseDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async getVehiclePlayback(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Query('startTime') startTime?: string,
        @Query('endTime') endTime?: string,
        @Query('fuelOnly') fuelOnly?: string,
    ): Promise<VehiclePlaybackResponseDto> {
        return this.fleetService.getPlaybackData(user.id, id, startTime, endTime, user.companyId, fuelOnly === 'true');
    }

    @Get(':id/dashboard')
    @ApiOperation({ summary: 'Get aggregated dashboard for a specific vehicle (Card + GPS)' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return aggregated dashboard data', type: VehicleDashboardResponseDto })
    async getVehicleDashboard(@CurrentUser() user: any, @Param('id') id: string): Promise<VehicleDashboardResponseDto> {
        return this.fleetService.getDashboardData(user.id, id, user.companyId) as any;
    }

    @Get(':id/alarms')
    @ApiOperation({ summary: 'Get recent alarms for a specific vehicle' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return alarms for the vehicle', type: [TelemetryAlarm] })
    async getVehicleAlarms(@CurrentUser() user: any, @Param('id') id: string) {
        return this.fleetService.getVehicleAlarms(user.id, id, user.companyId);
    }

    @Get(':id/incidents')
    @ApiOperation({ summary: 'Get safety incidents for a specific vehicle' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return safety incidents for the vehicle', type: [SafetyIncident] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async getVehicleIncidents(@CurrentUser() user: any, @Param('id') id: string) {
        return this.fleetService.getVehicleIncidents(user.id, id, user.companyId);
    }

    @Get(':id/trips')
    @ApiOperation({ summary: 'Get recent journeys for a specific vehicle' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return trips for the vehicle', type: [Trip] })
    async getVehicleTrips(@CurrentUser() user: any, @Param('id') id: string) {
        return this.fleetService.getVehicleTrips(user.id, id, user.companyId);
    }

    @Get(':id/maintenance')
    @ApiOperation({ summary: 'Get maintenance scheduling based on usage' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return maintenance metrics', type: VehicleMaintenanceResponseDto })
    async getVehicleMaintenance(@CurrentUser() user: any, @Param('id') id: string): Promise<VehicleMaintenanceResponseDto> {
        return this.fleetService.getVehicleMaintenance(user.id, id, user.companyId);
    }

    @Get(':id/performance')
    @ApiOperation({ summary: 'Get high-fidelity performance metrics' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return performance metrics', type: VehiclePerformanceResponseDto })
    async getVehiclePerformance(@CurrentUser() user: any, @Param('id') id: string): Promise<VehiclePerformanceResponseDto> {
        return this.fleetService.getVehiclePerformance(user.id, id, user.companyId);
    }

    @Get(':id/predictive-analytics')
    @ApiOperation({ summary: 'Get AI-powered predictive analytics (Fuel, Maintenance, Lifecycle)' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Return predictive metrics', type: PredictiveAnalyticsResponseDto })
    async getVehiclePredictiveAnalytics(@CurrentUser() user: any, @Param('id') id: string): Promise<PredictiveAnalyticsResponseDto> {
        // Enforce ownership check via findOne first
        await this.fleetService.findOne(user.id, id, user.companyId);
        return this.fleetService.getPredictiveAnalytics(id);
    }

    @Post()
    @ApiOperation({ summary: 'Add a new vehicle to the company fleet' })
    @ApiResponse({ status: 201, description: 'Vehicle added successfully', type: Vehicle })
    @ApiResponse({ status: 400, description: 'Card already assigned or not yet issued' })
    @ApiResponse({ status: 403, description: 'Forbidden - Company ID mismatch' })
    async addVehicle(@CurrentUser() user: any, @Body() createVehicleDto: CreateVehicleDto) {
        // Enforce company isolation for clients
        if (createVehicleDto.companyId && createVehicleDto.companyId !== user.companyId) {
            throw new Error('You can only create vehicles for your own company');
        }

        // Ensure the companyId is set to the user's company
        createVehicleDto.companyId = user.companyId;

        return this.fleetService.create(createVehicleDto, user.id);
    }

    @Patch(':id/assign-card')
    @ApiOperation({
        summary: 'Swap / assign a card to a vehicle',
        description:
            'Assigns an unassigned card to the vehicle. If the vehicle already has a card, it is automatically unassigned first. ' +
            'The card must belong to the same company and must have been issued (not in REQUESTED status).',
    })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiBody({ type: AssignCardToVehicleDto })
    @ApiResponse({ status: 200, description: 'Card swapped/assigned successfully', type: Vehicle })
    @ApiResponse({ status: 400, description: 'Invalid IDs, card not issued, or card belongs to another company/vehicle' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async assignCardToVehicle(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() dto: AssignCardToVehicleDto,
    ) {
        return this.fleetService.swapCardOnVehicle(id, dto.cardId, user.companyId);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Update vehicle metadata' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Vehicle updated successfully', type: Vehicle })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async updateVehicle(@CurrentUser() user: any, @Param('id') id: string, @Body() updateVehicleDto: UpdateVehicleDto) {
        return this.fleetService.update(id, updateVehicleDto, user.id, user.companyId);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Remove a vehicle from the fleet' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the vehicle' })
    @ApiResponse({ status: 200, description: 'Vehicle removed successfully' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async removeVehicle(@CurrentUser() user: any, @Param('id') id: string) {
        await this.fleetService.remove(id, user.id, user.companyId);
        return { success: true };
    }
}

