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
    ] = await Promise.all([
      this.buildDataset1EnergyPricingAndFlow(),
      this.buildDataset2StationPerformance(),
      this.buildDataset3VehicleDutyCycle(),
      this.buildDataset4DriverBehavior(),
      this.buildDataset5MaintenanceCurves(),
      this.buildDataset6CorporateFinancial(),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      sourceScope: 'FleetOS + FleetOS Lite (Auto-Populated Live Telemetry & Ledger)',
      publicationTitle: 'Nigeria Commercial Fleet Energy Index — 6 Core Datasets',
      datasets: {
        energyPricingAndFlow,
        stationPerformanceAndIntegrity,
        vehicleDutyCycleTelemetry,
        driverBehaviorAndSafety,
        maintenanceAndFailureCurves,
        corporateFinancialAndCredit,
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
}
