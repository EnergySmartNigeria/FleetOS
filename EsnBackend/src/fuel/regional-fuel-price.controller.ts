import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RegionalFuelPriceService } from './regional-fuel-price.service';
import { StationRefuelDetectorService } from './station-refuel-detector.service';
import { RegionalFuelType } from './entities/regional-fuel-price.entity';

@ApiTags('Admin Regional Fuel Pricing')
@ApiBearerAuth()
@Controller('api/v1/admin/fuel-prices')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminRegionalFuelPriceController {
    constructor(
        private readonly service: RegionalFuelPriceService,
        private readonly stationRefuelDetector: StationRefuelDetectorService,
    ) {}

    @Get('observations')
    @ApiOperation({ summary: 'List detected station refuel price observations awaiting Admin verification' })
    async listObservations(@Query('status') status?: string) {
        return this.stationRefuelDetector.listObservations(status);
    }

    @Post('observations/:id/approve')
    @ApiOperation({ summary: 'Approve a detected station refuel price observation and publish to filling station' })
    async approveObservation(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body?: { updateRegionalBenchmark?: boolean; notes?: string; pricePerLitre?: number; stationName?: string },
    ) {
        const reviewer = user?.email || user?.firstName || 'Admin';
        return this.stationRefuelDetector.approveObservation(id, reviewer, body);
    }

    @Post('observations/sweep')
    @ApiOperation({ summary: 'Scan recent tracked vehicle fuel card purchases into Price Verification queue' })
    async sweepObservations(@Body() body?: { days?: number }) {
        return this.stationRefuelDetector.sweepRecentCardRefuels(body?.days || 7);
    }

    @Post('observations/:id/reject')
    @ApiOperation({ summary: 'Reject a detected station refuel price observation' })
    async rejectObservation(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body?: { notes?: string },
    ) {
        const reviewer = user?.email || user?.firstName || 'Admin';
        return this.stationRefuelDetector.rejectObservation(id, reviewer, body?.notes);
    }

    @Get()
    @ApiOperation({ summary: 'List all regional fuel price benchmarks across Nigerian states' })
    async listAll() {
        return this.service.findAll();
    }

    @Get('stations')
    @ApiOperation({ summary: 'List all filling & EV charging stations and their current prices/tariffs' })
    async listStations(
        @Query('state') state?: string,
        @Query('brand') brand?: string,
        @Query('search') search?: string,
        @Query('approvedOnly') approvedOnly?: string,
        @Query('stationType') stationType?: string,
    ) {
        return this.service.listStations({
            state,
            brand,
            search,
            approvedOnly: approvedOnly === 'true',
            stationType,
        });
    }

    @Post('stations')
    @ApiOperation({ summary: 'Add a new filling station to the directory' })
    async createStation(@Body() body: any) {
        return this.service.createStation(body);
    }

    @Patch('stations/:id')
    @ApiOperation({ summary: 'Update a filling station (including logo upload and prices)' })
    async updateStation(@Param('id') id: string, @Body() body: any) {
        return this.service.updateStation(id, body);
    }

    @Delete('stations/:id')
    @ApiOperation({ summary: 'Delete a filling station from the directory' })
    async deleteStation(@Param('id') id: string) {
        return this.service.deleteStation(id);
    }

    @Get('brands')
    @ApiOperation({ summary: 'List all filling station brands and logos' })
    async listBrands() {
        return this.service.listBrands();
    }

    @Post('brands')
    @ApiOperation({ summary: 'Create a filling station brand with logo and metadata' })
    async createBrand(@Body() body: any) {
        return this.service.createBrand(body);
    }

    @Patch('brands/:id')
    @ApiOperation({ summary: 'Update a filling station brand (logo, name, website, notes)' })
    async updateBrand(@Param('id') id: string, @Body() body: any) {
        return this.service.updateBrand(id, body);
    }

    @Delete('brands/:id')
    @ApiOperation({ summary: 'Delete a filling station brand' })
    async deleteBrand(@Param('id') id: string) {
        return this.service.deleteBrand(id);
    }

    @Get('resolve')
    @ApiOperation({ summary: 'Resolve GPS coordinates or state/address to the active regional fuel price' })
    async resolve(
        @Query('lat') lat?: string,
        @Query('lng') lng?: string,
        @Query('address') address?: string,
        @Query('fuelType') fuelType?: RegionalFuelType,
    ) {
        const ft: RegionalFuelType = (fuelType?.toUpperCase() as RegionalFuelType) || 'PMS';
        if (lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
            return this.service.resolvePriceForCoordinates(Number(lat), Number(lng), ft);
        }
        return this.service.resolvePriceForLocation(address, ft);
    }

    @Post()
    @ApiOperation({ summary: 'Create or update a regional fuel price benchmark by state and fuel type' })
    async upsert(
        @CurrentUser() user: any,
        @Body() body: { state: string; city?: string; fuelType?: RegionalFuelType; pricePerLitre: number; source?: string },
    ) {
        const updatedBy = user?.email || user?.firstName || 'Admin';
        return this.service.upsert(body, updatedBy);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update a specific regional fuel price benchmark' })
    async update(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { state?: string; city?: string; fuelType?: RegionalFuelType; pricePerLitre?: number; source?: string },
    ) {
        const updatedBy = user?.email || user?.firstName || 'Admin';
        return this.service.updateById(id, body, updatedBy);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a regional fuel price benchmark' })
    async remove(@Param('id') id: string) {
        return this.service.remove(id);
    }

    @Post('recalculate-fleet')
    @ApiOperation({ summary: 'Auto-learn regional fuel prices from verified fleet refuels (spend / tank ΔL) over the last 30 days' })
    async recalculateFromFleet(
        @CurrentUser() user: any,
        @Body() body?: { days?: number },
    ) {
        const updatedBy = user?.email || user?.firstName || 'Admin';
        return this.service.recalculateFromFleetRefuels(body?.days || 30, updatedBy);
    }

    @Post('sync-feed')
    @ApiOperation({ summary: 'Sync regional fuel prices from an external Nigerian fuel price API (e.g. Fuel Price Watch / PetroleumPrice)' })
    async syncExternalFeed(
        @CurrentUser() user: any,
        @Body() body?: { feedUrl?: string; apiKey?: string },
    ) {
        const updatedBy = user?.email || user?.firstName || 'Admin';
        return this.service.syncFromExternalFeed(body?.feedUrl, body?.apiKey, updatedBy);
    }
}

@ApiTags('Client Regional Fuel Pricing')
@ApiBearerAuth()
@Controller('api/v1/client/fuel-prices')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientRegionalFuelPriceController {
    constructor(private readonly service: RegionalFuelPriceService) {}

    @Get()
    @ApiOperation({ summary: 'Get active regional fuel price benchmarks' })
    async listAll() {
        return this.service.findAll();
    }

    @Get('stations')
    @ApiOperation({ summary: 'List Admin-approved filling & EV charging stations with live locations and verified prices/tariffs' })
    async listStations(
        @Query('state') state?: string,
        @Query('brand') brand?: string,
        @Query('search') search?: string,
        @Query('stationType') stationType?: string,
    ) {
        return this.service.listStations({ state, brand, search, approvedOnly: true, stationType });
    }

    @Get('resolve')
    @ApiOperation({ summary: 'Resolve GPS coordinates to active regional fuel price' })
    async resolve(
        @Query('lat') lat?: string,
        @Query('lng') lng?: string,
        @Query('address') address?: string,
        @Query('fuelType') fuelType?: RegionalFuelType,
    ) {
        const ft: RegionalFuelType = (fuelType?.toUpperCase() as RegionalFuelType) || 'PMS';
        if (lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
            return this.service.resolvePriceForCoordinates(Number(lat), Number(lng), ft);
        }
        return this.service.resolvePriceForLocation(address, ft);
    }

    @Get('effective')
    @ApiOperation({ summary: 'Resolve effective fuel price using FleetOS 1 -> 3 -> 4 waterfall (Receipt/Station -> Regional -> National Default)' })
    async effective(
        @Query('fuelType') fuelType?: string,
        @Query('stationName') stationName?: string,
        @Query('address') address?: string,
        @Query('lat') lat?: string,
        @Query('lng') lng?: string,
    ) {
        return this.service.resolveEffectiveFuelPrice({
            fuelType,
            stationName,
            addressOrState: address,
            lat: lat != null && !isNaN(Number(lat)) ? Number(lat) : null,
            lng: lng != null && !isNaN(Number(lng)) ? Number(lng) : null,
        });
    }
}

@ApiTags('Driver Energy Stations Directory')
@ApiBearerAuth()
@Controller('api/v1/driver/stations')
@UseGuards(JwtAuthGuard)
export class DriverStationsController {
    constructor(private readonly service: RegionalFuelPriceService) {}

    @Get()
    @ApiOperation({ summary: 'List Admin-approved Filling & EV Charging Stations for the ESN Driver App' })
    async listStations(
        @Query('state') state?: string,
        @Query('brand') brand?: string,
        @Query('search') search?: string,
        @Query('stationType') stationType?: string,
    ) {
        return this.service.listStations({ state, brand, search, approvedOnly: true, stationType });
    }
}
