import { Injectable, Logger } from '@nestjs/common';
import { TelemetrySnapshotDto, FuelConsumptionResultDto } from './dto/fuel-consumption.dto';

@Injectable()
export class FuelConsumptionService {
    private readonly logger = new Logger(FuelConsumptionService.name);

    /**
     * Calculates the fuel consumption between two consecutive snapshots.
     * 
     * @param snapshotA The starting telemetry snapshot (older)
     * @param snapshotB The ending telemetry snapshot (newer)
     * @returns Calculated consumption result or null if the vehicle is turned off
     */
    calculate(snapshotA: TelemetrySnapshotDto, snapshotB: TelemetrySnapshotDto): FuelConsumptionResultDto | null {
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
        // Small positive fluctuation or slosh while moving: skip consumption calc without flagging a false refuel
        if (fuelDiff > 0.5) {
            return {
                consumption: null,
                method: null,
                isRefuelEvent: false,
                isAnomaly: false,
            };
        }

        const speed = snapshotB.currentSpeed;
        const rpm = snapshotB.currentRPM;

        // 2. Moving Calculation: If currentSpeed is > 2 km/h, calculate consumption in L/100KM
        if (speed > 2) {
            const fuelConsumed = snapshotA.remainingFuel - snapshotB.remainingFuel;
            const distanceTraveled = snapshotB.odometerReading - snapshotA.odometerReading;

            // Guard against zero/negative distance (odometer hasn't incremented yet) — not a theft anomaly
            if (distanceTraveled <= 0) {
                return {
                    consumption: null,
                    method: null,
                    isRefuelEvent: false,
                    isAnomaly: false,
                };
            }

            const consumption = (fuelConsumed / distanceTraveled) * 100;

            // Only flag anomaly for a genuine large drop (>= 8L) with abnormal burn rate
            const isAnomaly = fuelConsumed >= 8 && distanceTraveled >= 1 && consumption > 35;

            if (isAnomaly) {
                this.logger.warn(`⚠️ Anomaly detected in moving calculation: ${consumption.toFixed(2)} L/100KM (Fuel delta: ${fuelConsumed.toFixed(2)}L, Dist: ${distanceTraveled.toFixed(2)}km)`);
            }

            return {
                consumption: parseFloat(consumption.toFixed(4)),
                method: 'L/100KM',
                isRefuelEvent: false,
                isAnomaly,
            };
        }

        // 3. Idling Calculation: If currentSpeed <= 2 km/h and currentRPM > 0, calculate consumption in L/Hour
        // (Treats speed under 2 km/h as idling if engine is active to capture hysteresis)
        if (speed <= 2 && rpm > 0) {
            const fuelConsumed = snapshotA.remainingFuel - snapshotB.remainingFuel;
            
            const timeA = new Date(snapshotA.dataReportTime).getTime();
            const timeB = new Date(snapshotB.dataReportTime).getTime();
            const timeElapsedHours = (timeB - timeA) / (1000 * 60 * 60);

            // Guard against division by zero (identical or out-of-order timestamps)
            if (timeElapsedHours <= 0) {
                return {
                    consumption: null,
                    method: null,
                    isRefuelEvent: false,
                    isAnomaly: false,
                };
            }

            const consumption = fuelConsumed / timeElapsedHours;

            // Only flag anomaly for a genuine large drop (>= 5L) while idling
            const isAnomaly = fuelConsumed >= 5 && consumption > 8;

            if (isAnomaly) {
                this.logger.warn(`⚠️ Anomaly detected in idling calculation: ${consumption.toFixed(2)} L/Hour (Fuel delta: ${fuelConsumed.toFixed(2)}L, Time: ${timeElapsedHours.toFixed(4)}h)`);
            }

            return {
                consumption: parseFloat(consumption.toFixed(4)),
                method: 'L/Hour',
                isRefuelEvent: false,
                isAnomaly,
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
