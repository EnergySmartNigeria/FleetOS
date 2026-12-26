import { Injectable, NotFoundException, BadRequestException, ConflictException, Logger, Inject, forwardRef, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Repository, MoreThanOrEqual, Between, In, Not } from 'typeorm';

const EXCLUDED_ALARM_TYPE_IDS = ['41', '120', '241', 'ACC_ON', 'ACC_OFF', '197', '198', '1001', '1002'];
import { Vehicle } from './entities/vehicle.entity';
import { JimiClient, RelayControlMode } from '../common/clients/jimi.client';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { CardStatus } from '../common/enums/card-status.enum';

import { CreateVehicleDto, UpdateVehicleDto } from './dto/vehicle.dto';
import { OnafriqService } from '../onafriq/onafriq.service';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TransactionStatus } from '../common/enums/transaction-status.enum';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { TelemetryAlarm } from './entities/telemetry-alarm.entity';
import { Trip } from '../trips/entities/trip.entity';
import { OdometerReading } from '../trips/entities/odometer-reading.entity';
import { VehicleMaintenanceResponseDto, VehiclePerformanceResponseDto } from './dto/vehicle-response.dto';
import { TelemetryLog } from './entities/telemetry-log.entity';
import { Driver } from './entities/driver.entity';
import { SafetyIncident, IncidentSeverity } from './entities/safety-incident.entity';
import { PredictiveAnalyticsResponseDto } from './dto/predictive-analytics.dto';
import { DriverScorecardResponseDto } from './dto/driver-scorecard.dto';
import { DriverIntelligenceResponseDto, DriverIntelligenceItemDto } from './dto/driver-intelligence.dto';
import { FleetAnalyticsSummaryDto } from './dto/fleet-analytics-summary.dto';
import { CreateDriverDto, UpdateDriverDto } from './dto/driver.dto';
import { VehiclePlaybackResponseDto } from './dto/vehicle-playback-response.dto';
import { WorkOrder, WorkOrderStatus, WorkOrderType } from './entities/work-order.entity';
import { CreateWorkOrderDto, UpdateWorkOrderDto } from './dto/work-order.dto';
import { GeocodingService } from './geocoding.service';
import { MaintenanceVendorsService } from './maintenance-vendors.service';
import { RegionalFuelPriceService } from '../fuel/regional-fuel-price.service';
import { SecurityAuditLog } from './entities/security-audit-log.entity';

const NON_RELAY_TRACKER_MODELS = ['VG502', 'VL502', 'VL502_E', 'JC181', 'PB705', 'PB708'];

@Injectable()
export class FleetService implements OnModuleInit {
    private readonly logger = new Logger(FleetService.name);
    private readonly livePosCache = new Map<string, { expiresAt: number; data: any[] }>();
    private readonly livePosInFlight = new Map<string, Promise<any[]>>();
    private livePosRateLimitedUntil = 0;
    private static readonly LIVE_POS_CACHE_TTL_MS = 9000;
    private static readonly LIVE_POS_RATE_LIMIT_MS = 5 * 60 * 1000;
    constructor(
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        @InjectRepository(OnafriqCard)
        private readonly cardRepository: Repository<OnafriqCard>,
        @InjectRepository(TelemetryAlarm)
        private readonly alarmRepository: Repository<TelemetryAlarm>,
        @InjectRepository(Trip)
        private readonly tripRepository: Repository<Trip>,
        @InjectRepository(OdometerReading)
        private readonly odometerRepository: Repository<OdometerReading>,
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(TelemetryLog)
        private readonly telemetryRepository: Repository<TelemetryLog>,
        @InjectRepository(Driver)
        private readonly driverRepository: Repository<Driver>,
        @InjectRepository(SafetyIncident)
        private readonly incidentRepository: Repository<SafetyIncident>,
        @InjectRepository(WorkOrder)
        private readonly workOrderRepository: Repository<WorkOrder>,
        @InjectRepository(SecurityAuditLog)
        private readonly securityAuditRepository: Repository<SecurityAuditLog>,
        private readonly jimiClient: JimiClient,
        private readonly geocodingService: GeocodingService,
        @Inject(forwardRef(() => OnafriqService)) private readonly onafriqService: OnafriqService,
        @Inject(forwardRef(() => MaintenanceVendorsService)) private readonly maintenanceVendorsService: MaintenanceVendorsService,
        @Inject(forwardRef(() => RegionalFuelPriceService)) private readonly regionalFuelPriceService: RegionalFuelPriceService,
        @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    ) { }

    async onModuleInit() {
        try {
            await this.vehicleRepository.query(
                `ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS "isImmobilized" boolean NOT NULL DEFAULT false`,
            );
            await this.vehicleRepository.query(
                `ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS "immobilizationMode" varchar(32) NULL`,
            );
        } catch (err: any) {
            this.logger.warn(`Could not ensure vehicles immobilization columns: ${err?.message}`);
        }
    }

    static normalizeRelayMode(mode?: string | null): RelayControlMode {
        const upper = (mode || '').trim().toUpperCase();
        if (upper === 'ACC_OFF' || upper === 'PROGRESSIVE' || upper === 'IMMEDIATE') {
            return upper;
        }
        return 'SAFE_STOP';
    }

    static isRelaySupported(trackerModel?: string | null): boolean {
        if (!trackerModel || !trackerModel.trim()) return true;
        const normalized = trackerModel.trim().toUpperCase();
        return !NON_RELAY_TRACKER_MODELS.some(
            (m) => normalized === m || normalized.startsWith(`${m}_`) || normalized.startsWith(`${m}-`),
        );
    }

    /** Get all journeys for a company */
    async getCompanyTrips(companyId: string): Promise<Trip[]> {
        return this.tripRepository.find({
            where: { vehicle: { companyId } },
            relations: ['vehicle'],
            order: { startTime: 'DESC' },
            take: 100,
        });
    }

    /** Get journeys for a specific vehicle */
    async getVehicleTrips(userId: string, vehicleId: string, companyId?: string): Promise<Trip[]> {
        const vehicle = await this.findOne(userId, vehicleId, companyId);
        return this.tripRepository.find({
            where: { vehicleId: vehicle.id },
            order: { startTime: 'DESC' },
            take: 50,
        });
    }

    /** Get all alarms for a company */
    async getCompanyAlarms(companyId: string): Promise<TelemetryAlarm[]> {
        return this.alarmRepository.find({
            where: { vehicle: { companyId }, alertTypeId: Not(In(EXCLUDED_ALARM_TYPE_IDS)) },
            relations: ['vehicle'],
            order: { alarmTime: 'DESC' },
            take: 100, // Limit to recent 100 for performance
        });
    }

    /** Get all safety incidents for a company */
    async getCompanyIncidents(companyId: string): Promise<SafetyIncident[]> {
        return this.incidentRepository.find({
            where: { vehicle: { companyId } },
            relations: ['vehicle', 'driver'],
            order: { timestamp: 'DESC' },
            take: 100,
        });
    }

    /** Get safety incidents for a specific vehicle */
    async getVehicleIncidents(userId: string, vehicleId: string, companyId?: string): Promise<SafetyIncident[]> {
        await this.findOne(userId, vehicleId, companyId); // Ownership check
        return this.incidentRepository.find({
            where: { vehicleId },
            relations: ['driver'],
            order: { timestamp: 'DESC' },
        });
    }

    /** Get alarms for a specific vehicle */
    async getVehicleAlarms(userId: string, vehicleId: string, companyId?: string): Promise<TelemetryAlarm[]> {
        const vehicle = await this.findOne(userId, vehicleId, companyId);
        return this.alarmRepository.find({
            where: { vehicleId: vehicle.id, alertTypeId: Not(In(EXCLUDED_ALARM_TYPE_IDS)) },
            order: { alarmTime: 'DESC' },
            take: 50,
        });
    }

    /** Find all vehicles for a company (preferred) or specific user (fallback) */
    async findAll(userId: string, companyId?: string): Promise<any[]> {
        let vehicles: Vehicle[];
        if (companyId) {
            vehicles = await this.vehicleRepository.find({
                where: { companyId },
                order: { createdAt: 'DESC' },
                relations: ['cards', 'company'],
            });
        } else {
            vehicles = await this.vehicleRepository.find({
                where: { userId },
                order: { createdAt: 'DESC' },
                relations: ['cards', 'company'],
            });
        }
        return vehicles.map(v => {
            const card = v.cards?.find(c => c.status !== CardStatus.REQUESTED) || v.cards?.[0] || null;
            return {
                ...v,
                cardId: card?.id || null,
                cardReference: card?.cardReference || null,
                cardStatus: card?.status || null,
            };
        });
    }

    /** Find all vehicles across all companies (Admin view) */
    async findAllAdmin(companyId?: string): Promise<any[]> {
        const vehicles = await this.vehicleRepository.find({
            where: companyId ? { companyId } : {},
            order: { createdAt: 'DESC' },
            relations: ['cards', 'company'],
        });
        return vehicles.map(v => {
            const card = v.cards?.find(c => c.status !== CardStatus.REQUESTED) || v.cards?.[0] || null;
            return {
                ...v,
                cardId: card?.id || null,
                cardReference: card?.cardReference || null,
                cardStatus: card?.status || null,
            };
        });
    }

    private isValidUUID(id: string): boolean {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        return uuidRegex.test(id);
    }

    private async resolveVehicleByIdOrPlate(
        idOrPlate: string,
        userId?: string,
        companyId?: string,
        relations: string[] = [],
    ): Promise<Vehicle> {
        const decoded = decodeURIComponent(idOrPlate || '').trim();
        let vehicle: Vehicle | null = null;

        if (this.isValidUUID(decoded)) {
            const where: any = companyId ? { id: decoded, companyId } : (userId ? { id: decoded, userId } : { id: decoded });
            vehicle = await this.vehicleRepository.findOne({ where, relations });
        } else if (decoded) {
            const normalizedSpace = decoded.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
            const qb = this.vehicleRepository.createQueryBuilder('v');
            for (const rel of relations) {
                qb.leftJoinAndSelect(`v.${rel}`, rel);
            }
            if (companyId) {
                qb.where('v.companyId = :companyId', { companyId });
            } else if (userId) {
                qb.where('v.userId = :userId', { userId });
            } else {
                qb.where('1=1');
            }
            qb.andWhere(
                '(LOWER(TRIM(v.plateNumber)) = LOWER(:exact) OR LOWER(TRIM(v.plateNumber)) = LOWER(:spaced) OR LOWER(REPLACE(TRIM(v.plateNumber), \' \', \'-\')) = LOWER(:exact))',
                { exact: decoded, spaced: normalizedSpace },
            );
            vehicle = await qb.getOne();
        }

        if (!vehicle) throw new NotFoundException('Vehicle not found');
        return vehicle;
    }

    async findOne(userId: string, id: string, companyId?: string): Promise<Vehicle> {
        return this.resolveVehicleByIdOrPlate(id, userId, companyId);
    }

    async findOneById(id: string): Promise<Vehicle> {
        if (!this.isValidUUID(id)) throw new BadRequestException('Invalid vehicle ID format');
        const vehicle = await this.vehicleRepository.findOne({ where: { id } });
        if (!vehicle) throw new NotFoundException('Vehicle not found');
        return vehicle;
    }

    /**
     * Derives consistent fuel level (%), remaining volume (L), and virtual tracking status
     * for both tracked vehicles and calibrated/card-fueled virtual vehicles.
     */
    private resolveDerivedFuel(
        vehicle: Vehicle,
        totalFuelUsed = 0,
    ): {
        fuelLevel: number | null;
        remainingFuel: number | null;
        remainingFuelPercentage: number | null;
        isVirtualFuelTracking: boolean;
    } {
        const hasTracker = Boolean(vehicle.imei && vehicle.imei.trim() !== '');
        const hasStoredFuel = Boolean(
            vehicle.fuelLevel != null || vehicle.remainingFuel != null || vehicle.remainingFuelPercentage != null,
        );
        if (!hasStoredFuel) {
            return {
                fuelLevel: null,
                remainingFuel: null,
                remainingFuelPercentage: null,
                isVirtualFuelTracking: false,
            };
        }

        const capacity = vehicle.tankCapacity && Number(vehicle.tankCapacity) > 0 ? Number(vehicle.tankCapacity) : 70;
        let remainingFuel =
            vehicle.remainingFuel != null && Number(vehicle.remainingFuel) >= 0
                ? Number(vehicle.remainingFuel)
                : null;
        let fuelLevel =
            vehicle.fuelLevel != null && Number(vehicle.fuelLevel) >= 0
                ? Number(vehicle.fuelLevel)
                : vehicle.remainingFuelPercentage != null && Number(vehicle.remainingFuelPercentage) >= 0
                  ? Number(vehicle.remainingFuelPercentage)
                  : null;
        const isVirtualTracking = Boolean(vehicle.useVirtualFuelTracking) || !hasTracker;

        if (remainingFuel != null && fuelLevel == null) {
            fuelLevel = Math.round(((remainingFuel / capacity) * 100) * 10) / 10;
        } else if (fuelLevel != null && remainingFuel == null) {
            remainingFuel = Math.round(((fuelLevel / 100) * capacity) * 10) / 10;
        }

        return {
            fuelLevel,
            remainingFuel,
            remainingFuelPercentage: fuelLevel,
            isVirtualFuelTracking: isVirtualTracking,
        };
    }

    /**
     * Converts a dashboard fuel percentage (0-100) into initial tank fields.
     * Returns an empty object when no baseFuelLevel is provided.
     */
    private computeFuelFromPercentage(
        baseFuelLevel?: number,
        tankCapacity?: number,
    ): Partial<Vehicle> {
        if (baseFuelLevel == null || Number.isNaN(Number(baseFuelLevel))) {
            return {};
        }
        const pct = Math.min(100, Math.max(0, Number(baseFuelLevel)));
        const capacity = tankCapacity && Number(tankCapacity) > 0 ? Number(tankCapacity) : 70;
        const remainingFuel = Math.round(((pct / 100) * capacity) * 1000) / 1000;
        return {
            fuelLevel: pct,
            remainingFuelPercentage: pct,
            remainingFuel,
            useVirtualFuelTracking: true,
        };
    }

    /**
     * Records a telemetry log point when fuel is manually calibrated via baseFuelLevel
     * so Vehicle Fuel Monitoring charts immediately reflect the adjusted level.
     */
    private async recordCalibratedFuelLog(vehicle: Vehicle): Promise<void> {
        try {
            const log = this.telemetryRepository.create({
                vehicleId: vehicle.id,
                imei: vehicle.imei || '',
                timestamp: new Date(),
                latitude: vehicle.lastLatitude ?? null,
                longitude: vehicle.lastLongitude ?? null,
                speed: 0,
                mileage: vehicle.currentMileage ?? null,
                fuelLevel: vehicle.fuelLevel,
                remainingFuelPercentage: vehicle.remainingFuelPercentage,
                remainingFuel: vehicle.remainingFuel,
                consumptionMethod: 'Manual Calibration',
                isRefuelEvent: false,
                isAnomaly: false,
            });
            await this.telemetryRepository.save(log);
        } catch (err: any) {
            this.logger.warn(`Failed to record calibration telemetry log for ${vehicle.plateNumber}: ${err?.message}`);
        }
    }

    async create(createDto: CreateVehicleDto, adminUserId: string): Promise<Vehicle> {
        if (createDto.imei !== undefined && createDto.imei.trim() === '') {
            createDto.imei = null;
        }

        // 1. Verify card availability
        const card = await this.cardRepository.findOne({
            where: { id: createDto.cardId }
        });

        if (!card) throw new NotFoundException('Fuel card not found');
        if (card.vehicleId) throw new Error('Card is already assigned to another vehicle');
        if (card.status === CardStatus.REQUESTED) throw new Error('Card has not been issued yet');
        if (card.companyId !== createDto.companyId) throw new Error('Card does not belong to the specified company');

        // Capture initial device mileage and hardware details from Jimi if possible
        let initialDeviceMileage: number | null = null;
        let trackerModel: string | null = null;
        let serviceExpiry: Date | null = null;
        let activationDate: Date | null = null;
        let vinFromDevice: string | null = null;
        let iccid: string | null = null;

        if (createDto.imei) {
            this.logger.debug(`Fetching device details and initial mileage for IMEI: ${createDto.imei}`);
            try {
                // Fetch both Detail (static info) and Location (real-time mileage)
                const [detail, locations] = await Promise.all([
                    this.jimiClient.getDeviceDetail(createDto.imei).catch(() => null),
                    this.jimiClient.getLocation(createDto.imei).catch(() => [])
                ]);

                // 1. Process Device Detail (VIN, Model, Dates)
                if (detail) {
                    this.logger.log(`✅ Received device details for IMEI ${createDto.imei}`);
                    trackerModel = detail.mcType || null;
                    iccid = detail.iccid || null;
                    
                    if (detail.vin) vinFromDevice = detail.vin;
                    else if (detail.carFrame) vinFromDevice = detail.carFrame;

                    if (detail.expiration) serviceExpiry = new Date(detail.expiration);
                    if (detail.activationTime) activationDate = new Date(detail.activationTime);

                    // Priority 1 for Odometer: detail.currentMileage
                    if (detail.currentMileage != null) {
                        initialDeviceMileage = parseFloat(detail.currentMileage);
                    }
                }

                // 2. Process Location (Backup Odometer/Mileage)
                if (locations && locations.length > 0) {
                    const loc = locations[0] as any;
                    // If we didn't get mileage from detail, or location has a fallback
                    if (initialDeviceMileage === null) {
                        if (loc.currentMileage != null) initialDeviceMileage = parseFloat(loc.currentMileage);
                        else if (loc.totalMileage != null) initialDeviceMileage = parseFloat(loc.totalMileage);
                    }
                }

                if (initialDeviceMileage !== null) {
                    this.logger.log(`✅ Initial hardware mileage for IMEI ${createDto.imei} locked at: ${initialDeviceMileage} km`);
                }
            } catch (error) {
                this.logger.error(`❌ Enrichment failed for IMEI ${createDto.imei} during registration: ${error.message}`);
            }
        }

        // 2. Create vehicle linked directly to company
        const { baseFuelLevel, ...vehicleFields } = createDto;
        const initialFuelFields = this.computeFuelFromPercentage(baseFuelLevel, createDto.tankCapacity);
        const baseOdo = Number(createDto.baseOdometer) || 0;
        const parsedLastServiceDate = createDto.lastServiceDate ? new Date(createDto.lastServiceDate) : null;
        const vehicle = this.vehicleRepository.create({
            ...vehicleFields,
            userId: adminUserId,
            companyId: createDto.companyId,
            initialDeviceMileage,
            currentMileage: baseOdo, // Start with actual car odometer
            lastServiceOdometer:
                createDto.lastServiceOdometer !== undefined && createDto.lastServiceOdometer !== null && Number(createDto.lastServiceOdometer) > 0
                    ? Number(createDto.lastServiceOdometer)
                    : baseOdo, // Next maintenance = lastServiceOdometer (or baseOdometer) + 5,000 km
            lastServiceDate: parsedLastServiceDate && !Number.isNaN(parsedLastServiceDate.getTime()) ? parsedLastServiceDate : null,
            serviceInterval: Number(createDto.serviceInterval) || FleetService.DEFAULT_SERVICE_INTERVAL_KM,
            ...initialFuelFields,
            // Enriched fields
            trackerModel: trackerModel || createDto.trackerModel,
            vin: createDto.vin || vinFromDevice, // User input takes priority
            serviceExpiry,
            activationDate,
            iccid: createDto.iccid || iccid,
        });

        const savedVehicle = (await this.vehicleRepository.save(vehicle) as unknown) as Vehicle;
        if (baseFuelLevel != null && !Number.isNaN(Number(baseFuelLevel))) {
            await this.recordCalibratedFuelLog(savedVehicle);
        }

        // 3. Bind card to vehicle — only set FK columns, NOT the full relation object.
        // Setting card.vehicle = savedVehicle causes TypeORM to cascade-UPDATE the vehicle
        // with empty values, throwing UpdateValuesMissingError.
        await this.cardRepository.update(card.id, {
            vehicleId: (savedVehicle as any).id,
            userId: savedVehicle.userId,
        });

        // 4. Invalidate Cache
        await this.cacheManager.del(`fleet_summary_${createDto.companyId}`);

        return savedVehicle;
    }

