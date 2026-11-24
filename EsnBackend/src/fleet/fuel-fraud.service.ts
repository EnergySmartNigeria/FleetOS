import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TelemetryLog } from './entities/telemetry-log.entity';
import { SafetyIncident, IncidentType, IncidentSeverity } from './entities/safety-incident.entity';
import { Vehicle } from './entities/vehicle.entity';
import { TelemetryAlarm } from './entities/telemetry-alarm.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { GeocodingService } from './geocoding.service';
import { AlertNotificationService } from '../email/alert-notification.service';

@Injectable()
export class FuelFraudService {
    private readonly logger = new Logger(FuelFraudService.name);

    constructor(
        @InjectRepository(TelemetryLog)
        private readonly telemetryRepository: Repository<TelemetryLog>,
        @InjectRepository(SafetyIncident)
        private readonly incidentRepository: Repository<SafetyIncident>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        @InjectRepository(TelemetryAlarm)
        private readonly alarmRepository: Repository<TelemetryAlarm>,
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(FuelTransaction)
        private readonly fuelTransactionRepository: Repository<FuelTransaction>,
        private readonly geocodingService: GeocodingService,
        private readonly alertNotificationService: AlertNotificationService,
    ) { }

    /**
     * Parse transaction timestamp robustly from date, time, or createdAt.
     */
    parseTxTimestamp(transaction: Transaction): Date {
        if (transaction.transactionDate && transaction.transactionTime) {
            const combined = `${transaction.transactionDate} ${transaction.transactionTime}`;
            const d = new Date(combined);
            if (!isNaN(d.getTime())) return d;

            const iso = `${transaction.transactionDate}T${transaction.transactionTime}`;
            const d2 = new Date(iso);
            if (!isNaN(d2.getTime())) return d2;
        }

        if (transaction.createdAt) {
            const d = new Date(transaction.createdAt);
            if (!isNaN(d.getTime())) return d;
        }

        return new Date();
    }

