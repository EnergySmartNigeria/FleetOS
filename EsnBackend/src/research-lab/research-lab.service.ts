import { Injectable, Logger, NotFoundException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, MoreThanOrEqual } from 'typeorm';
import * as crypto from 'crypto';
import { DepotCharger } from './entities/depot-charger.entity';
import { DepotChargingSession } from './entities/charging-session.entity';
import { SimulatorAssignment } from './entities/simulator-assignment.entity';
import { FuelQualityObservation } from './entities/fuel-quality-observation.entity';
import { EvBatteryTelemetry } from './entities/ev-battery-telemetry.entity';
import { KalmanFuelFilterService, RawFuelTelemetrySample } from './kalman-fuel-filter.service';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Trip } from '../trips/entities/trip.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelLog } from '../fuel/entities/fuel-log.entity';
import { SafetyIncident, IncidentType } from '../fleet/entities/safety-incident.entity';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';
import { TelemetryAlarm } from '../fleet/entities/telemetry-alarm.entity';
import { FuelStation } from '../fuel/entities/fuel-station.entity';
import { RegionalFuelPrice } from '../fuel/entities/regional-fuel-price.entity';
import { Company } from '../users/entities/company.entity';
import { TransactionType } from '../common/enums/transaction-type.enum';

const EMISSION_FACTORS = {
  PMS_KG_PER_L: 2.31,
  AGO_KG_PER_L: 2.68,
  CNG_KG_PER_SCM: 2.02,
  EV_GRID_KG_PER_KWH: 0.42,
  EV_SOLAR_KG_PER_KWH: 0.04,
};

const TARIFF_DEFAULTS = {
  SOLAR_NGN_KWH: 95,
  BESS_NGN_KWH: 145,
  GRID_BAND_A_NGN_KWH: 225,
  DIESEL_GEN_NGN_KWH: 430,
};

const SIMULATOR_CATALOG: Record<
  string,
  { code: string; title: string; targetFuelSavePct: number; targetIncidentDropPct: number }
> = {
  HARSH_BRAKING: {
    code: 'SIM-BRK-101',
    title: 'Defensive Braking & Following Distance',
    targetFuelSavePct: 7.5,
    targetIncidentDropPct: 48,
  },
  HARSH_ACCELERATION: {
    code: 'SIM-ECO-102',
    title: 'Eco-Driving & Smooth Torque Modulation',
    targetFuelSavePct: 11.0,
    targetIncidentDropPct: 42,
  },
  SPEEDING: {
    code: 'SIM-SPD-103',
    title: 'Highway Speed Governance & Hazard Anticipation',
    targetFuelSavePct: 9.0,
    targetIncidentDropPct: 55,
  },
  FATIGUE_IDLE: {
    code: 'SIM-FTG-104',
    title: 'Night-Shift Fatigue & Anti-Idling Protocol',
    targetFuelSavePct: 8.5,
    targetIncidentDropPct: 60,
  },
  EV_REGEN: {
    code: 'SIM-EV-201',
    title: 'EV Regenerative Braking & High-Voltage Safety',
    targetFuelSavePct: 18.0,
    targetIncidentDropPct: 50,
  },
};

@Injectable()
export class ResearchLabService implements OnModuleInit {
  private readonly logger = new Logger(ResearchLabService.name);

  constructor(
    @InjectRepository(DepotCharger)
    private readonly chargerRepo: Repository<DepotCharger>,
    @InjectRepository(DepotChargingSession)
    private readonly sessionRepo: Repository<DepotChargingSession>,
    @InjectRepository(SimulatorAssignment)
    private readonly simRepo: Repository<SimulatorAssignment>,
    @InjectRepository(FuelQualityObservation)
    private readonly qualityRepo: Repository<FuelQualityObservation>,
    @InjectRepository(EvBatteryTelemetry)
    private readonly batteryRepo: Repository<EvBatteryTelemetry>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(Trip)
    private readonly tripRepo: Repository<Trip>,
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
    @InjectRepository(FuelLog)
    private readonly fuelLogRepo: Repository<FuelLog>,
    @InjectRepository(SafetyIncident)
    private readonly incidentRepo: Repository<SafetyIncident>,
    @InjectRepository(TelemetryLog)
    private readonly telemetryRepo: Repository<TelemetryLog>,
    @InjectRepository(TelemetryAlarm)
    private readonly alarmRepo: Repository<TelemetryAlarm>,
    @InjectRepository(FuelStation)
    private readonly stationRepo: Repository<FuelStation>,
    @InjectRepository(RegionalFuelPrice)
    private readonly benchmarkRepo: Repository<RegionalFuelPrice>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly kalmanFilter: KalmanFuelFilterService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    try {
      await this.ensureSchema();
    } catch (err: any) {
      this.logger.warn(`ResearchLab schema ensure notice: ${err?.message || err}`);
    }
  }

