/**
 * fuelConsumptionTracker.ts
 *
 * Derives a real-time fuel consumption rate (L/h) from timestamped fuel-level
 * snapshots stored in localStorage when the backend does not provide
 * `currentFuelConsumption`.
 *
 * Algorithm
 * ---------
 *  1. On every fetch, load the last snapshot for this vehicle.
 *  2. Compute litres from the current reading (prefer absolute litres; fall
 *     back to pct × tankCapacity).
 *  3. If enough time has elapsed (≥ MIN_INTERVAL_MS) calculate:
 *       rate = (prev_litres - curr_litres) / elapsed_hours
 *  4. Positive rate  → engine burning fuel, return the rate.
 *     Negative rate  → fuel increased (top-up) → reset snapshot, return null.
 *     Near-zero      → engine idle / parked, return 0.
 *  5. Replace the snapshot with the current reading when a new sample is due.
 *  6. If the snapshot is older than MAX_STALENESS_MS, discard and restart.
 */

const SNAPSHOT_PREFIX = 'esn_fuel_snap_';

/** Default commercial fleet tank capacity used when none is configured (litres). */
export const DEFAULT_TANK_CAPACITY_L = 60;

/** Minimum gap between two samples before we compute a new rate. */
const MIN_INTERVAL_MS = 60 * 1000; // 1 minute

/** Snapshots older than this are considered stale and discarded. */
const MAX_STALENESS_MS = 4 * 60 * 60 * 1000; // 4 hours

/** Ignore tiny fuel increases (< 1 L) caused by sensor noise / surface slope. */
const REFUEL_THRESHOLD_L = 1.0;

interface FuelSnapshot {
  litres: number;
  pct: number;
  timestamp: number; // epoch ms
  lastRate?: number | null;
}

/**
 * Returns a derived fuel-consumption rate in **L/h** for the given vehicle,
 * or `null` if there is not yet enough data to compute one.
 *
 * @param vehicleId       Unique vehicle identifier (used as localStorage key).
 * @param currentPct      Current fuel level as a percentage (0–100).
 * @param currentLitres   Current remaining fuel in litres (preferred over pct).
 * @param tankCapacity    Tank capacity in litres (falls back to DEFAULT_TANK_CAPACITY_L).
 */
export function getDerivedFuelConsumption(
  vehicleId: string,
  currentPct: number,
  currentLitres?: number | null,
  tankCapacity?: number | null,
): number | null {
  if (!vehicleId) return null;

  // ── Resolve absolute litres ────────────────────────────────────────────────
  let litres: number | null = null;
  const capacity = tankCapacity != null && tankCapacity > 0 ? tankCapacity : DEFAULT_TANK_CAPACITY_L;

  if (currentLitres != null && currentLitres > 0) {
    litres = currentLitres;
  } else if (currentPct != null && currentPct >= 0) {
    litres = (currentPct / 100) * capacity;
  }

  if (litres == null || litres < 0 || !isFinite(litres)) return null;

  const key = SNAPSHOT_PREFIX + vehicleId;
  const now = Date.now();
  const rawSnap = typeof window !== 'undefined' ? localStorage.getItem(key) : null;

  let derived: number | null = null;

  if (rawSnap) {
    try {
      const snap: FuelSnapshot = JSON.parse(rawSnap);
      const elapsedMs = now - snap.timestamp;
      const elapsedHours = elapsedMs / 3_600_000;

      if (elapsedMs >= MIN_INTERVAL_MS && elapsedMs <= MAX_STALENESS_MS) {
        const consumed = snap.litres - litres; // positive = fuel burned

        if (consumed > 0.05) {
          // Fuel decreased → normal consumption, capped to realistic max (50 L/h)
          derived = Math.min(consumed / elapsedHours, 50.0);
        } else if (consumed < -REFUEL_THRESHOLD_L) {
          // Fuel increased significantly → top-up event; reset baseline
          localStorage.setItem(key, JSON.stringify({ litres, pct: currentPct, timestamp: now, lastRate: null }));
          return null;
        } else {
          // Change is negligible (< 0.05 L) → engine idling or parked
          derived = 0;
        }

        // Advance snapshot with new reference and cached rate
        localStorage.setItem(key, JSON.stringify({
          litres,
          pct: currentPct,
          timestamp: now,
          lastRate: derived,
        }));
      } else if (elapsedMs > MAX_STALENESS_MS) {
        // Snapshot too old – restart with current baseline
        localStorage.setItem(key, JSON.stringify({ litres, pct: currentPct, timestamp: now, lastRate: null }));
        return null;
      } else {
        // Interval has not elapsed yet: return previously computed rate to prevent UI flickering
        return snap.lastRate ?? null;
      }
    } catch {
      localStorage.removeItem(key);
    }
  } else {
    // First time seeing vehicle – record baseline
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, JSON.stringify({ litres, pct: currentPct, timestamp: now, lastRate: null }));
    }
  }

  return derived;
}