    /**
     * Verifies if a fuel transaction is legitimate by checking:
     * 1. Vehicle proximity to merchant location (if coordinates available)
     * 2. Fuel level trend between transaction time and the current time.
     *    If money was reduced on the card but the fuel level did not increase,
     *    it indicates theft and an alarm is raised in telemetry_alarms.
     */
    async verifyTransaction(transaction: Transaction, vehicle: Vehicle): Promise<{ isLegitimate: boolean; reason: string }> {
        if (!vehicle) return { isLegitimate: true, reason: 'No vehicle linked to transaction.' };

        const txTimestamp = this.parseTxTimestamp(transaction);
        const now = new Date();

        // 1. Fetch historical telemetry log closest to the transaction time
        let logAtTx = await this.telemetryRepository.findOne({
            where: {
                vehicleId: vehicle.id,
                timestamp: LessThanOrEqual(txTimestamp),
            },
            order: { timestamp: 'DESC' },
        });

        // Fallback: earliest log within 15 minutes after transaction time
        if (!logAtTx) {
            const fifteenMinsAfter = new Date(txTimestamp.getTime() + 15 * 60 * 1000);
            logAtTx = await this.telemetryRepository.findOne({
                where: {
                    vehicleId: vehicle.id,
                    timestamp: Between(txTimestamp, fifteenMinsAfter),
                },
                order: { timestamp: 'ASC' },
            });
        }

        // 2. Proximity Check (Vehicle vs Merchant)
        let merchantLat = transaction.metadata?.merchantLat || transaction.metadata?.merchant_latitude;
        let merchantLng = transaction.metadata?.merchantLng || transaction.metadata?.merchant_longitude;

        if (!merchantLat || !merchantLng) {
            const merchantName = transaction.merchantName || transaction.metadata?.onafriqData?.extendedInformation?.merchantName;
            if (merchantName) {
                const coords = await this.geocodingService.getCoordinates(merchantName);
                if (coords) {
                    merchantLat = coords.lat;
                    merchantLng = coords.lng;
                }
            }
        }

        if (merchantLat && merchantLng && logAtTx?.latitude && logAtTx?.longitude) {
            const distance = this.haversineDistance(
                Number(logAtTx.latitude),
                Number(logAtTx.longitude),
                Number(merchantLat),
                Number(merchantLng)
            );

            if (distance > 0.5) { // 500 meters threshold to allow for GPS drift
                const reason = `Proximity Failed: Vehicle was ${distance.toFixed(2)}km away from station during card spend.`;
                await this.recordTheftAlarm(
                    vehicle,
                    transaction,
                    txTimestamp,
                    reason,
                    logAtTx?.fuelLevel != null ? Number(logAtTx.fuelLevel) : 0,
                    logAtTx?.fuelLevel != null ? Number(logAtTx.fuelLevel) : 0,
                    0
                );
                return { isLegitimate: false, reason };
            }
        }

        // 3. Fuel Level Trend Check between transaction time and current time
        const initialFuelLevel = logAtTx?.fuelLevel != null
            ? Number(logAtTx.fuelLevel)
            : (logAtTx?.remainingFuelPercentage != null
                ? Number(logAtTx.remainingFuelPercentage)
                : (vehicle.fuelLevel != null && !isNaN(Number(vehicle.fuelLevel)) ? Number(vehicle.fuelLevel) : null));

        // Fetch all telemetry logs recorded between transaction time and now
        const logsSinceTx = await this.telemetryRepository.find({
            where: {
                vehicleId: vehicle.id,
                timestamp: Between(txTimestamp, now),
            },
            order: { timestamp: 'ASC' },
        });

        const readings: number[] = [];
        for (const log of logsSinceTx) {
            const val = log.fuelLevel != null
                ? Number(log.fuelLevel)
                : (log.remainingFuelPercentage != null ? Number(log.remainingFuelPercentage) : null);
            if (val != null && !isNaN(val)) readings.push(val);
        }

        if (vehicle.fuelLevel != null && !isNaN(Number(vehicle.fuelLevel))) {
            readings.push(Number(vehicle.fuelLevel));
        }
        if (vehicle.remainingFuelPercentage != null && !isNaN(Number(vehicle.remainingFuelPercentage))) {
            readings.push(Number(vehicle.remainingFuelPercentage));
        }

        const maxFuelLevelSinceTx = readings.length > 0 ? Math.max(...readings) : initialFuelLevel;

        if (initialFuelLevel != null && maxFuelLevelSinceTx != null) {
            const fuelDiff = maxFuelLevelSinceTx - initialFuelLevel;
            const elapsedMinutes = (now.getTime() - txTimestamp.getTime()) / (60 * 1000);

            // If fuel level did NOT increase (fuelDiff <= 0):
            // If at least 3 minutes have passed since the transaction (to allow dispenser/sensor update),
            // this is a clear indication of fuel theft.
            if (fuelDiff <= 0) {
                if (elapsedMinutes >= 3) {
                    const reason = `Clear Indication of Fuel Theft: Card was debited ₦${Number(transaction.amount).toLocaleString()} but fuel level did NOT increase between transaction time (${initialFuelLevel.toFixed(1)}%) and current time (${maxFuelLevelSinceTx.toFixed(1)}%, change: ${fuelDiff.toFixed(1)}%).`;
                    await this.recordTheftAlarm(
                        vehicle,
                        transaction,
                        txTimestamp,
                        reason,
                        initialFuelLevel,
                        maxFuelLevelSinceTx,
                        fuelDiff
                    );
                    return { isLegitimate: false, reason };
                }

                // If less than 3 minutes, give sensor/dispenser a grace window before sounding alarm
                return {
                    isLegitimate: true,
                    reason: `Pending Verification: Transaction recorded. Awaiting telemetry update (Elapsed: ${elapsedMinutes.toFixed(1)}m).`,
                };
            }

            // Fuel level DID increase!
            return {
                isLegitimate: true,
                reason: `Verified: Fuel level increased by ${fuelDiff.toFixed(1)}% between transaction time and current time.`,
            };
        }

        // If no fuel level logs exist at all
        return {
            isLegitimate: true,
            reason: 'Verification Note: No fuel sensor readings recorded around transaction time.',
        };
    }

