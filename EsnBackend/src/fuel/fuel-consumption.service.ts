import { Injectable, Logger } from '@nestjs/common';
import { TelemetrySnapshotDto, FuelConsumptionResultDto } from './dto/fuel-consumption.dto';

@Injectable()
export class FuelConsumptionService {
    private readonly logger = new Logger(FuelConsumptionService.name);

    /** Minimum distance (km) required for a reliable moving L/100KM sample. */
    static readonly MIN_MOVING_DISTANCE_KM = 1.0;

    /** Minimum elapsed time (hours) required for a reliable idling L/Hour sample (5 minutes). */
    static readonly MIN_IDLING_HOURS = 5 / 60;

    /** Exponential Moving Average weight for each new valid sample (0.35 new / 0.65 prior). */
    private static readonly EMA_ALPHA = 0.35;

    /**
     * Calculates smoothed fuel consumption between two telemetry snapshots with
     * minimum-distance (1 km) and minimum-idling-duration (5 min) filtering.
     *
     * @param snapshotA The starting telemetry snapshot (older anchor)
     * @param snapshotB The ending telemetry snapshot (newer)
     * @param previousSmoothed Optional prior vehicle consumption for EMA smoothing / hold
     * @returns Calculated consumption result or null if the vehicle is turned off
     */
    calculate(
        snapshotA: TelemetrySnapshotDto,
        snapshotB: TelemetrySnapshotDto,
        previousSmoothed?: { consumption?: number | null; method?: string | null },
    ): FuelConsumptionResultDto | null {
        // 1. Refuel Check: genuine refuel requires >= 5L increase while stationary (not sloshing while moving) and non-zero prior reading
        const fuelDiff = snapshotB.remainingFuel - snapshotA.remainingFuel;
        const isStationary = (snapshotB.currentSpeed || 0) <= 2;
        if (fuelDiff >= 5 && snapshotA.remainingFuel > 0 && isStationary) {
            this.logger.debug(`⛽ Refuel event detected: Fuel increased from ${snapshotA.remainingFuel}L to ${snapshotB.remainingFuel}L (+${fuelDiff.toFixed(2)}L) while stationary.`);
            return {
                consumption: null,
                method: null,
                isRefuelEvent: true,
                isAnomaly: false,
            };
        }
        // Small positive fluctuation or slosh while moving: hold prior smoothed value if available
        if (fuelDiff > 0.5) {
            const validPriorMethod =
                previousSmoothed?.method === 'L/100KM' || previousSmoothed?.method === 'L/Hour'
                    ? previousSmoothed.method
                    : null;
            return {
                consumption: validPriorMethod ? (previousSmoothed?.consumption ?? null) : null,
                method: validPriorMethod,
                isRefuelEvent: false,
                isAnomaly: false,
            };
        }

        const speed = snapshotB.currentSpeed;
        const rpm = snapshotB.currentRPM;

        // 2. Moving Calculation: If currentSpeed is > 2 km/h, calculate smoothed consumption in L/100KM
        if (speed > 2) {
            const fuelConsumed = snapshotA.remainingFuel - snapshotB.remainingFuel;
            const distanceTraveled = snapshotB.odometerReading - snapshotA.odometerReading;

            // Minimum-distance filter: require >= 1.0 km to prevent short-interval traffic/slosh spikes
            if (distanceTraveled < FuelConsumptionService.MIN_MOVING_DISTANCE_KM) {
                const holdPrior =
                    previousSmoothed?.method === 'L/100KM' &&
                    previousSmoothed.consumption != null &&
                    previousSmoothed.consumption > 0;
                return {
                    consumption: holdPrior ? previousSmoothed.consumption! : null,
                    method: holdPrior ? 'L/100KM' : null,
                    isRefuelEvent: false,
                    isAnomaly: false,
                };
            }

            const rawConsumption = Math.max(0, (fuelConsumed / distanceTraveled) * 100);

            // Anomaly detection always runs on the raw unsmoothed drop
            const isAnomaly = fuelConsumed >= 8 && distanceTraveled >= 1 && rawConsumption > 35;

            if (isAnomaly) {
                this.logger.warn(`⚠️ Anomaly detected in moving calculation: ${rawConsumption.toFixed(2)} L/100KM (Fuel delta: ${fuelConsumed.toFixed(2)}L, Dist: ${distanceTraveled.toFixed(2)}km)`);
                return {
                    consumption: parseFloat(rawConsumption.toFixed(2)),
                    method: 'L/100KM',
                    isRefuelEvent: false,
                    isAnomaly: true,
                };
            }

            // Clamp normal sensor jitter to realistic automotive range [3, 50] L/100km (or 0 if zero drop)
            const bounded = rawConsumption > 0 ? Math.min(50, Math.max(3, rawConsumption)) : 0;
            const hasPrior =
                previousSmoothed?.method === 'L/100KM' &&
                previousSmoothed.consumption != null &&
                previousSmoothed.consumption > 0;
            const smoothed =
                bounded > 0 && hasPrior
                    ? FuelConsumptionService.EMA_ALPHA * bounded +
                      (1 - FuelConsumptionService.EMA_ALPHA) * previousSmoothed.consumption!
                    : bounded;

            return {
                consumption: parseFloat(smoothed.toFixed(2)),
                method: 'L/100KM',
                isRefuelEvent: false,
                isAnomaly: false,
            };
        }

        // 3. Idling Calculation: If currentSpeed <= 2 km/h and currentRPM > 0, calculate smoothed consumption in L/Hour
        // (Treats speed under 2 km/h as idling if engine is active to capture hysteresis)
        if (speed <= 2 && rpm > 0) {
            const fuelConsumed = snapshotA.remainingFuel - snapshotB.remainingFuel;
            
            const timeA = new Date(snapshotA.dataReportTime).getTime();
            const timeB = new Date(snapshotB.dataReportTime).getTime();
            const timeElapsedHours = (timeB - timeA) / (1000 * 60 * 60);

            // Minimum-duration filter: require >= 5 minutes of idling before computing L/Hour
            if (timeElapsedHours < FuelConsumptionService.MIN_IDLING_HOURS) {
                const holdPrior =
                    previousSmoothed?.method === 'L/Hour' &&
                    previousSmoothed.consumption != null &&
                    previousSmoothed.consumption > 0;
                return {
                    consumption: holdPrior ? previousSmoothed.consumption! : null,
                    method: holdPrior ? 'L/Hour' : null,
                    isRefuelEvent: false,
                    isAnomaly: false,
                };
            }

            const rawConsumption = Math.max(0, fuelConsumed / timeElapsedHours);

            // Anomaly detection always runs on the raw unsmoothed drop
            const isAnomaly = fuelConsumed >= 5 && rawConsumption > 8;

            if (isAnomaly) {
                this.logger.warn(`⚠️ Anomaly detected in idling calculation: ${rawConsumption.toFixed(2)} L/Hour (Fuel delta: ${fuelConsumed.toFixed(2)}L, Time: ${timeElapsedHours.toFixed(4)}h)`);
                return {
                    consumption: parseFloat(rawConsumption.toFixed(2)),
                    method: 'L/Hour',
                    isRefuelEvent: false,
                    isAnomaly: true,
                };
            }

            // Clamp normal idling sensor jitter to realistic [0.3, 6.0] L/Hour (or 0 if negligible)
            const bounded = rawConsumption > 0 ? Math.min(6, Math.max(0.3, rawConsumption)) : 0;
            const hasPrior =
                previousSmoothed?.method === 'L/Hour' &&
                previousSmoothed.consumption != null &&
                previousSmoothed.consumption > 0;
            const smoothed =
                bounded > 0 && hasPrior
                    ? FuelConsumptionService.EMA_ALPHA * bounded +
                      (1 - FuelConsumptionService.EMA_ALPHA) * previousSmoothed.consumption!
                    : bounded;

            return {
                consumption: parseFloat(smoothed.toFixed(2)),
                method: 'L/Hour',
                isRefuelEvent: false,
                isAnomaly: false,
            };
        }

        // 4. Off State: If currentSpeed is <= 2 and currentRPM is 0, skip entirely
        if (speed <= 2 && rpm === 0) {
            this.logger.debug(`💤 Vehicle state is OFF (Speed: ${speed} km/h, RPM: ${rpm}). Skipping interval.`);
            return null;
        }

        return null;
    }
}
