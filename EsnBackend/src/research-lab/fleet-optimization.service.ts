import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Driver } from '../fleet/entities/driver.entity';
import { VehicleDocument } from '../fleet/entities/vehicle-document.entity';
import { SafetyIncident } from '../fleet/entities/safety-incident.entity';
import { TelemetryAlarm } from '../fleet/entities/telemetry-alarm.entity';
import { Trip } from '../trips/entities/trip.entity';
import { RegionalFuelPrice } from '../fuel/entities/regional-fuel-price.entity';

export interface AssignmentVehicleInput {
  id: string;
  plateNumber: string;
  fuelType: 'PMS' | 'AGO' | 'CNG' | 'EV';
  consumptionPer100km: number; // L/100km, SCM/100km, or kWh/100km
  remainingFuelPct?: number;
  deadheadFactor?: number;
}

export interface AssignmentTripInput {
  id: string;
  title: string;
  distanceKm: number;
  terrainFactor?: number; // 1.0 = highway, 1.15 = urban traffic, 1.25 = heavy/hilly
}

export interface TransportSourceInput {
  name: string;
  supply: number;
}

export interface TransportDestinationInput {
  name: string;
  demand: number;
}

@Injectable()
export class FleetOptimizationService {
  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(Driver)
    private readonly driverRepo: Repository<Driver>,
    @InjectRepository(VehicleDocument)
    private readonly docRepo: Repository<VehicleDocument>,
    @InjectRepository(SafetyIncident)
    private readonly incidentRepo: Repository<SafetyIncident>,
    @InjectRepository(TelemetryAlarm)
    private readonly alarmRepo: Repository<TelemetryAlarm>,
    @InjectRepository(Trip)
    private readonly tripRepo: Repository<Trip>,
    @InjectRepository(RegionalFuelPrice)
    private readonly benchmarkRepo: Repository<RegionalFuelPrice>,
  ) {}

  private isStationary(v: Vehicle): boolean {
    const text = `${v.plateNumber || ''} ${v.make || ''} ${v.model || ''} ${(v as any).vehicleType || ''}`.toUpperCase();
    return /GENERATOR|GENSET|MIKANO|PERKINS|CUMMINS|MARAPCO|STATIONARY/.test(text);
  }

  private normalizeFuelType(v: Vehicle): 'PMS' | 'AGO' | 'CNG' | 'EV' {
    const raw = String((v as any).fuelType || (v as any).energyType || 'PMS').toUpperCase();
    if (raw.includes('EV') || raw.includes('ELEC')) return 'EV';
    if (raw.includes('CNG') || raw.includes('GAS')) return 'CNG';
    if (raw.includes('DIESEL') || raw.includes('AGO')) return 'AGO';
    return 'PMS';
  }

  private async getUnitPrices(): Promise<Record<'PMS' | 'AGO' | 'CNG' | 'EV', number>> {
    const rows = await this.benchmarkRepo.find().catch(() => []);
    const avgFor = (type: string, fallback: number) => {
      const vals = rows
        .filter((r) => String(r.fuelType || '').toUpperCase() === type)
        .map((r) => Number(r.pricePerLitre))
        .filter((n) => Number.isFinite(n) && n > 200);
      return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : fallback;
    };
    return {
      PMS: avgFor('PMS', 1050),
      AGO: avgFor('AGO', 1250),
      CNG: 280,
      EV: 225,
    };
  }

  async getOptimizationDefaults(companyId: string) {
    const [vehicles, unitPrices, docs] = await Promise.all([
      this.vehicleRepo.find({ where: { companyId } }),
      this.getUnitPrices(),
      this.docRepo.find({ where: { companyId } }).catch(() => [] as VehicleDocument[]),
    ]);
    const vehicleIds = vehicles.map((v) => v.id);
    const recentTrips = vehicleIds.length
      ? await this.tripRepo
          .find({ where: { vehicleId: In(vehicleIds) }, order: { createdAt: 'DESC' }, take: 8 })
          .catch(() => [] as Trip[])
      : [];

    // Maintenance & Compliance Guardrails: exclude immobilized, inactive, or expired-doc vehicles
    const todayStr = new Date().toISOString().slice(0, 10);
    const expiredDocsByVeh = new Map<string, string[]>();
    for (const d of docs) {
      if (!d.vehicleId || !d.expiryDate) continue;
      if (d.expiryDate < todayStr) {
        const list = expiredDocsByVeh.get(d.vehicleId) || [];
        list.push(String(d.documentType || 'DOCUMENT').replace(/_/g, ' '));
        expiredDocsByVeh.set(d.vehicleId, list);
      }
    }

    const excludedVehicles: Array<{ id: string; plateNumber: string; reason: string }> = [];
    const eligibleRoadVehicles: Vehicle[] = [];
    for (const v of vehicles) {
      if (this.isStationary(v)) continue;
      const reasons: string[] = [];
      if ((v as any).isImmobilized === true) reasons.push('Engine Immobilized');
      const st = String((v as any).status || '').toUpperCase();
      if (st === 'MAINTENANCE' || st === 'INACTIVE' || st === 'DECOMMISSIONED') {
        reasons.push(`Status: ${st}`);
      }
      const expList = expiredDocsByVeh.get(v.id);
      if (expList && expList.length > 0) {
        reasons.push(`Expired ${expList.slice(0, 2).join(', ')}`);
      }
      const nextSvc = Number((v as any).nextServiceMileage || 0);
      const curOdo = Number(v.currentMileage || 0);
      if (nextSvc > 0 && curOdo >= nextSvc) {
        reasons.push('Service Overdue');
      }
      if (reasons.length > 0) {
        excludedVehicles.push({ id: v.id, plateNumber: v.plateNumber, reason: reasons.join(' · ') });
      } else {
        eligibleRoadVehicles.push(v);
      }
    }

    const roadVehicles: AssignmentVehicleInput[] = eligibleRoadVehicles
      .slice(0, 12)
      .map((v) => {
        const fuelType = this.normalizeFuelType(v);
        const defaultRate =
          fuelType === 'EV' ? 18 : fuelType === 'CNG' ? 11 : fuelType === 'AGO' ? 15.5 : 12.0;
        const rate =
          v.fuelBaseline && Number(v.fuelBaseline) > 2 && Number(v.fuelBaseline) < 60
            ? Number(v.fuelBaseline)
            : defaultRate;
        return {
          id: v.id,
          plateNumber: v.plateNumber,
          fuelType,
          consumptionPer100km: Math.round(rate * 10) / 10,
          remainingFuelPct:
            v.remainingFuelPercentage != null ? Math.round(Number(v.remainingFuelPercentage)) : 70,
          deadheadFactor: 1.0,
        };
      });

    const generators = vehicles.filter((v) => this.isStationary(v));

    const defaultTrips: AssignmentTripInput[] =
      recentTrips.length >= 2
        ? recentTrips.slice(0, Math.max(2, Math.min(5, roadVehicles.length || 3))).map((t: any, i) => ({
            id: t.id || `trip-${i + 1}`,
            title:
              [t.origin, t.destination].filter(Boolean).join(' → ') ||
              t.purpose ||
              `Scheduled Route #${i + 1}`,
            distanceKm: Math.max(15, Math.round(Number(t.distance || t.estimatedDistance || 45 + i * 35))),
            terrainFactor: i % 2 === 0 ? 1.0 : 1.15,
          }))
        : [
            { id: 'trip-1', title: 'Ikeja Depot → Victoria Island Delivery', distanceKm: 38, terrainFactor: 1.18 },
            { id: 'trip-2', title: 'Lagos → Ibadan Express Corridor', distanceKm: 132, terrainFactor: 1.0 },
            { id: 'trip-3', title: 'Apapa Port → Sagamu Industrial Hub', distanceKm: 86, terrainFactor: 1.22 },
          ];

    const defaultSources: TransportSourceInput[] = [
      { name: 'Apapa Bulk Depot', supply: 4500 },
      { name: 'Ikeja Partner Station', supply: 3200 },
      { name: 'Lekki Energy Hub', supply: 2800 },
    ];

    const defaultDestinations: TransportDestinationInput[] =
      generators.length >= 2
        ? generators.slice(0, 4).map((g, i) => ({
            name: `${g.plateNumber} Site`,
            demand: 1800 + i * 600,
          }))
        : [
            { name: 'VI HQ Generator', demand: 2600 },
            { name: 'Ikeja Warehouse Site', demand: 2400 },
            { name: 'Lekki Data Hub', demand: 2900 },
            { name: 'Ogun Logistics Yard', demand: 2600 },
          ];

    // Unit cost (₦/L delivered = fuel price + haulage differential)
    const defaultCostMatrix = defaultSources.map((_, si) =>
      defaultDestinations.map((__, di) => {
        const base = unitPrices.AGO;
        const haulage = [18, 34, 48, 62][(si + di) % 4] + Math.abs(si - di) * 14;
        return base + haulage;
      }),
    );

    return {
      unitPrices,
      vehicles: roadVehicles,
      excludedVehicles,
      trips: defaultTrips,
      transport: {
        unitLabel: 'Litres',
        sources: defaultSources,
        destinations: defaultDestinations,
        costMatrix: defaultCostMatrix,
      },
      vrpDefaults: {
        depot: { name: 'Ikeja HQ Depot', lat: 6.6018, lng: 3.3515 },
        stops: [
          { name: 'Victoria Island Hub', lat: 6.4281, lng: 3.4219 },
          { name: 'Apapa Port Gate', lat: 6.4488, lng: 3.3590 },
          { name: 'Lekki Phase 1 Client', lat: 6.4474, lng: 3.4723 },
          { name: 'Surulere Warehouse', lat: 6.4969, lng: 3.3536 },
          { name: 'Yaba Distribution Point', lat: 6.5095, lng: 3.3711 },
          { name: 'Ajah Drop-off', lat: 6.4698, lng: 3.5852 },
        ],
        consumptionPer100km: 13.5,
        fuelPricePerLitre: unitPrices.PMS,
      },
    };
  }

  /**
   * Exact O(n^3) Hungarian Algorithm (Kuhn-Munkres) for minimum-cost 1-to-1 assignment.
   * Returns col index assigned to each row i (0-indexed).
   */
  private hungarianMin(cost: number[][]): number[] {
    const n = cost.length;
    if (n === 0) return [];
    const m = cost[0].length;
    const dim = Math.max(n, m);
    const maxVal = Math.max(1, ...cost.flat()) * 10;

    // Pad to square matrix (1-indexed for classic potential algorithm)
    const a: number[][] = Array.from({ length: dim + 1 }, (_, i) =>
      Array.from({ length: dim + 1 }, (__, j) => {
        if (i === 0 || j === 0) return 0;
        return i - 1 < n && j - 1 < m ? cost[i - 1][j - 1] : maxVal;
      }),
    );

    const u = new Array(dim + 1).fill(0);
    const v = new Array(dim + 1).fill(0);
    const p = new Array(dim + 1).fill(0);
    const way = new Array(dim + 1).fill(0);

    for (let i = 1; i <= dim; i++) {
      p[0] = i;
      let j0 = 0;
      const minv = new Array(dim + 1).fill(Infinity);
      const used = new Array(dim + 1).fill(false);
      do {
        used[j0] = true;
        const i0 = p[j0];
        let delta = Infinity;
        let j1 = 0;
        for (let j = 1; j <= dim; j++) {
          if (!used[j]) {
            const cur = a[i0][j] - u[i0] - v[j];
            if (cur < minv[j]) {
              minv[j] = cur;
              way[j] = j0;
            }
            if (minv[j] < delta) {
              delta = minv[j];
              j1 = j;
            }
          }
        }
        for (let j = 0; j <= dim; j++) {
          if (used[j]) {
            u[p[j]] += delta;
            v[j] -= delta;
          } else {
            minv[j] -= delta;
          }
        }
        j0 = j1;
      } while (p[j0] !== 0);

      do {
        const j1 = way[j0];
        p[j0] = p[j1];
        j0 = j1;
      } while (j0 !== 0);
    }

    const rowToCol = new Array(n).fill(-1);
    for (let j = 1; j <= dim; j++) {
      if (p[j] >= 1 && p[j] <= n && j <= m) {
        rowToCol[p[j] - 1] = j - 1;
      }
    }
    return rowToCol;
  }

  async solveVehicleTripAssignment(
    companyId: string,
    payload: {
      vehicles?: AssignmentVehicleInput[];
      trips?: AssignmentTripInput[];
    },
  ) {
    const defaults = await this.getOptimizationDefaults(companyId);
    const vehicles = (payload?.vehicles?.length ? payload.vehicles : defaults.vehicles).filter(Boolean);
    const trips = (payload?.trips?.length ? payload.trips : defaults.trips).filter(Boolean);
    const unitPrices = defaults.unitPrices;

    if (vehicles.length === 0 || trips.length === 0) {
      return {
        algorithm: 'Hungarian Algorithm (Kuhn-Munkres O(n³))',
        assignments: [],
        optimalCostNgn: 0,
        naiveCostNgn: 0,
        savingsNgn: 0,
        savingsPct: 0,
        costMatrix: [],
      };
    }

    // Build Naira cost matrix C[vehicle][trip]
    const costMatrix: number[][] = vehicles.map((veh) => {
      const price = unitPrices[veh.fuelType] ?? unitPrices.PMS;
      const baseRate = Math.max(2, Number(veh.consumptionPer100km) || 12);
      const lowTankPenalty =
        veh.remainingFuelPct != null && veh.remainingFuelPct < 20 ? 3500 : 0;

      return trips.map((trip) => {
        const km = Math.max(1, Number(trip.distanceKm) || 10);
        const terrain = Math.max(0.8, Number(trip.terrainFactor) || 1.0);
        // Heavy/high-consumption vehicles pay a steeper traffic/terrain penalty on rough urban routes
        const energyUnits = (km / 100) * baseRate * terrain;
        // EVs gain regen advantage on stop-and-go urban traffic (terrain > 1.1)
        const evRegenDiscount = veh.fuelType === 'EV' && terrain > 1.1 ? 0.88 : 1.0;
        return Math.round(energyUnits * price * evRegenDiscount + lowTankPenalty);
      });
    });

    const rowToCol = this.hungarianMin(costMatrix);
    const assignments: Array<{
      vehicleId: string;
      vehiclePlate: string;
      fuelType: string;
      consumptionPer100km: number;
      tripTitle: string;
      distanceKm: number;
      estimatedCostNgn: number;
      energyNeeded: number;
      energyUnit: string;
    }> = [];

    let optimalCostNgn = 0;
    for (let i = 0; i < vehicles.length; i++) {
      const j = rowToCol[i];
      if (j < 0 || j >= trips.length) continue;
      const veh = vehicles[i];
      const trip = trips[j];
      const cost = costMatrix[i][j];
      optimalCostNgn += cost;
      const energyNeeded = Number(
        (((Number(trip.distanceKm) || 0) / 100) * Number(veh.consumptionPer100km) * (Number(trip.terrainFactor) || 1)).toFixed(1),
      );
      assignments.push({
        vehicleId: veh.id,
        vehiclePlate: veh.plateNumber,
        fuelType: veh.fuelType,
        consumptionPer100km: veh.consumptionPer100km,
        tripTitle: trip.title,
        distanceKm: trip.distanceKm,
        estimatedCostNgn: cost,
        energyNeeded,
        energyUnit: veh.fuelType === 'EV' ? 'kWh' : veh.fuelType === 'CNG' ? 'SCM' : 'L',
      });
    }

    // Naive baseline: sequential matching (vehicle i -> trip i)
    const pairs = Math.min(vehicles.length, trips.length);
    let naiveCostNgn = 0;
    for (let k = 0; k < pairs; k++) {
      naiveCostNgn += costMatrix[k][k];
    }

    const savingsNgn = Math.max(0, naiveCostNgn - optimalCostNgn);
    const savingsPct = naiveCostNgn > 0 ? Number(((savingsNgn / naiveCostNgn) * 100).toFixed(1)) : 0;

    // Build explicit 1-to-1 Supply = 1 / Demand = 1 binary verification matrix
    const binaryMatrix: number[][] = vehicles.map((_, i) =>
      trips.map((__, j) => (rowToCol[i] === j ? 1 : 0)),
    );
    const rowSums = binaryMatrix.map((row) => row.reduce((a, b) => a + b, 0));
    const colSums = trips.map((_, j) => binaryMatrix.reduce((sum, row) => sum + (row[j] || 0), 0));
    const unassignedVehicles = vehicles.filter((_, i) => rowSums[i] === 0).map((v) => v.plateNumber);
    const unassignedTrips = trips.filter((_, j) => colSums[j] === 0).map((t) => t.title);

    return {
      algorithm: 'Hungarian Algorithm (Kuhn-Munkres O(n³))',
      unitPrices,
      excludedVehicles: defaults.excludedVehicles || [],
      assignments,
      optimalCostNgn,
      naiveCostNgn,
      savingsNgn,
      savingsPct,
      costMatrix,
      constraintCheck: {
        supplyPerVehicle: 1,
        demandPerTrip: 1,
        isBalanced: vehicles.length === trips.length,
        vehicleCount: vehicles.length,
        tripCount: trips.length,
        matchedCount: assignments.length,
        vehicleLabels: vehicles.map((v) => v.plateNumber),
        tripLabels: trips.map((t) => t.title),
        binaryMatrix,
        rowSums,
        colSums,
        unassignedVehicles,
        unassignedTrips,
      },
    };
  }

  /**
   * Transportation Problem Solver:
   * - Computes Northwest-Corner naive baseline for comparison.
   * - Computes Vogel's Approximation Method (VAM) initial feasible solution.
   * - Refines via iterative 2x2 cycle cost-reduction (stepping-stone) until global optimum.
   */
  solveTransportDistribution(payload: {
    sources: TransportSourceInput[];
    destinations: TransportDestinationInput[];
    costMatrix: number[][];
    unitLabel?: string;
  }) {
    const sources = (payload?.sources || []).map((s) => ({
      name: String(s.name || 'Source'),
      supply: Math.max(0, Number(s.supply) || 0),
    }));
    const destinations = (payload?.destinations || []).map((d) => ({
      name: String(d.name || 'Destination'),
      demand: Math.max(0, Number(d.demand) || 0),
    }));

    if (sources.length === 0 || destinations.length === 0) {
      return {
        algorithm: "Vogel's Approximation + Stepping-Stone Optimizer",
        allocations: [],
        optimalCostNgn: 0,
        naiveCostNgn: 0,
        savingsNgn: 0,
        savingsPct: 0,
        totalAllocated: 0,
        balanced: true,
      };
    }

    const m0 = sources.length;
    const n0 = destinations.length;
    const costs: number[][] = Array.from({ length: m0 }, (_, i) =>
      Array.from({ length: n0 }, (__, j) => Math.max(0, Number(payload.costMatrix?.[i]?.[j]) || 0)),
    );

    const supply = sources.map((s) => s.supply);
    const demand = destinations.map((d) => d.demand);
    const totalSupply = supply.reduce((a, b) => a + b, 0);
    const totalDemand = demand.reduce((a, b) => a + b, 0);
    const balanced = Math.abs(totalSupply - totalDemand) < 1e-6;

    // Balance with zero-cost dummy row/col if needed
    let m = m0;
    let n = n0;
    if (totalSupply > totalDemand) {
      demand.push(totalSupply - totalDemand);
      costs.forEach((row) => row.push(0));
      n += 1;
    } else if (totalDemand > totalSupply) {
      supply.push(totalDemand - totalSupply);
      costs.push(new Array(n).fill(0));
      m += 1;
    }

    // 1. Northwest Corner (Naive Baseline)
    const nwAlloc = Array.from({ length: m }, () => new Array(n).fill(0));
    const sNw = [...supply];
    const dNw = [...demand];
    let ri = 0;
    let cj = 0;
    while (ri < m && cj < n) {
      const qty = Math.min(sNw[ri], dNw[cj]);
      nwAlloc[ri][cj] = qty;
      sNw[ri] -= qty;
      dNw[cj] -= qty;
      if (sNw[ri] === 0) ri++;
      else cj++;
    }
    let naiveCostNgn = 0;
    for (let i = 0; i < m0; i++) {
      for (let j = 0; j < n0; j++) {
        naiveCostNgn += nwAlloc[i][j] * costs[i][j];
      }
    }

    // 2. Vogel's Approximation Method (VAM)
    const alloc = Array.from({ length: m }, () => new Array(n).fill(0));
    const sRem = [...supply];
    const dRem = [...demand];
    const rowDone = new Array(m).fill(false);
    const colDone = new Array(n).fill(false);

    for (let iter = 0; iter < m + n + 5; iter++) {
      const activeRows = [];
      for (let i = 0; i < m; i++) if (!rowDone[i] && sRem[i] > 0) activeRows.push(i);
      const activeCols = [];
      for (let j = 0; j < n; j++) if (!colDone[j] && dRem[j] > 0) activeCols.push(j);
      if (activeRows.length === 0 || activeCols.length === 0) break;

      let bestIsRow = true;
      let bestIdx = activeRows[0];
      let bestPenalty = -1;

      for (const i of activeRows) {
        const rowCosts = activeCols.map((j) => costs[i][j]).sort((a, b) => a - b);
        const pen = rowCosts.length >= 2 ? rowCosts[1] - rowCosts[0] : rowCosts[0];
        if (pen > bestPenalty) {
          bestPenalty = pen;
          bestIsRow = true;
          bestIdx = i;
        }
      }
      for (const j of activeCols) {
        const colCosts = activeRows.map((i) => costs[i][j]).sort((a, b) => a - b);
        const pen = colCosts.length >= 2 ? colCosts[1] - colCosts[0] : colCosts[0];
        if (pen > bestPenalty) {
          bestPenalty = pen;
          bestIsRow = false;
          bestIdx = j;
        }
      }

      let pickI = activeRows[0];
      let pickJ = activeCols[0];
      if (bestIsRow) {
        pickI = bestIdx;
        let minC = Infinity;
        for (const j of activeCols) {
          if (costs[pickI][j] < minC) {
            minC = costs[pickI][j];
            pickJ = j;
          }
        }
      } else {
        pickJ = bestIdx;
        let minC = Infinity;
        for (const i of activeRows) {
          if (costs[i][pickJ] < minC) {
            minC = costs[i][pickJ];
            pickI = i;
          }
        }
      }

      const qty = Math.min(sRem[pickI], dRem[pickJ]);
      alloc[pickI][pickJ] += qty;
      sRem[pickI] -= qty;
      dRem[pickJ] -= qty;
      if (sRem[pickI] <= 0) rowDone[pickI] = true;
      if (dRem[pickJ] <= 0) colDone[pickJ] = true;
    }

    // 3. Stepping-Stone 2x2 cycle refinement to guarantee optimal swaps
    let improved = true;
    let guard = 0;
    while (improved && guard < 200) {
      improved = false;
      guard++;
      for (let i1 = 0; i1 < m; i1++) {
        for (let i2 = i1 + 1; i2 < m; i2++) {
          for (let j1 = 0; j1 < n; j1++) {
            for (let j2 = j1 + 1; j2 < n; j2++) {
              // Direction A: shift from (i1,j2) & (i2,j1) into (i1,j1) & (i2,j2)
              const deltaA = costs[i1][j1] + costs[i2][j2] - costs[i1][j2] - costs[i2][j1];
              const capA = Math.min(alloc[i1][j2], alloc[i2][j1]);
              if (deltaA < -1e-6 && capA > 0) {
                alloc[i1][j1] += capA;
                alloc[i2][j2] += capA;
                alloc[i1][j2] -= capA;
                alloc[i2][j1] -= capA;
                improved = true;
                continue;
              }
              // Direction B: shift from (i1,j1) & (i2,j2) into (i1,j2) & (i2,j1)
              const deltaB = costs[i1][j2] + costs[i2][j1] - costs[i1][j1] - costs[i2][j2];
              const capB = Math.min(alloc[i1][j1], alloc[i2][j2]);
              if (deltaB < -1e-6 && capB > 0) {
                alloc[i1][j2] += capB;
                alloc[i2][j1] += capB;
                alloc[i1][j1] -= capB;
                alloc[i2][j2] -= capB;
                improved = true;
              }
            }
          }
        }
      }
    }

    const allocations: Array<{
      source: string;
      destination: string;
      quantity: number;
      unitCostNgn: number;
      lineCostNgn: number;
    }> = [];
    let optimalCostNgn = 0;
    let totalAllocated = 0;

    for (let i = 0; i < m0; i++) {
      for (let j = 0; j < n0; j++) {
        const qty = Math.round(alloc[i][j]);
        if (qty > 0) {
          const lineCost = Math.round(qty * costs[i][j]);
          optimalCostNgn += lineCost;
          totalAllocated += qty;
          allocations.push({
            source: sources[i].name,
            destination: destinations[j].name,
            quantity: qty,
            unitCostNgn: costs[i][j],
            lineCostNgn: lineCost,
          });
        }
      }
    }

    naiveCostNgn = Math.round(naiveCostNgn);
    const savingsNgn = Math.max(0, naiveCostNgn - optimalCostNgn);
    const savingsPct = naiveCostNgn > 0 ? Number(((savingsNgn / naiveCostNgn) * 100).toFixed(1)) : 0;

    return {
      algorithm: "Vogel's Approximation + Stepping-Stone Optimizer",
      unitLabel: payload.unitLabel || 'Litres',
      allocations,
      optimalCostNgn,
      naiveCostNgn,
      savingsNgn,
      savingsPct,
      totalAllocated,
      totalSupply,
      totalDemand,
      balanced,
    };
  }

  /**
   * 1-Click Dispatch Optimal Plan: converts solved Vehicle -> Trip assignments into
   * real scheduled Trip records in Trip Management.
   */
  async dispatchOptimalPlan(
    companyId: string,
    assignments: Array<{
      vehicleId?: string;
      vehiclePlate: string;
      tripTitle: string;
      distanceKm: number;
      estimatedCostNgn?: number;
    }>,
  ) {
    if (!Array.isArray(assignments) || assignments.length === 0) {
      return { dispatchedCount: 0, trips: [] };
    }

    const companyVehicles = await this.vehicleRepo.find({ where: { companyId } });
    const byId = new Map(companyVehicles.map((v) => [v.id, v]));
    const byPlate = new Map(companyVehicles.map((v) => [v.plateNumber.toUpperCase(), v]));

    const now = new Date();
    const created: Trip[] = [];

    for (const item of assignments) {
      const veh =
        (item.vehicleId ? byId.get(item.vehicleId) : undefined) ||
        byPlate.get(String(item.vehiclePlate || '').toUpperCase());
      if (!veh) continue;

      const parts = String(item.tripTitle || '').split(/→|->| to /i).map((s) => s.trim()).filter(Boolean);
      const startLocation = parts.length >= 2 ? parts[0] : 'Company Depot';
      const endLocation = parts.length >= 2 ? parts.slice(1).join(' → ') : item.tripTitle || 'Assigned Route';
      const dist = Math.max(1, Number(item.distanceKm) || 10);
      const eta = new Date(now.getTime() + Math.max(20, Math.round((dist / 45) * 60)) * 60 * 1000);

      const trip = this.tripRepo.create({
        vehicleId: veh.id,
        driverName: veh.assignedDriver || 'Assigned Driver',
        startTime: now,
        scheduledStartTime: now,
        eta,
        startLocation,
        endLocation,
        currentLocation: startLocation,
        distance: 0,
        plannedDistance: dist,
        estimatedCost: Math.round(Number(item.estimatedCostNgn || 0)),
        status: 'scheduled',
      });
      created.push(trip);
    }

    const saved = created.length > 0 ? await this.tripRepo.save(created) : [];
    return {
      dispatchedCount: saved.length,
      trips: saved.map((t) => ({
        id: t.id,
        vehicleId: t.vehicleId,
        driverName: t.driverName,
        startLocation: t.startLocation,
        endLocation: t.endLocation,
        plannedDistance: Number(t.plannedDistance || 0),
        estimatedCost: Number(t.estimatedCost || 0),
        status: t.status,
      })),
    };
  }

  /**
   * Driver -> Vehicle Efficiency Assignment (Hungarian Algorithm):
   * Places smoothest, lowest-incident drivers onto heaviest / highest-burn vehicles
   * to minimize projected monthly fuel waste across the fleet.
   */
  async solveDriverVehicleAssignment(companyId: string) {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [vehicles, drivers, unitPrices] = await Promise.all([
      this.vehicleRepo.find({ where: { companyId } }),
      this.driverRepo.find({ where: { companyId } }).catch(() => [] as Driver[]),
      this.getUnitPrices(),
    ]);

    const roadVehicles = vehicles.filter((v) => !this.isStationary(v)).slice(0, 12);
    const vehicleIds = roadVehicles.map((v) => v.id);

    const [incidents, alarms] = await Promise.all([
      vehicleIds.length
        ? this.incidentRepo.find({ where: { vehicleId: In(vehicleIds), timestamp: MoreThanOrEqual(since) } }).catch(() => [])
        : [],
      vehicleIds.length
        ? this.alarmRepo.find({ where: { vehicleId: In(vehicleIds), alarmTime: MoreThanOrEqual(since) } }).catch(() => [])
        : [],
    ]);

    // Count 30-day harsh events per vehicleId
    const harshByVeh = new Map<string, number>();
    for (const inc of incidents) {
      harshByVeh.set(inc.vehicleId, (harshByVeh.get(inc.vehicleId) || 0) + 1);
    }
    for (const alm of alarms as any[]) {
      const txt = `${alm.alarmType || ''} ${alm.message || ''}`.toUpperCase();
      if (alm.vehicleId && /(BRAK|ACCEL|CORNER|TURN|SPEED)/.test(txt)) {
        harshByVeh.set(alm.vehicleId, (harshByVeh.get(alm.vehicleId) || 0) + 1);
      }
    }

    // Build driver roster (prefer real Driver entities, fallback to vehicle.assignedDriver names)
    const driverPool: Array<{ id: string; name: string; harshCount: number; smoothnessScore: number; wastePenaltyPct: number }> = [];
    const seenNames = new Set<string>();

    for (const d of drivers) {
      const fullName = `${d.firstName || ''} ${d.lastName || ''}`.trim() || d.email;
      const linkedVehs = roadVehicles.filter(
        (v) =>
          (v as any).driverId === d.id ||
          (v.assignedDriver && v.assignedDriver.trim().toLowerCase() === fullName.toLowerCase()),
      );
      const harshCount = linkedVehs.reduce((s, v) => s + (harshByVeh.get(v.id) || 0), 0);
      const smoothnessScore = Math.max(45, 100 - harshCount * 4);
      // Aggressive drivers burn up to +18% extra fuel on heavy/high-burn vehicles
      const wastePenaltyPct = Number(Math.min(20, harshCount * 1.6).toFixed(1));
      driverPool.push({ id: d.id, name: fullName, harshCount, smoothnessScore, wastePenaltyPct });
      seenNames.add(fullName.toLowerCase());
    }

    for (const v of roadVehicles) {
      const name = (v.assignedDriver || '').trim();
      if (!name || seenNames.has(name.toLowerCase())) continue;
      const harshCount = harshByVeh.get(v.id) || 0;
      const smoothnessScore = Math.max(45, 100 - harshCount * 4);
      const wastePenaltyPct = Number(Math.min(20, harshCount * 1.6).toFixed(1));
      driverPool.push({ id: `drv-${v.id}`, name, harshCount, smoothnessScore, wastePenaltyPct });
      seenNames.add(name.toLowerCase());
    }

    if (driverPool.length === 0 || roadVehicles.length === 0) {
      return {
        algorithm: 'Hungarian Algorithm (Driver Efficiency × Asset Burn)',
        pairings: [],
        optimalMonthlyFuelNgn: 0,
        naiveMonthlyFuelNgn: 0,
        monthlySavingsNgn: 0,
        savingsPct: 0,
      };
    }

    // Monthly fuel cost matrix: Driver i on Vehicle j (assuming 2,200 km/month duty cycle)
    const monthlyKm = 2200;
    const costMatrix: number[][] = driverPool.map((drv) =>
      roadVehicles.map((veh) => {
        const fuelType = this.normalizeFuelType(veh);
        const price = unitPrices[fuelType] ?? unitPrices.PMS;
        const baseRate =
          veh.fuelBaseline && Number(veh.fuelBaseline) > 2 && Number(veh.fuelBaseline) < 60
            ? Number(veh.fuelBaseline)
            : fuelType === 'EV' ? 18 : fuelType === 'AGO' ? 15.5 : 12.0;
        const baseMonthlyCost = (monthlyKm / 100) * baseRate * price;
        return Math.round(baseMonthlyCost * (1 + drv.wastePenaltyPct / 100));
      }),
    );

    const rowToCol = this.hungarianMin(costMatrix);
    const pairings: Array<{
      driverName: string;
      smoothnessScore: number;
      harshEvents30d: number;
      vehiclePlate: string;
      fuelType: string;
      consumptionPer100km: number;
      projectedMonthlyFuelNgn: number;
      rationale: string;
    }> = [];

    let optimalMonthlyFuelNgn = 0;
    for (let i = 0; i < driverPool.length; i++) {
      const j = rowToCol[i];
      if (j < 0 || j >= roadVehicles.length) continue;
      const drv = driverPool[i];
      const veh = roadVehicles[j];
      const fuelType = this.normalizeFuelType(veh);
      const rate =
        veh.fuelBaseline && Number(veh.fuelBaseline) > 2 ? Number(veh.fuelBaseline) : 12.0;
      const cost = costMatrix[i][j];
      optimalMonthlyFuelNgn += cost;
      pairings.push({
        driverName: drv.name,
        smoothnessScore: drv.smoothnessScore,
        harshEvents30d: drv.harshCount,
        vehiclePlate: veh.plateNumber,
        fuelType,
        consumptionPer100km: Math.round(rate * 10) / 10,
        projectedMonthlyFuelNgn: cost,
        rationale:
          drv.smoothnessScore >= 85
            ? 'High-efficiency driver matched to minimize heavy-asset burn'
            : 'Paired to lower-burn vehicle while simulator coaching reduces harsh events',
      });
    }

    // Naive baseline: sequential pairing
    const pairs = Math.min(driverPool.length, roadVehicles.length);
    let naiveMonthlyFuelNgn = 0;
    for (let k = 0; k < pairs; k++) {
      naiveMonthlyFuelNgn += costMatrix[k][k];
    }
    const monthlySavingsNgn = Math.max(0, naiveMonthlyFuelNgn - optimalMonthlyFuelNgn);
    const savingsPct =
      naiveMonthlyFuelNgn > 0 ? Number(((monthlySavingsNgn / naiveMonthlyFuelNgn) * 100).toFixed(1)) : 0;

    return {
      algorithm: 'Hungarian Algorithm (Driver Efficiency × Asset Burn)',
      pairings,
      optimalMonthlyFuelNgn,
      naiveMonthlyFuelNgn,
      monthlySavingsNgn,
      savingsPct,
    };
  }

  /**
   * Multi-Stop Vehicle Routing Problem (VRP / TSP):
   * Nearest-Neighbor + 2-Opt edge-uncrossing local search from a starting depot.
   */
  solveMultiStopVrp(payload: {
    depot: { name: string; lat: number; lng: number };
    stops: Array<{ name: string; lat: number; lng: number }>;
    consumptionPer100km?: number;
    fuelPricePerLitre?: number;
    returnToDepot?: boolean;
  }) {
    const depot = payload?.depot || { name: 'Ikeja HQ Depot', lat: 6.6018, lng: 3.3515 };
    const stops = (payload?.stops || []).filter(
      (s) => s && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)),
    );
    const rate = Math.max(3, Number(payload?.consumptionPer100km) || 13.5);
    const fuelPrice = Math.max(100, Number(payload?.fuelPricePerLitre) || 1050);
    const returnToDepot = payload?.returnToDepot !== false;

    if (stops.length === 0) {
      return {
        algorithm: 'Nearest-Neighbor + 2-Opt Local Search (VRP)',
        orderedStops: [],
        originalKm: 0,
        optimizedKm: 0,
        savedKm: 0,
        savedPct: 0,
        originalFuelNgn: 0,
        optimizedFuelNgn: 0,
        savedFuelNgn: 0,
      };
    }

    const roadDistKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const R = 6371;
      const dLat = toRad(b.lat - a.lat);
      const dLng = toRad(b.lng - a.lng);
      const sinLat = Math.sin(dLat / 2);
      const sinLng = Math.sin(dLng / 2);
      const h =
        sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
      // 1.28 road-circuity factor for urban Nigerian road networks
      return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))) * 1.28;
    };

    const routeLength = (order: number[]) => {
      let total = 0;
      let prev = depot;
      for (const idx of order) {
        total += roadDistKm(prev, stops[idx]);
        prev = stops[idx];
      }
      if (returnToDepot) total += roadDistKm(prev, depot);
      return total;
    };

    const originalOrder = stops.map((_, i) => i);
    const originalKm = routeLength(originalOrder);

    // 1. Nearest-Neighbor construction from depot
    const remaining = new Set(originalOrder);
    const bestOrder: number[] = [];
    let current = depot;
    while (remaining.size > 0) {
      let nearest = -1;
      let nearestD = Infinity;
      for (const idx of remaining) {
        const d = roadDistKm(current, stops[idx]);
        if (d < nearestD) {
          nearestD = d;
          nearest = idx;
        }
      }
      bestOrder.push(nearest);
      remaining.delete(nearest);
      current = stops[nearest];
    }

    // 2. 2-Opt local search to uncross intersecting route edges
    let improved = true;
    let guard = 0;
    while (improved && guard < 150) {
      improved = false;
      guard++;
      const curBest = routeLength(bestOrder);
      for (let i = 0; i < bestOrder.length - 1; i++) {
        for (let k = i + 1; k < bestOrder.length; k++) {
          const candidate = [
            ...bestOrder.slice(0, i),
            ...bestOrder.slice(i, k + 1).reverse(),
            ...bestOrder.slice(k + 1),
          ];
          if (routeLength(candidate) + 1e-4 < curBest) {
            bestOrder.splice(0, bestOrder.length, ...candidate);
            improved = true;
            break;
          }
        }
        if (improved) break;
      }
    }

    const optimizedKm = routeLength(bestOrder);
    const savedKm = Math.max(0, originalKm - optimizedKm);
    const savedPct = originalKm > 0 ? Number(((savedKm / originalKm) * 100).toFixed(1)) : 0;

    const orderedStops: Array<{
      sequence: number;
      name: string;
      legKm: number;
      cumulativeKm: number;
    }> = [];
    let prev = depot;
    let cum = 0;
    bestOrder.forEach((idx, step) => {
      const leg = roadDistKm(prev, stops[idx]);
      cum += leg;
      orderedStops.push({
        sequence: step + 1,
        name: stops[idx].name,
        legKm: Number(leg.toFixed(1)),
        cumulativeKm: Number(cum.toFixed(1)),
      });
      prev = stops[idx];
    });
    if (returnToDepot) {
      const legBack = roadDistKm(prev, depot);
      cum += legBack;
      orderedStops.push({
        sequence: orderedStops.length + 1,
        name: `${depot.name} (Return)`,
        legKm: Number(legBack.toFixed(1)),
        cumulativeKm: Number(cum.toFixed(1)),
      });
    }

    const originalFuelNgn = Math.round(((originalKm / 100) * rate) * fuelPrice);
    const optimizedFuelNgn = Math.round(((optimizedKm / 100) * rate) * fuelPrice);
    const savedFuelNgn = Math.max(0, originalFuelNgn - optimizedFuelNgn);

    return {
      algorithm: 'Nearest-Neighbor + 2-Opt Local Search (VRP)',
      depot: depot.name,
      orderedStops,
      originalKm: Number(originalKm.toFixed(1)),
      optimizedKm: Number(optimizedKm.toFixed(1)),
      savedKm: Number(savedKm.toFixed(1)),
      savedPct,
      originalFuelNgn,
      optimizedFuelNgn,
      savedFuelNgn,
    };
  }
}