  private async ensureSchema() {
    // Also ensure Company industry & serviceTier columns exist safely
    await this.dataSource.query(`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "industry" varchar(120)`).catch(() => {});
    await this.dataSource.query(`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "serviceTier" varchar(40)`).catch(() => {});

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS depot_chargers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "companyId" varchar(64) NOT NULL,
        name varchar(160) NOT NULL,
        "ocppChargePointId" varchar(100) NOT NULL,
        location varchar(200),
        "connectorType" varchar(32) NOT NULL DEFAULT 'CCS2',
        "maxPowerKw" double precision NOT NULL DEFAULT 22,
        status varchar(24) NOT NULL DEFAULT 'AVAILABLE',
        "powerSource" varchar(24) NOT NULL DEFAULT 'HYBRID',
        "solarSharePct" double precision NOT NULL DEFAULT 45,
        "bessSharePct" double precision NOT NULL DEFAULT 25,
        "gridSharePct" double precision NOT NULL DEFAULT 20,
        "genSharePct" double precision NOT NULL DEFAULT 10,
        "blendedTariffPerKwh" double precision NOT NULL DEFAULT 185,
        "currentLoadKw" double precision NOT NULL DEFAULT 0,
        "inverterCapKw" double precision NOT NULL DEFAULT 100,
        "activeSessionVehiclePlate" varchar(48),
        "activeSessionRfid" varchar(80),
        "activeSessionStartedAt" timestamp,
        "activeSessionKwh" double precision NOT NULL DEFAULT 0,
        "lastHeartbeatAt" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT NOW(),
        "updatedAt" timestamp NOT NULL DEFAULT NOW()
      );
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS depot_charging_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "companyId" varchar(64) NOT NULL,
        "chargerId" varchar(64) NOT NULL,
        "chargerName" varchar(160) NOT NULL,
        "vehicleId" varchar(64),
        "vehiclePlate" varchar(48) NOT NULL,
        "driverName" varchar(120),
        "authMethod" varchar(16) NOT NULL DEFAULT 'RFID',
        "authTag" varchar(100),
        "kwhDelivered" double precision NOT NULL DEFAULT 0,
        "blendedTariffPerKwh" double precision NOT NULL DEFAULT 185,
        "totalCostNgn" double precision NOT NULL DEFAULT 0,
        "powerMix" jsonb,
        "co2AvoidedKg" double precision NOT NULL DEFAULT 0,
        status varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "startedAt" timestamp NOT NULL DEFAULT NOW(),
        "endedAt" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT NOW()
      );
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS simulator_assignments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "companyId" varchar(64) NOT NULL,
        "driverName" varchar(140) NOT NULL,
        "vehicleId" varchar(64),
        "vehiclePlate" varchar(48),
        "moduleCode" varchar(48) NOT NULL,
        "moduleTitle" varchar(180) NOT NULL,
        "triggerReason" varchar(240) NOT NULL,
        "triggerAlertCount" integer NOT NULL DEFAULT 1,
        status varchar(24) NOT NULL DEFAULT 'ASSIGNED',
        "preTrainingFuelL100km" double precision,
        "postTrainingFuelL100km" double precision,
        "preTrainingIncidentsPer1000km" double precision,
        "postTrainingIncidentsPer1000km" double precision,
        "estimated90DaySavingsNgn" double precision NOT NULL DEFAULT 0,
        "assignedAt" timestamp NOT NULL DEFAULT NOW(),
        "completedAt" timestamp,
        "createdAt" timestamp NOT NULL DEFAULT NOW(),
        "updatedAt" timestamp NOT NULL DEFAULT NOW()
      );
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS fuel_quality_observations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "companyId" varchar(64) NOT NULL,
        "stationName" varchar(180) NOT NULL,
        brand varchar(100),
        state varchar(80) NOT NULL DEFAULT 'Lagos',
        "fuelType" varchar(16) NOT NULL DEFAULT 'PMS',
        "vehicleId" varchar(64),
        "vehiclePlate" varchar(48),
        "sensorType" varchar(32) NOT NULL DEFAULT 'INLINE_DIELECTRIC',
        "dielectricConstant" double precision,
        "waterContentPpm" double precision,
        "densityKgM3" double precision,
        "impliedKmPerL" double precision,
        "baselineKmPerL" double precision,
        "purityScore" double precision NOT NULL DEFAULT 92,
        grade varchar(8) NOT NULL DEFAULT 'A',
        "adulterationRisk" varchar(16) NOT NULL DEFAULT 'LOW',
        notes text,
        "observedAt" timestamp NOT NULL DEFAULT NOW(),
        "createdAt" timestamp NOT NULL DEFAULT NOW()
      );
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS ev_battery_telemetry (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "companyId" varchar(64) NOT NULL,
        "vehicleId" varchar(64),
        "vehiclePlate" varchar(48) NOT NULL,
        chemistry varchar(16) NOT NULL DEFAULT 'LFP',
        "packCapacityKwh" double precision NOT NULL DEFAULT 60,
        "socPct" double precision NOT NULL DEFAULT 80,
        "sohPct" double precision NOT NULL DEFAULT 98,
        "ambientTempC" double precision NOT NULL DEFAULT 38,
        "packTempC" double precision NOT NULL DEFAULT 42,
        "chargeCRate" double precision NOT NULL DEFAULT 0.5,
        "cycleCount" integer NOT NULL DEFAULT 120,
        "acLoadKw" double precision NOT NULL DEFAULT 2.4,
        "vibrationG" double precision NOT NULL DEFAULT 1.1,
        "projectedSoH1Yr" double precision NOT NULL DEFAULT 95.5,
        "projectedSoH3Yr" double precision NOT NULL DEFAULT 90.2,
        "projectedSoH5Yr" double precision NOT NULL DEFAULT 84.8,
        "recordedAt" timestamp NOT NULL DEFAULT NOW(),
        "createdAt" timestamp NOT NULL DEFAULT NOW()
      );
    `);
  }

  // ── 1. AUTOMATED EV / CNG READINESS AUDIT (6-Month GPS + Fuel Analysis) ────

  async getEvCngReadinessAudit(companyId: string, months = 6) {
    const windowMonths = Math.max(1, Math.min(12, Number(months) || 6));
    const since = new Date(Date.now() - windowMonths * 30 * 24 * 60 * 60 * 1000);

    const [vehicles, benchmarks] = await Promise.all([
      this.vehicleRepo.find({ where: { companyId } }),
      this.benchmarkRepo.find(),
    ]);

    const vehicleIds = vehicles.map((v) => v.id);
    const [trips, txs, fuelLogs] = vehicleIds.length
      ? await Promise.all([
          this.tripRepo.find({
            where: { vehicleId: In(vehicleIds), startTime: MoreThanOrEqual(since) },
          }),
          this.txRepo.find({
            where: {
              vehicleId: In(vehicleIds),
              type: TransactionType.CARD_SPEND,
              createdAt: MoreThanOrEqual(since),
            },
          }),
          this.fuelLogRepo.find({
            where: { vehicleId: In(vehicleIds), createdAt: MoreThanOrEqual(since) },
          }),
        ])
      : [[], [], []];

    const pmsDefault =
      Number(benchmarks.find((b) => b.state.toLowerCase() === 'national default' && b.fuelType === 'PMS')?.pricePerLitre) || 1320;
    const agoDefault =
      Number(benchmarks.find((b) => b.state.toLowerCase() === 'national default' && b.fuelType === 'AGO')?.pricePerLitre) || 1820;

    const CNG_PRICE_SCM = 280;
    const EV_TARIFF_KWH = 185; // Solar+BESS+Grid blended depot rate
    const CNG_CAPEX = 1_200_000;
    const EV_CAPEX_PREMIUM = 6_500_000;

    let evCandidates = 0;
    let cngCandidates = 0;
    let solarBessCandidates = 0;
    let keepIceCount = 0;
    let totalAnnualSavingsNgn = 0;
    let totalAnnualCo2SavedTonnes = 0;

    const isStationaryGenerator = (v: Vehicle): boolean => {
      const text = `${v.plateNumber || ''} ${v.make || ''} ${v.model || ''} ${(v as any).vehicleType || ''}`.toLowerCase();
      return /\b(generator|genset|gen[\s\-_]?set|power\s*plant|mikano|perkins|mantrac|marapco|elepaq|sumec)\b/i.test(text);
    };

    const rows = vehicles.map((v) => {
      const vTrips = trips.filter((t) => t.vehicleId === v.id);
      const vTxs = txs.filter((t) => t.vehicleId === v.id);
      const vLogs = fuelLogs.filter((l) => l.vehicleId === v.id);

      const fuelTypeNorm = String((v as any).fuelType || (v as any).energyType || 'PMS').toUpperCase();
      const isDiesel = fuelTypeNorm.includes('DIESEL') || fuelTypeNorm === 'AGO';
      const unitPrice = isDiesel ? agoDefault : pmsDefault;
      const emissionFactor = isDiesel ? EMISSION_FACTORS.AGO_KG_PER_L : EMISSION_FACTORS.PMS_KG_PER_L;
      const baselineL100 = Number(v.fuelBaseline) > 2 ? Number(v.fuelBaseline) : isDiesel ? 16 : 12;

      const totalTripKm = vTrips.reduce((s, t) => s + Math.max(0, Number(t.distance || 0)), 0);
      const totalCardSpend = vTxs.reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0);
      const totalLogLitres = vLogs.reduce((s, l) => s + Math.max(0, Number(l.amount || 0)), 0);
      const totalLogCost = vLogs.reduce((s, l) => s + Math.max(0, Number(l.cost || 0)), 0);
      const totalSpend = Math.max(totalCardSpend, totalLogCost);

      // Stationary Generators do NOT travel kilometres — evaluate for Solar + BESS hybridization instead
      if (isStationaryGenerator(v)) {
        const monthlyGenSpend = totalSpend > 0 ? totalSpend / windowMonths : 0;
        const monthlyGenLitres = monthlyGenSpend > 0 ? monthlyGenSpend / unitPrice : totalLogLitres / windowMonths;
        const annualGenSavings = Math.round(monthlyGenSpend * 12 * 0.65); // ~65% fuel cut via Solar PV + BESS hybrid
        const solarCapex = 8_500_000;
        const solarPayback = annualGenSavings > 0 ? Number((solarCapex / (annualGenSavings / 12)).toFixed(1)) : 0;
        const annualCo2Saved = Number(((monthlyGenLitres * 12 * emissionFactor * 0.65) / 1000).toFixed(2));

        solarBessCandidates++;
        totalAnnualSavingsNgn += annualGenSavings;
        totalAnnualCo2SavedTonnes += annualCo2Saved;

        return {
          vehicleId: v.id,
          plateNumber: v.plateNumber,
          makeModel: `${v.make || ''} ${v.model || ''}`.trim() || 'Stationary Generator',
          currentFuelType: isDiesel ? 'AGO' : 'PMS',
          isStationary: true,
          dataSource: totalSpend > 0 ? 'Stationary Fuel Spend' : 'Stationary Asset',
          dailyAvgKm: 0,
          monthlyKm: 0,
          monthlyLitres: Math.round(monthlyGenLitres),
          monthlyIceCostNgn: Math.round(monthlyGenSpend),
          recommendation: 'SOLAR_BESS' as const,
          rationale:
            monthlyGenSpend > 0
              ? `Stationary generator (~${Math.round(monthlyGenLitres).toLocaleString()} L/mo, no road km). Hybridize with Depot Solar PV + BESS to cut fuel burn by ~65%.`
              : 'Stationary generator (non-moving asset). Track generator fuel spend to size a Solar PV + BESS hybrid replacement.',
          projectedAnnualSavingsNgn: annualGenSavings,
          paybackMonths: solarPayback,
          annualCo2SavedTonnes: annualCo2Saved,
        };
      }

      // Reconcile actual monthly km and spend across GPS trips, card spend, and fuel logs
      const impliedLitres = totalSpend > 0 ? totalSpend / unitPrice : totalLogLitres;
      const impliedKmFromFuel = impliedLitres > 0 ? (impliedLitres / baselineL100) * 100 : 0;
      const effectiveTotalKm = totalTripKm > 50 ? totalTripKm : impliedKmFromFuel;

      if (effectiveTotalKm <= 0) {
        return {
          vehicleId: v.id,
          plateNumber: v.plateNumber,
          makeModel: `${v.make || ''} ${v.model || ''}`.trim() || 'Commercial Vehicle',
          currentFuelType: isDiesel ? 'AGO' : 'PMS',
          isStationary: false,
          dataSource: 'No GPS / Fuel Data Yet',
          dailyAvgKm: 0,
          monthlyKm: 0,
          monthlyLitres: 0,
          monthlyIceCostNgn: 0,
          recommendation: 'PENDING_DATA' as const,
          rationale: 'No GPS trips or fuel spend recorded in this period yet — audit will populate automatically once telemetry or card spend arrives.',
          projectedAnnualSavingsNgn: 0,
          paybackMonths: 0,
          annualCo2SavedTonnes: 0,
        };
      }

      const activeDays = Math.max(30, windowMonths * 26); // ~26 operating days/month
      const dailyAvgKm = effectiveTotalKm / activeDays;
      const monthlyKm = dailyAvgKm * 26;
      const monthlyLitres = (monthlyKm / 100) * baselineL100;
      const monthlyIceCost = monthlyLitres * unitPrice;

      // CNG equivalent: ~1.05 SCM per litre PMS equivalent
      const monthlyCngCost = monthlyLitres * 1.05 * CNG_PRICE_SCM;
      const annualCngSavings = Math.max(0, (monthlyIceCost - monthlyCngCost) * 12);
      const cngPaybackMonths = annualCngSavings > 0 ? Number(((CNG_CAPEX / (annualCngSavings / 12))).toFixed(1)) : 0;

      // EV equivalent: ~0.18 kWh/km for light/mid commercial, 0.35 kWh/km for heavy diesel
      const kwhPerKm = isDiesel ? 0.35 : 0.18;
      const monthlyEvKwh = monthlyKm * kwhPerKm;
      const monthlyEvCost = monthlyEvKwh * EV_TARIFF_KWH;
      const annualEvSavings = Math.max(0, (monthlyIceCost - monthlyEvCost) * 12);
      const evPaybackMonths = annualEvSavings > 0 ? Number(((EV_CAPEX_PREMIUM / (annualEvSavings / 12))).toFixed(1)) : 0;

      // Recommendation Engine
      let recommendation: 'EV_READY' | 'CNG_IDEAL' | 'KEEP_ICE' = 'KEEP_ICE';
      let rationale = '';
      let projectedAnnualSavingsNgn = 0;
      let paybackMonths = 0;
      let annualCo2SavedTonnes = 0;

      const annualIceCo2Kg = monthlyLitres * 12 * emissionFactor;

      if (dailyAvgKm <= 160 && !isDiesel) {
        recommendation = 'EV_READY';
        rationale = `Averages ${dailyAvgKm.toFixed(0)} km/day (well within single-charge 280 km urban range). Ideal for overnight depot Solar/BESS charging.`;
        projectedAnnualSavingsNgn = Math.round(annualEvSavings);
        paybackMonths = evPaybackMonths;
        const annualEvCo2Kg = monthlyEvKwh * 12 * 0.18; // blended solar/grid factor
        annualCo2SavedTonnes = Number(((annualIceCo2Kg - annualEvCo2Kg) / 1000).toFixed(2));
        evCandidates++;
      } else if (dailyAvgKm <= 360) {
        recommendation = 'CNG_IDEAL';
        rationale = `High-utilization corridor duty (${dailyAvgKm.toFixed(0)} km/day). CNG dual-fuel slashes energy spend with rapid ${cngPaybackMonths}-month CapEx payback.`;
        projectedAnnualSavingsNgn = Math.round(annualCngSavings);
        paybackMonths = cngPaybackMonths;
        const annualCngCo2Kg = monthlyLitres * 1.05 * 12 * EMISSION_FACTORS.CNG_KG_PER_SCM;
        annualCo2SavedTonnes = Number((Math.max(0, annualIceCo2Kg - annualCngCo2Kg) / 1000).toFixed(2));
        cngCandidates++;
      } else {
        recommendation = 'KEEP_ICE';
        rationale = `Heavy interstate haulage (${dailyAvgKm.toFixed(0)} km/day). Retain Diesel/PMS until highway fast-charge & CNG daughter stations expand.`;
        keepIceCount++;
      }

      totalAnnualSavingsNgn += projectedAnnualSavingsNgn;
      totalAnnualCo2SavedTonnes += annualCo2SavedTonnes;

      return {
        vehicleId: v.id,
        plateNumber: v.plateNumber,
        makeModel: `${v.make || ''} ${v.model || ''}`.trim() || 'Commercial Vehicle',
        currentFuelType: isDiesel ? 'AGO' : 'PMS',
        dataSource: totalTripKm > 50 ? 'GPS Trips + Fuel' : totalSpend > 0 ? 'Card Spend Implied' : 'Duty-Cycle Estimate',
        dailyAvgKm: Number(dailyAvgKm.toFixed(1)),
        monthlyKm: Math.round(monthlyKm),
        monthlyIceCostNgn: Math.round(monthlyIceCost),
        recommendation,
        rationale,
        projectedAnnualSavingsNgn,
        paybackMonths,
        annualCo2SavedTonnes,
      };
    });

    return {
      windowMonths,
      generatedAt: new Date().toISOString(),
      benchmarksUsed: { pmsNgnL: pmsDefault, agoNgnL: agoDefault, cngNgnScm: CNG_PRICE_SCM, evDepotBlendedNgnKwh: EV_TARIFF_KWH },
      summary: {
        totalVehiclesAudited: rows.length,
        evReadyCount: evCandidates,
        cngIdealCount: cngCandidates,
        solarBessCount: solarBessCandidates,
        keepIceCount,
        totalAnnualSavingsNgn: Math.round(totalAnnualSavingsNgn),
        totalAnnualCo2SavedTonnes: Number(totalAnnualCo2SavedTonnes.toFixed(2)),
      },
      vehicles: rows.sort((a, b) => b.projectedAnnualSavingsNgn - a.projectedAnnualSavingsNgn),
    };
  }

  // ── 2. OCPP & DEPOT ENERGY MODULE (Solar + BESS + Grid + Gen Blended kWh) ──

  private computeBlendedTariff(solarPct: number, bessPct: number, gridPct: number, genPct: number): number {
    const total = Math.max(1, solarPct + bessPct + gridPct + genPct);
    const tariff =
      (solarPct * TARIFF_DEFAULTS.SOLAR_NGN_KWH +
        bessPct * TARIFF_DEFAULTS.BESS_NGN_KWH +
        gridPct * TARIFF_DEFAULTS.GRID_BAND_A_NGN_KWH +
        genPct * TARIFF_DEFAULTS.DIESEL_GEN_NGN_KWH) /
      total;
    return Math.round(tariff);
  }

  async getDepotEnergyOverview(companyId: string) {
    let chargers = await this.chargerRepo.find({ where: { companyId }, order: { createdAt: 'ASC' } });

    // Provision a starter OCPP depot bay if the client has none yet so the module is immediately usable
    if (chargers.length === 0) {
      const starter = this.chargerRepo.create([
        {
          companyId,
          name: 'HQ Depot Bay 01 (Fast DC)',
          ocppChargePointId: `ESN-OCPP-${companyId.slice(0, 6).toUpperCase()}-01`,
          location: 'Main Fleet Depot — Solar Carport',
          connectorType: 'CCS2',
          maxPowerKw: 60,
          status: 'AVAILABLE',
          powerSource: 'HYBRID',
          solarSharePct: 50,
          bessSharePct: 25,
          gridSharePct: 20,
          genSharePct: 5,
          blendedTariffPerKwh: this.computeBlendedTariff(50, 25, 20, 5),
          currentLoadKw: 0,
          inverterCapKw: 120,
          lastHeartbeatAt: new Date(),
        },
        {
          companyId,
          name: 'HQ Depot Bay 02 (AC Overnight)',
          ocppChargePointId: `ESN-OCPP-${companyId.slice(0, 6).toUpperCase()}-02`,
          location: 'Main Fleet Depot — Overnight Bay',
          connectorType: 'GB/T',
          maxPowerKw: 22,
          status: 'AVAILABLE',
          powerSource: 'SOLAR_BESS',
          solarSharePct: 60,
          bessSharePct: 30,
          gridSharePct: 10,
          genSharePct: 0,
          blendedTariffPerKwh: this.computeBlendedTariff(60, 30, 10, 0),
          currentLoadKw: 0,
          inverterCapKw: 120,
          lastHeartbeatAt: new Date(),
        },
      ]);
      chargers = await this.chargerRepo.save(starter);
    }

    const sessions = await this.sessionRepo.find({
      where: { companyId },
      order: { startedAt: 'DESC' },
      take: 30,
    });

    const totalCurrentLoadKw = chargers.reduce((s, c) => s + Number(c.currentLoadKw || 0), 0);
    const depotInverterCapKw = Math.max(60, ...chargers.map((c) => Number(c.inverterCapKw || 100)));
    const avgBlendedTariff = chargers.length
      ? Math.round(chargers.reduce((s, c) => s + Number(c.blendedTariffPerKwh || 185), 0) / chargers.length)
      : 185;
    const totalKwhDelivered = Number(sessions.reduce((s, sess) => s + Number(sess.kwhDelivered || 0), 0).toFixed(1));
    const totalCostNgn = Math.round(sessions.reduce((s, sess) => s + Number(sess.totalCostNgn || 0), 0));

    return {
      summary: {
        totalChargers: chargers.length,
        availableChargers: chargers.filter((c) => c.status === 'AVAILABLE').length,
        activeSessions: chargers.filter((c) => c.status === 'CHARGING').length,
        totalCurrentLoadKw: Number(totalCurrentLoadKw.toFixed(1)),
        depotInverterCapKw,
        inverterUtilizationPct: Math.min(100, Math.round((totalCurrentLoadKw / depotInverterCapKw) * 100)),
        avgBlendedTariffPerKwh: avgBlendedTariff,
        totalKwhDelivered,
        totalCostNgn,
      },
      tariffsRef: TARIFF_DEFAULTS,
      chargers,
      sessions,
    };
  }

  async createDepotCharger(
    companyId: string,
    dto: {
      name: string;
      ocppChargePointId?: string;
      location?: string;
      connectorType?: 'CCS2' | 'Type 2' | 'GB/T' | 'CHAdeMO';
      maxPowerKw?: number;
      inverterCapKw?: number;
      solarSharePct?: number;
      bessSharePct?: number;
      gridSharePct?: number;
      genSharePct?: number;
    },
  ) {
    if (!dto.name?.trim()) throw new BadRequestException('Charger name is required.');
    const solar = Number(dto.solarSharePct ?? 45);
    const bess = Number(dto.bessSharePct ?? 25);
    const grid = Number(dto.gridSharePct ?? 20);
    const gen = Number(dto.genSharePct ?? 10);

    const entity = this.chargerRepo.create({
      companyId,
      name: dto.name.trim(),
      ocppChargePointId: dto.ocppChargePointId?.trim() || `ESN-OCPP-${Date.now().toString().slice(-6)}`,
      location: dto.location?.trim() || 'Fleet Depot',
      connectorType: dto.connectorType || 'CCS2',
      maxPowerKw: Number(dto.maxPowerKw || 22),
      inverterCapKw: Number(dto.inverterCapKw || 120),
      status: 'AVAILABLE',
      powerSource: gen > 0 ? 'HYBRID' : solar + bess >= 80 ? 'SOLAR_BESS' : 'GRID_BAND_A',
      solarSharePct: solar,
      bessSharePct: bess,
      gridSharePct: grid,
      genSharePct: gen,
      blendedTariffPerKwh: this.computeBlendedTariff(solar, bess, grid, gen),
      currentLoadKw: 0,
      lastHeartbeatAt: new Date(),
    });
    return this.chargerRepo.save(entity);
  }

  async startChargingSession(
    companyId: string,
    chargerId: string,
    dto: { vehiclePlate: string; driverName?: string; authMethod?: 'RFID' | 'QR'; authTag?: string; targetPowerKw?: number },
  ) {
    const charger = await this.chargerRepo.findOne({ where: { id: chargerId, companyId } });
    if (!charger) throw new NotFoundException('Depot charger not found.');
    if (charger.status === 'CHARGING') throw new BadRequestException('Charger already has an active session.');

    // Load-balancing protection: ensure total depot load does not trip inverter
    const allChargers = await this.chargerRepo.find({ where: { companyId } });
    const currentDepotLoad = allChargers.reduce((s, c) => s + Number(c.currentLoadKw || 0), 0);
    const headroom = Math.max(0, Number(charger.inverterCapKw || 100) - currentDepotLoad);
    const requestedKw = Number(dto.targetPowerKw || charger.maxPowerKw || 22);
    const allocatedKw = Math.max(3.7, Math.min(requestedKw, Number(charger.maxPowerKw || 22), headroom || requestedKw));

    const now = new Date();
    charger.status = 'CHARGING';
    charger.currentLoadKw = Number(allocatedKw.toFixed(1));
    charger.activeSessionVehiclePlate = (dto.vehiclePlate || 'EV-FLEET').toUpperCase().trim();
    charger.activeSessionRfid = dto.authTag?.trim() || `${dto.authMethod || 'RFID'}-${Date.now().toString().slice(-5)}`;
    charger.activeSessionStartedAt = now;
    charger.activeSessionKwh = 0;
    charger.lastHeartbeatAt = now;
    await this.chargerRepo.save(charger);

    const session = this.sessionRepo.create({
      companyId,
      chargerId: charger.id,
      chargerName: charger.name,
      vehiclePlate: charger.activeSessionVehiclePlate,
      driverName: dto.driverName?.trim() || null,
      authMethod: dto.authMethod || 'RFID',
      authTag: charger.activeSessionRfid,
      kwhDelivered: 0,
      blendedTariffPerKwh: charger.blendedTariffPerKwh,
      totalCostNgn: 0,
      powerMix: {
        solarPct: charger.solarSharePct,
        bessPct: charger.bessSharePct,
        gridPct: charger.gridSharePct,
        genPct: charger.genSharePct,
      },
      co2AvoidedKg: 0,
      status: 'ACTIVE',
      startedAt: now,
    });
    const savedSession = await this.sessionRepo.save(session);
    return { charger, session: savedSession, loadBalancedKw: allocatedKw };
  }

  async stopChargingSession(companyId: string, chargerId: string, dto?: { kwhDelivered?: number }) {
    const charger = await this.chargerRepo.findOne({ where: { id: chargerId, companyId } });
    if (!charger) throw new NotFoundException('Depot charger not found.');

    const activeSession = await this.sessionRepo.findOne({
      where: { companyId, chargerId: charger.id, status: 'ACTIVE' },
      order: { startedAt: 'DESC' },
    });

    const now = new Date();
    const elapsedHours = charger.activeSessionStartedAt
      ? Math.max(0.08, (now.getTime() - new Date(charger.activeSessionStartedAt).getTime()) / 3600000)
      : 0.5;
    const computedKwh =
      dto?.kwhDelivered != null && Number(dto.kwhDelivered) > 0
        ? Number(dto.kwhDelivered)
        : Number(Math.max(4.2, elapsedHours * Number(charger.currentLoadKw || 11)).toFixed(2));

    const totalCostNgn = Math.round(computedKwh * Number(charger.blendedTariffPerKwh || 185));
    // Equivalent petrol saved (~5.5 km/kWh ÷ 8.3 km/L = 0.66 L/kWh × 2.31 kg/L = 1.52 kg CO2/kWh) minus EV grid emissions
    const gridShare = (Number(charger.gridSharePct || 0) + Number(charger.genSharePct || 0)) / 100;
    const evEmissionFactor = gridShare * EMISSION_FACTORS.EV_GRID_KG_PER_KWH + (1 - gridShare) * EMISSION_FACTORS.EV_SOLAR_KG_PER_KWH;
    const co2AvoidedKg = Number(Math.max(0, computedKwh * (1.52 - evEmissionFactor)).toFixed(2));

    charger.status = 'AVAILABLE';
    charger.currentLoadKw = 0;
    charger.activeSessionVehiclePlate = null;
    charger.activeSessionRfid = null;
    charger.activeSessionStartedAt = null;
    charger.activeSessionKwh = 0;
    charger.lastHeartbeatAt = now;
    await this.chargerRepo.save(charger);

    if (activeSession) {
      activeSession.kwhDelivered = computedKwh;
      activeSession.totalCostNgn = totalCostNgn;
      activeSession.co2AvoidedKg = co2AvoidedKg;
      activeSession.status = 'COMPLETED';
      activeSession.endedAt = now;
      await this.sessionRepo.save(activeSession);
    }

    return { charger, session: activeSession };
  }

  async updateDepotPowerMix(
    companyId: string,
    dto: { solarSharePct: number; bessSharePct: number; gridSharePct: number; genSharePct: number; inverterCapKw?: number },
  ) {
    const blended = this.computeBlendedTariff(dto.solarSharePct, dto.bessSharePct, dto.gridSharePct, dto.genSharePct);
    const chargers = await this.chargerRepo.find({ where: { companyId } });
    for (const c of chargers) {
      c.solarSharePct = dto.solarSharePct;
      c.bessSharePct = dto.bessSharePct;
      c.gridSharePct = dto.gridSharePct;
      c.genSharePct = dto.genSharePct;
      c.blendedTariffPerKwh = blended;
      if (dto.inverterCapKw && dto.inverterCapKw >= 20) {
        c.inverterCapKw = dto.inverterCapKw;
      }
    }
    if (chargers.length > 0) await this.chargerRepo.save(chargers);
    return { blendedTariffPerKwh: blended, updatedChargers: chargers.length };
  }

  // ── 3. SIMULATOR → FLEETOS BRIDGE (Auto-Assign + 90-Day ROI) ───────────────

  async getSimulatorBridgeOverview(companyId: string) {
    const assignments = await this.simRepo.find({
      where: { companyId },
      order: { assignedAt: 'DESC' },
      take: 100,
    });

    const completed = assignments.filter((a) => a.status === 'COMPLETED');
    const avgFuelImprovementPct = completed.length
      ? Number(
          (
            completed.reduce((s, a) => {
              const pre = Number(a.preTrainingFuelL100km || 14);
              const post = Number(a.postTrainingFuelL100km || pre * 0.91);
              return s + ((pre - post) / pre) * 100;
            }, 0) / completed.length
          ).toFixed(1),
        )
      : 0;

    const avgIncidentDropPct = completed.length
      ? Number(
          (
            completed.reduce((s, a) => {
              const pre = Number(a.preTrainingIncidentsPer1000km || 6);
              const post = Number(a.postTrainingIncidentsPer1000km || pre * 0.5);
              return s + ((pre - post) / pre) * 100;
            }, 0) / completed.length
          ).toFixed(1),
        )
      : 0;

    const total90DaySavingsNgn = Math.round(
      assignments.reduce((s, a) => s + Number(a.estimated90DaySavingsNgn || 0), 0),
    );

    return {
      catalog: Object.values(SIMULATOR_CATALOG),
      summary: {
        totalAssignments: assignments.length,
        pendingCount: assignments.filter((a) => a.status !== 'COMPLETED').length,
        completedCount: completed.length,
        avgFuelImprovementPct,
        avgIncidentDropPct,
        total90DaySavingsNgn,
      },
      assignments,
    };
  }

  async autoAssignSimulatorModules(companyId: string) {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const vehicles = await this.vehicleRepo.find({ where: { companyId } });
    const vehicleIds = vehicles.map((v) => v.id);
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

    const [incidents, alarms, existingOpen] = await Promise.all([
      vehicleIds.length
        ? this.incidentRepo.find({ where: { vehicleId: In(vehicleIds), timestamp: MoreThanOrEqual(since) } })
        : [],
      vehicleIds.length
        ? this.alarmRepo.find({ where: { vehicleId: In(vehicleIds), alarmTime: MoreThanOrEqual(since) } }).catch(() => [])
        : [],
      this.simRepo.find({ where: { companyId, status: In(['ASSIGNED', 'IN_PROGRESS']) } }),
    ]);

    const openKeys = new Set(existingOpen.map((a) => `${a.vehicleId || a.driverName}|${a.moduleCode}`));

    // Aggregate alert counts per (vehicleId, category)
    const buckets = new Map<string, { vehicle: Vehicle; cat: keyof typeof SIMULATOR_CATALOG; count: number }>();
    const bump = (vehicleId: string, cat: keyof typeof SIMULATOR_CATALOG) => {
      const v = vehicleMap.get(vehicleId);
      if (!v) return;
      const key = `${vehicleId}|${cat}`;
      const existing = buckets.get(key) || { vehicle: v, cat, count: 0 };
      existing.count++;
      buckets.set(key, existing);
    };

    for (const inc of incidents) {
      if (inc.type === IncidentType.HARSH_BRAKING) bump(inc.vehicleId, 'HARSH_BRAKING');
      else if (inc.type === IncidentType.HARSH_ACCELERATION) bump(inc.vehicleId, 'HARSH_ACCELERATION');
      else if (inc.type === IncidentType.SPEEDING) bump(inc.vehicleId, 'SPEEDING');
      else if (inc.type === IncidentType.IDLE_VIOLATION) bump(inc.vehicleId, 'FATIGUE_IDLE');
    }

    for (const alm of alarms as any[]) {
      const msg = `${alm.alarmType || ''} ${alm.message || ''}`.toUpperCase();
      if (!alm.vehicleId) continue;
      if (msg.includes('BRAK')) bump(alm.vehicleId, 'HARSH_BRAKING');
      else if (msg.includes('ACCEL')) bump(alm.vehicleId, 'HARSH_ACCELERATION');
      else if (msg.includes('SPEED')) bump(alm.vehicleId, 'SPEEDING');
      else if (msg.includes('FATIGUE') || msg.includes('YAWN') || msg.includes('DMS')) bump(alm.vehicleId, 'FATIGUE_IDLE');
    }

    const created: SimulatorAssignment[] = [];
    for (const b of buckets.values()) {
      const mod = SIMULATOR_CATALOG[b.cat];
      const dedupeKey = `${b.vehicle.id}|${mod.code}`;
      if (openKeys.has(dedupeKey)) continue;

      const preFuel = Number(b.vehicle.fuelBaseline) > 2 ? Number(b.vehicle.fuelBaseline) : 13.5;
      const estimated90DaySavingsNgn = Math.round((preFuel * (mod.targetFuelSavePct / 100)) * 90 * 1320 * 0.35);

      created.push(
        this.simRepo.create({
          companyId,
          driverName: b.vehicle.assignedDriver || `Driver (${b.vehicle.plateNumber})`,
          vehicleId: b.vehicle.id,
          vehiclePlate: b.vehicle.plateNumber,
          moduleCode: mod.code,
          moduleTitle: mod.title,
          triggerReason: `${b.count} ${b.cat.replace(/_/g, ' ').toLowerCase()} telemetry alert(s) in last 30 days`,
          triggerAlertCount: b.count,
          status: 'ASSIGNED',
          preTrainingFuelL100km: preFuel,
          preTrainingIncidentsPer1000km: Number((b.count * 1.4).toFixed(1)),
          estimated90DaySavingsNgn,
          assignedAt: new Date(),
        }),
      );
      openKeys.add(dedupeKey);
    }

    if (created.length > 0) {
      await this.simRepo.save(created);
    }

    return {
      alertsScanned: incidents.length + alarms.length,
      newAssignmentsCreated: created.length,
      assignments: created,
    };
  }

  async completeSimulatorAssignment(companyId: string, id: string) {
    const assignment = await this.simRepo.findOne({ where: { id, companyId } });
    if (!assignment) throw new NotFoundException('Simulator assignment not found.');

    const mod = Object.values(SIMULATOR_CATALOG).find((m) => m.code === assignment.moduleCode);
    const preFuel = Number(assignment.preTrainingFuelL100km || 13.5);
    const preInc = Number(assignment.preTrainingIncidentsPer1000km || 4.5);

    assignment.status = 'COMPLETED';
    assignment.completedAt = new Date();
    assignment.postTrainingFuelL100km = Number((preFuel * (1 - (mod?.targetFuelSavePct || 9) / 100)).toFixed(2));
    assignment.postTrainingIncidentsPer1000km = Number((preInc * (1 - (mod?.targetIncidentDropPct || 45) / 100)).toFixed(2));
    return this.simRepo.save(assignment);
  }

  // ── 4. CARBON CREDIT MRV EXPORT (Tamper-Evident Scope 1 CO2 Audit) ─────────

  async getCarbonMrvReport(companyId: string, months = 6) {
    const windowMonths = Math.max(1, Math.min(12, Number(months) || 6));
    const since = new Date(Date.now() - windowMonths * 30 * 24 * 60 * 60 * 1000);
    const now = new Date();

    const [vehicles, chargingSessions, benchmarks] = await Promise.all([
      this.vehicleRepo.find({ where: { companyId } }),
      this.sessionRepo.find({ where: { companyId, status: 'COMPLETED', startedAt: MoreThanOrEqual(since) } }),
      this.benchmarkRepo.find(),
    ]);

    const vehicleIds = vehicles.map((v) => v.id);
    const [txs, trips] = vehicleIds.length
      ? await Promise.all([
          this.txRepo.find({
            where: { vehicleId: In(vehicleIds), type: TransactionType.CARD_SPEND, createdAt: MoreThanOrEqual(since) },
          }),
          this.tripRepo.find({ where: { vehicleId: In(vehicleIds), startTime: MoreThanOrEqual(since) } }),
        ])
      : [[], []];

    const pmsRate = Number(benchmarks.find((b) => b.state.toLowerCase() === 'national default' && b.fuelType === 'PMS')?.pricePerLitre) || 1320;
    const agoRate = Number(benchmarks.find((b) => b.state.toLowerCase() === 'national default' && b.fuelType === 'AGO')?.pricePerLitre) || 1820;

    let pmsLitres = 0;
    let agoLitres = 0;
    let cngScm = 0;
    let totalKmVerified = trips.reduce((s, t) => s + Math.max(0, Number(t.distance || 0)), 0);

    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
    for (const tx of txs) {
      const v = tx.vehicleId ? vehicleMap.get(tx.vehicleId) : null;
      const ft = String((v as any)?.fuelType || (v as any)?.energyType || 'PMS').toUpperCase();
      const amt = Math.abs(Number(tx.amount || 0));
      if (ft.includes('CNG')) cngScm += amt / 280;
      else if (ft.includes('DIESEL') || ft === 'AGO') agoLitres += amt / agoRate;
      else pmsLitres += amt / pmsRate;
    }

    const evKwh = chargingSessions.reduce((s, sess) => s + Number(sess.kwhDelivered || 0), 0);
    const evCo2AvoidedKg = chargingSessions.reduce((s, sess) => s + Number(sess.co2AvoidedKg || 0), 0);

    const pmsCo2Kg = pmsLitres * EMISSION_FACTORS.PMS_KG_PER_L;
    const agoCo2Kg = agoLitres * EMISSION_FACTORS.AGO_KG_PER_L;
    const cngCo2Kg = cngScm * EMISSION_FACTORS.CNG_KG_PER_SCM;
    const cngAvoidedKg = cngScm * (EMISSION_FACTORS.PMS_KG_PER_L - EMISSION_FACTORS.CNG_KG_PER_SCM);
    const evScope2Kg = evKwh * 0.18;

    const totalScope1Tonnes = Number(((pmsCo2Kg + agoCo2Kg + cngCo2Kg) / 1000).toFixed(3));
    const totalAvoidedTonnes = Number(((evCo2AvoidedKg + cngAvoidedKg) / 1000).toFixed(3));
    const estimatedCarbonValueUsd = Number((totalAvoidedTonnes * 18).toFixed(2));
    const estimatedCarbonValueNgn = Math.round(estimatedCarbonValueUsd * 1550);

    const canonicalPayload = {
      standard: 'ISO-14064-1 / IPCC-2006 Mobile Combustion MRV',
      companyId,
      periodStart: since.toISOString(),
      periodEnd: now.toISOString(),
      vehiclesCount: vehicles.length,
      totalKmVerified: Math.round(totalKmVerified),
      energyLedger: {
        pmsLitres: Number(pmsLitres.toFixed(1)),
        agoLitres: Number(agoLitres.toFixed(1)),
        cngScm: Number(cngScm.toFixed(1)),
        evKwh: Number(evKwh.toFixed(1)),
      },
      emissionsTonnesCo2e: {
        pms: Number((pmsCo2Kg / 1000).toFixed(3)),
        ago: Number((agoCo2Kg / 1000).toFixed(3)),
        cng: Number((cngCo2Kg / 1000).toFixed(3)),
        evScope2: Number((evScope2Kg / 1000).toFixed(3)),
        totalScope1: totalScope1Tonnes,
        totalAvoided: totalAvoidedTonnes,
      },
    };

    const verificationHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(canonicalPayload))
      .digest('hex');

    return {
      ...canonicalPayload,
      estimatedCarbonValueUsd,
      estimatedCarbonValueNgn,
      emissionFactors: EMISSION_FACTORS,
      verificationHash,
      certificateId: `ESN-MRV-${verificationHash.slice(0, 12).toUpperCase()}`,
    };
  }

  // ── 5. EDGE FIRMWARE & KALMAN TANK-SLOSH LAB ───────────────────────────────

  async getEdgeKalmanOverview(companyId: string, vehicleId?: string) {
    const vehicles = await this.vehicleRepo.find({ where: { companyId }, order: { plateNumber: 'ASC' } });
    const targetVehicle =
      (vehicleId ? vehicles.find((v) => v.id === vehicleId) : null) ||
      vehicles.find((v) => v.imei && v.imei.trim() !== '') ||
      vehicles[0] ||
      null;

    let rawSamples: RawFuelTelemetrySample[] = [];
    let sourceLabel = 'Live Vehicle Telemetry';

    if (targetVehicle) {
      const logs = await this.telemetryRepo.find({
        where: { vehicleId: targetVehicle.id },
        order: { timestamp: 'DESC' },
        take: 120,
      });

      rawSamples = logs
        .map((l) => {
          const fuel = l.fuelLevel != null ? Number(l.fuelLevel) : l.remainingFuelPercentage != null ? Number(l.remainingFuelPercentage) : NaN;
          return {
            timestamp: l.timestamp,
            rawFuelPct: fuel,
            speedKmh: l.speed != null ? Number(l.speed) : 0,
            voltageV: null,
          };
        })
        .filter((s) => Number.isFinite(s.rawFuelPct) && s.rawFuelPct > 0);
    }

    // If vehicle has no physical fuel-probe logs yet, run a realistic Nigerian highway slosh testbench trace
    if (rawSamples.length < 5) {
      sourceLabel = 'Nigerian Highway Slosh Testbench (No live probe readings yet)';
      const nowMs = Date.now();
      let baseFuel = 78.0;
      rawSamples = Array.from({ length: 36 }).map((_, idx) => {
        const ts = new Date(nowMs - (36 - idx) * 5 * 60 * 1000);
        baseFuel = Math.max(20, baseFuel - 0.35);
        // Inject realistic pothole/braking slosh spikes & an alternator voltage transient
        const slosh = idx === 7 ? -9.8 : idx === 15 ? 8.6 : idx === 24 ? -11.2 : (Math.sin(idx * 1.7) * 1.6);
        const voltage = idx === 19 ? 15.8 : idx === 28 ? 11.1 : 13.8;
        return {
          timestamp: ts,
          rawFuelPct: Number(Math.max(0, Math.min(100, baseFuel + slosh)).toFixed(2)),
          speedKmh: idx % 10 === 0 ? 0 : 48 + (idx % 18),
          voltageV: voltage,
          isBufferedOffline: idx === 12 || idx === 26,
        };
      });
    }

    const filtered = this.kalmanFilter.filterSeries(rawSamples);

    return {
      sourceLabel,
      selectedVehicle: targetVehicle
        ? { id: targetVehicle.id, plateNumber: targetVehicle.plateNumber, imei: targetVehicle.imei || null }
        : null,
      vehicles: vehicles.map((v) => ({ id: v.id, plateNumber: v.plateNumber, hasImei: Boolean(v.imei) })),
      ...filtered,
    };
  }

  filterEdgeBatch(samples: RawFuelTelemetrySample[]) {
    return this.kalmanFilter.filterSeries(samples || []);
  }

  // ── 6. CHEMISTRY / FUEL QUALITY & NIGERIA STATION PURITY INDEX ─────────────

  private scoreFuelQuality(dto: {
    fuelType: 'PMS' | 'AGO';
    dielectricConstant?: number | null;
    waterContentPpm?: number | null;
    densityKgM3?: number | null;
    impliedKmPerL?: number | null;
    baselineKmPerL?: number | null;
  }): { purityScore: number; grade: 'A+' | 'A' | 'B' | 'C'; adulterationRisk: 'LOW' | 'MODERATE' | 'HIGH' } {
    let score = 96;

    // 1. Water content penalty (spec: < 200 ppm)
    if (dto.waterContentPpm != null && Number.isFinite(Number(dto.waterContentPpm))) {
      const ppm = Number(dto.waterContentPpm);
      if (ppm > 500) score -= 32;
      else if (ppm > 200) score -= 16;
      else if (ppm > 100) score -= 5;
    }

    // 2. Dielectric constant check (clean PMS ~2.0–2.2, AGO ~2.1–2.4; water/alcohol shifts sharply upward)
    if (dto.dielectricConstant != null && Number.isFinite(Number(dto.dielectricConstant))) {
      const dc = Number(dto.dielectricConstant);
      const [minDc, maxDc] = dto.fuelType === 'AGO' ? [2.05, 2.45] : [1.95, 2.25];
      if (dc < minDc - 0.15 || dc > maxDc + 0.35) score -= 28;
      else if (dc < minDc || dc > maxDc) score -= 12;
    }

    // 3. Empirical km/L energy-density deviation vs baseline
    if (
      dto.impliedKmPerL != null &&
      dto.baselineKmPerL != null &&
      Number(dto.baselineKmPerL) > 0 &&
      Number(dto.impliedKmPerL) > 0
    ) {
      const ratio = Number(dto.impliedKmPerL) / Number(dto.baselineKmPerL);
      if (ratio < 0.78) score -= 24;
      else if (ratio < 0.9) score -= 10;
      else if (ratio >= 1.02) score += 2;
    }

    const purityScore = Math.max(25, Math.min(100, Math.round(score)));
    const grade: 'A+' | 'A' | 'B' | 'C' =
      purityScore >= 94 ? 'A+' : purityScore >= 85 ? 'A' : purityScore >= 72 ? 'B' : 'C';
    const adulterationRisk: 'LOW' | 'MODERATE' | 'HIGH' =
      purityScore >= 85 ? 'LOW' : purityScore >= 72 ? 'MODERATE' : 'HIGH';

    return { purityScore, grade, adulterationRisk };
  }

  async getFuelPurityIndex(companyId: string) {
    const [observations, stations] = await Promise.all([
      this.qualityRepo.find({ where: { companyId }, order: { observedAt: 'DESC' }, take: 100 }),
      this.stationRepo.find({ where: { stationType: 'FUEL' }, take: 25 }),
    ]);

    // Aggregate purity score by station name
    const stationMap = new Map<
      string,
      {
        stationName: string;
        brand: string;
        state: string;
        fuelType: string;
        samples: number;
        totalScore: number;
        maxWaterPpm: number | null;
        avgDielectric: number | null;
        lastObservedAt: Date;
      }
    >();

    for (const obs of observations) {
      const key = `${obs.stationName.toLowerCase()}|${obs.fuelType}`;
      const curr = stationMap.get(key) || {
        stationName: obs.stationName,
        brand: obs.brand || 'Independent',
        state: obs.state || 'Lagos',
        fuelType: obs.fuelType,
        samples: 0,
        totalScore: 0,
        maxWaterPpm: null,
        avgDielectric: null,
        lastObservedAt: obs.observedAt,
      };
      curr.samples++;
      curr.totalScore += Number(obs.purityScore || 90);
      if (obs.waterContentPpm != null) {
        curr.maxWaterPpm = Math.max(curr.maxWaterPpm ?? 0, Number(obs.waterContentPpm));
      }
      if (obs.dielectricConstant != null) {
        curr.avgDielectric = Number(obs.dielectricConstant);
      }
      stationMap.set(key, curr);
    }

    const index = Array.from(stationMap.values()).map((s) => {
      const avgScore = Math.round(s.totalScore / Math.max(1, s.samples));
      return {
        ...s,
        purityScore: avgScore,
        grade: avgScore >= 94 ? 'A+' : avgScore >= 85 ? 'A' : avgScore >= 72 ? 'B' : 'C',
        adulterationRisk: avgScore >= 85 ? 'LOW' : avgScore >= 72 ? 'MODERATE' : 'HIGH',
      };
    });

    // Include top corridor stations as baseline reference if user hasn't logged field samples yet
    const referenceDirectory = stations.slice(0, 10).map((st) => ({
      stationName: st.name,
      brand: st.brand || 'Verified Brand',
      state: st.state,
      fuelType: st.pmsPrice ? 'PMS' : 'AGO',
      samples: 0,
      purityScore: null as number | null,
      grade: 'UNSCORED',
      adulterationRisk: 'PENDING',
    }));

    return {
      summary: {
        totalSamplesLogged: observations.length,
        stationsRanked: index.length,
        highRiskStations: index.filter((i) => i.adulterationRisk === 'HIGH').length,
        avgPurityScore: index.length ? Math.round(index.reduce((a, b) => a + b.purityScore, 0) / index.length) : null,
      },
      index: index.sort((a, b) => b.purityScore - a.purityScore),
      recentObservations: observations.slice(0, 20),
      referenceDirectory,
    };
  }

  async recordFuelQualityObservation(
    companyId: string,
    dto: {
      stationName: string;
      brand?: string;
      state?: string;
      fuelType?: 'PMS' | 'AGO';
      vehiclePlate?: string;
      sensorType?: 'INLINE_DIELECTRIC' | 'OPTICAL_DENSITY' | 'EMPIRICAL_KML';
      dielectricConstant?: number;
      waterContentPpm?: number;
      densityKgM3?: number;
      impliedKmPerL?: number;
      baselineKmPerL?: number;
      notes?: string;
    },
  ) {
    if (!dto.stationName?.trim()) throw new BadRequestException('Station name is required.');
    const fuelType: 'PMS' | 'AGO' = dto.fuelType === 'AGO' ? 'AGO' : 'PMS';
    const scored = this.scoreFuelQuality({
      fuelType,
      dielectricConstant: dto.dielectricConstant,
      waterContentPpm: dto.waterContentPpm,
      densityKgM3: dto.densityKgM3,
      impliedKmPerL: dto.impliedKmPerL,
      baselineKmPerL: dto.baselineKmPerL,
    });

    const entity = this.qualityRepo.create({
      companyId,
      stationName: dto.stationName.trim(),
      brand: dto.brand?.trim() || null,
      state: dto.state?.trim() || 'Lagos',
      fuelType,
      vehiclePlate: dto.vehiclePlate?.trim() || null,
      sensorType: dto.sensorType || 'INLINE_DIELECTRIC',
      dielectricConstant: dto.dielectricConstant ?? null,
      waterContentPpm: dto.waterContentPpm ?? null,
      densityKgM3: dto.densityKgM3 ?? null,
      impliedKmPerL: dto.impliedKmPerL ?? null,
      baselineKmPerL: dto.baselineKmPerL ?? null,
      purityScore: scored.purityScore,
      grade: scored.grade,
      adulterationRisk: scored.adulterationRisk,
      notes: dto.notes?.trim() || null,
      observedAt: new Date(),
    });
    return this.qualityRepo.save(entity);
  }

  // ── 7. TROPICAL EV BATTERY STUDY (35–45°C LFP vs. NMC Arrhenius Model) ─────

  private projectTropicalSoH(params: {
    chemistry: 'LFP' | 'NMC';
    currentSoH: number;
    ambientTempC: number;
    chargeCRate: number;
    acLoadKw: number;
    vibrationG: number;
  }): { yr1: number; yr3: number; yr5: number; annualFadePct: number } {
    // Arrhenius thermal acceleration relative to 25°C reference (higher sensitivity for NMC than LFP)
    const tempDelta = Math.max(0, params.ambientTempC - 25);
    const baseAnnualFade = params.chemistry === 'LFP' ? 1.8 : 2.9;
    const thermalMultiplier = Math.exp((params.chemistry === 'LFP' ? 0.028 : 0.042) * tempDelta);
    const cRatePenalty = Math.max(0, params.chargeCRate - 0.5) * (params.chemistry === 'LFP' ? 0.6 : 1.3);
    const acAndRoadPenalty = params.acLoadKw * 0.12 + Math.max(0, params.vibrationG - 1.0) * 0.45;

    const annualFadePct = Number((baseAnnualFade * thermalMultiplier + cRatePenalty + acAndRoadPenalty).toFixed(2));
    const clamp = (v: number) => Number(Math.max(55, Math.min(100, v)).toFixed(1));

    return {
      annualFadePct,
      yr1: clamp(params.currentSoH - annualFadePct),
      yr3: clamp(params.currentSoH - annualFadePct * 2.85),
      yr5: clamp(params.currentSoH - annualFadePct * 4.6),
    };
  }

  async getTropicalEvBatteryStudy(companyId: string) {
    const samples = await this.batteryRepo.find({
      where: { companyId },
      order: { recordedAt: 'DESC' },
      take: 50,
    });

    // Generate empirical 35–45°C comparative reference curve (LFP vs NMC) for Nigerian duty cycles
    const thermalCurve = [25, 30, 35, 38, 40, 42, 45].map((tempC) => {
      const lfp = this.projectTropicalSoH({ chemistry: 'LFP', currentSoH: 100, ambientTempC: tempC, chargeCRate: 0.7, acLoadKw: 2.5, vibrationG: 1.2 });
      const nmc = this.projectTropicalSoH({ chemistry: 'NMC', currentSoH: 100, ambientTempC: tempC, chargeCRate: 0.7, acLoadKw: 2.5, vibrationG: 1.2 });
      return {
        ambientTempC: tempC,
        lfpAnnualFadePct: lfp.annualFadePct,
        nmcAnnualFadePct: nmc.annualFadePct,
        lfpSoH5Yr: lfp.yr5,
        nmcSoH5Yr: nmc.yr5,
      };
    });

    return {
      summary: {
        samplesRecorded: samples.length,
        avgPackTempC: samples.length ? Number((samples.reduce((s, x) => s + Number(x.packTempC), 0) / samples.length).toFixed(1)) : 41.2,
        avgSoHPct: samples.length ? Number((samples.reduce((s, x) => s + Number(x.sohPct), 0) / samples.length).toFixed(1)) : 96.4,
        recommendedChemistry: 'LFP (Lithium Iron Phosphate) — superior thermal stability at 38–45°C Nigerian ambient',
      },
      thermalCurve,
      samples,
    };
  }

  async recordEvBatterySample(
    companyId: string,
    dto: {
      vehiclePlate: string;
      chemistry?: 'LFP' | 'NMC';
      packCapacityKwh?: number;
      socPct?: number;
      sohPct?: number;
      ambientTempC?: number;
      packTempC?: number;
      chargeCRate?: number;
      cycleCount?: number;
      acLoadKw?: number;
      vibrationG?: number;
    },
  ) {
    if (!dto.vehiclePlate?.trim()) throw new BadRequestException('Vehicle plate is required.');
    const chemistry: 'LFP' | 'NMC' = dto.chemistry === 'NMC' ? 'NMC' : 'LFP';
    const sohPct = Number(dto.sohPct ?? 98);
    const ambientTempC = Number(dto.ambientTempC ?? 38);
    const chargeCRate = Number(dto.chargeCRate ?? 0.6);
    const acLoadKw = Number(dto.acLoadKw ?? 2.4);
    const vibrationG = Number(dto.vibrationG ?? 1.2);

    const proj = this.projectTropicalSoH({
      chemistry,
      currentSoH: sohPct,
      ambientTempC,
      chargeCRate,
      acLoadKw,
      vibrationG,
    });

    const entity = this.batteryRepo.create({
      companyId,
      vehiclePlate: dto.vehiclePlate.trim().toUpperCase(),
      chemistry,
      packCapacityKwh: Number(dto.packCapacityKwh ?? 60),
      socPct: Number(dto.socPct ?? 78),
      sohPct,
      ambientTempC,
      packTempC: Number(dto.packTempC ?? ambientTempC + 4),
      chargeCRate,
      cycleCount: Number(dto.cycleCount ?? 120),
      acLoadKw,
      vibrationG,
      projectedSoH1Yr: proj.yr1,
      projectedSoH3Yr: proj.yr3,
      projectedSoH5Yr: proj.yr5,
      recordedAt: new Date(),
    });
    return this.batteryRepo.save(entity);
  }

  // ── 8. ADMIN CROSS-FLEET ESN R&E LAB METHODS ───────────────────────────────

  async getAdminEdgeKalmanOverview(vehicleId?: string) {
    const vehicles = await this.vehicleRepo.find({ order: { plateNumber: 'ASC' }, take: 200 });
    const targetVehicle =
      (vehicleId ? vehicles.find((v) => v.id === vehicleId) : null) ||
      vehicles.find((v) => v.imei && v.imei.trim() !== '') ||
      vehicles[0] ||
      null;

    let rawSamples: RawFuelTelemetrySample[] = [];
    let sourceLabel = 'Live Cross-Fleet IoT Telemetry';

    if (targetVehicle) {
      const logs = await this.telemetryRepo.find({
        where: { vehicleId: targetVehicle.id },
        order: { timestamp: 'DESC' },
        take: 120,
      });
      rawSamples = logs
        .map((l) => {
          const fuel = l.fuelLevel != null ? Number(l.fuelLevel) : l.remainingFuelPercentage != null ? Number(l.remainingFuelPercentage) : NaN;
          return {
            timestamp: l.timestamp,
            rawFuelPct: fuel,
            speedKmh: l.speed != null ? Number(l.speed) : 0,
            voltageV: null,
          };
        })
        .filter((s) => Number.isFinite(s.rawFuelPct) && s.rawFuelPct > 0);
    }

    if (rawSamples.length < 5) {
      sourceLabel = 'Nigerian Highway Slosh Testbench (No live probe readings for selected vehicle)';
      const nowMs = Date.now();
      let baseFuel = 78.0;
      rawSamples = Array.from({ length: 36 }).map((_, idx) => {
        const ts = new Date(nowMs - (36 - idx) * 5 * 60 * 1000);
        baseFuel = Math.max(20, baseFuel - 0.35);
        const slosh = idx === 7 ? -9.8 : idx === 15 ? 8.6 : idx === 24 ? -11.2 : Math.sin(idx * 1.7) * 1.6;
        const voltage = idx === 19 ? 15.8 : idx === 28 ? 11.1 : 13.8;
        return {
          timestamp: ts,
          rawFuelPct: Number(Math.max(0, Math.min(100, baseFuel + slosh)).toFixed(2)),
          speedKmh: idx % 10 === 0 ? 0 : 48 + (idx % 18),
          voltageV: voltage,
          isBufferedOffline: idx === 12 || idx === 26,
        };
      });
    }

    const filtered = this.kalmanFilter.filterSeries(rawSamples);
    return {
      sourceLabel,
      selectedVehicle: targetVehicle
        ? { id: targetVehicle.id, plateNumber: targetVehicle.plateNumber, imei: targetVehicle.imei || null }
        : null,
      vehicles: vehicles.map((v) => ({ id: v.id, plateNumber: v.plateNumber, hasImei: Boolean(v.imei) })),
      ...filtered,
    };
  }

  async getAdminFuelPurityIndex() {
    const [observations, stations] = await Promise.all([
      this.qualityRepo.find({ order: { observedAt: 'DESC' }, take: 300 }),
      this.stationRepo.find({ where: { stationType: 'FUEL' }, take: 30 }),
    ]);

    const stationMap = new Map<
      string,
      {
        stationName: string;
        brand: string;
        state: string;
        fuelType: string;
        samples: number;
        totalScore: number;
        maxWaterPpm: number | null;
        avgDielectric: number | null;
        lastObservedAt: Date;
      }
    >();

    for (const obs of observations) {
      const key = `${obs.stationName.toLowerCase()}|${obs.fuelType}`;
      const curr = stationMap.get(key) || {
        stationName: obs.stationName,
        brand: obs.brand || 'Independent',
        state: obs.state || 'Lagos',
        fuelType: obs.fuelType,
        samples: 0,
        totalScore: 0,
        maxWaterPpm: null,
        avgDielectric: null,
        lastObservedAt: obs.observedAt,
      };
      curr.samples++;
      curr.totalScore += Number(obs.purityScore || 90);
      if (obs.waterContentPpm != null) curr.maxWaterPpm = Math.max(curr.maxWaterPpm ?? 0, Number(obs.waterContentPpm));
      if (obs.dielectricConstant != null) curr.avgDielectric = Number(obs.dielectricConstant);
      stationMap.set(key, curr);
    }

    const index = Array.from(stationMap.values()).map((s) => {
      const avgScore = Math.round(s.totalScore / Math.max(1, s.samples));
      return {
        ...s,
        purityScore: avgScore,
        grade: avgScore >= 94 ? 'A+' : avgScore >= 85 ? 'A' : avgScore >= 72 ? 'B' : 'C',
        adulterationRisk: avgScore >= 85 ? 'LOW' : avgScore >= 72 ? 'MODERATE' : 'HIGH',
      };
    });

    const referenceDirectory = stations.slice(0, 12).map((st) => ({
      stationName: st.name,
      brand: st.brand || 'Verified Brand',
      state: st.state,
      fuelType: st.pmsPrice ? 'PMS' : 'AGO',
      samples: 0,
      purityScore: null as number | null,
      grade: 'UNSCORED',
      adulterationRisk: 'PENDING',
    }));

    return {
      summary: {
        totalSamplesLogged: observations.length,
        stationsRanked: index.length,
        highRiskStations: index.filter((i) => i.adulterationRisk === 'HIGH').length,
        avgPurityScore: index.length ? Math.round(index.reduce((a, b) => a + b.purityScore, 0) / index.length) : null,
      },
      index: index.sort((a, b) => b.purityScore - a.purityScore),
      recentObservations: observations.slice(0, 25),
      referenceDirectory,
    };
  }

  async getAdminTropicalEvBatteryStudy() {
    const samples = await this.batteryRepo.find({ order: { recordedAt: 'DESC' }, take: 100 });
    const thermalCurve = [25, 30, 35, 38, 40, 42, 45].map((tempC) => {
      const lfp = this.projectTropicalSoH({ chemistry: 'LFP', currentSoH: 100, ambientTempC: tempC, chargeCRate: 0.7, acLoadKw: 2.5, vibrationG: 1.2 });
      const nmc = this.projectTropicalSoH({ chemistry: 'NMC', currentSoH: 100, ambientTempC: tempC, chargeCRate: 0.7, acLoadKw: 2.5, vibrationG: 1.2 });
      return {
        ambientTempC: tempC,
        lfpAnnualFadePct: lfp.annualFadePct,
        nmcAnnualFadePct: nmc.annualFadePct,
        lfpSoH5Yr: lfp.yr5,
        nmcSoH5Yr: nmc.yr5,
      };
    });

    return {
      summary: {
        samplesRecorded: samples.length,
        avgPackTempC: samples.length ? Number((samples.reduce((s, x) => s + Number(x.packTempC), 0) / samples.length).toFixed(1)) : 41.2,
        avgSoHPct: samples.length ? Number((samples.reduce((s, x) => s + Number(x.sohPct), 0) / samples.length).toFixed(1)) : 96.4,
        recommendedChemistry: 'LFP (Lithium Iron Phosphate) — superior thermal stability at 38–45°C Nigerian ambient',
      },
      thermalCurve,
      samples,
    };
  }

  async getAdminIndustryIntelligence() {
    const [companies, vehicles] = await Promise.all([
      this.companyRepo.find({ order: { createdAt: 'DESC' } }),
      this.vehicleRepo.find({ select: ['id', 'companyId', 'imei'] }),
    ]);

    const vehCountByCompany = new Map<string, { total: number; iot: number }>();
    for (const v of vehicles) {
      if (!v.companyId) continue;
      const curr = vehCountByCompany.get(v.companyId) || { total: 0, iot: 0 };
      curr.total++;
      if (v.imei && v.imei.trim() !== '') curr.iot++;
      vehCountByCompany.set(v.companyId, curr);
    }

    const industryMap = new Map<
      string,
      {
        industry: string;
        totalClients: number;
        cardsOnly: number;
        cardsAndIot: number;
        iotOnly: number;
        totalVehicles: number;
        iotVehicles: number;
      }
    >();

    for (const c of companies) {
      const industry = (c.industry || (c.preferences as any)?.onboardingPack?.industry || 'Unspecified').trim();
      const rawTier =
        c.serviceTier ||
        (c.preferences as any)?.onboardingPack?.serviceTier ||
        ((c.preferences as any)?.productTier === 'FLEETOS_LITE' ? 'IOT_ONLY' : 'CARDS_AND_IOT');
      const vStats = vehCountByCompany.get(c.id) || { total: 0, iot: 0 };

      const bucket = industryMap.get(industry) || {
        industry,
        totalClients: 0,
        cardsOnly: 0,
        cardsAndIot: 0,
        iotOnly: 0,
        totalVehicles: 0,
        iotVehicles: 0,
      };
      bucket.totalClients++;
      if (rawTier === 'CARDS_ONLY') bucket.cardsOnly++;
      else if (rawTier === 'IOT_ONLY') bucket.iotOnly++;
      else bucket.cardsAndIot++;
      bucket.totalVehicles += vStats.total;
      bucket.iotVehicles += vStats.iot;
      industryMap.set(industry, bucket);
    }

    const rows = Array.from(industryMap.values()).sort((a, b) => b.totalClients - a.totalClients);
    return {
      summary: {
        totalClients: companies.length,
        industriesTracked: rows.filter((r) => r.industry !== 'Unspecified').length,
        cardsOnlyClients: rows.reduce((s, r) => s + r.cardsOnly, 0),
        cardsAndIotClients: rows.reduce((s, r) => s + r.cardsAndIot, 0),
        iotOnlyClients: rows.reduce((s, r) => s + r.iotOnly, 0),
      },
      industries: rows,
    };
  }

  async runAdminAutomatedExperiments(variancePct = 15, fuelPriceShiftPct = 0) {
    const safeVariance = Math.min(50, Math.max(5, Number(variancePct) || 15));
    const safePriceShift = Math.min(50, Math.max(-30, Number(fuelPriceShiftPct) || 0));
    const now = Date.now();
    const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const ninetyDaysAgo = new Date(now - 90 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

    const [vehicles, recentLogs, recentTx, benchmarks] = await Promise.all([
      this.vehicleRepo.find(),
      this.telemetryRepo.find({
        where: { timestamp: MoreThanOrEqual(sevenDaysAgo) },
        order: { timestamp: 'DESC' },
        take: 1500,
      }).catch(() => []),
      this.txRepo.find({
        where: { createdAt: MoreThanOrEqual(ninetyDaysAgo) },
        order: { createdAt: 'DESC' },
        take: 1000,
      }).catch(() => []),
      this.benchmarkRepo.find().catch(() => []),
    ]);

    // 1. Silent Telemetry & Model-Drift Audit
    const latestLogByVeh = new Map<string, TelemetryLog>();
    let speedSpikeCount = 0;
    let voltageAnomalyCount = 0;
    let stationaryDriftCount = 0;
    const vehById = new Map(vehicles.map((v) => [v.id, v]));
    const driftFindings: Array<{ plate: string; issue: string; detail: string; severity: 'HIGH' | 'MEDIUM' | 'LOW' }> = [];
    const seenIssueKeys = new Set<string>();

    const isStationary = (v?: Vehicle) => {
      if (!v) return false;
      const text = `${v.plateNumber || ''} ${v.make || ''} ${v.model || ''} ${(v as any).vehicleType || ''}`.toUpperCase();
      return /GENERATOR|GENSET|MIKANO|PERKINS|CUMMINS|MARAPCO|STATIONARY/.test(text);
    };

    for (const log of recentLogs) {
      if (!latestLogByVeh.has(log.vehicleId)) {
        latestLogByVeh.set(log.vehicleId, log);
      }
      const v = vehById.get(log.vehicleId);
      const plate = v?.plateNumber || log.vehicleId.slice(0, 8);
      const speed = Number((log as any).speed || 0);
      const volt = Number((log as any).batteryVoltage || (log as any).externalVoltage || 0);

      if (speed > 180) {
        speedSpikeCount++;
        const k = `SPD|${plate}`;
        if (!seenIssueKeys.has(k) && driftFindings.length < 20) {
          seenIssueKeys.add(k);
          driftFindings.push({
            plate,
            issue: 'GPS Speed Spike',
            detail: `Reported ${speed.toFixed(0)} km/h (above 180 km/h physical ceiling)`,
            severity: 'HIGH',
          });
        }
      }
      if (isStationary(v) && speed > 5) {
        stationaryDriftCount++;
        const k = `STAT|${plate}`;
        if (!seenIssueKeys.has(k) && driftFindings.length < 20) {
          seenIssueKeys.add(k);
          driftFindings.push({
            plate,
            issue: 'Stationary Asset GPS Drift',
            detail: `Generator/stationary asset logged ${speed.toFixed(1)} km/h`,
            severity: 'MEDIUM',
          });
        }
      }
      if (volt > 0 && (volt < 11.4 || volt > 15.2)) {
        voltageAnomalyCount++;
        const k = `VOLT|${plate}`;
        if (!seenIssueKeys.has(k) && driftFindings.length < 20) {
          seenIssueKeys.add(k);
          driftFindings.push({
            plate,
            issue: 'Voltage Surge / Brownout',
            detail: `Bus voltage ${volt.toFixed(2)}V outside 11.4–15.2V nominal band`,
            severity: 'MEDIUM',
          });
        }
      }
    }

    const iotVehicles = vehicles.filter((v) => v.imei && v.imei.trim() !== '');
    let staleTrackerCount = 0;
    for (const v of iotVehicles) {
      const last = latestLogByVeh.get(v.id);
      const lastTs = last?.timestamp ? new Date(last.timestamp).getTime() : 0;
      if (!lastTs || now - lastTs > 72 * 60 * 60 * 1000) {
        staleTrackerCount++;
        if (driftFindings.length < 20) {
          driftFindings.push({
            plate: v.plateNumber,
            issue: 'Silent / Stale Tracker (>72h)',
            detail: lastTs ? `Last ping ${Math.round((now - lastTs) / 3600000)}h ago` : 'No telemetry packet in last 7 days',
            severity: 'LOW',
          });
        }
      }
    }

    const totalChecks = Math.max(1, iotVehicles.length + recentLogs.length);
    const totalAnomalies = speedSpikeCount + voltageAnomalyCount + stationaryDriftCount + staleTrackerCount;
    const integrityScorePct = Number(Math.max(40, 100 - (totalAnomalies / totalChecks) * 100).toFixed(1));

    // 2. Fraud Threshold Shadow Backtester (90-day debit replay)
    const pmsPrices = benchmarks.filter((b) => String(b.fuelType).toUpperCase() === 'PMS').map((b) => Number(b.pricePerLitre)).filter((n) => n > 200);
    const avgPmsPrice = pmsPrices.length ? pmsPrices.reduce((a, b) => a + b, 0) / pmsPrices.length : 1050;
    const fuelDebits = recentTx.filter((t) => {
      const amt = Math.abs(Number(t.amount || 0));
      const type = String((t as any).type || '').toUpperCase();
      return amt >= 2000 && (type.includes('DEBIT') || type.includes('PURCHASE') || type.includes('FUEL'));
    });

    const amounts = fuelDebits.map((t) => Math.abs(Number(t.amount || 0)));
    const avgTicket = amounts.length ? amounts.reduce((a, b) => a + b, 0) / amounts.length : 45000;
    const thresholds = [10, 15, 20, 25, 30];
    const sweepResults = thresholds.map((pct) => {
      const ceiling = avgTicket * (1 + pct / 100);
      const flagged = amounts.filter((a) => a > ceiling);
      const exposureNgn = Math.round(flagged.reduce((s, a) => s + (a - avgTicket), 0));
      return {
        varianceThresholdPct: pct,
        flaggedCount: flagged.length,
        flagRatePct: amounts.length ? Number(((flagged.length / amounts.length) * 100).toFixed(1)) : 0,
        estimatedExposureNgn: exposureNgn,
        isSelected: pct === safeVariance,
      };
    });

    const activeCeiling = avgTicket * (1 + safeVariance / 100);
    const activeFlagged = amounts.filter((a) => a > activeCeiling);

    // 3. EV / CNG / Solar-BESS Macro Price-Sensitivity Simulator
    const thirtyDaySpend = fuelDebits
      .filter((t) => new Date(t.createdAt).getTime() >= thirtyDaysAgo.getTime())
      .reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0);
    const baseMonthlySpend = thirtyDaySpend > 0 ? thirtyDaySpend : Math.max(1, vehicles.length) * 185000;
    const scenarios = [
      { label: 'Current Baseline (0%)', fuelShiftPct: 0, gridShiftPct: 0 },
      { label: 'PMS/AGO +15% Inflation', fuelShiftPct: 15, gridShiftPct: 5 },
      { label: 'PMS/AGO +30% Shock', fuelShiftPct: 30, gridShiftPct: 10 },
      { label: 'Grid Band A +20% Hike', fuelShiftPct: 5, gridShiftPct: 20 },
      { label: `Custom Scenario (${safePriceShift >= 0 ? '+' : ''}${safePriceShift}%)`, fuelShiftPct: safePriceShift, gridShiftPct: 0 },
    ].map((sc) => {
      const adjMonthlyFuel = baseMonthlySpend * (1 + sc.fuelShiftPct / 100);
      const evMonthlyCost = adjMonthlyFuel * 0.34 * (1 + sc.gridShiftPct / 100);
      const cngMonthlyCost = adjMonthlyFuel * 0.48;
      const evMonthlySavings = Math.max(1, adjMonthlyFuel - evMonthlyCost);
      const cngMonthlySavings = Math.max(1, adjMonthlyFuel - cngMonthlyCost);
      const fleetSize = Math.max(1, vehicles.length);
      const evCapex = fleetSize * 12500000;
      const cngCapex = fleetSize * 1650000;
      return {
        scenario: sc.label,
        projectedMonthlyFuelNgn: Math.round(adjMonthlyFuel),
        evAnnualSavingsNgn: Math.round(evMonthlySavings * 12),
        evPaybackMonths: Number((evCapex / evMonthlySavings).toFixed(1)),
        cngAnnualSavingsNgn: Math.round(cngMonthlySavings * 12),
        cngPaybackMonths: Number((cngCapex / cngMonthlySavings).toFixed(1)),
      };
    });

    return {
      ranAt: new Date().toISOString(),
      telemetryAudit: {
        iotVehiclesScanned: iotVehicles.length,
        telemetryPacketsScanned: recentLogs.length,
        integrityScorePct,
        staleTrackerCount,
        speedSpikeCount,
        voltageAnomalyCount,
        stationaryDriftCount,
        findings: driftFindings,
      },
      fraudBacktest: {
        transactionsReplayed: amounts.length,
        avgBenchmarkPmsNgn: Math.round(avgPmsPrice),
        avgFuelTicketNgn: Math.round(avgTicket),
        selectedVariancePct: safeVariance,
        selectedFlaggedCount: activeFlagged.length,
        selectedFlagRatePct: amounts.length ? Number(((activeFlagged.length / amounts.length) * 100).toFixed(1)) : 0,
        sweepResults,
      },
      macroSensitivity: {
        fleetSize: vehicles.length,
        baseMonthlySpendNgn: Math.round(baseMonthlySpend),
        selectedPriceShiftPct: safePriceShift,
        scenarios,
      },
    };
  }

  // ── 9. CORRIDOR CONGESTION HEATMAPS & NIGHT-SHIFT FATIGUE ZONES (NIGERIA MAP) ──

  async getCorridorFatigueMap(companyId: string, days = 30) {
    const windowDays = Math.max(7, Math.min(90, Number(days) || 30));

    const vehicles = await this.vehicleRepo.find({
      where: { companyId },
      select: ['id', 'plateNumber', 'make', 'model'],
    });
    const vehicleIds = vehicles.map((v) => v.id);

    // Known major Nigerian commercial freight corridors & fatigue zones (national context layer)
    const NATIONAL_CORRIDORS: Array<{
      id: string;
      name: string;
      state: string;
      lat: number;
      lng: number;
      type: 'CONGESTION' | 'FATIGUE' | 'BOTH';
      avgSpeedKmh: number;
      peakHourWat: string;
      riskLevel: 'HIGH' | 'MODERATE';
      note: string;
    }> = [
      { id: 'ng-apapa', name: 'Apapa – Oshodi – Mile 2 Port Corridor', state: 'Lagos', lat: 6.4589, lng: 3.3344, type: 'CONGESTION', avgSpeedKmh: 9.4, peakHourWat: '08:00–11:00', riskLevel: 'HIGH', note: 'Heavy container-truck crawl & port bottleneck' },
      { id: 'ng-lag-ibd', name: 'Lagos – Ibadan Expressway (Berger – Mowe – Shagamu)', state: 'Lagos / Ogun', lat: 6.7215, lng: 3.4310, type: 'BOTH', avgSpeedKmh: 16.2, peakHourWat: '23:00–03:00', riskLevel: 'HIGH', note: 'Peak inter-state freight congestion & late-night haulage fatigue zone' },
      { id: 'ng-lekki', name: 'Lekki – Epe Commercial Corridor', state: 'Lagos', lat: 6.4698, lng: 3.5852, type: 'CONGESTION', avgSpeedKmh: 13.8, peakHourWat: '17:00–20:00', riskLevel: 'HIGH', note: 'Evening refinery/construction heavy-duty bottleneck' },
      { id: 'ng-ikorodu', name: 'Ikorodu Road – Ojota – Ketu', state: 'Lagos', lat: 6.5914, lng: 3.3818, type: 'CONGESTION', avgSpeedKmh: 11.5, peakHourWat: '07:00–10:00', riskLevel: 'HIGH', note: 'Urban stop-start idling & commercial delivery crawl' },
      { id: 'ng-ore-benin', name: 'Shagamu – Ore – Benin Highway', state: 'Ogun / Ondo / Edo', lat: 6.7470, lng: 4.8761, type: 'FATIGUE', avgSpeedKmh: 48.5, peakHourWat: '01:00–04:00', riskLevel: 'HIGH', note: 'Long-haul East–West night-shift driver fatigue corridor' },
      { id: 'ng-ph-aba', name: 'Port Harcourt – Eleme – Aba Expressway', state: 'Rivers / Abia', lat: 4.8396, lng: 7.1290, type: 'BOTH', avgSpeedKmh: 14.2, peakHourWat: '16:00–20:00', riskLevel: 'HIGH', note: 'Oil & gas haulage congestion & evening-to-night fatigue stretch' },
      { id: 'ng-ph-woji', name: 'Port Harcourt – Trans-Amadi – Woji Industrial Zone', state: 'Rivers', lat: 4.8156, lng: 7.0498, type: 'CONGESTION', avgSpeedKmh: 14.9, peakHourWat: '08:00–11:00', riskLevel: 'MODERATE', note: 'Industrial depot & oil-service fleet traffic' },
      { id: 'ng-abj-kad', name: 'Abuja – Kaduna – Zaria Freight Highway', state: 'FCT / Kaduna', lat: 9.8965, lng: 7.4388, type: 'FATIGUE', avgSpeedKmh: 56.0, peakHourWat: '22:00–03:00', riskLevel: 'HIGH', note: 'High-speed Northern trunk route with night fatigue exposure' },
      { id: 'ng-abj-nyanya', name: 'Abuja – Nyanya – Keffi Corridor', state: 'FCT / Nasarawa', lat: 9.0172, lng: 7.5712, type: 'CONGESTION', avgSpeedKmh: 12.1, peakHourWat: '07:00–09:00', riskLevel: 'HIGH', note: 'Morning commuter & supply-van gridlock' },
      { id: 'ng-onitsha', name: 'Onitsha – Asaba – Second Niger Bridge Approach', state: 'Anambra / Delta', lat: 6.1498, lng: 6.7857, type: 'BOTH', avgSpeedKmh: 13.4, peakHourWat: '15:00–22:00', riskLevel: 'HIGH', note: 'Major South-East commercial market bottleneck & night transit' },
      { id: 'ng-kano-kad', name: 'Kano – Zaria Industrial Haulage Corridor', state: 'Kano / Kaduna', lat: 11.7471, lng: 8.3167, type: 'FATIGUE', avgSpeedKmh: 52.0, peakHourWat: '00:00–04:00', riskLevel: 'MODERATE', note: 'Overnight agricultural & FMCG long-haul corridor' },
      { id: 'ng-lokoja', name: 'Lokoja – Okene – Abuja North–South Trunk', state: 'Kogi', lat: 7.8023, lng: 6.7333, type: 'FATIGUE', avgSpeedKmh: 44.2, peakHourWat: '01:00–04:30', riskLevel: 'HIGH', note: 'Mid-point North–South haulage fatigue & braking zone' },
    ];

    const nearestCorridorName = (lat: number, lng: number): { name: string; state: string } => {
      let best = { name: `Corridor (${lat.toFixed(2)}, ${lng.toFixed(2)})`, state: 'Nigeria' };
      let bestDist = Infinity;
      for (const c of NATIONAL_CORRIDORS) {
        const d = Math.hypot(lat - c.lat, lng - c.lng);
        if (d < bestDist && d < 0.85) {
          bestDist = d;
          best = { name: c.name, state: c.state };
        }
      }
      return best;
    };

    let fleetCongestionRows: any[] = [];
    let fleetFatigueRows: any[] = [];
    let speedSummary: any = { total_pings: 0, heavy_crawl: 0, urban_slow: 0, highway: 0, night_pings: 0 };

    if (vehicleIds.length > 0) {
      try {
        const [sumRows, congRows, fatRows] = await Promise.all([
          this.dataSource.query(
            `SELECT
               COUNT(*)::int AS total_pings,
               COUNT(*) FILTER (WHERE speed::float > 0 AND speed::float < 18)::int AS heavy_crawl,
               COUNT(*) FILTER (WHERE speed::float >= 18 AND speed::float < 50)::int AS urban_slow,
               COUNT(*) FILTER (WHERE speed::float >= 50)::int AS highway,
               COUNT(*) FILTER (
                 WHERE speed::float > 2
                   AND (EXTRACT(HOUR FROM ("timestamp" AT TIME ZONE 'Africa/Lagos')) >= 22
                     OR EXTRACT(HOUR FROM ("timestamp" AT TIME ZONE 'Africa/Lagos')) < 5)
               )::int AS night_pings
             FROM telemetry_logs
             WHERE "vehicleId" = ANY($1)
               AND "timestamp" >= NOW() - ($2 || ' days')::interval
               AND latitude::float BETWEEN 4.0 AND 14.2
               AND longitude::float BETWEEN 2.5 AND 15.0`,
            [vehicleIds, String(windowDays)],
          ),
          this.dataSource.query(
            `SELECT
               ROUND(latitude::numeric, 2)::float AS lat,
               ROUND(longitude::numeric, 2)::float AS lng,
               COUNT(*)::int AS ping_count,
               ROUND(AVG(speed::float)::numeric, 1)::float AS avg_speed,
               MODE() WITHIN GROUP (ORDER BY EXTRACT(HOUR FROM ("timestamp" AT TIME ZONE 'Africa/Lagos'))::int) AS peak_hour_wat
             FROM telemetry_logs
             WHERE "vehicleId" = ANY($1)
               AND "timestamp" >= NOW() - ($2 || ' days')::interval
               AND speed::float > 0.5 AND speed::float < 18
               AND latitude::float BETWEEN 4.0 AND 14.2
               AND longitude::float BETWEEN 2.5 AND 15.0
             GROUP BY ROUND(latitude::numeric, 2), ROUND(longitude::numeric, 2)
             ORDER BY ping_count DESC
             LIMIT 120`,
            [vehicleIds, String(windowDays)],
          ),
          this.dataSource.query(
            `SELECT
               ROUND(latitude::numeric, 2)::float AS lat,
               ROUND(longitude::numeric, 2)::float AS lng,
               COUNT(*)::int AS event_count,
               ROUND(AVG(speed::float)::numeric, 1)::float AS avg_speed,
               MODE() WITHIN GROUP (ORDER BY EXTRACT(HOUR FROM ("timestamp" AT TIME ZONE 'Africa/Lagos'))::int) AS peak_hour_wat
             FROM telemetry_logs
             WHERE "vehicleId" = ANY($1)
               AND "timestamp" >= NOW() - ($2 || ' days')::interval
               AND speed::float > 2
               AND (EXTRACT(HOUR FROM ("timestamp" AT TIME ZONE 'Africa/Lagos')) >= 22
                 OR EXTRACT(HOUR FROM ("timestamp" AT TIME ZONE 'Africa/Lagos')) < 5)
               AND latitude::float BETWEEN 4.0 AND 14.2
               AND longitude::float BETWEEN 2.5 AND 15.0
             GROUP BY ROUND(latitude::numeric, 2), ROUND(longitude::numeric, 2)
             ORDER BY event_count DESC
             LIMIT 120`,
            [vehicleIds, String(windowDays)],
          ),
        ]);
        if (sumRows?.[0]) speedSummary = sumRows[0];
        fleetCongestionRows = congRows || [];
        fleetFatigueRows = fatRows || [];
      } catch (err: any) {
        this.logger.warn(`Corridor/Fatigue telemetry query skipped: ${err?.message}`);
      }
    }

    const fmtHour = (h: any) => {
      const n = Number(h);
      if (!Number.isFinite(n)) return '08:00 WAT';
      const pad = (x: number) => String((x + 24) % 24).padStart(2, '0');
      return `${pad(n)}:00–${pad(n + 1)}:00 WAT`;
    };

    const congestionPoints = [
      ...fleetCongestionRows.map((r, i) => {
        const match = nearestCorridorName(Number(r.lat), Number(r.lng));
        return {
          id: `fleet-cong-${i}`,
          lat: Number(r.lat),
          lng: Number(r.lng),
          weight: Math.min(1, 0.35 + Number(r.ping_count || 1) / 30),
          pingCount: Number(r.ping_count || 0),
          avgSpeedKmh: Number(r.avg_speed || 0),
          peakHourWat: fmtHour(r.peak_hour_wat),
          corridor: match.name,
          state: match.state,
          source: 'YOUR_FLEET' as const,
          riskLevel: Number(r.avg_speed || 0) < 12 ? ('HIGH' as const) : ('MODERATE' as const),
        };
      }),
      ...NATIONAL_CORRIDORS.filter((c) => c.type === 'CONGESTION' || c.type === 'BOTH').map((c) => ({
        id: `nat-cong-${c.id}`,
        lat: c.lat,
        lng: c.lng,
        weight: c.riskLevel === 'HIGH' ? 0.78 : 0.52,
        pingCount: 0,
        avgSpeedKmh: c.avgSpeedKmh,
        peakHourWat: `${c.peakHourWat} WAT`,
        corridor: c.name,
        state: c.state,
        source: 'NATIONAL_BENCHMARK' as const,
        riskLevel: c.riskLevel,
        note: c.note,
      })),
    ];

    const fatiguePoints = [
      ...fleetFatigueRows.map((r, i) => {
        const match = nearestCorridorName(Number(r.lat), Number(r.lng));
        return {
          id: `fleet-fat-${i}`,
          lat: Number(r.lat),
          lng: Number(r.lng),
          weight: Math.min(1, 0.4 + Number(r.event_count || 1) / 20),
          eventCount: Number(r.event_count || 0),
          avgSpeedKmh: Number(r.avg_speed || 0),
          peakHourWat: fmtHour(r.peak_hour_wat),
          corridor: match.name,
          state: match.state,
          source: 'YOUR_FLEET' as const,
          riskLevel: Number(r.event_count || 0) >= 8 ? ('HIGH' as const) : ('MODERATE' as const),
        };
      }),
      ...NATIONAL_CORRIDORS.filter((c) => c.type === 'FATIGUE' || c.type === 'BOTH').map((c) => ({
        id: `nat-fat-${c.id}`,
        lat: c.lat,
        lng: c.lng,
        weight: c.riskLevel === 'HIGH' ? 0.82 : 0.55,
        eventCount: 0,
        avgSpeedKmh: c.avgSpeedKmh,
        peakHourWat: `${c.peakHourWat} WAT`,
        corridor: c.name,
        state: c.state,
        source: 'NATIONAL_BENCHMARK' as const,
        riskLevel: c.riskLevel,
        note: c.note,
      })),
    ];

    const totalPings = Number(speedSummary.total_pings || 0);
    const heavyCrawl = Number(speedSummary.heavy_crawl || 0);
    const nightPings = Number(speedSummary.night_pings || 0);
    const heavyCrawlSharePct = totalPings > 0 ? Number(((heavyCrawl / totalPings) * 100).toFixed(1)) : 0;

    // Combined ranked hotspots for interactive table
    const hotspots = [
      ...fleetCongestionRows.slice(0, 6).map((r, i) => {
        const match = nearestCorridorName(Number(r.lat), Number(r.lng));
        return {
          id: `hs-fc-${i}`,
          type: 'CONGESTION' as const,
          corridor: match.name,
          state: match.state,
          lat: Number(r.lat),
          lng: Number(r.lng),
          avgSpeedKmh: Number(r.avg_speed || 0),
          eventCount: Number(r.ping_count || 0),
          peakHourWat: fmtHour(r.peak_hour_wat),
          source: 'YOUR_FLEET' as const,
          riskLevel: Number(r.avg_speed || 0) < 12 ? ('HIGH' as const) : ('MODERATE' as const),
        };
      }),
      ...fleetFatigueRows.slice(0, 6).map((r, i) => {
        const match = nearestCorridorName(Number(r.lat), Number(r.lng));
        return {
          id: `hs-ff-${i}`,
          type: 'FATIGUE' as const,
          corridor: match.name,
          state: match.state,
          lat: Number(r.lat),
          lng: Number(r.lng),
          avgSpeedKmh: Number(r.avg_speed || 0),
          eventCount: Number(r.event_count || 0),
          peakHourWat: fmtHour(r.peak_hour_wat),
          source: 'YOUR_FLEET' as const,
          riskLevel: Number(r.event_count || 0) >= 8 ? ('HIGH' as const) : ('MODERATE' as const),
        };
      }),
      ...NATIONAL_CORRIDORS.map((c) => ({
        id: `hs-nat-${c.id}`,
        type: c.type,
        corridor: c.name,
        state: c.state,
        lat: c.lat,
        lng: c.lng,
        avgSpeedKmh: c.avgSpeedKmh,
        eventCount: 0,
        peakHourWat: `${c.peakHourWat} WAT`,
        source: 'NATIONAL_BENCHMARK' as const,
        riskLevel: c.riskLevel,
      })),
    ].slice(0, 18);

    return {
      generatedAt: new Date().toISOString(),
      windowDays,
      summary: {
        vehiclesMonitored: vehicles.length,
        totalTelemetryPings: totalPings,
        heavyCrawlSharePct,
        fleetCongestionZones: fleetCongestionRows.length,
        fleetNightFatigueEvents: nightPings,
        fleetFatigueZones: fleetFatigueRows.length,
        nationalCorridorsMapped: NATIONAL_CORRIDORS.length,
        topCongestedCorridor: hotspots.find((h) => h.type === 'CONGESTION' || h.type === 'BOTH')?.corridor || 'Lagos – Ibadan Expressway',
        topFatigueZone: hotspots.find((h) => h.type === 'FATIGUE' || h.type === 'BOTH')?.corridor || 'Shagamu – Ore – Benin Highway',
      },
      congestionPoints,
      fatiguePoints,
      hotspots,
    };
  }
}
