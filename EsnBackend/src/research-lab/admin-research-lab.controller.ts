import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { ResearchLabService } from './research-lab.service';

@ApiTags('Admin ESN Research & Engineering Lab')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('api/v1/admin/research-lab')
export class AdminResearchLabController {
  constructor(private readonly labService: ResearchLabService) {}

  @Get('edge-kalman')
  @ApiOperation({ summary: 'Cross-fleet Kalman tank-slosh filter, offline buffer & voltage-surge monitor' })
  getEdgeKalman(@Query('vehicleId') vehicleId?: string) {
    return this.labService.getAdminEdgeKalmanOverview(vehicleId);
  }

  @Get('fuel-purity')
  @ApiOperation({ summary: 'National Nigeria Filling Station Purity Index aggregated across all fleets & ESN lab' })
  getFuelPurity() {
    return this.labService.getAdminFuelPurityIndex();
  }

  @Post('fuel-purity/observations')
  @ApiOperation({ summary: 'Record an ESN HQ inline dielectric/optical or empirical km/L fuel purity sample' })
  recordFuelQuality(@Body() body: any) {
    return this.labService.recordFuelQualityObservation('ESN_HQ_LAB', body);
  }

  @Get('tropical-ev-battery')
  @ApiOperation({ summary: 'National 35-45°C Tropical EV Battery SoH Degradation Study (LFP vs NMC)' })
  getTropicalBattery() {
    return this.labService.getAdminTropicalEvBatteryStudy();
  }

  @Post('tropical-ev-battery/samples')
  @ApiOperation({ summary: 'Record an ESN HQ EV BMS thermal & SoH telemetry sample' })
  recordBatterySample(@Body() body: any) {
    return this.labService.recordEvBatterySample('ESN_HQ_LAB', body);
  }

  @Get('industry-intelligence')
  @ApiOperation({ summary: 'Cross-client breakdown by Industry x Service Tier (Cards Only, Cards+IoT, IoT Only)' })
  getIndustryIntelligence() {
    return this.labService.getAdminIndustryIntelligence();
  }

  @Get('experiments')
  @ApiOperation({ summary: 'Run silent ESN HQ experiments: Telemetry Drift Audit, Fraud Backtester & Macro Price Sensitivity' })
  runExperiments(
    @Query('variancePct') variancePct?: string,
    @Query('fuelPriceShiftPct') fuelPriceShiftPct?: string,
  ) {
    return this.labService.runAdminAutomatedExperiments(
      variancePct ? Number(variancePct) : 15,
      fuelPriceShiftPct ? Number(fuelPriceShiftPct) : 0,
    );
  }
}
