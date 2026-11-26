import { Controller, Get, Post, Put, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { VehicleEfficiencyResponseDto, TripAnalyticsResponseDto } from './dto/trip-response.dto';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { TripsService } from './trips.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ScheduleTripDto, UpdateTripDto, CompleteTripDto, RecordOdometerDto, PlanTripFuelDto, TripFuelPlanResponseDto } from './dto/trip.dto';
import { Trip } from './entities/trip.entity';
import { OdometerReading } from './entities/odometer-reading.entity';

@ApiTags('Trips Management')
@ApiBearerAuth()
@Controller('api/v1/client')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class TripsController {
    constructor(private readonly tripsService: TripsService) { }

    @Get('trips/summary')
    @ApiOperation({ summary: 'Get Trip Management KPI summary', description: 'Returns counts for active, completed today, and scheduled trips, plus fleet fuel efficiency.' })
    @ApiResponse({ status: 200, description: 'Return trip summary KPIs' })
    async getTripSummary(@CurrentUser() user: any) {
        return this.tripsService.getTripSummary(user.id, user.companyId);
    }

    @Get('trips/analytics')
    @ApiOperation({ summary: 'Get comprehensive Trip Analytics', description: 'Returns aggregated statistics, cost analysis, and performance trends for the fleet.' })
    @ApiResponse({ status: 200, description: 'Return trip analytics', type: TripAnalyticsResponseDto })
    async getTripAnalytics(@CurrentUser() user: any) {
        return this.tripsService.getTripAnalytics(user.id, user.companyId);
    }

    @Get('trips/active')
    @ApiOperation({ summary: 'Get all currently active (in-progress) trips', description: 'Returns enriched trip data with progress percentage and real-time location.' })
    @ApiResponse({ status: 200, description: 'Return list of active trips', type: [Trip] })
    async getActiveTrips(@CurrentUser() user: any) {
        return this.tripsService.getActiveTrips(user.id, user.companyId);
    }

    @Get('trips')
    @ApiOperation({ summary: 'Get all scheduled and completed trips', description: 'Returns a historical list of journeys, enriched with fuel consumption and speed analytics.' })
    @ApiResponse({ status: 200, description: 'Return all trips for the user fleet', type: [Trip] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getTrips(@CurrentUser() user: any) {
        return this.tripsService.findAllTrips(user.id, user.companyId);
    }

    @Post('trips')
    @ApiOperation({ summary: 'Schedule a new trip' })
    @ApiResponse({ status: 201, description: 'Trip scheduled successfully', type: Trip })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async scheduleTrip(@CurrentUser() user: any, @Body() scheduleTripDto: ScheduleTripDto) {
        return this.tripsService.scheduleTrip(user.id, scheduleTripDto, user.companyId);
    }

    @Post('trips/plan-fuel')
    @ApiOperation({ summary: 'Calculate fuel requirements for a planned trip' })
    @ApiResponse({ status: 200, description: 'Returns fuel plan analysis', type: TripFuelPlanResponseDto })
    async planTripFuel(@CurrentUser() user: any, @Body() planTripFuelDto: PlanTripFuelDto) {
        return this.tripsService.planTripFuel(user.id, planTripFuelDto, user.companyId);
    }

    @Put('trips/:id')
    @ApiOperation({ summary: 'Update trip details' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the trip' })
    @ApiResponse({ status: 200, description: 'Trip updated successfully', type: Trip })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Trip not found' })
    async updateTrip(@CurrentUser() user: any, @Param('id') id: string, @Body() updateTripDto: UpdateTripDto) {
        return this.tripsService.updateTrip(user.id, id, updateTripDto, user.companyId);
    }

    @Patch('trips/:id/complete')
    @ApiOperation({ summary: 'Mark a trip as complete' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the trip' })
    @ApiResponse({ status: 200, description: 'Trip marked as complete', type: Trip })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Trip not found' })
    async completeTrip(@CurrentUser() user: any, @Param('id') id: string, @Body() completeTripDto: CompleteTripDto) {
        return this.tripsService.completeTrip(user.id, id, completeTripDto, user.companyId);
    }

    @Patch('trips/:id/status')
    @ApiOperation({ summary: 'Transition trip status: start, pause, or cancel' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the trip' })
    @ApiResponse({ status: 200, description: 'Trip status updated', type: Trip })
    async updateTripStatus(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { action: 'start' | 'pause' | 'cancel' }
    ) {
        return this.tripsService.updateTripStatus(user.id, id, body.action, user.companyId);
    }

    @Patch('trips/:id/stops/:stopId')
    @ApiOperation({ summary: 'Update status of an intermediate stop on a multi-stop trip' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the trip' })
    @ApiParam({ name: 'stopId', description: 'The unique identifier of the stop' })
    async updateTripStopStatus(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Param('stopId') stopId: string,
        @Body() body: { status: 'pending' | 'arrived' | 'completed' | 'skipped' },
    ) {
        return this.tripsService.updateTripStopStatus(user.id, id, stopId, body.status, user.companyId);
    }

    @Delete('trips/:id')
    @ApiOperation({ summary: 'Delete a trip' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the trip' })
    @ApiResponse({ status: 200, description: 'Trip deleted successfully' })
    async deleteTrip(@CurrentUser() user: any, @Param('id') id: string) {
        await this.tripsService.deleteTrip(user.id, id, user.companyId);
        return { success: true };
    }

    @Get('odometer-readings')
    @ApiOperation({ summary: 'Get all odometer readings' })
    @ApiResponse({ status: 200, description: 'Return all odometer readings for the user fleet', type: [OdometerReading] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getOdometerReadings(@CurrentUser() user: any) {
        return this.tripsService.findAllOdometerReadings(user.id, user.companyId);
    }

    @Post('odometer-readings')
    @ApiOperation({ summary: 'Record a new odometer reading' })
    @ApiResponse({ status: 201, description: 'Odometer reading recorded successfully', type: OdometerReading })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 404, description: 'Vehicle not found' })
    async recordOdometer(@CurrentUser() user: any, @Body() recordOdometerDto: RecordOdometerDto) {
        return this.tripsService.recordOdometer(user.id, recordOdometerDto, user.companyId);
    }

    @Get('vehicle-efficiencies')
    @ApiOperation({ summary: 'Get calculated vehicle efficiencies', description: 'Calculates performance scores and real-world fuel economy based on recent trip history.' })
    @ApiResponse({ status: 200, description: 'Return performance metrics for each vehicle', type: [VehicleEfficiencyResponseDto] })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getEfficiencies(@CurrentUser() user: any) {
        return this.tripsService.getVehicleEfficiencies(user.id, user.companyId);
    }
}
