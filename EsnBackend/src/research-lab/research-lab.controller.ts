import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResearchLabService } from './research-lab.service';
import { FleetOptimizationService } from './fleet-optimization.service';

@ApiTags('Research & Engineering Lab')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/client/research-lab')
export class ResearchLabController {
  constructor(
    private readonly labService: ResearchLabService,
    private readonly optimizationService: FleetOptimizationService,
  ) {}

  private getCompanyId(req: any): string {
    return req.user?.companyId || req.user?.userId || req.user?.sub;
  }

  @Get('ev-cng-readiness')
  @ApiOperation({ summary: 'Automated 6-month GPS & fuel EV/CNG transition readiness audit' })
  getEvCngReadiness(@Request() req: any, @Query('months') months?: string) {
    return this.labService.getEvCngReadinessAudit(this.getCompanyId(req), months ? Number(months) : 6);
  }

  @Get('depot-energy')
  @ApiOperation({ summary: 'OCPP EV chargers, live sessions & Solar+BESS+Gen blended kWh overview' })
  getDepotEnergy(@Request() req: any) {
    return this.labService.getDepotEnergyOverview(this.getCompanyId(req));
  }

  @Post('depot-energy/chargers')
  @ApiOperation({ summary: 'Register a new OCPP depot EV charger' })
  createCharger(@Request() req: any, @Body() body: any) {
    return this.labService.createDepotCharger(this.getCompanyId(req), body);
  }

  @Post('depot-energy/chargers/:id/start')
  @ApiOperation({ summary: 'Start an RFID/QR charging session with inverter load balancing' })
  startSession(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.labService.startChargingSession(this.getCompanyId(req), id, body);
  }

  @Post('depot-energy/chargers/:id/stop')
  @ApiOperation({ summary: 'Stop active charging session and compute blended kWh billing & CO2 avoided' })
  stopSession(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.labService.stopChargingSession(this.getCompanyId(req), id, body);
  }

  @Patch('depot-energy/power-mix')
  @ApiOperation({ summary: 'Update Solar PV + BESS + Grid + Diesel Generator depot power mix' })
  updatePowerMix(@Request() req: any, @Body() body: any) {
    return this.labService.updateDepotPowerMix(this.getCompanyId(req), body);
  }

  @Get('simulator-bridge')
  @ApiOperation({ summary: 'Simulator-to-FleetOS bridge assignments & 90-day fuel/safety ROI' })
  getSimulatorBridge(@Request() req: any) {
    return this.labService.getSimulatorBridgeOverview(this.getCompanyId(req));
  }

  @Post('simulator-bridge/auto-assign')
  @ApiOperation({ summary: 'Scan 30-day harsh-driving telemetry alerts and auto-assign ESN Simulator modules' })
  autoAssignSimulator(@Request() req: any) {
    return this.labService.autoAssignSimulatorModules(this.getCompanyId(req));
  }

  @Patch('simulator-bridge/assignments/:id/complete')
  @ApiOperation({ summary: 'Mark simulator training completed and record post-training ROI metrics' })
  completeSimulatorAssignment(@Request() req: any, @Param('id') id: string) {
    return this.labService.completeSimulatorAssignment(this.getCompanyId(req), id);
  }

  @Get('carbon-mrv')
  @ApiOperation({ summary: 'Tamper-evident Scope 1 CO2 Carbon Credit MRV report with SHA-256 hash' })
  getCarbonMrv(@Request() req: any, @Query('months') months?: string) {
    return this.labService.getCarbonMrvReport(this.getCompanyId(req), months ? Number(months) : 6);
  }

  @Get('edge-kalman')
  @ApiOperation({ summary: 'Edge firmware Kalman tank-slosh filter, offline buffering & voltage-surge monitor' })
  getEdgeKalman(@Request() req: any, @Query('vehicleId') vehicleId?: string) {
    return this.labService.getEdgeKalmanOverview(this.getCompanyId(req), vehicleId);
  }

