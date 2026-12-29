import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { ResearchLabService } from './research-lab.service';
import { InnovationRadarService, InnovationStatus } from './innovation-radar.service';
import { NationalDatasetsService } from './national-datasets.service';
import { DataLakeArchiverService } from './data-lake-archiver.service';

@ApiTags('Admin ESN Research & Engineering Lab')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('api/v1/admin/research-lab')
export class AdminResearchLabController {
  constructor(
    private readonly labService: ResearchLabService,
    private readonly innovationRadar: InnovationRadarService,
    private readonly nationalDatasets: NationalDatasetsService,
    private readonly dataLake: DataLakeArchiverService,
  ) {}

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

  @Get('innovation-radar')
  @ApiOperation({ summary: 'Get personalized FleetOS Innovation & Breakthrough Radar brief for ESN Admin' })
  getInnovationRadar(@Req() req: any, @Query('name') name?: string) {
    const adminName = name || req?.user?.name || req?.user?.firstName || 'Uche';
    return this.innovationRadar.getRadarFeed(adminName);
  }

  @Post('innovation-radar/scan')
  @ApiOperation({ summary: 'Scan live global fleet/EV/telematics RSS feeds for fresh FleetOS breakthroughs' })
  scanInnovationRadar() {
    return this.innovationRadar.scanLiveTrends();
  }

  @Patch('innovation-radar/:id/status')
  @ApiOperation({ summary: 'Update triage status (NEW | SAVED | BUILD_NEXT | DISMISSED) of an innovation item' })
  updateInnovationStatus(
    @Param('id') id: string,
    @Body() body: { status: InnovationStatus },
  ) {
    return this.innovationRadar.updateItemStatus(id, body?.status || 'SAVED');
  }

  @Post('innovation-radar/ideas')
  @ApiOperation({ summary: 'Log a custom executive innovation idea into the FleetOS Innovation Radar' })
  addInnovationIdea(
    @Body()
    body: {
      title: string;
      category?: string;
      summary: string;
      fleetosImpact: string;
      targetModule?: string;
      sourceUrl?: string;
      impactScore?: number;
    },
  ) {
    return this.innovationRadar.addCustomIdea(body);
  }

  @Post('innovation-radar/email')
  @ApiOperation({ summary: 'Email the personalized Innovation & Breakthrough brief to an admin email address' })
  emailInnovationBrief(
    @Req() req: any,
    @Body() body: { email?: string; name?: string },
  ) {
    const targetEmail = (body?.email || req?.user?.email || '').trim();
    const adminName = body?.name || req?.user?.name || 'Uche';
    return this.innovationRadar.emailRadarBrief(targetEmail, adminName);
  }

  @Get('national-datasets')
  @ApiOperation({ summary: 'Auto-populated 12 National Fleet & Energy Datasets (Gold Data Warehouse)' })
  getNationalDatasets() {
    return this.nationalDatasets.getAllSixDatasets();
  }

  @Get('data-lake/status')
  @ApiOperation({ summary: 'Get ESN Bronze Data Lake archival status, snapshot ledger & compression stats' })
  getDataLakeStatus() {
    return this.dataLake.getLakeStatus();
  }

  @Post('data-lake/snapshot')
  @ApiOperation({ summary: 'Trigger an on-demand ESN Bronze Data Lake gzipped NDJSON archival snapshot' })
  runDataLakeSnapshot(@Body() body?: { partitionDate?: string; lookbackDays?: number }) {
    return this.dataLake.runBronzeSnapshot(body?.partitionDate, body?.lookbackDays ?? 30);
  }
}