/**
 * Derives an estimated baseline fuel consumption rate (in L/h) from vehicle capacity
 * and configured fuelBaseline when real-time delta is not yet available.
 */
export function deriveBaselineRatePerHour(
  tankCapacity?: number | null,
  fuelBaseline?: number | null,
): number {
  if (fuelBaseline != null && fuelBaseline > 0) {
    // If fuelBaseline is given in L/100km (e.g. 8.5), convert to average L/h assuming typical fleet 28 km/h:
    return parseFloat(((fuelBaseline * 28) / 100).toFixed(1));
  }
  const capacity = tankCapacity != null && tankCapacity > 0 ? tankCapacity : DEFAULT_TANK_CAPACITY_L;
  if (capacity >= 100) return 3.2; // heavy truck / large bus
  if (capacity >= 70) return 2.3;  // light commercial / SUV / Hilux (e.g. 70L tank)
  if (capacity >= 55) return 1.9;  // mid-size sedan / van
  return 1.6;                      // compact vehicle
}

/**
 * Resolves the best available fuel consumption for a vehicle:
 *  • Uses `apiConsumption` if the backend provides it.
 *  • Uses derived rate from localStorage snapshots if a live drop occurred.
 *  • Falls back to derived rate from vehicle fuel level and tank capacity so
 *    cards and telemetry don't show 0 when fuel percentage is available.
 */
export function resolveFuelConsumption(
  vehicleId: string,
  currentPct: number,
  currentLitres?: number | null,
  tankCapacity?: number | null,
  apiConsumption?: number | null,
  fuelBaseline?: number | null,
): number | null {
  if (apiConsumption != null && !isNaN(apiConsumption) && apiConsumption > 0) {
    return apiConsumption;
  }
  const live = getDerivedFuelConsumption(vehicleId, currentPct, currentLitres, tankCapacity);
  if (live != null && live > 0) return live;

  // If vehicle has fuel percentage, derive estimated consumption rate from capacity / baseline
  if (currentPct != null && currentPct > 0) {
    return deriveBaselineRatePerHour(tankCapacity, fuelBaseline);
  }

  return live;
}

/** Default fleet fuel baseline (L/100km) used when both fuelBaseline and tankCapacity are missing. */
export const DEFAULT_FUEL_BASELINE_L_PER_100KM = 12.0;

/**
 * Tank-class fallback baseline (L/100km) for Nigerian city driving when a vehicle
 * has no configured or learned fuelBaseline yet.
 */
export function fallbackBaselineLPer100Km(tankCapacity?: number | null): number {
  if (tankCapacity == null || !isFinite(tankCapacity) || tankCapacity <= 0) {
    return DEFAULT_FUEL_BASELINE_L_PER_100KM;
  }
  if (tankCapacity >= 90) return 20.0; // Full-size V8 SUV / heavy truck (e.g. LX 570, Range Rover)
  if (tankCapacity >= 70) return 15.5; // Mid-size SUV / pickup (e.g. Highlander, Hilux)
  if (tankCapacity >= 55) return 12.0; // Mid-size sedan / van (e.g. Camry)
  return 10.0; // Compact sedan (e.g. Corolla)
}

/**
 * Estimates remaining driving range in kilometres using the vehicle's actual
 * (or auto-learned) fuelBaseline (L/100km), falling back to live L/100KM telemetry
 * or a realistic tank-class baseline.
 *
 * Formula: (remainingFuelLitres / baselineLPer100Km) * 100
 */
export function estimateFuelRangeKm(
  remainingFuelLitres?: number | null,
  fuelBaselineLPer100Km?: number | null,
  currentFuelConsumption?: number | null,
  currentConsumptionMethod?: string | null,
  tankCapacity?: number | null,
): number | null {
  if (remainingFuelLitres == null || !isFinite(remainingFuelLitres) || remainingFuelLitres < 0) {
    return null;
  }
  let rateLPer100Km = fallbackBaselineLPer100Km(tankCapacity);
  if (fuelBaselineLPer100Km != null && isFinite(fuelBaselineLPer100Km) && fuelBaselineLPer100Km > 0) {
    rateLPer100Km = fuelBaselineLPer100Km;
  } else if (
    currentFuelConsumption != null &&
    isFinite(currentFuelConsumption) &&
    currentFuelConsumption > 0 &&
    String(currentConsumptionMethod || '').toUpperCase() === 'L/100KM'
  ) {
    rateLPer100Km = currentFuelConsumption;
  }
  return Math.round((remainingFuelLitres / rateLPer100Km) * 100);
}

/**
 * Formats a consumption value for display.
 *  • null          → fallback string (default: 'Engine Off')
 *  • 0             → 'Idle / Parked'
 *  • positive      → 'X.X L/h'
 */
export function formatConsumption(
  value: number | null | undefined,
  method = 'L/h',
  nullLabel = 'Engine Off',
): string {
  if (value == null) return nullLabel;
  if (value === 0) return 'Idle / Parked';
  return `${value.toFixed(1)} ${method}`;
}