    async getDashboardData(userId: string, idOrPlate: string, companyId?: string) {
        // Fetch vehicle with critical relations needed for the detailed dashboard (supports UUID or plate number)
        const vehicle = await this.resolveVehicleByIdOrPlate(idOrPlate, userId, companyId, ['user', 'company', 'cards']);
        const id = vehicle.id;

        let card = null;
        let balance = null;
        let transactions = [];
        let location = null;
        let recentAlarms: TelemetryAlarm[] = [];
        let recentTrips: Trip[] = [];
        let odometerHistory: OdometerReading[] = [];

        const cards = await this.cardRepository.find({ where: { vehicleId: id } });

        if (cards.length > 0) {
            try {
                card = cards[0];
                if (card && card.cardReference) {
                    balance = await this.onafriqService.getCardBalance(card.cardReference).catch(() => null);
                    transactions = await this.onafriqService.getCardUsageForVehicle(id).catch(() => []);
                }
            } catch (error) { }
        }

        try {
            location = await this.getRealTimeLocation(userId, id, companyId).catch(() => null);
        } catch (error) { }

        // Fetch new telemetry components
        try {
            const [alarms, trips, history] = await Promise.all([
                this.alarmRepository.find({ where: { vehicleId: id, alertTypeId: Not(In(EXCLUDED_ALARM_TYPE_IDS)) }, order: { alarmTime: 'DESC' }, take: 5 }),
                this.tripRepository.find({ where: { vehicleId: id }, order: { startTime: 'DESC' }, take: 5 }),
                this.odometerRepository.find({ where: { vehicleId: id }, order: { createdAt: 'DESC' }, take: 10 }),
            ]);
            recentAlarms = await Promise.all(
                alarms.map(async (alarm) => {
                    let address: string | null = null;
                    if (alarm.latitude != null && alarm.longitude != null && (alarm.latitude !== 0 || alarm.longitude !== 0)) {
                        address = await this.geocodingService.reverseGeocode(alarm.latitude, alarm.longitude).catch(() => null);
                    }
                    return { ...alarm, address };
                }),
            );
            recentTrips = trips;
            odometerHistory = history;
        } catch (error) { }

        // Enrich the vehicle object with the most recent live status and odometer from the location fetch
        if (location) {
            vehicle.ignitionStatus = location.ignitionStatus;
            vehicle.isOnline = location.isOnline;
            vehicle.lastHeartbeat = new Date(location.lastUpdate);

            let liveMileageChanged = false;
            if (location.currentMileage != null && !isNaN(Number(location.currentMileage)) && Number(location.currentMileage) > 0) {
                const liveDeviceKm = Number(location.currentMileage);
                if (vehicle.initialDeviceMileage == null) {
                    vehicle.initialDeviceMileage = liveDeviceKm;
                    liveMileageChanged = true;
                }
                if (liveDeviceKm !== Number(vehicle.deviceAccumulatedMileage || 0)) {
                    vehicle.deviceAccumulatedMileage = liveDeviceKm;
                    liveMileageChanged = true;
                }
                const liveResolvedOdometer = (vehicle.baseOdometer || 0) + (liveDeviceKm - (vehicle.initialDeviceMileage || 0));
                if (Math.abs(liveResolvedOdometer - Number(vehicle.currentMileage || 0)) >= 0.1) {
                    vehicle.currentMileage = liveResolvedOdometer;
                    liveMileageChanged = true;
                }
            }

            if (liveMileageChanged) {
                await this.vehicleRepository.save(vehicle).catch(() => {});
                await this.odometerRepository.save(
                    this.odometerRepository.create({
                        vehicleId: vehicle.id,
                        reading: vehicle.currentMileage,
                    }),
                ).catch(() => {});
                if (vehicle.companyId) {
                    await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`).catch(() => {});
                }
            }
        }

        // Fallback: if any OBD fields are null on the vehicle entity (Jimi OBD API often returns
        // no records during a sync), pull the last-known values from TelemetryLog so the dashboard
        // stat cards always display a reading instead of blank.
        const needsFallback =
            vehicle.fuelLevel == null ||
            vehicle.currentRPM == null ||
            vehicle.coolantTemp == null ||
            vehicle.batteryVoltage == null;

        if (needsFallback) {
            try {
                const lastLog = await this.telemetryRepository.findOne({
                    where: { vehicleId: id },
                    order: { timestamp: 'DESC' },
                });
                if (lastLog) {
                    if (vehicle.fuelLevel == null && lastLog.fuelLevel != null) {
                        vehicle.fuelLevel = Number(lastLog.fuelLevel);
                    }
                    if (vehicle.currentRPM == null && lastLog.rpm != null) {
                        vehicle.currentRPM = Number(lastLog.rpm);
                    }
                    if (vehicle.coolantTemp == null && lastLog.coolantTemp != null) {
                        vehicle.coolantTemp = Number(lastLog.coolantTemp);
                    }
                    // batteryVoltage is stored in rawPayload.obd (Jimi misspells it as "vehicleBatterVoltage" in mV, e.g. 14300 = 14.3V)
                    if (vehicle.batteryVoltage == null) {
                        const rawObd = (lastLog.rawPayload as any)?.obd;
                        const battFallback =
                            rawObd?.vehicleBatterVoltage ??
                            rawObd?.batteryVoltage ??
                            rawObd?.vehicle_battery_voltage ??
                            rawObd?.vehicleBatteryVoltage ??
                            rawObd?.externalVoltage ??
                            rawObd?.battery_voltage;
                        if (battFallback != null) {
                            const parsedBatt = parseFloat(battFallback);
                            if (!isNaN(parsedBatt) && parsedBatt > 0) {
                                vehicle.batteryVoltage = parsedBatt > 100 ? Number((parsedBatt / 1000).toFixed(2)) : parsedBatt;
                            }
                        }
                    }
                    this.logger.debug(
                        `🔄 OBD Fallback applied for ${vehicle.plateNumber}: ` +
                        `RPM=${vehicle.currentRPM}, Coolant=${vehicle.coolantTemp}°C, ` +
                        `Fuel=${vehicle.fuelLevel}%, Battery=${vehicle.batteryVoltage}V`
                    );
                }
            } catch (fallbackError) {
                this.logger.warn(`⚠️ Could not apply OBD telemetry fallback: ${fallbackError.message}`);
            }
        }

        // Compute today's, weekly (rolling 7-day), and monthly (current calendar month) mileage & fuel consumption in WAT (UTC+1)
        const now = new Date();
        const WAT_OFFSET_MS = 60 * 60 * 1000;
        const watNow = new Date(now.getTime() + WAT_OFFSET_MS);
        const todayStart = new Date(Date.UTC(watNow.getUTCFullYear(), watNow.getUTCMonth(), watNow.getUTCDate()) - WAT_OFFSET_MS);
        const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000); // rolling 7 days including today
        const monthStart = new Date(Date.UTC(watNow.getUTCFullYear(), watNow.getUTCMonth(), 1) - WAT_OFFSET_MS);

        // Canonical odometer reading (used consistently across total, daily, weekly, monthly calculations)
        const formulaOdometer =
            vehicle.deviceAccumulatedMileage != null && vehicle.initialDeviceMileage != null
                ? (vehicle.baseOdometer || 0) + (vehicle.deviceAccumulatedMileage - vehicle.initialDeviceMileage)
                : (vehicle.baseOdometer || 0) + (vehicle.deviceAccumulatedMileage || 0);
        const resolvedOdometer = Math.max(Number(vehicle.currentMileage || 0), formulaOdometer);

        // Fetch all trips once for total fuel + period mileage/fuel rollups
        const allTrips = await this.tripRepository.find({ where: { vehicleId: id } });

        const sumTripsSince = (since: Date) => {
            let distance = 0;
            let fuel = 0;
            for (const t of allTrips) {
                if (t.startTime && new Date(t.startTime) >= since) {
                    const d = parseFloat(t.distance as any) || 0;
                    // Guard against corrupted GPS spike trips (> 1,500 km in a single trip)
                    if (d > 0 && d <= 1500) {
                        distance += d;
                    }
                    fuel += parseFloat(t.fuelConsumption as any) || 0;
                }
            }
            return { distance, fuel };
        };

        const todayTripStats = sumTripsSince(todayStart);
        const weekTripStats = sumTripsSince(weekStart);
        const monthTripStats = sumTripsSince(monthStart);

        // Fallback: If trip records haven't closed yet in Jimi or telemetry_logs were pruned,
        // check both telemetry_logs AND long-term odometer_history deltas with realistic sanity bounds.
        let todayMileage = todayTripStats.distance;
        let weeklyMileage = weekTripStats.distance;
        let monthlyMileage = monthTripStats.distance;

        if (resolvedOdometer > 0) {
            const baseOdo = Number(vehicle.baseOdometer || 0);
            const minValidMileage = baseOdo > 0 ? baseOdo : 0.01;
            const maxDrivenSinceInstall = baseOdo > 0
                ? Math.max(0, resolvedOdometer - baseOdo)
                : Number.POSITIVE_INFINITY;

            const findEarliestReadingSince = async (since: Date): Promise<number | null> => {
                const [firstTelemetry, firstOdoHist] = await Promise.all([
                    vehicle.imei
                        ? this.telemetryRepository.findOne({
                              where: {
                                  imei: vehicle.imei,
                                  timestamp: MoreThanOrEqual(since),
                                  mileage: MoreThanOrEqual(minValidMileage),
                              },
                              order: { timestamp: 'ASC' },
                          })
                        : Promise.resolve(null),
                    this.odometerRepository.findOne({
                        where: {
                            vehicleId: id,
                            createdAt: MoreThanOrEqual(since),
                            reading: MoreThanOrEqual(minValidMileage),
                        },
                        order: { createdAt: 'ASC' },
                    }),
                ]);

                const candidates: { ts: number; val: number }[] = [];
                if (firstTelemetry?.mileage != null && Number(firstTelemetry.mileage) > 0) {
                    candidates.push({
                        ts: new Date(firstTelemetry.timestamp).getTime(),
                        val: Number(firstTelemetry.mileage),
                    });
                }
                if (firstOdoHist?.reading != null && Number(firstOdoHist.reading) > 0) {
                    candidates.push({
                        ts: new Date(firstOdoHist.createdAt).getTime(),
                        val: Number(firstOdoHist.reading),
                    });
                }
                if (candidates.length === 0) return null;
                candidates.sort((a, b) => a.ts - b.ts);
                return candidates[0].val;
            };

            const [earliestToday, earliestWeek, earliestMonth] = await Promise.all([
                findEarliestReadingSince(todayStart),
                findEarliestReadingSince(weekStart),
                findEarliestReadingSince(monthStart),
            ]);

            const computeSafeDelta = (earliest: number | null, maxRealisticKm: number): number => {
                if (earliest == null || earliest <= 0 || earliest > resolvedOdometer) return 0;
                const rawDelta = Math.min(maxDrivenSinceInstall, Math.max(0, resolvedOdometer - earliest));
                // Reject impossible deltas caused by baseOdometer calibration jumps when baseOdometer was 0
                if (rawDelta > maxRealisticKm) return 0;
                return rawDelta;
            };

            todayMileage = Math.max(todayMileage, computeSafeDelta(earliestToday, 1500));
            weeklyMileage = Math.max(weeklyMileage, computeSafeDelta(earliestWeek, 10500));
            monthlyMileage = Math.max(monthlyMileage, computeSafeDelta(earliestMonth, 35000));
        }

        weeklyMileage = Math.max(weeklyMileage, todayMileage);
        monthlyMileage = Math.max(monthlyMileage, weeklyMileage);

        const totalFuelFromTrips = allTrips.reduce((sum, trip) => sum + (parseFloat(trip.fuelConsumption as any) || 0), 0);
        // Prefer trackerOil (cumulative hardware reading) if available, otherwise use trip sum
        const totalFuelUsed = vehicle.trackerOil != null ? vehicle.trackerOil : totalFuelFromTrips;

        // Fuel consumption breakdown per Day / Week / Month (combining trip telemetry, baseline estimate & card spend)
        const baselineLPer100Km =
            Number((vehicle as any).fuelBaseline) > 0 ? Number((vehicle as any).fuelBaseline) : 12.5;

        const sumCardSpendSince = (since: Date) => {
            if (!Array.isArray(transactions)) return 0;
            return transactions.reduce((sum, tx: any) => {
                const dt = tx?.createdAt ? new Date(tx.createdAt) : null;
                const rawType = String(tx?.type || '').toUpperCase();
                const isFuelSpend = rawType === 'CARD_SPEND' || rawType === 'FUEL_PURCHASE' || rawType === 'DEBIT';
                if (dt && dt >= since && isFuelSpend) {
                    return sum + Math.abs(Number(tx.amount || 0));
                }
                return sum;
            }, 0);
        };

        const buildFuelPeriod = (mileageKm: number, tripFuelL: number, since: Date) => {
            const isEstimated = tripFuelL <= 0 && mileageKm > 0;
            const litres = tripFuelL > 0
                ? tripFuelL
                : mileageKm > 0
                    ? (mileageKm * baselineLPer100Km) / 100
                    : 0;
            const spend = sumCardSpendSince(since);
            const lPer100Km = mileageKm > 0 && litres > 0 ? (litres / mileageKm) * 100 : 0;
            return {
                litres: Math.round(litres * 10) / 10,
                spend: Math.round(spend),
                mileage: Math.round(mileageKm * 10) / 10,
                lPer100Km: Math.round(lPer100Km * 10) / 10,
                isEstimated,
            };
        };

        const fuelConsumption = {
            daily: buildFuelPeriod(todayMileage, todayTripStats.fuel, todayStart),
            weekly: buildFuelPeriod(weeklyMileage, weekTripStats.fuel, weekStart),
            monthly: buildFuelPeriod(monthlyMileage, monthTripStats.fuel, monthStart),
        };

        // Reverse-geocode live or last-known coordinates so the Vehicle Details Location card always has a real address
        const rawLat = (location as any)?.latitude ?? (location as any)?.lat ?? vehicle.lastLatitude;
        const rawLng = (location as any)?.longitude ?? (location as any)?.lng ?? vehicle.lastLongitude;
        const resolvedLat = rawLat != null && !isNaN(Number(rawLat)) && Number(rawLat) !== 0 ? Number(rawLat) : null;
        const resolvedLng = rawLng != null && !isNaN(Number(rawLng)) && Number(rawLng) !== 0 ? Number(rawLng) : null;
        let resolvedAddress: string | null = (location as any)?.address || null;
        if (!resolvedAddress && resolvedLat != null && resolvedLng != null) {
            resolvedAddress = await this.geocodingService.reverseGeocode(resolvedLat, resolvedLng).catch(() => null);
        }

        const effectiveFuelPrice = await this.regionalFuelPriceService
            .resolveEffectiveFuelPrice({
                fuelType: (vehicle as any).fuelType,
                addressOrState: resolvedAddress,
                lat: resolvedLat,
                lng: resolvedLng,
            })
            .catch(() => ({
                pricePerLitre: 1350,
                tier: 4 as const,
                source: 'ESN National Default',
                state: 'National Default',
                fuelType: 'PMS' as const,
            }));

        const {
            fuelLevel: derivedFuelLevel,
            remainingFuel: derivedRemainingFuel,
            isVirtualFuelTracking: isVirtualTracking,
        } = this.resolveDerivedFuel(vehicle, totalFuelUsed);

        return {
            vehicle: {
                ...vehicle,
                lastLatitude: resolvedLat ?? vehicle.lastLatitude,
                lastLongitude: resolvedLng ?? vehicle.lastLongitude,
                lastAddress: resolvedAddress,
                fuelLevel: derivedFuelLevel,
                remainingFuel: derivedRemainingFuel,
                remainingFuelPercentage: derivedFuelLevel,
                isVirtualFuelTracking: isVirtualTracking,
                currentMileage: Math.round(resolvedOdometer * 10) / 10,
                todayMileage: Math.round(todayMileage * 10) / 10,
                weeklyMileage: Math.round(weeklyMileage * 10) / 10,
                monthlyMileage: Math.round(monthlyMileage * 10) / 10,
                totalFuelUsed: Math.round(totalFuelUsed * 100) / 100,
                fuelConsumption,
                activeFuelPrice: effectiveFuelPrice.pricePerLitre,
                fuelPriceSource: effectiveFuelPrice.source,
                fuelPriceTier: effectiveFuelPrice.tier,
                isImmobilized: Boolean(vehicle.isImmobilized),
                immobilizationMode: vehicle.immobilizationMode || null,
                relaySupported: FleetService.isRelaySupported(vehicle.trackerModel),
            },
            card,
            balance,
            transactions,
            location: location
                ? { ...location, address: resolvedAddress ?? (location as any).address ?? null }
                : (resolvedLat != null && resolvedLng != null
                    ? { latitude: resolvedLat, longitude: resolvedLng, address: resolvedAddress }
                    : null),
            recentAlarms,
            recentTrips,
            odometerHistory,
        };
    }

    async controlVehicleEngine(
        userId: string,
        id: string,
        action: 'cutoff' | 'restore',
        companyId?: string,
        options?: { userEmail?: string; skipAudit?: boolean; mode?: string; safeSpeed?: number },
    ): Promise<{
        success: boolean;
        action: 'cutoff' | 'restore';
        isImmobilized: boolean;
        immobilizationMode: RelayControlMode | null;
        commandSent: string;
        message: string;
        raw?: any;
    }> {
        const vehicle = await this.findOne(userId, id, companyId);
        if (!vehicle.imei || !vehicle.imei.trim()) {
            throw new BadRequestException('This vehicle does not have a GPS tracker IMEI configured for remote shutdown.');
        }

        if (!FleetService.isRelaySupported(vehicle.trackerModel)) {
            throw new BadRequestException(
                `Remote engine shutdown is not supported on ${vehicle.trackerModel} trackers (OBD-II plug-in devices have no physical cut-off relay).`,
            );
        }

        // For restore, always honor the shutdown method stored on the vehicle so RELAY2/RELAY3 restore correctly.
        const effectiveMode =
            action === 'restore'
                ? FleetService.normalizeRelayMode(vehicle.immobilizationMode || options?.mode)
                : FleetService.normalizeRelayMode(options?.mode);
        const safeSpeed = action === 'cutoff' || options?.safeSpeed !== undefined ? options?.safeSpeed : undefined;
        const spec = this.jimiClient.resolveRelayInstruction(action, effectiveMode, safeSpeed);

        try {
            const raw = await this.jimiClient.sendRelayCommand(vehicle.imei.trim(), action, effectiveMode, safeSpeed);
            const isImmobilized = action === 'cutoff';
            const nextMode: RelayControlMode | null = isImmobilized ? effectiveMode : null;
            await this.vehicleRepository.update(vehicle.id, {
                isImmobilized,
                immobilizationMode: nextMode,
            });

            const msg =
                action === 'cutoff'
                    ? `Shutdown command sent to ${vehicle.plateNumber}. Vehicle will immobilize safely.`
                    : `Power restore command sent to ${vehicle.plateNumber}. Please cycle the ignition OFF → ON before starting.`;
            this.logger.warn(
                `🔐 Remote engine control [${action}/${effectiveMode} -> ${spec.commandText}] succeeded for ${vehicle.plateNumber} (IMEI: ${vehicle.imei})`,
            );

            if (!options?.skipAudit && (vehicle.companyId || companyId)) {
                try {
                    const auditRow = this.securityAuditRepository.create({
                        companyId: vehicle.companyId || companyId!,
                        userId,
                        userEmail: options?.userEmail || null,
                        action: isImmobilized ? 'ENGINE_CUTOFF' : 'ENGINE_RESTORE',
                        targetType: 'VEHICLE',
                        targetId: vehicle.id,
                        targetLabel: vehicle.plateNumber,
                        reason: isImmobilized
                            ? `Remote engine shutdown (${effectiveMode}) from Vehicle Details`
                            : `Remote engine power restore (${effectiveMode}) from Vehicle Details`,
                        metadata: {
                            imei: vehicle.imei,
                            trackerModel: vehicle.trackerModel,
                            mode: effectiveMode,
                            command: spec.commandText,
                            message: msg,
                        },
                    });
                    await this.securityAuditRepository.save(auditRow);
                } catch (auditErr: any) {
                    this.logger.warn(`Failed to write engine control audit log: ${auditErr?.message}`);
                }
            }

            return {
                success: true,
                action,
                isImmobilized,
                immobilizationMode: nextMode,
                commandSent: spec.commandText,
                message: msg,
                raw,
            };
        } catch (error) {
            this.logger.error(`❌ Remote engine control [${action}/${effectiveMode}] failed for ${vehicle.plateNumber}: ${error.message}`);
            throw new BadRequestException(
                `Tracker rejected remote ${action === 'cutoff' ? 'shutdown' : 'restore'} command: ${error.message}`,
            );
        }
    }

    async update(id: string, updateDto: UpdateVehicleDto, userId?: string, companyId?: string): Promise<Vehicle> {
        // Null-safe trim: imei can be null (clearing) or undefined (not sent) — both are fine
        if (updateDto.imei !== undefined && updateDto.imei !== null && updateDto.imei.trim() === '') {
            updateDto.imei = null;
        }

        const query: any = companyId ? { id, companyId } : (userId ? { id, userId } : { id });
        const vehicle = await this.vehicleRepository.findOne({ where: query });
        if (!vehicle) throw new NotFoundException('Vehicle not found');

        // Capture previous values to detect changes
        const prevFuelBaseline = vehicle.fuelBaseline;
        const prevImei = vehicle.imei;

        const { baseFuelLevel, ...updateFields } = updateDto;
        Object.assign(vehicle, updateFields);
        Object.assign(
            vehicle,
            this.computeFuelFromPercentage(baseFuelLevel, vehicle.tankCapacity),
        );

        // When a new IMEI is being set for the first time, enrich from Jimi (mirrors create() behaviour)
        const newImei = updateDto.imei;
        if (newImei && newImei !== prevImei) {
            this.logger.debug(`New IMEI assigned during update: ${newImei} — fetching device details from Jimi`);
            try {
                const [detail, locations] = await Promise.all([
                    this.jimiClient.getDeviceDetail(newImei).catch(() => null),
                    this.jimiClient.getLocation(newImei).catch(() => []),
                ]);

                if (detail) {
                    if (!vehicle.trackerModel && detail.mcType)              vehicle.trackerModel        = detail.mcType;
                    if (!vehicle.iccid      && detail.iccid)                 vehicle.iccid               = detail.iccid;
                    if (!vehicle.vin        && (detail.vin || detail.carFrame)) vehicle.vin              = detail.vin || detail.carFrame;
                    if (detail.expiration)                                   vehicle.serviceExpiry       = new Date(detail.expiration);
                    if (detail.activationTime)                               vehicle.activationDate      = new Date(detail.activationTime);
                    if (detail.currentMileage != null && !vehicle.initialDeviceMileage) {
                        vehicle.initialDeviceMileage = parseFloat(detail.currentMileage);
                    }
                }

                if (locations && (locations as any[]).length > 0 && !vehicle.initialDeviceMileage) {
                    const loc = (locations as any[])[0];
                    if      (loc.currentMileage != null) vehicle.initialDeviceMileage = parseFloat(loc.currentMileage);
                    else if (loc.totalMileage   != null) vehicle.initialDeviceMileage = parseFloat(loc.totalMileage);
                }
            } catch (err) {
                this.logger.error(`❌ Jimi enrichment failed for IMEI ${newImei} during update: ${err.message}`);
            }
        }

        let savedVehicle: Vehicle;
        try {
            savedVehicle = await this.vehicleRepository.save(vehicle) as unknown as Vehicle;
        } catch (err: any) {
            // Catch unique-constraint violation so we return a clean 409 instead of a raw 500
            if (err?.code === '23505' || err?.message?.toLowerCase().includes('unique') || err?.message?.toLowerCase().includes('duplicate')) {
                throw new ConflictException(`IMEI '${updateDto.imei}' is already assigned to another vehicle`);
            }
            throw err;
        }

        if (baseFuelLevel != null && !Number.isNaN(Number(baseFuelLevel))) {
            await this.recordCalibratedFuelLog(savedVehicle);
        }

        // Propagate fuelBaseline changes to the Jimi device if tracking IMEI is active
        if (updateDto.fuelBaseline !== undefined && updateDto.fuelBaseline !== prevFuelBaseline && vehicle.imei) {
            try {
                await this.jimiClient.updateDevice(vehicle.imei, {
                    oil_wear: updateDto.fuelBaseline,
                });
                this.logger.log(`⛽ Successfully synced fuelBaseline (${updateDto.fuelBaseline} L/100km) to Jimi device (oil_wear) for IMEI: ${vehicle.imei}`);
            } catch (err) {
                this.logger.error(`❌ Failed to sync fuelBaseline to Jimi device for IMEI ${vehicle.imei}: ${err.message}`);
            }
        }

        // Invalidate Cache
        await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`);

        return savedVehicle;
    }

    /**
     * Bind an issued, unassigned card to a vehicle identified by its VIN.
     */
    async bindCard(vin: string, cardId: string): Promise<Vehicle> {
        // Look up vehicle by VIN
        const vehicle = await this.vehicleRepository.findOne({ where: { vin } });
        if (!vehicle) throw new NotFoundException(`Vehicle with VIN '${vin}' not found`);

        const card = await this.cardRepository.findOne({ where: { id: cardId } });
        if (!card) throw new NotFoundException('Card not found');
        if (card.status === CardStatus.REQUESTED) throw new BadRequestException('Card has not been issued yet and cannot be assigned');
        if (card.vehicleId && card.vehicleId !== vehicle.id) throw new BadRequestException('Card is already assigned to a different vehicle');
        if (card.companyId !== vehicle.companyId) throw new BadRequestException('Card does not belong to the same company as the vehicle');

        // Link card to vehicle using internal UUID (stored internally), VIN is the lookup key
        // Only set FK columns — setting the full relation object triggers TypeORM cascade UPDATE errors.
        await this.cardRepository.update(card.id, {
            vehicleId: vehicle.id,
            userId: vehicle.userId,
        });

        // Invalidate Cache
        await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`);

        return this.vehicleRepository.findOne({ where: { id: vehicle.id }, relations: ['cards'] }) as unknown as Promise<Vehicle>;
    }

    /**
     * Bind an issued, unassigned card to a vehicle identified by its UUID.
     */
    async bindCardById(vehicleId: string, cardId: string, companyId?: string): Promise<Vehicle> {
        if (!this.isValidUUID(vehicleId)) throw new BadRequestException('Invalid vehicle ID format');
        if (!this.isValidUUID(cardId)) throw new BadRequestException('Invalid card ID format');
        // Look up vehicle by ID
        const vehicle = await this.vehicleRepository.findOne({ where: { id: vehicleId } });
        if (!vehicle) throw new NotFoundException(`Vehicle with ID '${vehicleId}' not found`);

        if (companyId && vehicle.companyId !== companyId) {
            throw new BadRequestException('Vehicle does not belong to your company');
        }

        const card = await this.cardRepository.findOne({ where: { id: cardId } });
        if (!card) throw new NotFoundException('Card not found');
        if (companyId && card.companyId !== companyId) {
            throw new BadRequestException('Card does not belong to your company');
        }
        if (card.status === CardStatus.REQUESTED) throw new BadRequestException('Card has not been issued yet and cannot be assigned');
        if (card.vehicleId && card.vehicleId !== vehicle.id) throw new BadRequestException('Card is already assigned to a different vehicle');
        if (card.companyId !== vehicle.companyId) throw new BadRequestException('Card does not belong to the same company as the vehicle');

        // Only set FK columns — setting the full relation object triggers TypeORM cascade UPDATE errors.
        await this.cardRepository.update(card.id, {
            vehicleId: vehicle.id,
            userId: vehicle.userId,
        });

        // Invalidate Cache
        await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`);

        return this.vehicleRepository.findOne({ where: { id: vehicle.id }, relations: ['cards'] }) as unknown as Promise<Vehicle>;
    }

    /**
     * Unbind all cards from a vehicle identified by its VIN.
     */
    async unbindCard(vin: string): Promise<Vehicle> {
        const vehicle = await this.vehicleRepository.findOne({ where: { vin } });
        if (!vehicle) throw new NotFoundException(`Vehicle with VIN '${vin}' not found`);

        const cards = await this.cardRepository.find({ where: { vehicleId: vehicle.id } });
        for (const card of cards) {
            this.logger.warn(`[LIFECYCLE] unbindCard (VIN: ${vin}): Unbinding card ${card.id} (Ref: ${card.cardReference}) from vehicle ${vehicle.id}. Previous vehicleId: ${card.vehicleId}`);
            await this.cardRepository.update(card.id, { vehicleId: null, userId: null });
            this.logger.warn(`[LIFECYCLE] unbindCard (VIN: ${vin}): Saved card ${card.id} with vehicleId: null`);
        }

        // Invalidate Cache
        await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`);

        return this.vehicleRepository.save(vehicle) as unknown as Promise<Vehicle>;
    }

    /**
     * Unbind a specific card by its ID.
     */
    async unbindCardById(cardId: string, companyId?: string): Promise<void> {
        if (!this.isValidUUID(cardId)) throw new BadRequestException('Invalid card ID format');
        const card = await this.cardRepository.findOne({ where: { id: cardId } });
        if (!card) throw new NotFoundException('Card not found');

        if (companyId && card.companyId !== companyId) {
            throw new BadRequestException('Card does not belong to your company');
        }

        if (card.vehicleId) {
            const vehicle = await this.vehicleRepository.findOne({ where: { id: card.vehicleId } });
            this.logger.warn(`[LIFECYCLE] unbindCardById: Unbinding card ${card.id} (Ref: ${card.cardReference}) from vehicle ${card.vehicleId}. Caller companyId: ${companyId}`);
            await this.cardRepository.update(card.id, { vehicleId: null, userId: null });
            this.logger.warn(`[LIFECYCLE] unbindCardById: Saved card ${card.id} with vehicleId: null`);

            if (vehicle) {
                // Invalidate Cache
                await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`);
            }
        }
    }

    /**
     * Atomically swaps the card on a vehicle:
     * 1. Unbinds any card(s) currently on the vehicle.
     * 2. Binds the new card to the vehicle.
     * Scoped to the caller's companyId for security.
     */
    async swapCardOnVehicle(vehicleId: string, newCardId: string, companyId: string): Promise<Vehicle> {
        if (!this.isValidUUID(vehicleId)) throw new BadRequestException('Invalid vehicle ID format');
        if (!this.isValidUUID(newCardId)) throw new BadRequestException('Invalid card ID format');

        // 1. Verify vehicle belongs to the caller's company
        const vehicle = await this.vehicleRepository.findOne({ where: { id: vehicleId, companyId } });
        if (!vehicle) throw new NotFoundException('Vehicle not found or does not belong to your company');

        // 2. Unbind any card(s) currently assigned to this vehicle
        const existingCards = await this.cardRepository.find({ where: { vehicleId } });
        for (const c of existingCards) {
            this.logger.warn(`[LIFECYCLE] swapCardOnVehicle: Unbinding existing card ${c.id} (Ref: ${c.cardReference}) from vehicle ${vehicleId}`);
            await this.cardRepository.update(c.id, { vehicleId: null, userId: null });
            this.logger.warn(`[LIFECYCLE] swapCardOnVehicle: Saved old card ${c.id} with vehicleId: null`);
        }

        // 3. Validate and bind the new card
        const newCard = await this.cardRepository.findOne({ where: { id: newCardId } });
        if (!newCard) throw new NotFoundException('Card not found');
        if (newCard.companyId !== companyId) throw new BadRequestException('Card does not belong to your company');
        if (newCard.status === CardStatus.REQUESTED) throw new BadRequestException('Card has not been issued yet and cannot be assigned');
        // After the unbind above, this vehicle's old card is cleared; only block if bound to a completely different vehicle
        if (newCard.vehicleId && newCard.vehicleId !== vehicleId) {
            throw new BadRequestException('Card is already assigned to a different vehicle');
        }

        await this.cardRepository.update(newCard.id, {
            vehicleId: vehicle.id,
            userId: vehicle.userId ?? null,
        });

        // 4. Invalidate fleet summary cache
        await this.cacheManager.del(`fleet_summary_${companyId}`);

        return this.vehicleRepository.findOne({
            where: { id: vehicle.id },
            relations: ['cards'],
        }) as unknown as Promise<Vehicle>;
    }

    /**
     * Returns a summary list of all vehicles owned by a company,
     * each enriched with their assigned card details.
     */
    async getCompanyFleetSummary(companyId: string): Promise<any[]> {
        const cacheKey = `fleet_summary_${companyId}`;
        const cachedData = await this.cacheManager.get<any[]>(cacheKey);
        if (cachedData) {
            this.logger.debug(`Returning cached fleet summary for company ${companyId}`);
            return cachedData;
        }

        const vehicles = await this.vehicleRepository.find({
            where: { companyId },
            relations: ['cards'],
            order: { createdAt: 'DESC' },
        });

        // Fast Incident-Based Driver Scoring
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const recentIncidents = await this.incidentRepository
            .createQueryBuilder('incident')
            .innerJoin('incident.vehicle', 'vehicle')
            .where('vehicle.companyId = :companyId', { companyId })
            .andWhere('incident.timestamp >= :thirtyDaysAgo', { thirtyDaysAgo })
            .select(['incident.vehicleId'])
            .getMany();

        const incidentsByVehicle = recentIncidents.reduce((acc, inc) => {
            acc[inc.vehicleId] = (acc[inc.vehicleId] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        let usedTodayMap: Record<string, number> = {};
        let todayFuelUsedMap: Record<string, number> = {};
        // Latest runningBalance per vehicle from transactions table (fallback when card.metadata.balance is null)
        let latestTxBalanceMap: Record<string, number> = {};

        if (vehicles.length > 0) {
            const vehicleIds = vehicles.map(v => v.id);
            // Compute Nigeria (WAT, UTC+1) midnight so Today's Usage resets at 00:00 Lagos time
            const watOffsetMs = 60 * 60 * 1000;
            const nowWat = new Date(Date.now() + watOffsetMs);
            const todayStart = new Date(
                Date.UTC(nowWat.getUTCFullYear(), nowWat.getUTCMonth(), nowWat.getUTCDate()) - watOffsetMs,
            );

            const todayTransactions = await this.transactionRepository
                .createQueryBuilder('tx')
                .where('tx.vehicleId IN (:...vehicleIds)', { vehicleIds })
                .andWhere('tx.createdAt >= :todayStart', { todayStart })
                .andWhere('tx.type = :type', { type: 'card_spend' }) // Assuming TransactionType.CARD_SPEND string value
                .andWhere('tx.status = :status', { status: 'completed' }) // Assuming TransactionStatus.COMPLETED string value
                .select(['tx.vehicleId AS "vehicleId"', 'SUM(ABS(tx.amount)) AS "usedToday"'])
                .groupBy('tx.vehicleId')
                .getRawMany();

            usedTodayMap = todayTransactions.reduce((acc, row) => {
                acc[row.vehicleId] = row.usedToday ? parseFloat(row.usedToday) : 0;
                return acc;
            }, {} as Record<string, number>);

            // 2. Query today's trips for all vehicles to compute actual fuel used today (litres)
            const todayTrips = await this.tripRepository
                .createQueryBuilder('trip')
                .where('trip.vehicleId IN (:...vehicleIds)', { vehicleIds })
                .andWhere('trip.startTime >= :todayStart', { todayStart })
                .select([
                    'trip.vehicleId AS "vehicleId"',
                    'SUM(trip.distance) AS "totalDistance"',
                    'SUM(trip.fuelConsumption) AS "totalFuel"'
                ])
                .groupBy('trip.vehicleId')
                .getRawMany();

            const todayTripsMap: Record<string, { totalDistance: number; totalFuel: number }> = {};
            for (const row of todayTrips) {
                todayTripsMap[row.vehicleId] = {
                    totalDistance: parseFloat(row.totalDistance) || 0,
                    totalFuel: parseFloat(row.totalFuel) || 0,
                };
            }

            // Also fetch earliest telemetry log today for IoT vehicles to handle active/pending trips
            const earliestTelemetryMap: Record<string, number> = {};
            const imeisWithDevice = vehicles.filter(v => v.imei && v.imei.trim() !== '').map(v => v.imei);
            if (imeisWithDevice.length > 0) {
                const earliestLogs = await this.telemetryRepository.query(`
                    SELECT DISTINCT ON (imei) imei, mileage
                    FROM telemetry_logs
                    WHERE imei = ANY($1::text[])
                      AND timestamp >= $2
                      AND mileage IS NOT NULL
                    ORDER BY imei, timestamp ASC
                `, [imeisWithDevice, todayStart]);
                for (const row of earliestLogs) {
                    earliestTelemetryMap[row.imei] = parseFloat(row.mileage) || 0;
                }
            }

            // Compute fuel used today (litres) specifically for vehicles with IoT
            for (const v of vehicles) {
                const hasIot = Boolean(v.imei && v.imei.trim() !== '');
                if (!hasIot) {
                    todayFuelUsedMap[v.id] = 0;
                    continue;
                }

                // Determine vehicle consumption rate strictly in L/100km
                // Priority: configured/learned fuelBaseline → live L/100KM telemetry → trackerOil average → tank-class fallback
                let consumptionRate: number | null = null;
                if (v.fuelBaseline && Number(v.fuelBaseline) > 0) {
                    consumptionRate = Number(v.fuelBaseline);
                } else if (
                    v.currentFuelConsumption &&
                    Number(v.currentFuelConsumption) > 0 &&
                    String(v.currentConsumptionMethod || '').toUpperCase() === 'L/100KM'
                ) {
                    consumptionRate = Number(v.currentFuelConsumption);
                } else if (v.trackerOil && v.trackerOil > 0 && (v.currentMileage || 0) > 100) {
                    const derived = (v.trackerOil / (v.currentMileage || 1)) * 100;
                    if (derived >= 4 && derived <= 50) {
                        consumptionRate = derived;
                    }
                }

                const tankCap = Number(v.tankCapacity || 0);
                const tankClassFallback =
                    tankCap >= 200 ? 30.0 :
                    tankCap >= 90 ? 20.0 :
                    tankCap >= 70 ? 15.5 :
                    tankCap >= 55 ? 12.0 :
                    tankCap > 0 ? 10.0 : 12.0;

                const tripData = todayTripsMap[v.id];
                const earliestOdo = earliestTelemetryMap[v.imei];
                const telemetryDistance = (earliestOdo && v.currentMileage > earliestOdo)
                    ? v.currentMileage - earliestOdo
                    : 0;
                const effectiveTodayDistance = Math.max(tripData?.totalDistance || 0, telemetryDistance);

                if (tripData && tripData.totalFuel > 0) {
                    todayFuelUsedMap[v.id] = Math.round(tripData.totalFuel * 10) / 10;
                } else if (effectiveTodayDistance > 0) {
                    const rate = consumptionRate || tankClassFallback;
                    todayFuelUsedMap[v.id] = Math.round(((effectiveTodayDistance * rate) / 100) * 10) / 10;
                } else {
                    todayFuelUsedMap[v.id] = 0;
                }
            }

            // Fetch latest running balance per vehicle from transaction history
            // This is used as a fallback when card.metadata.balance hasn't been synced yet
            const latestTxBalances = await this.transactionRepository.query(`
                SELECT DISTINCT ON ("vehicleId") "vehicleId", "runningBalance"
                FROM transactions
                WHERE "vehicleId" = ANY($1::uuid[])
                  AND "runningBalance" IS NOT NULL
                  AND "runningBalance" > 0
                ORDER BY "vehicleId", "createdAt" DESC
            `, [vehicleIds]);

            latestTxBalanceMap = latestTxBalances.reduce((acc: Record<string, number>, row: any) => {
                acc[row.vehicleId] = parseFloat(row.runningBalance) || 0;
                return acc;
            }, {});
        }

        // Resolve reverse-geocoded street addresses for vehicles with GPS coordinates (cached in GeocodingService)
        const addressMap: Record<string, string | null> = {};
        await Promise.all(
            vehicles.map(async (v) => {
                if (v.lastLatitude != null && v.lastLongitude != null) {
                    const lat = Number(v.lastLatitude);
                    const lng = Number(v.lastLongitude);
                    if (!isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0)) {
                        addressMap[v.id] = await this.geocodingService.reverseGeocode(lat, lng).catch(() => null);
                        return;
                    }
                }
                addressMap[v.id] = null;
            }),
        );

        const nationalPmsPrice = await this.regionalFuelPriceService.getNationalDefaultPrice('PMS').catch(() => 1350);

        const result = vehicles.map((vehicle) => {
            // Pick the primary (first active) card assigned to this vehicle
            const card = vehicle.cards?.find(c => c.status !== CardStatus.REQUESTED) || vehicle.cards?.[0] || null;

            // Calculate driverScore starting from 100
            const incidents = incidentsByVehicle[vehicle.id] || 0;
            const driverScore = Math.max(0, 100 - (incidents * 10));

            const hasIot = Boolean(vehicle.imei && vehicle.imei.trim() !== '');
            const cardSpendToday = usedTodayMap[vehicle.id] || 0;
            const cardLitresToday = cardSpendToday > 0 ? Math.round((cardSpendToday / nationalPmsPrice) * 10) / 10 : 0;
            const fuelUsedToday = hasIot && (todayFuelUsedMap[vehicle.id] || 0) > 0
                ? todayFuelUsedMap[vehicle.id]
                : cardLitresToday;

            return {
                vehicleId: vehicle.id,
                plateNumber: vehicle.plateNumber,
                make: vehicle.make,
                model: vehicle.model,
                year: vehicle.year,
                assignedDriver: vehicle.assignedDriver,
                department: vehicle.department,
                contractId: vehicle.contractId || card?.metadata?.contractId || null,
                driverScore,
                // Card fields
                cardId: card?.id || null,
                cardReference: card?.cardReference || null,
                cardStatus: card?.status || null,
                onafriqAccountId: card?.onafriqAccountId || card?.metadata?.onafriqAccountId || null,
                activatedAt: card?.activatedAt ? card.activatedAt.toISOString() : null,
                metadata: card?.metadata || null,
                // Balance and Usage
                // Fallback: card.metadata.balance (from Onafriq sync) → latest tx runningBalance → null
                runningBalance: card?.metadata?.balance != null
                    ? parseFloat(card.metadata.balance)
                    : (latestTxBalanceMap[vehicle.id] ?? null),
                litres: fuelUsedToday,
                fuelUsedToday,
                usedToday: usedTodayMap[vehicle.id] || 0,
                // OBD Diagnostics
                currentRPM: vehicle.currentRPM,
                coolantTemp: vehicle.coolantTemp,
                batteryVoltage: vehicle.batteryVoltage,
                ...this.resolveDerivedFuel(vehicle),
                trackerOil: vehicle.trackerOil,
                timeSinceEngineStart: vehicle.timeSinceEngineStart,
                airFlow: vehicle.airFlow,
                intakeAirTemp: vehicle.intakeAirTemp,
                acceleratorPedalPosition: vehicle.acceleratorPedalPosition,
                relativeThrottleOpening: vehicle.relativeThrottleOpening,
                absoluteThrottleOpening: vehicle.absoluteThrottleOpening,
                currentFuelConsumption: vehicle.currentFuelConsumption,
                currentConsumptionMethod: vehicle.currentConsumptionMethod,
                // Device Info
                imei: vehicle.imei || null,
                cameraImei: vehicle.cameraImei || null,
                fuelBaseline: vehicle.fuelBaseline,
                tankCapacity: vehicle.tankCapacity,
                deviceAccumulatedMileage: vehicle.deviceAccumulatedMileage,
                // Odometer: currentMileage is the authoritative value (baseOdometer + mileage offset)
                // computed by jimi-sync. Fall back to baseOdometer + deviceAccumulatedMileage if not set.
                currentMileage: vehicle.currentMileage > 0
                    ? vehicle.currentMileage
                    : (vehicle.baseOdometer || 0) + (vehicle.deviceAccumulatedMileage || 0),
                baseOdometer: vehicle.baseOdometer,
                iccid: vehicle.iccid,
                trackerModel: vehicle.trackerModel,
                serviceExpiry: vehicle.serviceExpiry,
                activationDate: vehicle.activationDate,
                // Location & Telemetry
                lat: vehicle.lastLatitude != null ? Number(vehicle.lastLatitude) : null,
                lng: vehicle.lastLongitude != null ? Number(vehicle.lastLongitude) : null,
                lastLatitude: vehicle.lastLatitude != null ? Number(vehicle.lastLatitude) : null,
                lastLongitude: vehicle.lastLongitude != null ? Number(vehicle.lastLongitude) : null,
                lastAddress: addressMap[vehicle.id] || null,
                currentSpeed: vehicle.currentSpeed != null ? Number(vehicle.currentSpeed) : 0,
                lastLocationUpdate: vehicle.lastLocationUpdate,
                // Status fields
                ignitionStatus: vehicle.ignitionStatus,
                isOnline: vehicle.isOnline,
                lastHeartbeat: vehicle.lastHeartbeat,
            };
        });

        await this.cacheManager.set(cacheKey, result, 15000); // cache for 15 seconds
        return result;
    }

    /**
     * Lightweight real-time GPS polling for Command Center.
     * Uses a single batched jimi.device.location.get call per company cached for 9s
     * (with singleflight coalescing and 1006 rate-limit backoff) so moving vehicles
     * glide smoothly every ~10s instead of waiting for the 10-minute heavy cron sync.
     */
    async getCompanyLivePositions(companyId: string): Promise<any[]> {
        const now = Date.now();
        const cached = this.livePosCache.get(companyId);
        if (cached && cached.expiresAt > now) {
            return cached.data;
        }

        const existing = this.livePosInFlight.get(companyId);
        if (existing) {
            return existing;
        }

        const promise = (async () => {
            const vehicles = await this.vehicleRepository.find({
                where: { companyId },
                select: [
                    'id',
                    'imei',
                    'plateNumber',
                    'region',
                    'lastLatitude',
                    'lastLongitude',
                    'currentSpeed',
                    'ignitionStatus',
                    'isOnline',
                    'lastHeartbeat',
                    'lastLocationUpdate',
                ],
                order: { createdAt: 'DESC' },
            });

            const imeis = vehicles
                .map((v) => v.imei?.trim())
                .filter((x): x is string => Boolean(x));

            const locByImei = new Map<string, any>();
            if (imeis.length > 0 && Date.now() >= this.livePosRateLimitedUntil) {
                for (let i = 0; i < imeis.length; i += 100) {
                    const chunk = imeis.slice(i, i + 100);
                    try {
                        const locs = await this.jimiClient.getLocation(chunk.join(','));
                        if (Array.isArray(locs)) {
                            for (const loc of locs) {
                                if (loc?.imei) {
                                    locByImei.set(String(loc.imei).trim(), loc);
                                }
                            }
                        }
                    } catch (err: any) {
                        const msg = String(err?.message || '').toLowerCase();
                        if (msg.includes('1006') || msg.includes('too high') || msg.includes('rate')) {
                            this.livePosRateLimitedUntil = Date.now() + FleetService.LIVE_POS_RATE_LIMIT_MS;
                            this.logger.warn(`Jimi live-positions rate-limited; backing off for 5m (${err?.message})`);
                        } else {
                            this.logger.warn(`Jimi live-positions batch fetch failed: ${err?.message}`);
                        }
                        break;
                    }
                }
            }

            const dbUpdates: Promise<any>[] = [];
            const rows = vehicles.map((v) => {
                const imei = v.imei?.trim();
                const loc = imei ? locByImei.get(imei) : undefined;

                const parsedLat = loc?.lat != null ? parseFloat(loc.lat) : NaN;
                const parsedLng = loc?.lng != null ? parseFloat(loc.lng) : NaN;
                const hasValidLiveCoord =
                    Number.isFinite(parsedLat) &&
                    Number.isFinite(parsedLng) &&
                    (parsedLat !== 0 || parsedLng !== 0);

                const lat = hasValidLiveCoord
                    ? parsedLat
                    : v.lastLatitude != null
                        ? Number(v.lastLatitude)
                        : null;
                const lng = hasValidLiveCoord
                    ? parsedLng
                    : v.lastLongitude != null
                        ? Number(v.lastLongitude)
                        : null;

                const parsedSpeed = loc?.speed != null ? Number(loc.speed) : NaN;
                const currentSpeed = Number.isFinite(parsedSpeed)
                    ? parsedSpeed
                    : v.currentSpeed != null
                        ? Number(v.currentSpeed)
                        : 0;

                const parsedHeading = loc?.direction != null ? Number(loc.direction) : NaN;
                const heading = Number.isFinite(parsedHeading)
                    ? ((parsedHeading % 360) + 360) % 360
                    : null;

                const ignitionStatus =
                    loc?.accStatus !== undefined && loc?.accStatus !== null
                        ? loc.accStatus === '1' || loc.accStatus === 1
                        : Boolean(v.ignitionStatus);

                const isOnline =
                    loc?.status !== undefined && loc?.status !== null
                        ? loc.status === '1' || loc.status === 1
                        : Boolean(v.isOnline);

                const parsedHb = loc?.hbTime ? new Date(loc.hbTime) : null;
                const lastHeartbeat =
                    parsedHb && !isNaN(parsedHb.getTime())
                        ? parsedHb.toISOString()
                        : v.lastHeartbeat
                            ? new Date(v.lastHeartbeat).toISOString()
                            : null;

                const parsedGps = loc?.gpsTime ? new Date(loc.gpsTime) : null;
                const lastLocationUpdate = loc
                    ? parsedGps && !isNaN(parsedGps.getTime())
                        ? parsedGps.toISOString()
                        : new Date().toISOString()
                    : v.lastLocationUpdate
                        ? new Date(v.lastLocationUpdate).toISOString()
                        : null;

                // Persist moved coordinates / status changes softly in DB without delaying response
                if (loc && hasValidLiveCoord) {
                    const prevLat = v.lastLatitude != null ? Number(v.lastLatitude) : 0;
                    const prevLng = v.lastLongitude != null ? Number(v.lastLongitude) : 0;
                    const prevSpeed = v.currentSpeed != null ? Number(v.currentSpeed) : 0;
                    const moved =
                        Math.abs(parsedLat - prevLat) > 0.00003 ||
                        Math.abs(parsedLng - prevLng) > 0.00003;
                    const stateChanged =
                        Math.abs(currentSpeed - prevSpeed) >= 1 ||
                        ignitionStatus !== Boolean(v.ignitionStatus) ||
                        isOnline !== Boolean(v.isOnline);
                    if (moved || stateChanged) {
                        const patch: Partial<Vehicle> = {
                            lastLatitude: parsedLat,
                            lastLongitude: parsedLng,
                            currentSpeed,
                            ignitionStatus,
                            isOnline,
                            lastLocationUpdate: new Date(),
                        };
                        if (parsedHb && !isNaN(parsedHb.getTime())) {
                            patch.lastHeartbeat = parsedHb;
                        }
                        dbUpdates.push(
                            this.vehicleRepository.update({ id: v.id }, patch).catch(() => undefined),
                        );
                    }
                }

                return {
                    id: v.id,
                    vehicleId: v.id,
                    plateNumber: v.plateNumber,
                    region: v.region || null,
                    lat,
                    lng,
                    lastLatitude: lat,
                    lastLongitude: lng,
                    currentSpeed,
                    heading,
                    ignitionStatus,
                    isOnline,
                    lastHeartbeat,
                    lastLocationUpdate,
                    source: loc ? 'jimi-live' : 'db-cache',
                };
            });

            if (dbUpdates.length > 0) {
                void Promise.allSettled(dbUpdates);
            }

            this.livePosCache.set(companyId, {
                expiresAt: Date.now() + FleetService.LIVE_POS_CACHE_TTL_MS,
                data: rows,
            });
            return rows;
        })().finally(() => {
            this.livePosInFlight.delete(companyId);
        });

        this.livePosInFlight.set(companyId, promise);
        return promise;
    }

    async remove(id: string, userId?: string, companyId?: string): Promise<void> {
        const query: any = companyId ? { id, companyId } : (userId ? { id, userId } : { id });
        const vehicle = await this.vehicleRepository.findOne({ where: query });
        if (!vehicle) throw new NotFoundException('Vehicle not found');

        const manager = this.vehicleRepository.manager;

        // Perform cascading cleanup inside a single database transaction to prevent FK constraint violations
        await manager.transaction(async (m) => {
            // 1. Unlink cards assigned to this vehicle (keep cards, clear vehicle assignment)
            await m.query(`UPDATE onafriq_cards SET "vehicleId" = NULL, "userId" = NULL WHERE "vehicleId" = $1`, [id]);

            // 2. Unlink transactions (preserve financial records, clear vehicle FK)
            await m.query(`UPDATE transactions SET "vehicleId" = NULL WHERE "vehicleId" = $1`, [id]);

            // 3. Unlink fuel transactions audit records
            await m.query(`UPDATE fuel_transactions SET "vehicleId" = NULL WHERE "vehicleId" = $1`, [id]);

            // 4. Delete dependent vehicle data (telemetry, trips, incidents, alarms, logs)
            await m.query(`DELETE FROM fuel_logs WHERE "vehicleId" = $1`, [id]);
            await m.query(`DELETE FROM odometer_readings WHERE "vehicleId" = $1`, [id]);
            await m.query(`DELETE FROM safety_incidents WHERE "vehicleId" = $1`, [id]);
            await m.query(`DELETE FROM telemetry_alarms WHERE "vehicleId" = $1`, [id]);
            await m.query(`DELETE FROM telemetry_logs WHERE "vehicleId" = $1`, [id]);
            await m.query(`DELETE FROM trips WHERE "vehicleId" = $1`, [id]);
            await m.query(`DELETE FROM work_orders WHERE "vehicleId" = $1`, [id]);

            // 5. Delete the vehicle itself
            await m.query(`DELETE FROM vehicles WHERE id = $1`, [id]);
        });
        
        // Invalidate Cache
        if (vehicle.companyId) {
            await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`);
        }
    }

    private static readonly DEFAULT_SERVICE_INTERVAL_KM = 5000;
    private static readonly DEFAULT_SERVICE_INTERVAL_DAYS = 90;
    private static readonly APPROACHING_KM_FLOOR = 500;
    private static readonly APPROACHING_DAYS_THRESHOLD = 14;

    private evaluateVehicleMaintenance(
        v: Vehicle,
        latestManualOdo?: number | null,
        lastCompletedServiceDate?: Date | null,
        avgDailyKms?: number | null,
    ) {
        const iotOdo = (Number(v.baseOdometer) || 0) + (Number(v.deviceAccumulatedMileage) || 0);
        const manualOdo = Number(latestManualOdo) || 0;
        const storedMileage = Number((v as any).currentMileage) || 0;
        const currentOdometer = Math.max(iotOdo, manualOdo, storedMileage);

        const lastServiceOdometer = Number(v.lastServiceOdometer) || Number(v.baseOdometer) || 0;
        // Standard Nigerian fleet interval is 5,000 km (treat old untouched 15,000 km schema default as 5,000 km)
        const rawInterval = Number(v.serviceInterval);
        const serviceInterval =
            rawInterval > 0 && rawInterval !== 15000
                ? rawInterval
                : FleetService.DEFAULT_SERVICE_INTERVAL_KM;
        const nextServiceOdometer = lastServiceOdometer + serviceInterval;

        const distanceSinceService = Math.max(0, currentOdometer - lastServiceOdometer);
        const kmRemaining = Math.max(0, serviceInterval - distanceSinceService);
        const approachingKmWindow = Math.max(FleetService.APPROACHING_KM_FLOOR, serviceInterval * 0.1);

        const nowMs = Date.now();
        const woTime = lastCompletedServiceDate ? new Date(lastCompletedServiceDate).getTime() : 0;
        const onboardTime = v.lastServiceDate ? new Date(v.lastServiceDate).getTime() : 0;
        const refDate =
            woTime > 0 || onboardTime > 0
                ? new Date(Math.max(woTime, onboardTime))
                : (v.createdAt || new Date());
        const daysSinceLastService = Math.max(
            0,
            Math.floor((nowMs - new Date(refDate).getTime()) / (1000 * 60 * 60 * 24)),
        );
        const daysRemainingByTime = Math.max(0, FleetService.DEFAULT_SERVICE_INTERVAL_DAYS - daysSinceLastService);

        const mileageOverdue = distanceSinceService >= serviceInterval;
        const timeOverdue = daysSinceLastService >= FleetService.DEFAULT_SERVICE_INTERVAL_DAYS;

        const mileageApproaching = !mileageOverdue && kmRemaining <= approachingKmWindow;
        const timeApproaching = !timeOverdue && daysRemainingByTime <= FleetService.APPROACHING_DAYS_THRESHOLD;

        let status: 'OVERDUE' | 'APPROACHING' | 'HEALTHY' = 'HEALTHY';
        let triggerReason: 'MILEAGE' | 'TIME' | 'BOTH' | null = null;

        if (mileageOverdue || timeOverdue) {
            status = 'OVERDUE';
            triggerReason = mileageOverdue && timeOverdue ? 'BOTH' : mileageOverdue ? 'MILEAGE' : 'TIME';
        } else if (mileageApproaching || timeApproaching) {
            status = 'APPROACHING';
            triggerReason = mileageApproaching && timeApproaching ? 'BOTH' : mileageApproaching ? 'MILEAGE' : 'TIME';
        }

        const effectiveDailyKm = avgDailyKms && avgDailyKms > 0 ? avgDailyKms : null;
        const daysByMileage = effectiveDailyKm ? Math.ceil(kmRemaining / effectiveDailyKm) : null;
        const estimatedDaysUntilService =
            daysByMileage !== null ? Math.min(daysByMileage, daysRemainingByTime) : daysRemainingByTime;

        const nextServiceDate = new Date(nowMs + estimatedDaysUntilService * 24 * 60 * 60 * 1000);

        return {
            status,
            triggerReason,
            currentOdometer: Math.round(currentOdometer),
            lastServiceOdometer: Math.round(lastServiceOdometer),
            nextServiceOdometer: Math.round(nextServiceOdometer),
            serviceInterval,
            distanceSinceService: Math.round(distanceSinceService),
            kmRemaining: Math.round(kmRemaining),
            daysSinceLastService,
            daysRemaining: estimatedDaysUntilService,
            daysRemainingByTime,
            nextServiceDate: nextServiceDate.toISOString(),
            hasIot: Boolean(v.imei && v.imei.trim()),
        };
    }

    private async loadMaintenanceSignals(vehicleIds: string[]) {
        const latestOdoMap = new Map<string, number>();
        const lastServiceDateMap = new Map<string, Date>();
        if (vehicleIds.length === 0) return { latestOdoMap, lastServiceDateMap };

        const [odoRows, woRows] = await Promise.all([
            this.odometerRepository
                .createQueryBuilder('o')
                .select('o.vehicleId', 'vehicleId')
                .addSelect('MAX(o.reading)', 'maxReading')
                .where('o.vehicleId IN (:...ids)', { ids: vehicleIds })
                .groupBy('o.vehicleId')
                .getRawMany()
                .catch((err) => {
                    this.logger.warn(`loadMaintenanceSignals odometer query failed: ${err?.message}`);
                    return [];
                }),
            this.workOrderRepository
                .createQueryBuilder('wo')
                .select('wo.vehicleId', 'vehicleId')
                .addSelect('MAX(COALESCE("wo"."completedDate", "wo"."updatedAt"))', 'lastCompleted')
                .where('wo.vehicleId IN (:...ids)', { ids: vehicleIds })
                .andWhere('wo.status = :completed', { completed: WorkOrderStatus.COMPLETED })
                .groupBy('wo.vehicleId')
                .getRawMany()
                .catch((err) => {
                    this.logger.warn(`loadMaintenanceSignals workOrder query failed: ${err?.message}`);
                    return [];
                }),
        ]);

        for (const r of odoRows) {
            if (r.vehicleId && r.maxReading != null) latestOdoMap.set(r.vehicleId, Number(r.maxReading));
        }
        for (const r of woRows) {
            if (r.vehicleId && r.lastCompleted) lastServiceDateMap.set(r.vehicleId, new Date(r.lastCompleted));
        }
        return { latestOdoMap, lastServiceDateMap };
    }

    async getVehicleMaintenance(userId: string | null, id: string, companyId?: string): Promise<VehicleMaintenanceResponseDto> {
        const vehicle = userId ? await this.findOne(userId, id, companyId) : await this.findOneById(id);

        const [{ latestOdoMap, lastServiceDateMap }, recentTrips] = await Promise.all([
            this.loadMaintenanceSignals([id]),
            this.tripRepository.find({
                where: {
                    vehicleId: id,
                    startTime: MoreThanOrEqual(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
                },
            }),
        ]);

        const totalRecentDistance = recentTrips.reduce((sum, trip) => sum + (parseFloat(trip.distance as any) || 0), 0);
        const averageDailyMileage = totalRecentDistance / 30 || 50;

        const evalRes = this.evaluateVehicleMaintenance(
            vehicle,
            latestOdoMap.get(id),
            lastServiceDateMap.get(id),
            averageDailyMileage,
        );

        return {
            lastServiceOdometer: evalRes.lastServiceOdometer,
            currentOdometer: evalRes.currentOdometer,
            distanceSinceService: evalRes.distanceSinceService,
            serviceInterval: evalRes.serviceInterval,
            kilometersUntilService: evalRes.kmRemaining,
            estimatedDaysUntilService: evalRes.daysRemaining,
            averageDailyMileage: Math.round(averageDailyMileage * 10) / 10,
        };
    }

    async getVehiclePerformance(userId: string | null, id: string, companyId?: string): Promise<VehiclePerformanceResponseDto> {
        const vehicle = userId ? await this.findOne(userId, id, companyId) : await this.findOneById(id);

        // Fetch transactions for the last 30 days
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split('T')[0];

        const transactions = await this.transactionRepository.find({
            where: {
                vehicleId: id,
                status: TransactionStatus.COMPLETED,
                transactionDate: MoreThanOrEqual(thirtyDaysAgoStr),
            },
        });

        const totalFuelCost = transactions.reduce((sum, tx) => sum + (tx.amount || 0), 0);
        const hasIot = Boolean(vehicle && vehicle.imei && vehicle.imei.trim() !== '');

        let totalFuelConsumed = transactions.reduce((sum, tx) => {
            const litres = (tx.metadata as any)?.litres || (tx.metadata as any)?.onafriqData?.litres;
            return sum + (Number(litres) || 0);
        }, 0);

        // Fallback: estimate litres from spend if metadata has no litres (at ₦1300/L)
        if (totalFuelConsumed === 0 && totalFuelCost > 0) {
            totalFuelConsumed = totalFuelCost / 1300.0;
        }

        // Fetch distance for the same period
        const recentTrips = await this.tripRepository.find({
            where: {
                vehicleId: id,
                startTime: MoreThanOrEqual(thirtyDaysAgo),
            },
        });

        const totalDistance = recentTrips.reduce((sum, trip) => sum + (parseFloat(trip.distance as any) || 0), 0);

        // Calculate Fleet Average for comparison (strictly from vehicles with IoT)
        const iotVehicles = await this.vehicleRepository.find({
            where: { companyId: vehicle.companyId }
        });
        const iotVehicleIds = iotVehicles
            .filter(v => Boolean(v.imei && v.imei.trim() !== ''))
            .map(v => v.id);

        let fleetAverageEfficiency = 0;
        if (iotVehicleIds.length > 0) {
            const companyTrips = await this.tripRepository.find({
                where: { vehicleId: In(iotVehicleIds), startTime: MoreThanOrEqual(thirtyDaysAgo) }
            });
            const companyTotalDistance = companyTrips.reduce((sum, trip) => sum + (parseFloat(trip.distance as any) || 0), 0);
            let companyTotalFuel = 0;
            for (const trip of companyTrips) {
                const tripFuel = parseFloat(trip.fuelConsumption as any) || 0;
                const tripDist = parseFloat(trip.distance as any) || 0;
                if (tripFuel > 0) {
                    companyTotalFuel += tripFuel;
                } else if (tripDist > 0) {
                    const v = iotVehicles.find(veh => veh.id === trip.vehicleId);
                    const rate = v?.currentFuelConsumption || v?.fuelBaseline;
                    if (rate && Number(rate) > 0) {
                        companyTotalFuel += (tripDist * Number(rate)) / 100;
                    }
                }
            }
            if (companyTotalFuel > 0 && companyTotalDistance > 0) {
                fleetAverageEfficiency = companyTotalDistance / companyTotalFuel;
            }
        }

        // If vehicle has NO IoT, no consumption rate or fuel efficiency should be applied
        if (!hasIot) {
            return {
                fuelEfficiency: 0,
                costPerKm: totalDistance > 0 ? Math.round((totalFuelCost / totalDistance) * 100) / 100 : 0,
                averageDailyMileage: Math.round((totalDistance / 30) * 10) / 10,
                fuelConsumptionRate: 0,
                utilizationRate: 0,
                totalFuelCost,
                totalFuelConsumed: 0,
                averageFuelPrice: 0,
                fleetAverageEfficiency: Math.round(fleetAverageEfficiency * 100) / 100,
                efficiencyStatus: 'No IoT Device',
                efficiencyMessage: 'Vehicle does not have an active IoT tracker installed. Consumption rate and fuel efficiency tracking are only available for IoT-connected vehicles.',
                potentialSavings: 0,
            };
        }

        // Vehicle HAS IoT - calculate efficiency based on IoT consumption rate
        let fuelConsumptionRate = 0;
        let fuelEfficiency = 0;

        const directRate = vehicle.currentFuelConsumption || vehicle.fuelBaseline;
        if (directRate && Number(directRate) > 0) {
            fuelConsumptionRate = Number(directRate);
            fuelEfficiency = 100 / fuelConsumptionRate;
            if (totalDistance > 0) {
                totalFuelConsumed = (totalDistance * fuelConsumptionRate) / 100;
            }
        } else if (vehicle.trackerOil && vehicle.trackerOil > 0 && (vehicle.currentMileage || 0) > 100) {
            const derived = (vehicle.trackerOil / (vehicle.currentMileage || 1)) * 100;
            if (derived >= 4 && derived <= 50) {
                fuelConsumptionRate = derived;
                fuelEfficiency = 100 / derived;
                if (totalDistance > 0) {
                    totalFuelConsumed = (totalDistance * derived) / 100;
                }
            }
        } else if (totalFuelConsumed > 0 && totalDistance > 0) {
            fuelEfficiency = totalDistance / totalFuelConsumed;
            fuelConsumptionRate = (totalFuelConsumed / totalDistance) * 100;
        }

        const costPerKm = totalDistance > 0 ? totalFuelCost / totalDistance : 0;
        const activeDays = new Set(recentTrips.map(t => t.startTime.toISOString().split('T')[0])).size;
        const utilizationRate = (activeDays / 30) * 100;
        const avgFuelPrice = totalFuelConsumed > 0 ? (totalFuelCost / totalFuelConsumed) : 0;

        let efficiencyStatus = 'Average';
        let efficiencyMessage = `This vehicle is performing inline with the fleet average.`;
        let potentialSavings = 0;

        if (fuelEfficiency > 0 && fleetAverageEfficiency > 0) {
            if (fuelEfficiency < fleetAverageEfficiency) {
                const percentBelow = ((fleetAverageEfficiency - fuelEfficiency) / fleetAverageEfficiency) * 100;
                if (percentBelow > 5) {
                    efficiencyStatus = 'Below Average - Investigate!';
                    efficiencyMessage = `This vehicle is performing ${percentBelow.toFixed(1)}% below the fleet average. Check for mechanical issues, driving patterns, or fuel quality concerns.`;

                    const requiredFuelAtFleetAvg = totalDistance / fleetAverageEfficiency;
                    const wastedFuel = totalFuelConsumed - requiredFuelAtFleetAvg;
                    potentialSavings = wastedFuel * avgFuelPrice;
                }
            } else if (fuelEfficiency > fleetAverageEfficiency) {
                const percentAbove = ((fuelEfficiency - fleetAverageEfficiency) / fleetAverageEfficiency) * 100;
                if (percentAbove > 5) {
                    efficiencyStatus = 'Excellent Efficiency';
                    efficiencyMessage = `This vehicle is performing ${percentAbove.toFixed(1)}% above the fleet average.`;
                }
            }
        }

        return {
            fuelEfficiency: Math.round(fuelEfficiency * 100) / 100,
            costPerKm: Math.round(costPerKm * 100) / 100,
            averageDailyMileage: Math.round((totalDistance / 30) * 10) / 10,
            fuelConsumptionRate: Math.round(fuelConsumptionRate * 100) / 100,
            utilizationRate: Math.round(utilizationRate * 10) / 10,
            totalFuelCost,
            totalFuelConsumed: Math.round(totalFuelConsumed * 10) / 10,
            averageFuelPrice: Math.round(avgFuelPrice * 100) / 100,
            fleetAverageEfficiency: Math.round(fleetAverageEfficiency * 100) / 100,
            efficiencyStatus,
            efficiencyMessage,
            potentialSavings: Math.round(Math.max(0, potentialSavings)),
        };
    }

    /**
     * Map raw JIMI location response to our standard VehicleLocationResponseDto structure.
     */
    private mapJimiLocation(loc: any): any {
        if (!loc) return null;
        
        // JIMI status: "1" = Online/Moving, "0" = Offline/Static
        const isOnline = loc.status === "1" || loc.status === 1;
        const isMoving = isOnline && parseFloat(loc.speed || '0') > 0;
        const rawMileage = loc.currentMileage ?? loc.totalMileage;
        const currentMileage = rawMileage != null && !isNaN(parseFloat(rawMileage))
            ? parseFloat(rawMileage)
            : null;

        return {
            imei: loc.imei,
            lat: loc.lat ? parseFloat(loc.lat) : 0,
            lng: loc.lng ? parseFloat(loc.lng) : 0,
            speed: loc.speed ? parseFloat(loc.speed) : 0,
            currentMileage,
            trackerOil: loc.trackerOil ?? null,
            lastUpdate: loc.gpsTime || loc.hbTime || new Date().toISOString(),
            status: isMoving ? 'Moving' : (isOnline ? 'Static' : 'Offline'),
            ignitionStatus: loc.accStatus === "1" || loc.accStatus === 1,
            isOnline: isOnline,
        };
    }

    async getRealTimeLocation(userId: string, id: string, companyId?: string) {
        const vehicle = await this.findOne(userId, id, companyId);
        this.logger.log(`Fetching real-time location for vehicle: ${vehicle.plateNumber} (IMEI: ${vehicle.imei})`);

        if (!vehicle.imei) {
            this.logger.warn(`Vehicle ${vehicle.plateNumber} has no IMEI. Skipping Jimi real-time location fetch.`);
            return null;
        }

        try {
            // JIMI API call to get location
            const result = await this.jimiClient.execute('jimi.device.location.get', {
                imeis: vehicle.imei,
                map_type: 'GOOGLE',
            });

            const loc = Array.isArray(result) ? result[0] : result;
            return loc ? this.mapJimiLocation(loc) : null;
        } catch (error) {
            this.logger.error(`Failed to fetch real-time location for vehicle ${vehicle.plateNumber}: ${error.message}`);
            return null;
        }
    }

    async getPlaybackData(userId: string, id: string, startTime?: string, endTime?: string, companyId?: string, fuelOnly = false): Promise<VehiclePlaybackResponseDto> {
        const vehicle = await this.findOne(userId, id, companyId);
        
        // Helper to ensure dates are in JIMI's expected 'YYYY-MM-DD HH:mm:ss' format
        const toJimiFormat = (input: string | Date) => {
            const date = typeof input === 'string' ? new Date(input) : input;
            return date.toISOString().replace('T', ' ').split('.')[0];
        };

        // Default to last 24 hours if not provided
        const now = new Date();
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        
        // Sanitize inputs for both DB (Date objects) and API (Jimi string format)
        const startDate = startTime ? new Date(startTime) : yesterday;
        const endDate = endTime ? new Date(endTime) : now;

        const startStr = toJimiFormat(startDate);
        const endStr = toJimiFormat(endDate);

        this.logger.log(`Fetching playback data for vehicle: ${vehicle.plateNumber} (IMEI: ${vehicle.imei}) from ${startStr} to ${endStr}`);

        // 1. Fetch high-resolution GPS track points from JIMI API first if vehicle has an IMEI (skipped in fuelOnly mode)
        let trackPoints: any[] = [];
        if (!fuelOnly && vehicle.imei) {
            try {
                const result = await this.jimiClient.getTrackList(vehicle.imei, startStr, endStr);
                if (Array.isArray(result)) {
                    trackPoints = result;
                } else if (result && Array.isArray(result.list)) {
                    trackPoints = result.list;
                } else if (result && Array.isArray(result.data)) {
                    trackPoints = result.data;
                } else if (result && Array.isArray(result.result)) {
                    trackPoints = result.result;
                }
            } catch (err) {
                this.logger.error(`Error fetching Jimi TrackList for vehicle ${vehicle.plateNumber}: ${err.message}`);
            }
        }

        const jimiPoints = trackPoints
            .map(point => ({
                lat: point.lat ? parseFloat(point.lat) : 0,
                lng: point.lng ? parseFloat(point.lng) : 0,
                gpsTime: point.gpsTime || '',
                direction: Number(point.direction ?? point.course ?? 0),
                gpsSpeed: Number(point.speed ?? point.gpsSpeed ?? 0),
                ignition: (point.accStatus === "1" || point.accStatus === 1 || Number(point.speed ?? point.gpsSpeed ?? 0) > 0) ? "ON" : "OFF",
                accStatus: (point.accStatus === "1" || point.accStatus === 1 || Number(point.speed ?? point.gpsSpeed ?? 0) > 0) ? "ON" : "OFF",
                satellite: Number(point.satellite || 0),
                gpsMode: Number(point.gpsMode || 0),
            }))
            .filter(p => !isNaN(p.lat) && !isNaN(p.lng) && (p.lat !== 0 || p.lng !== 0));

        // 2. Also fetch local telemetry logs for this window
        const localLogs = await this.telemetryRepository.find({
            where: {
                vehicleId: id,
                timestamp: Between(startDate, endDate)
            },
            order: { timestamp: 'ASC' }
        });

        const localPoints: any[] = [];
        for (const log of localLogs) {
            const raw = (log.rawPayload as any) || {};
            const locPayload = raw.location || raw;
            const accRaw = locPayload?.accStatus ?? raw?.accStatus;
            const speedVal = Number(log.speed || locPayload?.speed || 0);
            const isAccOn = accRaw === "1" || accRaw === 1 || accRaw === true || speedVal > 0;
            const dirVal = Number(locPayload?.direction ?? locPayload?.course ?? raw?.direction ?? raw?.course ?? 0);

            // Extract embedded trackPoints if any were saved inside rawPayload (skipped in fuelOnly mode)
            if (!fuelOnly && Array.isArray(raw.trackPoints) && raw.trackPoints.length > 0) {
                for (const tp of raw.trackPoints) {
                    const tpLat = tp.lat ? parseFloat(tp.lat) : 0;
                    const tpLng = tp.lng ? parseFloat(tp.lng) : 0;
                    if (!isNaN(tpLat) && !isNaN(tpLng) && (tpLat !== 0 || tpLng !== 0)) {
                        const tpSpeed = Number(tp.speed ?? tp.gpsSpeed ?? 0);
                        const tpAcc = (tp.accStatus === "1" || tp.accStatus === 1 || tpSpeed > 0) ? "ON" : "OFF";
                        localPoints.push({
                            lat: tpLat,
                            lng: tpLng,
                            gpsTime: tp.gpsTime || toJimiFormat(log.timestamp),
                            direction: Number(tp.direction ?? tp.course ?? dirVal),
                            gpsSpeed: tpSpeed,
                            ignition: tpAcc,
                            accStatus: tpAcc,
                            satellite: Number(tp.satellite || 0),
                            gpsMode: Number(tp.gpsMode || 0),
                        });
                    }
                }
            }

            const hasFuelValue = log.fuelLevel != null || log.remainingFuelPercentage != null || log.remainingFuel != null;
            if (fuelOnly && !hasFuelValue) {
                continue;
            }

            const lat = Number(log.latitude);
            const lng = Number(log.longitude);
            const isFuelEventPoint = log.consumptionMethod === 'Manual Calibration' || log.isRefuelEvent === true;
            if (fuelOnly || (!isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0)) || isFuelEventPoint) {
                localPoints.push({
                    lat: !isNaN(lat) ? lat : 0,
                    lng: !isNaN(lng) ? lng : 0,
                    gpsTime: fuelOnly ? new Date(log.timestamp).toISOString() : toJimiFormat(log.timestamp),
                    direction: dirVal,
                    gpsSpeed: speedVal,
                    ignition: isAccOn ? "ON" : "OFF",
                    accStatus: isAccOn ? "ON" : "OFF",
                    satellite: Number(locPayload?.satellite || 0),
                    gpsMode: Number(locPayload?.gpsMode || 0),
                    remainingFuel: log.remainingFuel ? Number(log.remainingFuel) : null,
                    fuelLevel: log.fuelLevel != null ? Number(log.fuelLevel) : (log.remainingFuelPercentage != null ? Number(log.remainingFuelPercentage) : null),
                    fuelConsumption: log.fuelConsumption ? Number(log.fuelConsumption) : null,
                    mileage: log.mileage != null && !isNaN(Number(log.mileage)) ? Number(log.mileage) : null,
                    consumptionMethod: log.consumptionMethod || null,
                    isRefuelEvent: log.isRefuelEvent || false,
                    isAnomaly: log.isAnomaly || false,
                });
            }
        }

        // Prefer whichever source has higher resolution, or merge and sort chronologically
        const chosenPoints = jimiPoints.length >= localPoints.length && jimiPoints.length > 0
            ? jimiPoints
            : localPoints;

        // Deduplicate by gpsTime + lat + lng (preserve all local fuel samples in fuelOnly mode) and sort ascending
        const seen = new Set<string>();
        const points = (fuelOnly ? localPoints : chosenPoints)
            .filter(p => {
                if (fuelOnly) return true;
                const key = `${p.gpsTime}_${p.lat.toFixed(5)}_${p.lng.toFixed(5)}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            })
            .sort((a, b) => new Date(a.gpsTime).getTime() - new Date(b.gpsTime).getTime());

        this.logger.log(`✅ Playback ready for ${vehicle.plateNumber}: ${points.length} GPS points (Jimi: ${jimiPoints.length}, Local: ${localPoints.length}).`);

        return {
            imei: vehicle.imei,
            plateNumber: vehicle.plateNumber,
            currentMileage: vehicle.currentMileage,
            points,
        };
    }

    async getPredictiveAnalytics(id: string): Promise<PredictiveAnalyticsResponseDto> {
        const vehicle = await this.findOneById(id);
        const performance = await this.getVehiclePerformance(null, id);
        const avgDailyKms = performance.averageDailyMileage || 1; // Fallback to 1 to avoid div by zero

        // 1. Maintenance Forecasting (Dual Mileage + Time + Manual Odometer)
        const { latestOdoMap, lastServiceDateMap } = await this.loadMaintenanceSignals([id]);
        const maintEval = this.evaluateVehicleMaintenance(
            vehicle,
            latestOdoMap.get(id),
            lastServiceDateMap.get(id),
            avgDailyKms,
        );
        const daysUntilService = maintEval.daysRemaining;
        const nextServiceDate = new Date(maintEval.nextServiceDate);

        const maintenance = {
            nextServiceDate: nextServiceDate.toISOString().split('T')[0],
            basis:
                maintEval.triggerReason === 'TIME'
                    ? `90-day time interval (${maintEval.daysSinceLastService}d since last service)`
                    : `5,000 km / 90-day dual rule (${Math.round(avgDailyKms)} km/day avg, ${maintEval.kmRemaining.toLocaleString()} km left)`,
            recommendedAction:
                maintEval.status === 'OVERDUE'
                    ? 'Service overdue — schedule immediately'
                    : `Schedule within ${daysUntilService} days`,
            valueProp: 'Proactive scheduling reduces breakdown risk by 45%',
        };

        // 2. Fuel Budget Forecasting
        const projectedMonthlyCost = Math.round(30 * avgDailyKms * performance.costPerKm);
        const fuelBudget = {
            projectedMonthlyCost,
            basis: `Based on ${Math.round(avgDailyKms * 30)} km avg monthly distance`,
            recommendedBudget: Math.round(projectedMonthlyCost * 1.07),
            bufferBasis: 'Includes 7% buffer for price volatility',
        };

        // 3. Vehicle Lifecycle Planning
        const kmsRemaining = (vehicle.replacementThresholdKm || 250000) - (vehicle.currentMileage || 0);
        const monthsRemaining = Math.max(0, Math.round(kmsRemaining / (avgDailyKms * 30)));
        const replacementDate = new Date();
        replacementDate.setMonth(replacementDate.getMonth() + monthsRemaining);

        const lifecycle = {
            optimalReplacementDate: replacementDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
            monthsRemaining,
            basis: `At projected ${Math.round(vehicle.replacementThresholdKm || 250000).toLocaleString()} km odometer reading`,
        };

        // 4. Route Efficiency Analysis
        const routeEfficiency = {
            plannedDistance: vehicle.plannedDistance || Math.round(avgDailyKms * 1.1),
            actualDistance: Math.round(avgDailyKms),
            reductionPotentialKm: Math.max(0, Math.round((vehicle.plannedDistance || avgDailyKms * 1.1) - avgDailyKms)),
            potentialMonthlySavings: Math.max(0, Math.round((performance.costPerKm * (vehicle.plannedDistance || avgDailyKms * 1.1) - performance.costPerKm * avgDailyKms) * 30)),
        };

        return { maintenance, fuelBudget, lifecycle, routeEfficiency };
    }

    /** Driver Management CRUD */
    async findAllDrivers(companyId: string): Promise<Driver[]> {
        return this.driverRepository.find({
            where: { companyId },
            relations: ['vehicles', 'incidents'],
            order: { createdAt: 'DESC' },
        });
    }

    async findOneDriver(id: string, companyId: string): Promise<Driver> {
        const driver = await this.driverRepository.findOne({ where: { id, companyId } });
        if (!driver) throw new NotFoundException('Driver not found');
        return driver;
    }

    async createDriver(createDto: CreateDriverDto, companyId: string): Promise<Driver> {
        const driver = this.driverRepository.create({
            ...createDto,
            companyId,
        });
        return this.driverRepository.save(driver);
    }

    async updateDriver(id: string, updateDto: UpdateDriverDto, companyId: string): Promise<Driver> {
        const driver = await this.findOneDriver(id, companyId);
        Object.assign(driver, updateDto);
        return this.driverRepository.save(driver);
    }

    async removeDriver(id: string, companyId: string): Promise<void> {
        const driver = await this.findOneDriver(id, companyId);
        await this.driverRepository.remove(driver);
    }

    async getDriverScorecard(companyId: string): Promise<DriverScorecardResponseDto> {
        const [drivers, vehicles, allIncidents, allTrips] = await Promise.all([
            this.driverRepository.find({ where: { companyId }, relations: ['vehicles'] }),
            this.vehicleRepository.find({ where: { companyId } }),
            this.incidentRepository.find({
                where: { vehicle: { companyId } },
                relations: ['vehicle'],
            }),
            this.tripRepository.find({
                where: { vehicle: { companyId }, status: 'completed' },
                relations: ['vehicle'],
            }),
        ]);

        // Build unified driver roster from Driver entities + vehicle.assignedDriver + trip.driverName
        const driverEntries = new Map<string, {
            id: string;
            name: string;
            vehicleIds: Set<string>;
            plates: Set<string>;
        }>();

        for (const d of drivers) {
            const fullName = `${d.firstName || ''} ${d.lastName === '-' ? '' : (d.lastName || '')}`.trim() || 'Driver';
            const key = fullName.toLowerCase();
            const entry = driverEntries.get(key) || {
                id: d.id,
                name: fullName,
                vehicleIds: new Set<string>(),
                plates: new Set<string>(),
            };
            (d.vehicles || []).forEach(v => {
                entry.vehicleIds.add(v.id);
                if (v.plateNumber) entry.plates.add(v.plateNumber);
            });
            driverEntries.set(key, entry);
        }

        for (const v of vehicles) {
            const vDriver = (v.assignedDriver || '').trim();
            if (!vDriver || vDriver.toLowerCase() === 'unassigned') continue;
            const key = vDriver.toLowerCase();
            const entry = driverEntries.get(key) || {
                id: v.driverId || v.id,
                name: vDriver,
                vehicleIds: new Set<string>(),
                plates: new Set<string>(),
            };
            entry.vehicleIds.add(v.id);
            if (v.plateNumber) entry.plates.add(v.plateNumber);
            driverEntries.set(key, entry);
        }

        const benchmarkFuelPrice = await this.regionalFuelPriceService.getNationalDefaultPrice('PMS').catch(() => 1350);
        const scoreboard: any[] = [];
        for (const entry of driverEntries.values()) {
            const dIncidents = allIncidents.filter(
                (inc) => inc.driverId === entry.id || entry.vehicleIds.has(inc.vehicleId),
            );
            const dTrips = allTrips.filter(
                (t) =>
                    (t.driverName && t.driverName.trim().toLowerCase() === entry.name.toLowerCase()) ||
                    entry.vehicleIds.has(t.vehicleId),
            );

            const speedingCount = dIncidents.filter((i) => String(i.type) === 'Speeding').length;
            const harshBrakingCount = dIncidents.filter((i) => String(i.type) === 'Harsh Braking').length;
            const harshAccelCount = dIncidents.filter((i) => String(i.type) === 'Harsh Acceleration').length;
            const idleCount = dIncidents.filter((i) => String(i.type) === 'Idle Violation').length;
            const totalIncidents = dIncidents.length;

            let totalDistance = dTrips.reduce((s, t) => s + (Number(t.distance) || 0), 0);
            let totalFuel = dTrips.reduce((s, t) => s + (Number(t.fuelConsumption) || 0), 0);

            // If no trip fuel recorded yet, derive from vehicle baseline
            if (totalFuel === 0 && totalDistance > 0) {
                const matchedVeh = vehicles.find((v) => entry.vehicleIds.has(v.id));
                const baselineL100 = Number(matchedVeh?.fuelBaseline) > 0 ? Number(matchedVeh.fuelBaseline) : 12;
                totalFuel = (totalDistance * baselineL100) / 100;
            }

            let fuelEfficiency = totalFuel > 0 && totalDistance > 0 ? totalDistance / totalFuel : 0;
            if (fuelEfficiency === 0) {
                const matchedVeh = vehicles.find((v) => entry.vehicleIds.has(v.id));
                const baselineL100 = Number(matchedVeh?.fuelBaseline || matchedVeh?.currentFuelConsumption || 0);
                if (baselineL100 > 0) fuelEfficiency = 100 / baselineL100;
            }

            // Compute Cost/KM using active ESN benchmark fuel price if card spend wasn't available
            const costPerKm = totalDistance > 0 && totalFuel > 0
                ? (totalFuel * benchmarkFuelPrice) / totalDistance
                : (fuelEfficiency > 0 ? benchmarkFuelPrice / fuelEfficiency : 0);

            // Aligned scoring logic with Driver Intelligence
            const safetyDeductions =
                speedingCount * 5 + harshBrakingCount * 5 + harshAccelCount * 4 + idleCount * 3;
            const safetyScore = Math.max(0, 100 - safetyDeductions);
            const effScore = fuelEfficiency > 0 ? Math.min(100, Math.round((fuelEfficiency / 10) * 100)) : 80;
            const finalScore = Math.round(safetyScore * 0.65 + effScore * 0.35);

            let rankLabel = 'Needs Coaching';
            let message = 'Performance Improvement Required';
            let actionLabel = 'Schedule Training';

            if (finalScore >= 90 && totalIncidents === 0) {
                rankLabel = 'Top 5%';
                message = 'Recognition: Top 5% of fleet drivers';
                actionLabel = 'View Profile';
            } else if (finalScore >= 75) {
                rankLabel = 'Good';
                message = totalIncidents > 0 ? `${totalIncidents} safety alert(s) to review` : 'Consistent safe driving';
                actionLabel = totalIncidents > 0 ? 'Review Alerts' : 'View Profile';
            }

            scoreboard.push({
                id: entry.id,
                name: entry.name,
                vehiclePlate: Array.from(entry.plates).join(', ') || 'Unassigned',
                score: finalScore,
                rankLabel,
                totalDistance: Math.round(totalDistance * 10) / 10,
                fuelEfficiency: Math.round(fuelEfficiency * 10) / 10,
                costPerKm: Math.round(costPerKm),
                maintenanceIssues: Math.round(totalIncidents / 2),
                safetyIncidents: totalIncidents,
                speeding: speedingCount,
                harshBraking: harshBrakingCount,
                harshAcceleration: harshAccelCount,
                idling: idleCount,
                message,
                actionLabel,
            });
        }

        return { drivers: scoreboard.sort((a, b) => b.score - a.score) };
    }

    async getDriverIntelligence(companyId: string): Promise<DriverIntelligenceResponseDto> {
        const cacheKey = `driver_intelligence_${companyId}`;
        const cached = await this.cacheManager.get<DriverIntelligenceResponseDto>(cacheKey);
        if (cached) return cached;

        const drivers = await this.driverRepository.find({
            where: { companyId },
            relations: ['vehicles']
        });

        if (!drivers || drivers.length === 0) {
            return {
                averageDriverScore: 0,
                flaggedDriversCount: 0,
                totalDriversCount: 0,
                estimatedMonthlyWaste: 0,
                drivers: []
            };
        }

        // Single aggregation query for all incident counts (both by driverId AND by vehicleId so unassigned-driver incidents aren't dropped)
        const [incidentCounts, vehicleIncidentCounts, companyVehicles] = await Promise.all([
            this.incidentRepository
                .createQueryBuilder('incident')
                .innerJoin('incident.driver', 'driver')
                .where('driver.companyId = :companyId', { companyId })
                .select(['incident.driverId AS "driverId"', 'incident.type AS "type"', 'COUNT(incident.id) AS "count"'])
                .groupBy('incident.driverId')
                .addGroupBy('incident.type')
                .getRawMany(),
            this.incidentRepository
                .createQueryBuilder('incident')
                .innerJoin('incident.vehicle', 'vehicle')
                .where('vehicle.companyId = :companyId', { companyId })
                .select(['incident.vehicleId AS "vehicleId"', 'incident.type AS "type"', 'COUNT(incident.id) AS "count"'])
                .groupBy('incident.vehicleId')
                .addGroupBy('incident.type')
                .getRawMany(),
            this.vehicleRepository.find({ where: { companyId } }),
        ]);

        const countMap = new Map<string, number>();
        for (const row of incidentCounts) {
            countMap.set(`${row.driverId}_${row.type}`, parseInt(row.count, 10) || 0);
        }
        const vehIncidentMap = new Map<string, number>();
        for (const row of vehicleIncidentCounts) {
            vehIncidentMap.set(`${row.vehicleId}_${row.type}`, parseInt(row.count, 10) || 0);
        }

        // Fetch company base speed limit & last 30 days of completed post-trip data for automatic driver intelligence
        let companyBaseSpeedLimit = 100;
        try {
            const coRows = await this.vehicleRepository.manager.query(
                `SELECT (preferences->>'baseSpeedLimit')::float as "baseSpeedLimit",
                        (preferences->'onboarding'->>'baseSpeedLimit')::float as "obSpeedLimit"
                 FROM companies WHERE id = $1 LIMIT 1`,
                [companyId],
            );
            const parsed = Number(coRows?.[0]?.baseSpeedLimit || coRows?.[0]?.obSpeedLimit || 0);
            if (parsed >= 20) companyBaseSpeedLimit = parsed;
        } catch {
            companyBaseSpeedLimit = 100;
        }

        const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const postTrips = await this.tripRepository
            .createQueryBuilder('t')
            .innerJoin('vehicles', 'v', 'v.id = t."vehicleId"')
            .where('v."companyId" = :companyId', { companyId })
            .andWhere('t."startTime" >= :since30d', { since30d })
            .andWhere('t.status = :status', { status: 'completed' })
            .select([
                't."vehicleId" AS "vehicleId"',
                't."maxSpeed" AS "maxSpeed"',
                't."idlingDuration" AS "idlingDuration"',
                't.distance AS "distance"',
            ])
            .getRawMany();

        const postTripsByVehicle = new Map<string, Array<{ maxSpeed: number; idlingDuration: number; distance: number }>>();
        for (const row of postTrips) {
            const vid = row.vehicleId;
            if (!postTripsByVehicle.has(vid)) postTripsByVehicle.set(vid, []);
            postTripsByVehicle.get(vid)!.push({
                maxSpeed: Number(row.maxSpeed || 0),
                idlingDuration: Number(row.idlingDuration || 0),
                distance: Number(row.distance || 0),
            });
        }

        // Aggregate ALL harsh driving & safety hardware alarms per vehicle (last 30 days)
        // directly from telemetry_alarms — the exact same source Command Center displays.
        const alarmsByVehicle = new Map<
            string,
            { braking: number; accel: number; cornering: number; speeding: number; idling: number }
        >();
        try {
            const alarmRows = await this.vehicleRepository.manager.query(
                `SELECT ta."vehicleId" AS "vehicleId",
                        CAST(ta."alertTypeId" AS text) AS "alertTypeId",
                        LOWER(COALESCE(ta."alertTypeName", ta."alarmType", '')) AS "label"
                 FROM telemetry_alarms ta
                 INNER JOIN vehicles v ON v.id = ta."vehicleId"
                 WHERE v."companyId" = $1
                   AND COALESCE(ta."alarmTime", ta."createdAt") >= $2`,
                [companyId, since30d],
            );
            for (const row of alarmRows || []) {
                const vid = row.vehicleId;
                if (!vid) continue;
                const tid = String(row.alertTypeId || '').trim();
                const lbl = String(row.label || '');
                const b = alarmsByVehicle.get(vid) || { braking: 0, accel: 0, cornering: 0, speeding: 0, idling: 0 };
                if (['31', '46', '135', '137'].includes(tid) || lbl.includes('brak') || lbl.includes('decel')) {
                    b.braking++;
                } else if (['30', '45', '134', '136'].includes(tid) || lbl.includes('accel')) {
                    b.accel++;
                } else if (['32', '47', '48'].includes(tid) || lbl.includes('corner') || lbl.includes('sharp turn')) {
                    b.cornering++;
                } else if (tid === '1' || lbl.includes('speed')) {
                    b.speeding++;
                } else if (tid === '28' || lbl.includes('idl')) {
                    b.idling++;
                }
                alarmsByVehicle.set(vid, b);
            }
        } catch {
            // non-blocking if schema differs
        }

        let totalScore = 0;
        let flaggedCount = 0;
        let totalWaste = 0;

        const driverItems: DriverIntelligenceItemDto[] = [];
        for (const driver of drivers) {
            const cleanLastInit = driver.lastName === '-' ? '' : (driver.lastName || '');
            const driverFullNameLower = [driver.firstName, cleanLastInit].filter(Boolean).join(' ').trim().toLowerCase();

            // Match vehicles via FK relation OR assignedDriver text name so alarms on assigned vehicles always link
            const linkedVehiclesMap = new Map<string, any>();
            for (const v of driver.vehicles || []) {
                linkedVehiclesMap.set(v.id, v);
            }
            if (driverFullNameLower) {
                for (const v of companyVehicles) {
                    const assignedLower = String(v.assignedDriver || '').trim().toLowerCase();
                    if (assignedLower && (assignedLower === driverFullNameLower || assignedLower.includes(driverFullNameLower) || driverFullNameLower.includes(assignedLower))) {
                        linkedVehiclesMap.set(v.id, v);
                    }
                }
            }
            const linkedVehicles = Array.from(linkedVehiclesMap.values());
            const assignedVehicle = linkedVehicles.length > 0 ? linkedVehicles[0] : null;
            const hasIot = Boolean(assignedVehicle && assignedVehicle.imei && assignedVehicle.imei.trim() !== '');
            const effectiveSpeedLimit = Number(
                (assignedVehicle as any)?.speedLimit || companyBaseSpeedLimit || 100,
            );

            // Evaluate completed post-trip telemetry for all vehicles assigned to this driver (no trip scheduling required)
            const driverVehicleIds = linkedVehicles.map((v) => v.id);
            let postTripSpeedingCount = 0;
            let postTripIdlingMin = 0;
            let tripsEvaluated = 0;
            for (const vid of driverVehicleIds) {
                const vTrips = postTripsByVehicle.get(vid) || [];
                const vObj = linkedVehicles.find((v) => v.id === vid);
                const vLimit = Number((vObj as any)?.speedLimit || companyBaseSpeedLimit || 100);
                for (const tr of vTrips) {
                    tripsEvaluated++;
                    if (tr.maxSpeed > vLimit && tr.maxSpeed <= 240) {
                        postTripSpeedingCount++;
                    }
                    if (tr.idlingDuration > 0) {
                        postTripIdlingMin += Math.round(tr.idlingDuration);
                    }
                }
            }

            // Combine driver-linked incidents, vehicle-linked incidents, and direct hardware telemetry_alarms
            const alarmTotals = driverVehicleIds.reduce(
                (acc, vid) => {
                    const a = alarmsByVehicle.get(vid);
                    if (a) {
                        acc.braking += a.braking;
                        acc.accel += a.accel;
                        acc.cornering += a.cornering;
                        acc.speeding += a.speeding;
                        acc.idling += a.idling;
                    }
                    return acc;
                },
                { braking: 0, accel: 0, cornering: 0, speeding: 0, idling: 0 },
            );
            const vehIncSum = (type: string) =>
                driverVehicleIds.reduce((s, vid) => s + (vehIncidentMap.get(`${vid}_${type}`) || 0), 0);

            const harshBrakingCount = Math.max(
                countMap.get(`${driver.id}_Harsh Braking`) || 0,
                vehIncSum('Harsh Braking'),
                alarmTotals.braking,
            );
            const incidentSpeedingCount = Math.max(
                countMap.get(`${driver.id}_Speeding`) || 0,
                vehIncSum('Speeding'),
                alarmTotals.speeding,
            );
            const speedingCount = Math.max(incidentSpeedingCount, postTripSpeedingCount);
            const harshAccelCount = Math.max(
                countMap.get(`${driver.id}_Harsh Acceleration`) || 0,
                vehIncSum('Harsh Acceleration'),
                alarmTotals.accel,
            );
            const harshCorneringCount = alarmTotals.cornering;
            const idleIncidentsCount = Math.max(
                countMap.get(`${driver.id}_Idle Violation`) || 0,
                vehIncSum('Idle Violation'),
                alarmTotals.idling,
            );
            const idlingMin = Math.max(idleIncidentsCount * 15, postTripIdlingMin);

            // Aligned scoring logic with Driver Performance scorecard (65% Safety + 35% Fuel Efficiency)

            const safetyDeductions =
                speedingCount * 5 + harshBrakingCount * 5 + harshAccelCount * 4 + harshCorneringCount * 4 + idleIncidentsCount * 3;
            const safetyScore = Math.max(0, 100 - safetyDeductions);

            // Fuel consumption rate only applies to vehicles with Jimi IoT / IMEI
            let consumption: number | null = null;
            let efficiency: number | null = null;
            let effScore = 80;

            if (hasIot && assignedVehicle) {
                const vehicleBaseline = assignedVehicle.currentFuelConsumption
                    ? Number(assignedVehicle.currentFuelConsumption)
                    : (assignedVehicle.fuelBaseline ? Number(assignedVehicle.fuelBaseline) : null);

                if (vehicleBaseline && vehicleBaseline > 0) {
                    consumption = Number(vehicleBaseline.toFixed(1));
                    const kmPerLiter = 100 / vehicleBaseline;
                    effScore = Math.max(0, Math.min(100, Math.round((kmPerLiter / 10) * 100)));
                    efficiency = Math.max(0, Math.min(100, Math.round(effScore - (harshBrakingCount * 3 + idleIncidentsCount * 2))));
                }
            }

            const score = Math.max(0, Math.min(100, Math.round(safetyScore * 0.65 + effScore * 0.35)));

            totalScore += score;
            if (score < 50) flaggedCount++;
            
            totalWaste += (idlingMin * 100) + ((harshBrakingCount + harshAccelCount + harshCorneringCount) * 500);

            const cleanLast = driver.lastName === '-' ? '' : driver.lastName;
            const names = [driver.firstName, cleanLast].filter(Boolean);
            const name = names.join(' ') || 'Unknown Driver';
            const initials = names.map(n => n[0]).join('').toUpperCase() || 'UD';

            let enrollmentReason = undefined;
            if (score < 50) {
                if (speedingCount > 0) {
                    enrollmentReason = `${speedingCount} overspeeding violation(s) recorded`;
                } else if (harshBrakingCount > idleIncidentsCount) {
                    enrollmentReason = 'High harsh braking • RPM spikes detected';
                } else if (idleIncidentsCount > 0) {
                    enrollmentReason = 'High idling • Excessive fuel burn';
                } else {
                    enrollmentReason = 'Below-average safety & efficiency score';
                }
            } else if (score < 75) {
                if (speedingCount > 0) {
                    enrollmentReason = `${speedingCount} overspeeding alert(s) • Coaching recommended`;
                } else if (harshBrakingCount > 0) {
                    enrollmentReason = 'Harsh braking detected • Coaching recommended';
                } else if (harshCorneringCount > 0) {
                    enrollmentReason = `${harshCorneringCount} harsh cornering alert(s) • Coaching recommended`;
                } else {
                    enrollmentReason = 'Moderate efficiency • Room for improvement';
                }
            }

            driverItems.push({
                id: driver.id,
                initials,
                name,
                vehiclePlate: assignedVehicle ? assignedVehicle.plateNumber : 'Unassigned',
                efficiency,
                harshBraking: harshBrakingCount,
                speeding: speedingCount,
                harshAcceleration: harshAccelCount,
                harshCornering: harshCorneringCount,
                idlingMin,
                consumption,
                hasIot,
                score,
                effectiveSpeedLimit,
                tripsEvaluated,
                trainingStatus: driver.isEnrolledInTraining ? 'Enrolled' : (score < 75 ? 'Recommended' : 'Clear'),
                enrollmentReason
            } as any);
        }

        const averageDriverScore = drivers.length > 0 ? Math.round(totalScore / drivers.length) : 0;

        const result: DriverIntelligenceResponseDto = {
            averageDriverScore,
            flaggedDriversCount: flaggedCount,
            totalDriversCount: drivers.length,
            estimatedMonthlyWaste: totalWaste,
            drivers: driverItems.sort((a, b) => b.score - a.score)
        };

        await this.cacheManager.set(cacheKey, result, 30000);
        return result;
    }

    async enrolDrivers(companyId: string, driverIds: string[]): Promise<void> {
        if (!driverIds || driverIds.length === 0) return;
        await this.driverRepository.update(
            { id: driverIds as any, companyId },
            { isEnrolledInTraining: true }
        );
    }

    async getFleetAnalyticsSummary(companyId: string): Promise<FleetAnalyticsSummaryDto> {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const monthStart = new Date();
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);

        const lastMonthStart = new Date(monthStart);
        lastMonthStart.setMonth(lastMonthStart.getMonth() - 1);
        const lastMonthEnd = new Date(monthStart);

        // 1. Today's Stats
        const todaysTrips = await this.tripRepository.find({
            where: { vehicle: { companyId }, startTime: MoreThanOrEqual(todayStart) }
        });
        let todaysDistance = todaysTrips.reduce((sum, t) => sum + (parseFloat(t.distance as any) || 0), 0);
        
        const allVehicles = await this.vehicleRepository.find({ where: { companyId } });
        const totalVehicles = allVehicles.length;
        
        const activeVehicleCount = allVehicles.filter(v => 
            v.isOnline || 
            (v.lastHeartbeat && v.lastHeartbeat >= todayStart) || 
            (v.lastLocationUpdate && v.lastLocationUpdate >= todayStart)
        ).length;

        // 2. High Mileage Alerts - ONLY applies to vehicles with active Jimi IoT / IMEI
        const iotVehicles = allVehicles.filter(v => Boolean(v.imei && v.imei.trim() !== ''));
        const iotVehicleIds = iotVehicles.map(v => v.id);

        // Fallback for active IoT vehicles with ongoing trips that haven't closed yet in Jimi
        if (iotVehicles.length > 0) {
            const earliestLogs = await this.telemetryRepository.query(`
                SELECT DISTINCT ON (imei) imei, mileage
                FROM telemetry_logs
                WHERE imei = ANY($1::text[])
                  AND timestamp >= $2
                  AND mileage IS NOT NULL
                ORDER BY imei, timestamp ASC
            `, [iotVehicles.map(v => v.imei), todayStart]);
            let totalTelemetryDistance = 0;
            for (const row of earliestLogs) {
                const vehicle = iotVehicles.find(v => v.imei === row.imei);
                if (vehicle && vehicle.currentMileage > parseFloat(row.mileage)) {
                    totalTelemetryDistance += (vehicle.currentMileage - parseFloat(row.mileage));
                }
            }
            todaysDistance = Math.max(todaysDistance, totalTelemetryDistance);
        }

        const highMileageAlertCount = iotVehicles.filter(v => {
            const currentOdo = (v.currentMileage && v.currentMileage > 0)
                ? v.currentMileage
                : (v.baseOdometer || 0) + (v.deviceAccumulatedMileage || 0);
            const lastSvc = v.lastServiceOdometer || v.baseOdometer || 0;
            const interval = v.serviceInterval || 15000;
            return (currentOdo - lastSvc) >= interval;
        }).length;

        // 3. Monthly Stats & Average Efficiency - ONLY from vehicles that have IoT
        let averageEfficiency = 0;
        let monthlyTotalDistance = 0;
        let lmDistance = 0;
        let improvement = 0;

        if (iotVehicleIds.length > 0) {
            const monthlyTrips = await this.tripRepository.find({
                where: { vehicleId: In(iotVehicleIds), startTime: MoreThanOrEqual(monthStart) }
            });
            monthlyTotalDistance = monthlyTrips.reduce((sum, t) => sum + (parseFloat(t.distance as any) || 0), 0);
            
            let monthlyLiters = 0;
            for (const trip of monthlyTrips) {
                const tripFuel = parseFloat(trip.fuelConsumption as any) || 0;
                const tripDist = parseFloat(trip.distance as any) || 0;
                if (tripFuel > 0) {
                    monthlyLiters += tripFuel;
                } else if (tripDist > 0) {
                    const v = iotVehicles.find(veh => veh.id === trip.vehicleId);
                    const rate = v?.currentFuelConsumption || v?.fuelBaseline;
                    if (rate && Number(rate) > 0) {
                        monthlyLiters += (tripDist * Number(rate)) / 100;
                    }
                }
            }

            // Fallback for IoT vehicles with trackerOil and currentMileage
            if (monthlyLiters === 0 && monthlyTotalDistance > 0) {
                for (const v of iotVehicles) {
                    const currentOdo = (v.currentMileage && v.currentMileage > 0) ? v.currentMileage : 0;
                    if (v.trackerOil && v.trackerOil > 0 && currentOdo > 100) {
                        const rate = (v.trackerOil / currentOdo) * 100;
                        if (rate >= 4 && rate <= 50) {
                            const vMonthlyTrips = monthlyTrips.filter(t => t.vehicleId === v.id);
                            const vDist = vMonthlyTrips.reduce((s, t) => s + (parseFloat(t.distance as any) || 0), 0);
                            monthlyLiters += (vDist * rate) / 100;
                        }
                    }
                }
            }

            averageEfficiency = (monthlyLiters > 0 && monthlyTotalDistance > 0) 
                ? Math.round((monthlyTotalDistance / monthlyLiters) * 100) / 100 
                : 0;

            // Last Month comparison for IoT vehicles
            const lastMonthTrips = await this.tripRepository.find({
                where: { vehicleId: In(iotVehicleIds), startTime: Between(lastMonthStart, lastMonthEnd) }
            });
            lmDistance = lastMonthTrips.reduce((sum, t) => sum + (parseFloat(t.distance as any) || 0), 0);
            let lmLiters = 0;
            for (const trip of lastMonthTrips) {
                const tripFuel = parseFloat(trip.fuelConsumption as any) || 0;
                const tripDist = parseFloat(trip.distance as any) || 0;
                if (tripFuel > 0) {
                    lmLiters += tripFuel;
                } else if (tripDist > 0) {
                    const v = iotVehicles.find(veh => veh.id === trip.vehicleId);
                    const rate = v?.currentFuelConsumption || v?.fuelBaseline;
                    if (rate && Number(rate) > 0) {
                        lmLiters += (tripDist * Number(rate)) / 100;
                    }
                }
            }
            const lmEfficiency = (lmLiters > 0 && lmDistance > 0) ? lmDistance / lmLiters : 0;
            improvement = lmEfficiency > 0 ? ((averageEfficiency - lmEfficiency) / lmEfficiency) * 100 : 0;
        }

        const monthlyTransactions = await this.transactionRepository.find({
            where: { user: { companyId }, type: TransactionType.CARD_SPEND, createdAt: MoreThanOrEqual(monthStart) },
            relations: ['user']
        });
        const monthlyFuelCost = monthlyTransactions.reduce((sum, t) => sum + (parseFloat(t.amount as any) || 0), 0);

        // Last month fuel cost
        const lastMonthTransactions = await this.transactionRepository.find({
            where: { user: { companyId }, type: TransactionType.CARD_SPEND, createdAt: Between(lastMonthStart, lastMonthEnd) },
            relations: ['user']
        });
        const lastMonthFuelCost = lastMonthTransactions.reduce((sum, t) => sum + (parseFloat(t.amount as any) || 0), 0);

        return {
            todaysDistance: Math.round(todaysDistance),
            vehiclesActive: `${activeVehicleCount} / ${totalVehicles}`,
            averageEfficiency,
            highMileageAlertCount,
            monthlyTotalDistance: Math.round(monthlyTotalDistance),
            lastMonthTotalDistance: Math.round(lmDistance),
            monthlyFuelCost,
            lastMonthFuelCost,
            efficiencyImprovement: Math.round(improvement * 10) / 10,
        };
    }

    // =====================================================================
    // FLEET MAINTENANCE OVERVIEW
    // =====================================================================

    async getFleetMaintenanceOverview(companyId: string) {
        const vehicles = await this.vehicleRepository.find({ where: { companyId } });
        const { latestOdoMap, lastServiceDateMap } = await this.loadMaintenanceSignals(vehicles.map((v) => v.id));

        let approachingCount = 0;
        let overdueCount = 0;
        let healthyCount = 0;
        const approachingVehicles: any[] = [];
        const allEvaluatedVehicles: any[] = [];

        for (const v of vehicles) {
            const evalRes = this.evaluateVehicleMaintenance(
                v,
                latestOdoMap.get(v.id),
                lastServiceDateMap.get(v.id),
            );

            if (evalRes.status === 'OVERDUE') {
                overdueCount++;
            } else if (evalRes.status === 'APPROACHING') {
                approachingCount++;
            } else {
                healthyCount++;
            }

            const entry = {
                vehicleId: v.id,
                plateNumber: v.plateNumber,
                model: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim() || 'Fleet Vehicle',
                lastServiceDate: v.lastServiceDate || lastServiceDateMap.get(v.id) || null,
                ...evalRes,
            };
            allEvaluatedVehicles.push(entry);

            if (evalRes.status === 'OVERDUE' || evalRes.status === 'APPROACHING') {
                approachingVehicles.push(entry);
            }
        }

        const statusRank = { OVERDUE: 0, APPROACHING: 1, HEALTHY: 2 } as const;
        const sortByUrgency = (a: any, b: any) => {
            if (a.status !== b.status) return statusRank[a.status as keyof typeof statusRank] - statusRank[b.status as keyof typeof statusRank];
            if (a.kmRemaining !== b.kmRemaining) return a.kmRemaining - b.kmRemaining;
            return a.daysRemaining - b.daysRemaining;
        };
        approachingVehicles.sort(sortByUrgency);
        const upcomingVehicles = [...allEvaluatedVehicles].sort(sortByUrgency).slice(0, 12);

        const fleetHealthScore = vehicles.length > 0
            ? Math.round((healthyCount / vehicles.length) * 100 * 10) / 10
            : 100;

        // Work order stats
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

        const allWorkOrders = await this.workOrderRepository
            .createQueryBuilder('wo')
            .innerJoin('wo.vehicle', 'v', 'v.companyId = :companyId', { companyId })
            .getMany();

        const monthOrders = allWorkOrders.filter(
            wo => wo.createdAt >= monthStart && wo.createdAt <= monthEnd
        );

        const monthlyMaintenanceCost = monthOrders.reduce((s, wo) => s + (wo.cost || 0), 0);
        const correctiveCost = monthOrders
            .filter(wo => wo.type === WorkOrderType.CORRECTIVE)
            .reduce((s, wo) => s + (wo.cost || 0), 0);
        const estimatedCostSavings = Math.round(correctiveCost * 0.4);

        const activeWorkOrders = allWorkOrders.filter(
            wo => wo.status === WorkOrderStatus.PENDING || wo.status === WorkOrderStatus.IN_PROGRESS
        ).length;

        const preventiveCount = allWorkOrders.filter(wo => wo.type === WorkOrderType.PREVENTIVE).length;
        const preventiveRatio = allWorkOrders.length > 0
            ? Math.round((preventiveCount / allWorkOrders.length) * 100)
            : 0;

        const recentActivity = await this.workOrderRepository
            .createQueryBuilder('wo')
            .innerJoin('wo.vehicle', 'v', 'v.companyId = :companyId', { companyId })
            .leftJoinAndSelect('wo.vehicle', 'vehicle')
            .orderBy('wo.createdAt', 'DESC')
            .take(10)
            .getMany();

        return {
            fleetHealthScore,
            maintenanceDue: approachingCount + overdueCount,
            approachingCount,
            overdueCount,
            activeWorkOrders,
            preventiveRatio,
            monthlyMaintenanceCost,
            estimatedCostSavings,
            totalVehicles: vehicles.length,
            approachingVehicles,
            upcomingVehicles,
            recentActivity: recentActivity.map(wo => ({
                id: wo.id,
                title: wo.title,
                plateNumber: (wo.vehicle as any)?.plateNumber || null,
                vehicleId: wo.vehicleId,
                serviceCenter: wo.serviceCenter,
                status: wo.status,
                type: wo.type,
                cost: wo.cost,
                scheduledDate: wo.scheduledDate,
                completedDate: wo.completedDate,
                createdAt: wo.createdAt,
            })),
        };
    }

    // =====================================================================
    // WORK ORDER CRUD
    // =====================================================================

    async createWorkOrder(companyId: string, dto: CreateWorkOrderDto): Promise<WorkOrder> {
        // Verify vehicle belongs to company
        const vehicle = await this.vehicleRepository.findOne({
            where: { id: dto.vehicleId, companyId },
        });
        if (!vehicle) throw new NotFoundException('Vehicle not found or does not belong to your company');

        const isBreakdown = dto.type === WorkOrderType.BREAKDOWN || Boolean(dto.isBreakdown);
        const requiresTowing = Boolean(dto.requiresTowing);
        const liveLat = dto.breakdownLat ?? (vehicle.lastLatitude != null ? Number(vehicle.lastLatitude) : null);
        const liveLng = dto.breakdownLng ?? (vehicle.lastLongitude != null ? Number(vehicle.lastLongitude) : null);
        const liveAddr = dto.breakdownAddress || (vehicle as any).lastLocation || null;

        const wo = this.workOrderRepository.create({
            ...dto,
            companyId,
            scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : isBreakdown ? new Date() : null,
            isBreakdown,
            breakdownCategory: dto.breakdownCategory || null,
            breakdownLat: isBreakdown ? liveLat : null,
            breakdownLng: isBreakdown ? liveLng : null,
            breakdownAddress: isBreakdown ? liveAddr : null,
            requiresTowing: isBreakdown ? requiresTowing : false,
            towStatus: isBreakdown && requiresTowing ? (dto.serviceCenter ? 'DISPATCHED' : 'REQUESTED') : null,
            dropoffWorkshop: dto.dropoffWorkshop || null,
            dropoffAddress: dto.dropoffAddress || null,
            driverPhone: dto.driverPhone || null,
            odometer: dto.odometer ?? (vehicle.currentMileage ? Number(vehicle.currentMileage) : null),
        });
        const saved = await this.workOrderRepository.save(wo);
        // Automatically alert assigned vendor via SMS & Email to Accept or Reject on Vendor Portal
        if (saved.serviceCenter || (saved as any).vendorId || saved.vendorPhone || saved.vendorEmail) {
            this.maintenanceVendorsService
                .notifyVendorNewWorkOrder(companyId, saved.id, { sendEmail: true, sendSms: true })
                .catch((err) =>
                    this.logger.warn(`Auto vendor alert failed for work order ${saved.id}: ${err?.message}`),
                );
        }
        return saved;
    }

    async getWorkOrders(companyId: string): Promise<WorkOrder[]> {
        return this.workOrderRepository
            .createQueryBuilder('wo')
            .innerJoin('wo.vehicle', 'v', 'v.companyId = :companyId', { companyId })
            .leftJoinAndSelect('wo.vehicle', 'vehicle')
            .orderBy('wo.createdAt', 'DESC')
            .getMany();
    }

    async updateWorkOrder(companyId: string, id: string, dto: UpdateWorkOrderDto): Promise<WorkOrder> {
        const wo = await this.workOrderRepository
            .createQueryBuilder('wo')
            .innerJoin('wo.vehicle', 'v', 'v.companyId = :companyId', { companyId })
            .where('wo.id = :id', { id })
            .getOne();

        if (!wo) throw new NotFoundException('Work order not found');

        Object.assign(wo, {
            ...dto,
            completedDate: dto.completedDate ? new Date(dto.completedDate) : wo.completedDate,
        });

        // Auto-update vehicle lastServiceOdometer & lastServiceDate when completed
        if (dto.status === WorkOrderStatus.COMPLETED) {
            const vehUpdates: any = { lastServiceDate: wo.completedDate || new Date() };
            if (dto.odometer) vehUpdates.lastServiceOdometer = dto.odometer;
            await this.vehicleRepository.update(wo.vehicleId, vehUpdates);
        }

        return this.workOrderRepository.save(wo);
    }

    async deleteWorkOrder(companyId: string, id: string): Promise<{ success: boolean }> {
        const wo = await this.workOrderRepository
            .createQueryBuilder('wo')
            .innerJoin('wo.vehicle', 'v', 'v.companyId = :companyId', { companyId })
            .where('wo.id = :id', { id })
            .getOne();

        if (!wo) throw new NotFoundException('Work order not found');
        await this.workOrderRepository.remove(wo);
        return { success: true };
    }
    async getMaintenanceOverview(companyId: string): Promise<any> {
        const vehicles = await this.vehicleRepository.find({
            where: { companyId },
        });

        const totalVehicles = vehicles.length;
        if (totalVehicles === 0) {
            return {
                fleetHealthScore: 100,
                maintenanceDue: 0,
                overdueCount: 0,
                activeWorkOrders: 0,
                preventiveRatio: 0,
                monthlyMaintenanceCost: 0,
                estimatedCostSavings: 0,
                totalVehicles: 0,
                recentActivity: [],
            };
        }

        let approachingCount = 0;
        let overdueCount = 0;
        const { latestOdoMap, lastServiceDateMap } = await this.loadMaintenanceSignals(vehicles.map((v) => v.id));
        const approachingVehicles: any[] = [];

        for (const vehicle of vehicles) {
            const evalRes = this.evaluateVehicleMaintenance(
                vehicle,
                latestOdoMap.get(vehicle.id),
                lastServiceDateMap.get(vehicle.id),
            );
            if (evalRes.status === 'OVERDUE') {
                overdueCount++;
            } else if (evalRes.status === 'APPROACHING') {
                approachingCount++;
            }
            if (evalRes.status === 'OVERDUE' || evalRes.status === 'APPROACHING') {
                approachingVehicles.push({
                    vehicleId: vehicle.id,
                    plateNumber: vehicle.plateNumber,
                    model: `${vehicle.year || ''} ${vehicle.make || ''} ${vehicle.model || ''}`.trim() || 'Fleet Vehicle',
                    ...evalRes,
                });
            }
        }
        const maintenanceDue = approachingCount + overdueCount;

        const fleetHealthScore = Math.max(0, 100 - (overdueCount / totalVehicles) * 100);

        // Work Order Stats
        const activeWorkOrders = await this.workOrderRepository.count({
            where: [
                { companyId, status: WorkOrderStatus.PENDING },
                { companyId, status: WorkOrderStatus.IN_PROGRESS },
            ],
        });

        const allWorkOrders = await this.workOrderRepository.find({
            where: { companyId },
            take: 100,
            order: { createdAt: 'DESC' },
        });

        const preventiveCount = allWorkOrders.filter(wo => wo.type === WorkOrderType.PREVENTIVE).length;
        const preventiveRatio = allWorkOrders.length > 0 ? Math.round((preventiveCount / allWorkOrders.length) * 100) : 0;

        // Cost Stats (Last 30 days)
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const recentCompletedOrders = await this.workOrderRepository.find({
            where: {
                companyId,
                status: WorkOrderStatus.COMPLETED,
                completedDate: MoreThanOrEqual(thirtyDaysAgo),
            },
        });

        const monthlyMaintenanceCost = recentCompletedOrders.reduce((sum, wo) => sum + (wo.cost || 0), 0);
        
        // Mocked estimated savings (Rule of thumb: Preventive is 3x cheaper than corrective)
        const correctiveSpend = recentCompletedOrders
            .filter(wo => wo.type === WorkOrderType.CORRECTIVE)
            .reduce((sum, wo) => sum + (wo.cost || 0), 0);
        const estimatedCostSavings = Math.round(correctiveSpend * 0.4); // Assume 40% of corrective spend could be saved by preventive

        const recentActivity = allWorkOrders.slice(0, 5).map(wo => ({
            id: wo.id,
            title: wo.title,
            type: wo.type,
            status: wo.status,
            date: wo.completedDate || wo.scheduledDate || wo.createdAt,
            cost: wo.cost,
            vehiclePlate: vehicles.find(v => v.id === wo.vehicleId)?.plateNumber || 'Unknown',
        }));

        return {
            fleetHealthScore: Math.round(fleetHealthScore * 10) / 10,
            maintenanceDue,
            approachingCount,
            overdueCount,
            activeWorkOrders,
            preventiveRatio,
            monthlyMaintenanceCost,
            estimatedCostSavings,
            totalVehicles,
            approachingVehicles,
            recentActivity,
        };
    }
}