    /**
     * Records a critical Fuel Theft Alarm in telemetry_alarms and safety_incidents,
     * and updates the fuel_transactions audit log.
     */
    async recordTheftAlarm(
        vehicle: Vehicle,
        transaction: Transaction,
        txTimestamp: Date,
        description: string,
        initialFuelLevel: number,
        currentFuelLevel: number,
        fuelChange: number,
    ): Promise<TelemetryAlarm> {
        const imei = vehicle.imei || vehicle.plateNumber || `VEHICLE_${vehicle.id.slice(0, 8)}`;
        const alertTypeId = '83'; // Standard Jimi oil stealing / fuel theft alert type ID
        const formattedAmount = Number(transaction.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const alertTypeName = `Fuel Theft Alert: ₦${formattedAmount} spent with NO fuel increase`;

        // 1. Create or retrieve existing alarm in telemetry_alarms (deduplicate by imei/vehicleId & alarmTime & alertTypeId)
        let alarm = await this.alarmRepository.findOne({
            where: [
                { vehicleId: vehicle.id, alarmTime: txTimestamp, alertTypeId },
                { imei, alarmTime: txTimestamp, alertTypeId },
            ],
        });

        if (!alarm) {
            const alarmEntity = this.alarmRepository.create({
                vehicleId: vehicle.id,
                imei,
                alertTypeId,
                alertTypeName,
                alarmType: 'fuel-theft',
                alarmTime: txTimestamp,
                positioningTime: txTimestamp,
                latitude: vehicle.lastLatitude || undefined,
                longitude: vehicle.lastLongitude || undefined,
                speed: vehicle.currentSpeed || undefined,
                status: 'active',
                rawPayload: {
                    alertType: 'FUEL_THEFT',
                    alertTypeName,
                    category: 'THEFT',
                    severity: 'CRITICAL',
                    vehiclePlate: vehicle.plateNumber,
                    vehicleId: vehicle.id,
                    transactionId: transaction.onafriqTransactionId || transaction.reference,
                    amount: transaction.amount,
                    currency: transaction.currency || 'NGN',
                    initialFuelLevel,
                    currentFuelLevel,
                    fuelChange,
                    description,
                    detectedAt: new Date().toISOString(),
                },
            });
            alarm = await this.alarmRepository.save(alarmEntity);
            this.logger.error(`🚨 FUEL THEFT ALARM RECORDED in telemetry_alarms for ${vehicle.plateNumber}: ${description}`);
        }

        // 2. Create Safety Incident with IncidentType.FUEL_THEFT
        const existingIncident = await this.incidentRepository.findOne({
            where: {
                vehicleId: vehicle.id,
                timestamp: txTimestamp,
                type: IncidentType.FUEL_THEFT,
            },
        });

        if (!existingIncident) {
            const incident = this.incidentRepository.create({
                vehicleId: vehicle.id,
                driverId: vehicle.driverId,
                type: IncidentType.FUEL_THEFT,
                severity: IncidentSeverity.CRITICAL,
                timestamp: txTimestamp,
                description: `[THEFT ALARM] ${description}`,
            });
            await this.incidentRepository.save(incident);
            this.logger.error(`🚨 SAFETY INCIDENT RECORDED: FUEL_THEFT for Driver/Vehicle ${vehicle.plateNumber}`);

            if (vehicle.companyId) {
                this.alertNotificationService
                    .dispatchAlert({
                        companyId: vehicle.companyId,
                        category: 'fraud',
                        severity: 'Critical',
                        title: 'Fuel Fraud / Theft Suspected',
                        description,
                        vehicleId: vehicle.id,
                        vehiclePlate: vehicle.plateNumber,
                        driverName: vehicle.assignedDriver || null,
                        latitude: vehicle.lastLatitude ?? null,
                        longitude: vehicle.lastLongitude ?? null,
                        timestamp: txTimestamp,
                    })
                    .catch((err) => this.logger.warn(`Fraud alert dispatch error: ${err?.message}`));
            }
        }

        // 3. Update Fuel Transaction audit log to flag fraud/theft
        const txId = transaction.onafriqTransactionId || transaction.reference;
        if (txId) {
            await this.fuelTransactionRepository.upsert({
                onafriqTransactionId: txId,
                vehicleId: vehicle.id,
                isLegitimate: false,
                verificationNotes: description,
                latitudeAtTransaction: vehicle.lastLatitude,
                longitudeAtTransaction: vehicle.lastLongitude,
                mileageAtTransaction: vehicle.currentMileage,
            }, ['onafriqTransactionId']).catch(err => {
                this.logger.warn(`Could not update fuel_transaction audit for ${txId}: ${err.message}`);
            });
        }

        return alarm;
    }

    /**
     * Periodic verification cron running every 3 minutes.
     * Checks all card spend transactions from the past 24 hours that occurred >= 3 minutes ago
     * to verify if the vehicle's fuel level increased between transaction time and now.
     * If not, it generates the fuel theft alarm.
     */
    @Cron('0 */3 * * * *')
    async recheckRecentTransactions(): Promise<void> {
        try {
            const now = new Date();
            const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
            const threeMinsAgo = new Date(now.getTime() - 3 * 60 * 1000);

            // Fetch card spend transactions from the last 24 hours that are at least 3 minutes old
            const recentSpends = await this.transactionRepository.find({
                where: {
                    type: TransactionType.CARD_SPEND,
                    createdAt: Between(oneDayAgo, threeMinsAgo),
                },
                relations: ['vehicle'],
                order: { createdAt: 'DESC' },
                take: 50,
            });

            if (recentSpends.length === 0) return;

            for (const tx of recentSpends) {
                if (!tx.vehicleId) continue;

                const vehicle = tx.vehicle || await this.vehicleRepository.findOne({ where: { id: tx.vehicleId } });
                if (!vehicle) continue;

                const txTimestamp = this.parseTxTimestamp(tx);

                // Check if an alarm already exists for this transaction
                const existingAlarm = await this.alarmRepository.findOne({
                    where: [
                        { vehicleId: vehicle.id, alarmTime: txTimestamp, alertTypeId: '83' },
                        { imei: vehicle.imei || vehicle.plateNumber, alarmTime: txTimestamp, alertTypeId: '83' },
                    ],
                });

                // If alarm already exists, it has already been flagged as theft
                if (existingAlarm) continue;

                // Check if transaction was already verified as legitimate
                const audit = await this.fuelTransactionRepository.findOne({
                    where: { onafriqTransactionId: tx.onafriqTransactionId || tx.reference },
                });
                if (audit && audit.isLegitimate === true && audit.verificationNotes?.includes('Verified: Fuel level increased')) {
                    continue;
                }

                // Run verification
                await this.verifyTransaction(tx, vehicle);
            }
        } catch (err) {
            this.logger.error(`Error during automated fuel theft transaction recheck: ${err.message}`);
        }
    }

    private haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371; // km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
}