  @Post('edge-kalman/filter-batch')
  @ApiOperation({ summary: 'Filter a batch of raw/offline-buffered edge fuel telemetry packets through the Kalman filter' })
  filterEdgeBatch(@Body() body: { samples: any[] }) {
    return this.labService.filterEdgeBatch(body?.samples || []);
  }

  @Get('fuel-purity')
  @ApiOperation({ summary: 'Chemistry / Fuel Quality & Nigeria Filling Station Purity Index' })
  getFuelPurity(@Request() req: any) {
    return this.labService.getFuelPurityIndex(this.getCompanyId(req));
  }

  @Post('fuel-purity/observations')
  @ApiOperation({ summary: 'Record an inline dielectric/optical or empirical km/L fuel quality sample' })
  recordFuelQuality(@Request() req: any, @Body() body: any) {
    return this.labService.recordFuelQualityObservation(this.getCompanyId(req), body);
  }

  @Get('tropical-ev-battery')
  @ApiOperation({ summary: 'Tropical 35-45°C EV Battery SoH Degradation Study (LFP vs NMC)' })
  getTropicalBattery(@Request() req: any) {
    return this.labService.getTropicalEvBatteryStudy(this.getCompanyId(req));
  }

  @Post('tropical-ev-battery/samples')
  @ApiOperation({ summary: 'Record an EV BMS thermal & SoH telemetry sample' })
  recordBatterySample(@Request() req: any, @Body() body: any) {
    return this.labService.recordEvBatterySample(this.getCompanyId(req), body);
  }

  @Get('optimize/defaults')
  @ApiOperation({ summary: 'Load live fleet vehicles, trips & depot distribution defaults for OR optimization' })
  getOptimizationDefaults(@Request() req: any) {
    return this.optimizationService.getOptimizationDefaults(this.getCompanyId(req));
  }

  @Post('optimize/assignment')
  @ApiOperation({ summary: 'Solve optimal 1-to-1 Vehicle -> Trip dispatch via Hungarian Algorithm' })
  solveAssignment(@Request() req: any, @Body() body: any) {
    return this.optimizationService.solveVehicleTripAssignment(this.getCompanyId(req), body);
  }

  @Post('optimize/transport')
  @ApiOperation({ summary: 'Solve minimum-cost Multi-Depot -> Site fuel/cargo distribution (Transportation Problem)' })
  solveTransport(@Body() body: any) {
    return this.optimizationService.solveTransportDistribution(body);
  }

  @Post('optimize/dispatch')
  @ApiOperation({ summary: '1-Click Dispatch: convert solved Vehicle -> Trip assignments into scheduled trips' })
  dispatchOptimalPlan(@Request() req: any, @Body() body: { assignments: any[] }) {
    return this.optimizationService.dispatchOptimalPlan(this.getCompanyId(req), body?.assignments || []);
  }

  @Get('optimize/driver-assignment')
  @ApiOperation({ summary: 'Optimal Driver -> Vehicle efficiency pairing via Hungarian Algorithm' })
  getDriverVehicleAssignment(@Request() req: any) {
    return this.optimizationService.solveDriverVehicleAssignment(this.getCompanyId(req));
  }

  @Post('optimize/vrp')
  @ApiOperation({ summary: 'Multi-Stop Vehicle Routing Problem (Nearest-Neighbor + 2-Opt stop sequencer)' })
  solveMultiStopVrp(@Body() body: any) {
    return this.optimizationService.solveMultiStopVrp(body);
  }

  @Get('corridor-fatigue-map')
  @ApiOperation({ summary: 'Nigeria Corridor Congestion Heatmaps & Night-Shift Fatigue Zones (22:00-05:00 WAT)' })
  getCorridorFatigueMap(@Request() req: any, @Query('days') days?: string) {
    return this.labService.getCorridorFatigueMap(this.getCompanyId(req), days ? Number(days) : 30);
  }
}
