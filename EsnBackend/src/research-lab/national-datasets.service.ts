import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class NationalDatasetsService {
  private readonly logger = new Logger(NationalDatasetsService.name);

  constructor(private readonly dataSource: DataSource) {}

  private async safeQuery<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    try {
      return await this.dataSource.query(sql, params);
    } catch (err: any) {
      this.logger.warn(`NationalDatasets query skipped: ${err?.message}`);
      return [];
    }
  }

  async getAllSixDatasets() {
    const [
      energyPricingAndFlow,
      stationPerformanceAndIntegrity,
      vehicleDutyCycleTelemetry,
      driverBehaviorAndSafety,
      maintenanceAndFailureCurves,
      corporateFinancialAndCredit,
      evCngMicrogridEconomics,
      fraudLeakageSecurity,
      carbonEmissionsEsg,
      corridorCongestionVelocity,
      generatorStationaryPower,
      industryAdoptionIndex,
    ] = await Promise.all([
      this.buildDataset1EnergyPricingAndFlow(),
      this.buildDataset2StationPerformance(),
      this.buildDataset3VehicleDutyCycle(),
      this.buildDataset4DriverBehavior(),
      this.buildDataset5MaintenanceCurves(),
      this.buildDataset6CorporateFinancial(),
      this.buildDataset7EvCngMicrogrid(),
      this.buildDataset8FraudSecurity(),
      this.buildDataset9CarbonEsg(),
      this.buildDataset10CorridorCongestion(),
      this.buildDataset11GeneratorPower(),
      this.buildDataset12IndustryAdoption(),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      sourceScope: 'FleetOS + FleetOS Lite (Auto-Populated Gold Data Warehouse)',
      publicationTitle: 'Nigeria Commercial Fleet Energy Index — 12 National Datasets',
      datasetCount: 12,
      datasets: {
        energyPricingAndFlow,
        stationPerformanceAndIntegrity,
        vehicleDutyCycleTelemetry,
        driverBehaviorAndSafety,
        maintenanceAndFailureCurves,
        corporateFinancialAndCredit,
        evCngMicrogridEconomics,
        fraudLeakageSecurity,
        carbonEmissionsEsg,
        corridorCongestionVelocity,
        generatorStationaryPower,
        industryAdoptionIndex,
      },
    };
  }

  // 1. Real-Time Energy Pricing & Flow Data
  private async buildDataset1EnergyPricingAndFlow() {
    const statePrices = await this.safeQuery(`
      SELECT
        state,
        MAX(CASE WHEN "fuelType" = 'PMS' THEN "pricePerLitre"::float END) AS pms_ngn,
        MAX(CASE WHEN "fuelType" = 'AGO' THEN "pricePerLitre"::float END) AS ago_ngn,
        MAX(CASE WHEN "fuelType" = 'DPK' THEN "pricePerLitre"::float END) AS dpk_ngn,
        MAX("updatedAt") AS last_updated
      FROM regional_fuel_prices
      GROUP BY state
      ORDER BY state ASC
    `);

    const demandMix = await this.safeQuery(`
      SELECT
        COALESCE(UPPER(TRIM("fuelType"::text)), 'PMS') AS fuel_type,
        COUNT(*)::int AS vehicle_count
      FROM vehicles
      GROUP BY COALESCE(UPPER(TRIM("fuelType"::text)), 'PMS')
      ORDER BY vehicle_count DESC
    `);

    const flowTotals = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS tx_count,
        COALESCE(SUM(ABS(amount::float)), 0)::float AS total_spend_ngn
      FROM transactions
      WHERE UPPER(COALESCE(type::text, '')) LIKE '%DEBIT%'
         OR UPPER(COALESCE(type::text, '')) LIKE '%PURCHASE%'
         OR UPPER(COALESCE(type::text, '')) LIKE '%FUEL%'
    `);

    const evFlow = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS sessions,
        COALESCE(SUM("energyKwh"::float), 0)::float AS total_kwh,
        COALESCE(SUM("totalCostNgn"::float), 0)::float AS total_ev_ngn
      FROM depot_charging_sessions
    `);

    const pmsValues = statePrices.map((r: any) => Number(r.pms_ngn)).filter((n) => n > 0);
    const agoValues = statePrices.map((r: any) => Number(r.ago_ngn)).filter((n) => n > 0);
    const avgPms = pmsValues.length ? Math.round(pmsValues.reduce((a, b) => a + b, 0) / pmsValues.length) : 0;
    const avgAgo = agoValues.length ? Math.round(agoValues.reduce((a, b) => a + b, 0) / agoValues.length) : 0;

    return {
      id: 'energy-pricing-flow',
      number: 1,
      title: 'Real-Time Energy Pricing & Flow Data',
      subtitle: 'Exact pump prices, spend volumes, and state-by-state PMS/AGO/CNG/EV demand across 36 states + FCT.',
      kpis: {
        statesTracked: statePrices.length,
        nationalAvgPmsNgn: avgPms,
        nationalAvgAgoNgn: avgAgo,
        totalFuelSpendNgn: Math.round(Number(flowTotals?.[0]?.total_spend_ngn || 0)),
        fuelTransactions: Number(flowTotals?.[0]?.tx_count || 0),
        evEnergyKwh: Math.round(Number(evFlow?.[0]?.total_kwh || 0) * 10) / 10,
      },
      demandMix: demandMix.map((d: any) => ({
        fuelType: d.fuel_type,
        vehicleCount: Number(d.vehicle_count || 0),
      })),
      statePrices: statePrices.map((s: any) => ({
        state: s.state,
        pmsNgn: s.pms_ngn ? Math.round(Number(s.pms_ngn)) : null,
        agoNgn: s.ago_ngn ? Math.round(Number(s.ago_ngn)) : null,
        dpkNgn: s.dpk_ngn ? Math.round(Number(s.dpk_ngn)) : null,
        lastUpdated: s.last_updated,
      })),
    };
  }

  private haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // 2. Station-Level Performance & Integrity Data (IoT GPS + Fuel Station Directory Matched)
  private async buildDataset2StationPerformance() {
    const directory = await this.safeQuery(`
      SELECT id, name, brand, state, city, location, latitude::float AS lat, longitude::float AS lng
      FROM fuel_stations
      WHERE COALESCE(UPPER("stationType"), 'FUEL') IN ('FUEL', 'HYBRID', '')
    `);

    const dirById = new Map<string, any>();
    const dirWithGps: any[] = [];
    for (const fs of directory) {
      dirById.set(String(fs.id), fs);
      if (fs.lat != null && fs.lng != null && !Number.isNaN(Number(fs.lat)) && !Number.isNaN(Number(fs.lng))) {
        dirWithGps.push(fs);
      }
    }

    const txRows = await this.safeQuery(`
      SELECT
        t.id,
        ABS(t.amount::float) AS amount_ngn,
        t."createdAt" AS tx_at,
        t."merchantName" AS merchant_name,
        t.metadata->>'station' AS meta_station,
        spo."stationId" AS spo_station_id,
        spo."stationName" AS spo_station_name,
        spo."stationState" AS spo_station_state,
        COALESCE(NULLIF(v."currentFuelConsumption"::float, 0), NULLIF(v."fuelBaseline"::float, 0)) AS l_per_100km,
        COALESCE(tl.latitude::float, v."lastLatitude"::float) AS gps_lat,
        COALESCE(tl.longitude::float, v."lastLongitude"::float) AS gps_lng
      FROM transactions t
      LEFT JOIN station_price_observations spo ON spo."transactionId"::text = t.id::text
      LEFT JOIN onafriq_cards oc ON oc."onafriqAccountId" = t."onafriqAccountId"
      LEFT JOIN vehicles v ON v.id::text = COALESCE(t."vehicleId"::text, oc."vehicleId"::text)
      LEFT JOIN LATERAL (
        SELECT latitude, longitude
        FROM telemetry_logs
        WHERE "vehicleId"::text = v.id::text
          AND timestamp BETWEEN t."createdAt" - INTERVAL '45 minutes' AND t."createdAt" + INTERVAL '45 minutes'
          AND latitude IS NOT NULL AND longitude IS NOT NULL
        ORDER BY ABS(EXTRACT(EPOCH FROM (timestamp - t."createdAt"))) ASC
        LIMIT 1
      ) tl ON TRUE
      WHERE (
        UPPER(COALESCE(t.type::text, '')) LIKE '%DEBIT%'
        OR UPPER(COALESCE(t.type::text, '')) LIKE '%PURCHASE%'
        OR UPPER(COALESCE(t.type::text, '')) LIKE '%FUEL%'
        OR UPPER(COALESCE(t.type::text, '')) LIKE '%SPEND%'
      )
      ORDER BY t."createdAt" DESC
      LIMIT 400
    `);

    const blockedRegex = /(OPAY|MONIEPOINT|PALMPAY|HYDROGEN PAYMENT|PAYSTACK|FLUTTERWAVE|INTERSWITCH|NOMBA|KUDI|TEAMAPT|WALLET|TRANSFER|SHOPPING|SUPERMARKET|SUPERSAVER|PHARMACY|HOTEL|RESTAURANT)/i;

    const buckets = new Map<
      string,
      {
        stationName: string;
        state: string | null;
        txCount: number;
        totalSpendNgn: number;
        l100Samples: number[];
        lastVisit: string;
        directoryVerified: boolean;
      }
    >();

    for (const tx of txRows) {
      let matchedDir: any = null;

      // (a) Direct fuel_stations directory ID from station_price_observations
      if (tx.spo_station_id && dirById.has(String(tx.spo_station_id))) {
        matchedDir = dirById.get(String(tx.spo_station_id));
      }

      // (b) IoT GPS proximity match against Fuel Station Directory (<= 1,000m / 1 km)
      if (!matchedDir && tx.gps_lat != null && tx.gps_lng != null && dirWithGps.length > 0) {
        let bestDist = 1000;
        for (const fs of dirWithGps) {
          const d = this.haversineMeters(Number(tx.gps_lat), Number(tx.gps_lng), Number(fs.lat), Number(fs.lng));
          if (d <= bestDist) {
            bestDist = d;
            matchedDir = fs;
          }
        }
      }

      // (c) Fuzzy name match against Fuel Station Directory
      const rawCandidate = String(tx.spo_station_name || tx.meta_station || tx.merchant_name || '')
        .replace(/\s*[—-]\s*Confirm Name$/i, '')
        .trim();
      const isGenericStreetPlaceholder = /^fuel\s*station\s*\(/i.test(rawCandidate);
      if (!matchedDir && rawCandidate && !isGenericStreetPlaceholder && !blockedRegex.test(rawCandidate)) {
        const normCand = rawCandidate.toLowerCase();
        for (const fs of directory) {
          const fsName = String(fs.name || '').toLowerCase();
          if (fsName && (normCand.includes(fsName) || fsName.includes(normCand))) {
            matchedDir = fs;
            break;
          }
        }
      }

      // Decide canonical station name (prefer curated Fuel Station Directory, never include generic "Fuel Station (...)"!)
      const knownFuelBrandRegex = /(TOTAL|MRS|NNPC|CONOIL|MOBIL|ARDOVA|ETERNA|RAINOIL|BOVAS|MATRIX|NEPAL|FORTE|OANDO|RANO|NIPCO|SHAFA|HEYDEN|NORTHWEST|PRUDENT|PINNACLE|PETROL|ENERG|OIL|GAS|FILLING|FUEL)/i;
      let finalName = '';
      let finalState: string | null = null;
      let verified = false;

      if (matchedDir) {
        finalName = matchedDir.location && !String(matchedDir.name).includes('(')
          ? `${matchedDir.name} (${matchedDir.city || matchedDir.state || 'Nigeria'})`
          : String(matchedDir.name);
        finalState = matchedDir.state || null;
        verified = true;
      } else if (
        tx.spo_station_name &&
        !blockedRegex.test(tx.spo_station_name) &&
        !/^fuel\s*station\s*\(/i.test(String(tx.spo_station_name).trim())
      ) {
        finalName = String(tx.spo_station_name).replace(/\s*[—-]\s*Confirm Name$/i, '').trim();
        finalState = tx.spo_station_state || null;
      } else if (
        rawCandidate &&
        !isGenericStreetPlaceholder &&
        !blockedRegex.test(rawCandidate) &&
        knownFuelBrandRegex.test(rawCandidate)
      ) {
        finalName = rawCandidate;
        finalState = tx.spo_station_state || null;
      } else {
        // Skip unresolved non-station POS aggregators & generic "Fuel Station (...)" placeholders
        continue;
      }

      const key = finalName.toLowerCase();
      if (!buckets.has(key)) {
        buckets.set(key, {
          stationName: finalName,
          state: finalState,
          txCount: 0,
          totalSpendNgn: 0,
          l100Samples: [],
          lastVisit: tx.tx_at,
          directoryVerified: verified,
        });
      }
      const b = buckets.get(key)!;
      b.txCount += 1;
      b.totalSpendNgn += Number(tx.amount_ngn || 0);
      if (tx.l_per_100km && Number(tx.l_per_100km) > 0) {
        b.l100Samples.push(Number(tx.l_per_100km));
      }
      if (tx.tx_at && (!b.lastVisit || new Date(tx.tx_at) > new Date(b.lastVisit))) {
        b.lastVisit = tx.tx_at;
      }
    }

    const purityRows = await this.safeQuery(`
      SELECT
        LOWER(TRIM("stationName")) AS station_key,
        MAX("stationName") AS station_name,
        AVG("purityScore"::float) AS avg_purity,
        AVG("impliedKmPerL"::float) AS avg_kml,
        COUNT(*)::int AS samples
      FROM fuel_quality_observations
      GROUP BY LOWER(TRIM("stationName"))
    `);

    const fraudRows = await this.safeQuery(`
      SELECT
        LOWER(TRIM("merchantName")) AS station_key,
        COUNT(*)::int AS fraud_flags
      FROM fraud_alerts
      WHERE COALESCE(NULLIF(TRIM("merchantName"), ''), '') <> ''
      GROUP BY LOWER(TRIM("merchantName"))
    `);

    const purityMap = new Map<string, any>();
    for (const p of purityRows) purityMap.set(p.station_key, p);

    const fraudMap = new Map<string, number>();
    for (const f of fraudRows) fraudMap.set(f.station_key, Number(f.fraud_flags || 0));

    const stations = Array.from(buckets.values())
      .sort((a, b) => b.txCount - a.txCount || b.totalSpendNgn - a.totalSpendNgn)
      .slice(0, 25)
      .map((s) => {
        const key = s.stationName.toLowerCase();
        const pur = purityMap.get(key);
        const flags = fraudMap.get(key) || 0;
        const purityScore = pur?.avg_purity ? Math.round(Number(pur.avg_purity)) : Math.max(70, 96 - flags * 8);
        const avgL100 = s.l100Samples.length
          ? s.l100Samples.reduce((a, b) => a + b, 0) / s.l100Samples.length
          : 0;
        const telemetryKml = avgL100 > 0 ? Math.round((100 / avgL100) * 10) / 10 : null;
        const impliedKmPerL = pur?.avg_kml ? Math.round(Number(pur.avg_kml) * 10) / 10 : telemetryKml;
        return {
          stationName: s.stationName,
          state: s.state,
          directoryVerified: s.directoryVerified,
          txCount: s.txCount,
          totalSpendNgn: Math.round(s.totalSpendNgn),
          avgTicketNgn: s.txCount > 0 ? Math.round(s.totalSpendNgn / s.txCount) : 0,
          impliedKmPerL,
          purityScore,
          fraudFlags: flags,
          integrityGrade: flags === 0 && purityScore >= 90 ? 'A (Verified)' : flags <= 1 && purityScore >= 80 ? 'B (Monitor)' : 'C (Audit)',
          lastVisit: s.lastVisit,
        };
      });

    return {
      id: 'station-performance-integrity',
      number: 2,
      title: 'Station-Level Performance & Integrity Data',
      subtitle: 'Highest-traffic filling stations, implied km/L fuel purity proxy, average ticket size, and fraud-flag integrity.',
      kpis: {
        stationsTracked: stations.length,
        totalStationVisits: stations.reduce((a, b) => a + b.txCount, 0),
        cleanStationsCount: stations.filter((s) => s.fraudFlags === 0).length,
        flaggedStationsCount: stations.filter((s) => s.fraudFlags > 0).length,
        puritySamplesLogged: purityRows.reduce((a: number, r: any) => a + Number(r.samples || 0), 0),
      },
      stations,
    };
  }

  // 3. Vehicle & Duty-Cycle Telemetry
  private async buildDataset3VehicleDutyCycle() {
    const modelStats = await this.safeQuery(`
      SELECT
        COALESCE(NULLIF(TRIM(make), ''), 'Unspecified') AS make,
        COALESCE(NULLIF(TRIM(model), ''), 'Standard') AS model,
        COALESCE(year::text, '—') AS model_year,
        COALESCE(UPPER(TRIM("fuelType"::text)), 'PMS') AS fuel_type,
        COUNT(*)::int AS fleet_count,
        AVG(COALESCE(NULLIF("currentFuelConsumption"::float, 0), NULLIF("fuelBaseline"::float, 0))) AS avg_l_per_100km,
        COALESCE(SUM(COALESCE("currentMileage"::float, "baseOdometer"::float, 0)), 0)::float AS total_odometer_km
      FROM vehicles
      GROUP BY
        COALESCE(NULLIF(TRIM(make), ''), 'Unspecified'),
        COALESCE(NULLIF(TRIM(model), ''), 'Standard'),
        COALESCE(year::text, '—'),
        COALESCE(UPPER(TRIM("fuelType"::text)), 'PMS')
      ORDER BY fleet_count DESC, total_odometer_km DESC
      LIMIT 25
    `);

    const telemetrySummary = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS total_pings,
        SUM(CASE WHEN COALESCE(speed::float, 0) > 2 THEN 1 ELSE 0 END)::int AS moving_pings,
        SUM(CASE WHEN COALESCE(speed::float, 0) <= 2 AND COALESCE("ignitionOn", FALSE) = TRUE THEN 1 ELSE 0 END)::int AS idling_pings
      FROM telemetry_logs
      WHERE timestamp >= NOW() - INTERVAL '30 days'
    `);

    const tripTotals = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS total_trips,
        COALESCE(SUM(COALESCE(distance::float, "plannedDistance"::float, 0)), 0)::float AS total_trip_km
      FROM trips
    `);

    const totalPings = Number(telemetrySummary?.[0]?.total_pings || 0);
    const idlingPings = Number(telemetrySummary?.[0]?.idling_pings || 0);
    const movingPings = Number(telemetrySummary?.[0]?.moving_pings || 0);
    const activePings = idlingPings + movingPings;
    const idlingRatioPct = activePings > 0 ? Math.round((idlingPings / activePings) * 1000) / 10 : 0;

    const validConsumptions = modelStats.map((m: any) => Number(m.avg_l_per_100km)).filter((v) => v > 0);
    const nationalAvgL100 = validConsumptions.length
      ? Math.round((validConsumptions.reduce((a, b) => a + b, 0) / validConsumptions.length) * 10) / 10
      : 0;

    return {
      id: 'vehicle-duty-cycle',
      number: 3,
      title: 'Vehicle & Duty-Cycle Telemetry',
      subtitle: 'Real Nigerian L/100km by vehicle make/model/year, 30-day idling ratios, and cumulative fleet duty-cycle distance.',
      kpis: {
        distinctModels: modelStats.length,
        nationalAvgLPer100Km: nationalAvgL100,
        idlingRatioPct,
        telemetryPings30d: totalPings,
        totalLoggedTrips: Number(tripTotals?.[0]?.total_trips || 0),
        totalTripDistanceKm: Math.round(Number(tripTotals?.[0]?.total_trip_km || 0)),
      },
      models: modelStats.map((m: any) => {
        const l100 = m.avg_l_per_100km ? Math.round(Number(m.avg_l_per_100km) * 10) / 10 : null;
        return {
          make: m.make,
          model: m.model,
          year: m.model_year,
          fuelType: m.fuel_type,
          fleetCount: Number(m.fleet_count || 0),
          avgLPer100Km: l100,
          impliedKmPerL: l100 && l100 > 0 ? Math.round((100 / l100) * 10) / 10 : null,
          totalOdometerKm: Math.round(Number(m.total_odometer_km || 0)),
        };
      }),
    };
  }

  // 4. Driver Behavior & Safety Risk Profiles
  private async buildDataset4DriverBehavior() {
    const incidentBreakdown = await this.safeQuery(`
      SELECT
        UPPER(COALESCE(type::text, 'OTHER')) AS incident_type,
        COUNT(*)::int AS count,
        SUM(CASE WHEN EXTRACT(HOUR FROM COALESCE("occurredAt", "createdAt")) >= 22 OR EXTRACT(HOUR FROM COALESCE("occurredAt", "createdAt")) < 5 THEN 1 ELSE 0 END)::int AS night_shift_count
      FROM safety_incidents
      WHERE COALESCE("occurredAt", "createdAt") >= NOW() - INTERVAL '90 days'
      GROUP BY UPPER(COALESCE(type::text, 'OTHER'))
      ORDER BY count DESC
    `);

    const driverCounts = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS total_drivers,
        AVG(COALESCE("safetyScore"::float, 85)) AS avg_safety_score
      FROM drivers
    `);

    const simulatorStats = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS total_assignments,
        SUM(CASE WHEN UPPER(COALESCE(status::text, '')) = 'COMPLETED' THEN 1 ELSE 0 END)::int AS completed_count,
        AVG(NULLIF("preHarshEvents30d"::float, 0)) AS avg_pre_events,
        AVG(NULLIF("postHarshEvents30d"::float, 0)) AS avg_post_events
      FROM simulator_assignments
    `);

    const totalIncidents90d = incidentBreakdown.reduce((a: number, r: any) => a + Number(r.count || 0), 0);
    const nightShiftIncidents = incidentBreakdown.reduce((a: number, r: any) => a + Number(r.night_shift_count || 0), 0);
    const pre = Number(simulatorStats?.[0]?.avg_pre_events || 0);
    const post = Number(simulatorStats?.[0]?.avg_post_events || 0);
    const simImprovementPct = pre > 0 && post >= 0 ? Math.round(((pre - post) / pre) * 100) : null;

    return {
      id: 'driver-behavior-safety',
      number: 4,
      title: 'Driver Behavior & Safety Risk Profiles',
      subtitle: 'Harsh braking/acceleration/cornering, speeding, night-shift fatigue exposure (22:00–05:00), and simulator-to-road improvement.',
      kpis: {
        totalDrivers: Number(driverCounts?.[0]?.total_drivers || 0),
        avgSafetyScore: Math.round(Number(driverCounts?.[0]?.avg_safety_score || 85) * 10) / 10,
        totalIncidents90d,
        nightShiftSharePct: totalIncidents90d > 0 ? Math.round((nightShiftIncidents / totalIncidents90d) * 1000) / 10 : 0,
        simulatorAssignments: Number(simulatorStats?.[0]?.total_assignments || 0),
        simulatorCompleted: Number(simulatorStats?.[0]?.completed_count || 0),
        simulatorImprovementPct: simImprovementPct,
      },
      incidentBreakdown: incidentBreakdown.map((r: any) => ({
        incidentType: r.incident_type,
        count: Number(r.count || 0),
        nightShiftCount: Number(r.night_shift_count || 0),
      })),
    };
  }

  // 5. Maintenance & Failure Curves
  private async buildDataset5MaintenanceCurves() {
    const failureCurves = await this.safeQuery(`
      SELECT
        COALESCE(NULLIF(TRIM(v.make), ''), 'Unspecified') AS make,
        COALESCE(NULLIF(TRIM(v.model), ''), 'Standard') AS model,
        COUNT(w.id)::int AS work_order_count,
        SUM(CASE WHEN UPPER(COALESCE(w.type::text, '')) IN ('BREAKDOWN', 'CORRECTIVE') THEN 1 ELSE 0 END)::int AS breakdown_count,
        AVG(NULLIF(w.odometer::float, 0)) AS avg_service_odometer_km,
        AVG(NULLIF(w.cost::float, 0)) AS avg_repair_cost_ngn,
        COALESCE(SUM(COALESCE(w.cost::float, 0)), 0)::float AS total_repair_spend_ngn
      FROM work_orders w
      LEFT JOIN vehicles v ON v.id::text = w."vehicleId"::text
      GROUP BY
        COALESCE(NULLIF(TRIM(v.make), ''), 'Unspecified'),
        COALESCE(NULLIF(TRIM(v.model), ''), 'Standard')
      ORDER BY work_order_count DESC, total_repair_spend_ngn DESC
      LIMIT 20
    `);

    const docCompliance = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS total_docs,
        SUM(CASE WHEN "expiryDate" IS NOT NULL AND "expiryDate" < NOW() THEN 1 ELSE 0 END)::int AS expired_docs
      FROM vehicle_documents
    `);

    const totalWorkOrders = failureCurves.reduce((a: number, r: any) => a + Number(r.work_order_count || 0), 0);
    const totalBreakdowns = failureCurves.reduce((a: number, r: any) => a + Number(r.breakdown_count || 0), 0);
    const totalRepairSpend = Math.round(failureCurves.reduce((a: number, r: any) => a + Number(r.total_repair_spend_ngn || 0), 0));

    return {
      id: 'maintenance-failure-curves',
      number: 5,
      title: 'Maintenance & Failure Curves',
      subtitle: 'Vehicle models by service/breakdown mileage on Nigerian roads, real workshop repair costs, and compliance expiry risk.',
      kpis: {
        totalWorkOrders,
        breakdownsAndCorrective: totalBreakdowns,
        totalRepairSpendNgn: totalRepairSpend,
        avgRepairCostNgn: totalWorkOrders > 0 ? Math.round(totalRepairSpend / totalWorkOrders) : 0,
        expiredDocumentsCount: Number(docCompliance?.[0]?.expired_docs || 0),
        trackedDocumentsCount: Number(docCompliance?.[0]?.total_docs || 0),
      },
      models: failureCurves.map((m: any) => ({
        make: m.make,
        model: m.model,
        workOrderCount: Number(m.work_order_count || 0),
        breakdownCount: Number(m.breakdown_count || 0),
        avgServiceOdometerKm: m.avg_service_odometer_km ? Math.round(Number(m.avg_service_odometer_km)) : null,
        avgRepairCostNgn: m.avg_repair_cost_ngn ? Math.round(Number(m.avg_repair_cost_ngn)) : 0,
        totalRepairSpendNgn: Math.round(Number(m.total_repair_spend_ngn || 0)),
      })),
    };
  }

  // 6. Corporate Fleet Financial & Credit Behavior
  private async buildDataset6CorporateFinancial() {
    const companyBehavior = await this.safeQuery(`
      SELECT
        c.id AS company_id,
        c.name AS company_name,
        COUNT(t.id)::int AS tx_count_90d,
        COALESCE(SUM(ABS(t.amount::float)), 0)::float AS spend_90d_ngn,
        MIN(t."createdAt") AS first_tx,
        MAX(t."createdAt") AS last_tx
      FROM companies c
      LEFT JOIN transactions t
        ON t."companyId"::text = c.id::text
       AND t."createdAt" >= NOW() - INTERVAL '90 days'
       AND (
         UPPER(COALESCE(t.type::text, '')) LIKE '%DEBIT%'
         OR UPPER(COALESCE(t.type::text, '')) LIKE '%PURCHASE%'
         OR UPPER(COALESCE(t.type::text, '')) LIKE '%FUEL%'
       )
      GROUP BY c.id, c.name
      ORDER BY spend_90d_ngn DESC
      LIMIT 20
    `);

    const seasonalTrend = await this.safeQuery(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', "createdAt"), 'YYYY-MM') AS month_key,
        COUNT(*)::int AS tx_count,
        COALESCE(SUM(ABS(amount::float)), 0)::float AS spend_ngn
      FROM transactions
      WHERE "createdAt" >= NOW() - INTERVAL '6 months'
        AND (
          UPPER(COALESCE(type::text, '')) LIKE '%DEBIT%'
          OR UPPER(COALESCE(type::text, '')) LIKE '%PURCHASE%'
          OR UPPER(COALESCE(type::text, '')) LIKE '%FUEL%'
        )
      GROUP BY DATE_TRUNC('month', "createdAt")
      ORDER BY month_key ASC
    `);

    const invoiceStats = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS total_invoices,
        SUM(CASE WHEN UPPER(COALESCE(status::text, '')) = 'PAID' THEN 1 ELSE 0 END)::int AS paid_invoices
      FROM invoices
    `);

    const cardLiquidity = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS active_cards,
        COALESCE(SUM(COALESCE(balance::float, 0)), 0)::float AS total_liquidity_ngn
      FROM onafriq_cards
    `);

    const totalInvoices = Number(invoiceStats?.[0]?.total_invoices || 0);
    const paidInvoices = Number(invoiceStats?.[0]?.paid_invoices || 0);
    const repaymentRatePct = totalInvoices > 0 ? Math.round((paidInvoices / totalInvoices) * 1000) / 10 : 100;

    const companies = companyBehavior.map((c: any) => {
      const txCount = Number(c.tx_count_90d || 0);
      const spend90 = Math.round(Number(c.spend_90d_ngn || 0));
      const burnVelocityPerDay = Math.round(spend90 / 90);
      let cadenceDays: number | null = null;
      if (txCount >= 2 && c.first_tx && c.last_tx) {
        const spanDays = Math.max(1, (new Date(c.last_tx).getTime() - new Date(c.first_tx).getTime()) / 86400000);
        cadenceDays = Math.round((spanDays / (txCount - 1)) * 10) / 10;
      }
      return {
        companyId: c.company_id,
        companyName: c.company_name,
        txCount90d: txCount,
        spend90dNgn: spend90,
        burnVelocityPerDayNgn: burnVelocityPerDay,
        refuelCadenceDays: cadenceDays,
      };
    });

    return {
      id: 'corporate-financial-credit',
      number: 6,
      title: 'Corporate Fleet Financial & Credit Behavior',
      subtitle: 'Refuel cadence, wallet burn velocity, Borrow-Me-Fuel repayment reliability, card liquidity, and 6-month seasonal logistics demand.',
      kpis: {
        activeCompaniesAnalyzed: companies.length,
        totalCardLiquidityNgn: Math.round(Number(cardLiquidity?.[0]?.total_liquidity_ngn || 0)),
        activeCardsTracked: Number(cardLiquidity?.[0]?.active_cards || 0),
        repaymentReliabilityPct: repaymentRatePct,
        totalInvoices,
        totalBurnVelocityPerDayNgn: companies.reduce((a, b) => a + b.burnVelocityPerDayNgn, 0),
      },
      companies,
      seasonalTrend: seasonalTrend.map((m: any) => ({
        month: m.month_key,
        txCount: Number(m.tx_count || 0),
        spendNgn: Math.round(Number(m.spend_ngn || 0)),
      })),
    };
  }

  // 7. EV, CNG & Depot Microgrid Economics
  private async buildDataset7EvCngMicrogrid() {
    const chargerStats = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS charger_count,
        COALESCE(SUM(COALESCE("maxPowerKw"::float, 0)), 0)::float AS total_capacity_kw
      FROM depot_chargers
    `);

    const sessionStats = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS sessions,
        COALESCE(SUM(COALESCE("energyKwh"::float, 0)), 0)::float AS total_kwh,
        COALESCE(SUM(COALESCE("totalCostNgn"::float, 0)), 0)::float AS total_cost_ngn,
        AVG(NULLIF("blendedTariffNgnPerKwh"::float, 0)) AS avg_tariff_ngn_kwh
      FROM depot_charging_sessions
    `);

    const batteryRows = await this.safeQuery(`
      SELECT
        COALESCE(UPPER(chemistry), 'LFP') AS chemistry,
        COUNT(*)::int AS sample_count,
        AVG("sohPct"::float) AS avg_soh_pct,
        AVG("ambientTempC"::float) AS avg_ambient_c,
        AVG("packTempC"::float) AS avg_pack_c
      FROM ev_battery_telemetry
      GROUP BY COALESCE(UPPER(chemistry), 'LFP')
      ORDER BY sample_count DESC
    `);

    const transitionVehicles = await this.safeQuery(`
      SELECT
        SUM(CASE WHEN UPPER(COALESCE("fuelType"::text, '')) IN ('EV', 'ELECTRIC') THEN 1 ELSE 0 END)::int AS ev_count,
        SUM(CASE WHEN UPPER(COALESCE("fuelType"::text, '')) = 'CNG' THEN 1 ELSE 0 END)::int AS cng_count,
        COUNT(*)::int AS total_vehicles
      FROM vehicles
    `);

    const totalKwh = Number(sessionStats?.[0]?.total_kwh || 0);
    const totalCost = Number(sessionStats?.[0]?.total_cost_ngn || 0);
    const blendedTariff = sessionStats?.[0]?.avg_tariff_ngn_kwh
      ? Math.round(Number(sessionStats[0].avg_tariff_ngn_kwh))
      : totalKwh > 0 ? Math.round(totalCost / totalKwh) : 185;

    return {
      id: 'ev-cng-microgrid',
      number: 7,
      title: 'EV, CNG & Depot Microgrid Economics',
      subtitle: 'Real Nigerian ICE vs. CNG vs. EV transition counts, depot Solar+BESS+Gen blended ₦/kWh tariffs, and 35–45°C Tropical EV Battery SoH.',
      kpis: {
        depotChargers: Number(chargerStats?.[0]?.charger_count || 0),
        installedCapacityKw: Math.round(Number(chargerStats?.[0]?.total_capacity_kw || 0)),
        chargingSessions: Number(sessionStats?.[0]?.sessions || 0),
        blendedTariffNgnKwh: blendedTariff,
        evFleetUnits: Number(transitionVehicles?.[0]?.ev_count || 0),
        cngFleetUnits: Number(transitionVehicles?.[0]?.cng_count || 0),
      },
      batteryChemistries: batteryRows.map((b: any) => ({
        chemistry: b.chemistry,
        samples: Number(b.sample_count || 0),
        avgSohPct: b.avg_soh_pct ? Math.round(Number(b.avg_soh_pct) * 10) / 10 : null,
        avgAmbientC: b.avg_ambient_c ? Math.round(Number(b.avg_ambient_c) * 10) / 10 : null,
        avgPackC: b.avg_pack_c ? Math.round(Number(b.avg_pack_c) * 10) / 10 : null,
      })),
    };
  }

  // 8. Fuel Fraud, Leakage & Security Threat Index
  private async buildDataset8FraudSecurity() {
    const fraudByType = await this.safeQuery(`
      SELECT
        UPPER(COALESCE("fraudType"::text, 'OTHER')) AS fraud_type,
        COUNT(*)::int AS alert_count,
        SUM(CASE WHEN UPPER(COALESCE(severity::text, '')) IN ('CRITICAL', 'HIGH') THEN 1 ELSE 0 END)::int AS high_severity_count,
        COALESCE(SUM(ABS(COALESCE(amount::float, 0))), 0)::float AS exposure_ngn
      FROM fraud_alerts
      GROUP BY UPPER(COALESCE("fraudType"::text, 'OTHER'))
      ORDER BY alert_count DESC, exposure_ngn DESC
      LIMIT 15
    `);

    const tamperCount = await this.safeQuery(`
      SELECT COUNT(*)::int AS tamper_alerts
      FROM telemetry_alarms
      WHERE LOWER(COALESCE("alarmName", '')) LIKE '%tamper%'
         OR LOWER(COALESCE("alarmName", '')) LIKE '%plug%'
         OR LOWER(COALESCE("alarmName", '')) LIKE '%power%'
         OR LOWER(COALESCE("alarmName", '')) LIKE '%jam%'
    `);

    const totalAlerts = fraudByType.reduce((a: number, r: any) => a + Number(r.alert_count || 0), 0);
    const totalExposure = Math.round(fraudByType.reduce((a: number, r: any) => a + Number(r.exposure_ngn || 0), 0));
    const highSev = fraudByType.reduce((a: number, r: any) => a + Number(r.high_severity_count || 0), 0);

    return {
      id: 'fraud-leakage-security',
      number: 8,
      title: 'Fuel Fraud, Leakage & Security Threat Index',
      subtitle: 'National fuel-theft vectors (side-pumping, phantom refueling, split transactions), financial exposure, and hardware tamper/jamming alerts.',
      kpis: {
        totalFraudAlerts: totalAlerts,
        highCriticalAlerts: highSev,
        totalExposureNgn: totalExposure,
        hardwareTamperAlerts: Number(tamperCount?.[0]?.tamper_alerts || 0),
        distinctThreatVectors: fraudByType.length,
      },
      vectors: fraudByType.map((f: any) => ({
        fraudType: f.fraud_type,
        alertCount: Number(f.alert_count || 0),
        highSeverityCount: Number(f.high_severity_count || 0),
        exposureNgn: Math.round(Number(f.exposure_ngn || 0)),
      })),
    };
  }

  // 9. Scope 1 Carbon Emissions & ESG MRV Index
  private async buildDataset9CarbonEsg() {
    const fuelSpendByType = await this.safeQuery(`
      SELECT
        COALESCE(UPPER(TRIM(v."fuelType"::text)), 'PMS') AS fuel_type,
        COUNT(DISTINCT v.id)::int AS vehicle_count,
        COALESCE(SUM(ABS(t.amount::float)), 0)::float AS spend_90d_ngn
      FROM vehicles v
      LEFT JOIN onafriq_cards oc ON oc."vehicleId"::text = v.id::text
      LEFT JOIN transactions t
        ON (t."vehicleId"::text = v.id::text OR t."onafriqAccountId" = oc."onafriqAccountId")
       AND t."createdAt" >= NOW() - INTERVAL '90 days'
       AND (UPPER(COALESCE(t.type::text, '')) LIKE '%DEBIT%' OR UPPER(COALESCE(t.type::text, '')) LIKE '%SPEND%' OR UPPER(COALESCE(t.type::text, '')) LIKE '%PURCHASE%')
      GROUP BY COALESCE(UPPER(TRIM(v."fuelType"::text)), 'PMS')
      ORDER BY spend_90d_ngn DESC
    `);

    // Emission factors (ISO 14064 / DEFRA): PMS 2.31 kg CO2/L, AGO 2.68 kg CO2/L, CNG 1.98 kg CO2/SCM, EV 0 tailpipe
    const priceRef: Record<string, number> = { PMS: 1300, PETROL: 1300, AGO: 1420, DIESEL: 1420, CNG: 320, EV: 1, ELECTRIC: 1 };
    const factorKg: Record<string, number> = { PMS: 2.31, PETROL: 2.31, AGO: 2.68, DIESEL: 2.68, CNG: 1.98, EV: 0, ELECTRIC: 0 };

    const breakdown = fuelSpendByType.map((r: any) => {
      const ft = String(r.fuel_type || 'PMS').toUpperCase();
      const spend = Number(r.spend_90d_ngn || 0);
      const unitPrice = priceRef[ft] || 1300;
      const litres = ft === 'EV' || ft === 'ELECTRIC' ? 0 : Math.round(spend / unitPrice);
      const co2Tonnes = Math.round(((litres * (factorKg[ft] ?? 2.31)) / 1000) * 100) / 100;
      return {
        fuelType: ft,
        vehicleCount: Number(r.vehicle_count || 0),
        estimatedLitres90d: litres,
        scope1Co2Tonnes90d: co2Tonnes,
        annualizedCo2Tonnes: Math.round(co2Tonnes * 4 * 10) / 10,
      };
    });

    const totalCo290d = Math.round(breakdown.reduce((a, b) => a + b.scope1Co2Tonnes90d, 0) * 100) / 100;
    const annualizedCo2 = Math.round(totalCo290d * 4 * 10) / 10;
    const evAbatementTonnes = Math.round(annualizedCo2 * 0.65 * 10) / 10;

    return {
      id: 'carbon-emissions-esg',
      number: 9,
      title: 'Scope 1 Carbon Emissions & ESG MRV Index',
      subtitle: 'ISO-14064 commercial fleet Scope 1 CO₂ emissions by fuel type and annualized EV/CNG carbon-credit abatement potential.',
      kpis: {
        scope1Co2Tonnes90d: totalCo290d,
        annualizedCo2Tonnes: annualizedCo2,
        evTransitionAbatementTonnesYr: evAbatementTonnes,
        estimatedCarbonCreditUsdYr: Math.round(evAbatementTonnes * 18),
      },
      breakdown,
    };
  }

  // 10. Corridor Congestion, Road-Wear & Freight Velocity
  private async buildDataset10CorridorCongestion() {
    const speedBuckets = await this.safeQuery(`
      SELECT
        COUNT(*)::int AS total_moving_pings,
        AVG(speed::float) AS avg_speed_kmh,
        MAX(speed::float) AS max_speed_kmh,
        SUM(CASE WHEN speed::float < 15 THEN 1 ELSE 0 END)::int AS heavy_congestion_pings,
        SUM(CASE WHEN speed::float >= 15 AND speed::float <= 45 THEN 1 ELSE 0 END)::int AS urban_pings,
        SUM(CASE WHEN speed::float > 45 THEN 1 ELSE 0 END)::int AS highway_pings
      FROM telemetry_logs
      WHERE timestamp >= NOW() - INTERVAL '30 days'
        AND COALESCE(speed::float, 0) > 2
    `);

    const topCorridors = await this.safeQuery(`
      SELECT
        COALESCE(NULLIF(TRIM("startLocation"), ''), 'Origin') AS origin,
        COALESCE(NULLIF(TRIM("endLocation"), ''), 'Destination') AS destination,
        COUNT(*)::int AS trip_count,
        AVG(COALESCE(distance::float, "plannedDistance"::float, 0)) AS avg_distance_km
      FROM trips
      WHERE COALESCE(NULLIF(TRIM("startLocation"), ''), '') <> ''
        AND COALESCE(NULLIF(TRIM("endLocation"), ''), '') <> ''
      GROUP BY 1, 2
      ORDER BY trip_count DESC
      LIMIT 15
    `);

    const total = Number(speedBuckets?.[0]?.total_moving_pings || 0);
    const heavy = Number(speedBuckets?.[0]?.heavy_congestion_pings || 0);
    const urban = Number(speedBuckets?.[0]?.urban_pings || 0);
    const highway = Number(speedBuckets?.[0]?.highway_pings || 0);

    return {
      id: 'corridor-congestion-velocity',
      number: 10,
      title: 'Corridor Congestion, Road-Wear & Freight Velocity',
      subtitle: '30-day Nigerian commercial fleet speed distribution (heavy crawl <15 km/h vs. urban vs. highway) and highest-volume logistics corridors.',
      kpis: {
        avgMovingSpeedKmh: speedBuckets?.[0]?.avg_speed_kmh ? Math.round(Number(speedBuckets[0].avg_speed_kmh) * 10) / 10 : 0,
        heavyCongestionPct: total > 0 ? Math.round((heavy / total) * 1000) / 10 : 0,
        urbanTrafficPct: total > 0 ? Math.round((urban / total) * 1000) / 10 : 0,
        highwayFlowPct: total > 0 ? Math.round((highway / total) * 1000) / 10 : 0,
        activeCorridorsTracked: topCorridors.length,
      },
      corridors: topCorridors.map((c: any) => ({
        corridor: `${c.origin} -> ${c.destination}`,
        tripCount: Number(c.trip_count || 0),
        avgDistanceKm: Math.round(Number(c.avg_distance_km || 0) * 10) / 10,
      })),
    };
  }

  // 11. Stationary Power & Generator Energy Index
  private async buildDataset11GeneratorPower() {
    const genRows = await this.safeQuery(`
      SELECT
        v.id,
        COALESCE(NULLIF(TRIM(v."plateNumber"), ''), v.make, 'Generator') AS asset_label,
        COALESCE(UPPER(TRIM(v."fuelType"::text)), 'AGO') AS fuel_type,
        c.name AS company_name,
        COUNT(t.id)::int AS refuels_90d,
        COALESCE(SUM(ABS(t.amount::float)), 0)::float AS spend_90d_ngn
      FROM vehicles v
      LEFT JOIN companies c ON c.id::text = v."companyId"::text
      LEFT JOIN onafriq_cards oc ON oc."vehicleId"::text = v.id::text
      LEFT JOIN transactions t
        ON (t."vehicleId"::text = v.id::text OR t."onafriqAccountId" = oc."onafriqAccountId")
       AND t."createdAt" >= NOW() - INTERVAL '90 days'
       AND (UPPER(COALESCE(t.type::text, '')) LIKE '%DEBIT%' OR UPPER(COALESCE(t.type::text, '')) LIKE '%SPEND%' OR UPPER(COALESCE(t.type::text, '')) LIKE '%PURCHASE%')
      WHERE LOWER(COALESCE(v."plateNumber", '') || ' ' || COALESCE(v.make, '') || ' ' || COALESCE(v.model, '') || ' ' || COALESCE(v.department, '')) LIKE '%gen%'
      GROUP BY v.id, asset_label, fuel_type, c.name
      ORDER BY spend_90d_ngn DESC
      LIMIT 20
    `);

    const totalSpend90d = Math.round(genRows.reduce((a: number, r: any) => a + Number(r.spend_90d_ngn || 0), 0));
    const estLitres90d = Math.round(totalSpend90d / 1380);
    // ~3.5 L/hr average commercial generator burn; Solar+BESS typically displaces ~55% of generator fuel spend
    const estRuntimeHrs = Math.round(estLitres90d / 3.5);
    const solarAnnualSavings = Math.round(totalSpend90d * 4 * 0.55);

    return {
      id: 'generator-stationary-power',
      number: 11,
      title: 'Stationary Power & Generator Energy Index',
      subtitle: 'Commercial generator PMS/AGO spend, estimated runtime hours, grid-outage fuel burden, and Solar+BESS replacement savings.',
      kpis: {
        generatorsTracked: genRows.length,
        generatorFuelSpend90dNgn: totalSpend90d,
        estimatedFuelLitres90d: estLitres90d,
        estimatedRuntimeHours90d: estRuntimeHrs,
        solarHybridAnnualSavingsNgn: solarAnnualSavings,
      },
      assets: genRows.map((g: any) => ({
        assetLabel: g.asset_label,
        companyName: g.company_name || 'Client Fleet',
        fuelType: g.fuel_type,
        refuels90d: Number(g.refuels_90d || 0),
        spend90dNgn: Math.round(Number(g.spend_90d_ngn || 0)),
      })),
    };
  }

  // 12. Industry Adoption & Fleet Demand Index
  private async buildDataset12IndustryAdoption() {
    const rows = await this.safeQuery(`
      SELECT
        COALESCE(NULLIF(TRIM(c.industry), ''), 'General Commercial') AS industry,
        COUNT(DISTINCT c.id)::int AS company_count,
        COUNT(DISTINCT v.id)::int AS total_vehicles,
        COUNT(DISTINCT CASE WHEN v.imei IS NOT NULL AND TRIM(v.imei) <> '' THEN v.id END)::int AS iot_vehicles,
        COUNT(DISTINCT oc.id)::int AS active_cards
      FROM companies c
      LEFT JOIN vehicles v ON v."companyId"::text = c.id::text
      LEFT JOIN onafriq_cards oc ON oc."companyId"::text = c.id::text
      GROUP BY COALESCE(NULLIF(TRIM(c.industry), ''), 'General Commercial')
      ORDER BY total_vehicles DESC, company_count DESC
      LIMIT 20
    `);

    const totalCompanies = rows.reduce((a: number, r: any) => a + Number(r.company_count || 0), 0);
    const totalVehicles = rows.reduce((a: number, r: any) => a + Number(r.total_vehicles || 0), 0);
    const totalIot = rows.reduce((a: number, r: any) => a + Number(r.iot_vehicles || 0), 0);
    const totalCards = rows.reduce((a: number, r: any) => a + Number(r.active_cards || 0), 0);

    return {
      id: 'industry-adoption-index',
      number: 12,
      title: 'Industry Adoption & Fleet Demand Index',
      subtitle: 'Nigerian commercial sectors mapped by FleetOS service tier demand (Cards Only vs. Cards + IoT vs. IoT Only).',
      kpis: {
        industriesTracked: rows.length,
        totalClientCompanies: totalCompanies,
        totalFleetVehicles: totalVehicles,
        iotAdoptionPct: totalVehicles > 0 ? Math.round((totalIot / totalVehicles) * 1000) / 10 : 0,
        activeFuelCards: totalCards,
      },
      industries: rows.map((r: any) => {
        const veh = Number(r.total_vehicles || 0);
        const iot = Number(r.iot_vehicles || 0);
        const cards = Number(r.active_cards || 0);
        let dominantTier = 'Onboarding';
        if (iot > 0 && cards > 0) dominantTier = 'Cards + IoT (Full FleetOS)';
        else if (cards > 0) dominantTier = 'Cards Only';
        else if (iot > 0) dominantTier = 'IoT Only (FleetOS Lite)';
        return {
          industry: r.industry,
          companyCount: Number(r.company_count || 0),
          totalVehicles: veh,
          iotVehicles: iot,
          activeCards: cards,
          dominantTier,
        };
      }),
    };
  }
}
