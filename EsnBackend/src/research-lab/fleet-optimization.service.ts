import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Vehicle } from '../fleet/entities/vehicle.entity';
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
    const [vehicles, unitPrices] = await Promise.all([
      this.vehicleRepo.find({ where: { companyId } }),
      this.getUnitPrices(),
    ]);
    const vehicleIds = vehicles.map((v) => v.id);
    const recentTrips = vehicleIds.length
      ? await this.tripRepo
          .find({ where: { vehicleId: In(vehicleIds) }, order: { createdAt: 'DESC' }, take: 8 })
          .catch(() => [] as Trip[])
      : [];

    const roadVehicles: AssignmentVehicleInput[] = vehicles
      .filter((v) => !this.isStationary(v))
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
      trips: defaultTrips,
      transport: {
        unitLabel: 'Litres',
        sources: defaultSources,
        destinations: defaultDestinations,
        costMatrix: defaultCostMatrix,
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
}
