import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Repository, In, Between } from 'typeorm';
import { Vehicle } from './entities/vehicle.entity';
import { TelemetryLog } from './entities/telemetry-log.entity';
import { OdometerReading } from '../trips/entities/odometer-reading.entity';
import { Trip } from '../trips/entities/trip.entity';
import { TelemetryAlarm } from './entities/telemetry-alarm.entity';
import { SafetyIncident, IncidentType, IncidentSeverity } from './entities/safety-incident.entity';
import { Driver } from './entities/driver.entity';
import { JimiClient } from '../common/clients/jimi.client';
import { FuelConsumptionService } from '../fuel/fuel-consumption.service';
import { StationRefuelDetectorService } from '../fuel/station-refuel-detector.service';
import { GeocodingService } from './geocoding.service';
import { AlertNotificationService } from '../email/alert-notification.service';

@Injectable()
export class JimiSyncService {
    private readonly logger = new Logger(JimiSyncService.name);

    constructor(
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        @InjectRepository(TelemetryLog)
        private readonly telemetryRepository: Repository<TelemetryLog>,
        @InjectRepository(OdometerReading)
        private readonly odometerRepository: Repository<OdometerReading>,
        @InjectRepository(Trip)
        private readonly tripRepository: Repository<Trip>,
        @InjectRepository(TelemetryAlarm)
        private readonly alarmRepository: Repository<TelemetryAlarm>,
        @InjectRepository(SafetyIncident)
        private readonly incidentRepository: Repository<SafetyIncident>,
        @InjectRepository(Driver)
        private readonly driverRepository: Repository<Driver>,
        private readonly jimiClient: JimiClient,
        private readonly fuelConsumptionService: FuelConsumptionService,
        @Inject(forwardRef(() => StationRefuelDetectorService))
        private readonly stationRefuelDetector: StationRefuelDetectorService,
        private readonly geocodingService: GeocodingService,
        private readonly alertNotificationService: AlertNotificationService,
        @Inject(CACHE_MANAGER)
        private readonly cacheManager: Cache,
    ) { }

    /**
     * Daily background job to sync mileage and location for all vehicles.
     * Runs at midnight.
     */
    @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
    async handleDailySync() {
        this.logger.log('Starting daily Jimi vehicle sync...');
        try {
            const now = new Date();
            const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
            const format = (date: Date) => date.toISOString().replace('T', ' ').split('.')[0];
            await this.syncAllVehicles(format(yesterday), format(now));
            this.logger.log('✅ Daily Jimi vehicle sync completed successfully.');
        } catch (error) {
            this.logger.error(`❌ Daily Jimi sync failed: ${error.message}`);
        }
    }

    private isFrequentSyncing = false;
    private isTripSyncing = false;
    /** Timestamp until which Jimi syncs are paused due to rate-limiting (error 1006) */
    private jimiRateLimitedUntil: number | null = null;
    private readonly JIMI_RATE_LIMIT_BACKOFF_MS = 5 * 60 * 1000; // 5 minutes

    /**
     * Runs every 10 minutes (Staggered at :03).
     */
    @Cron('0 3,13,23,33,43,53 * * * *')
    async handleFrequentSync() {
        if (this.isFrequentSyncing) {
            this.logger.debug('Previous frequent sync is still running. Skipping this cycle.');
            return;
        }
        // Back off if Jimi rate-limited us recently
        if (this.jimiRateLimitedUntil && Date.now() < this.jimiRateLimitedUntil) {
            const waitSec = Math.ceil((this.jimiRateLimitedUntil - Date.now()) / 1000);
            this.logger.warn(`⏳ Jimi sync skipped — rate-limit backoff active. Resuming in ${waitSec}s.`);
            return;
        }

        this.logger.log('Starting frequent Jimi telemetry sync...');
        this.isFrequentSyncing = true;

        const now = new Date();
        const fifteenMinsAgo = new Date(now.getTime() - 15 * 60 * 1000);

        const format = (date: Date) => date.toISOString().replace('T', ' ').split('.')[0];

        try {
            await this.syncAllVehicles(format(fifteenMinsAgo), format(now));
            this.logger.log('✅ Frequent Jimi telemetry sync completed successfully.');
        } catch (error) {
            if (error.message?.includes('too high') || error.message?.includes('1006')) {
                this.jimiRateLimitedUntil = Date.now() + this.JIMI_RATE_LIMIT_BACKOFF_MS;
                this.logger.warn(`🚫 Jimi rate limit hit. Pausing all syncs for ${this.JIMI_RATE_LIMIT_BACKOFF_MS / 60000} minutes.`);
            } else {
                this.logger.error(`❌ Frequent Jimi sync failed: ${error.message}`);
            }
        } finally {
            this.isFrequentSyncing = false;
        }
    }

    // Stagger this to run at minutes: 5, 15, 25, 35, 45, 55 to prevent parallel collision 
    // with handleFrequentSync which runs at 0, 10, 20... causing JIMI API 401/1006 rate limits.
    @Cron('0 5,15,25,35,45,55 * * * *')
    async handleHighFrequencyTripReports() {
        if (this.isTripSyncing) {
            this.logger.debug('Previous trip sync is still running. Skipping this cycle.');
            return;
        }
        // Respect shared rate-limit backoff
        if (this.jimiRateLimitedUntil && Date.now() < this.jimiRateLimitedUntil) {
            const waitSec = Math.ceil((this.jimiRateLimitedUntil - Date.now()) / 1000);
            this.logger.warn(`⏳ Jimi trip sync skipped — rate-limit backoff active. Resuming in ${waitSec}s.`);
            return;
        }

        this.logger.log('📊 Starting staggered (10m interval) Jimi trip report synchronization...');
        this.isTripSyncing = true;

        const now = new Date();
        const past = new Date(now.getTime() - 2 * 60 * 60 * 1000); // Shallow scan: last 2 hours

        const format = (date: Date) => date.toISOString().replace('T', ' ').split('.')[0];
        const startTime = format(past);
        const endTime = format(now);

        try {
            await this.syncTripReports(startTime, endTime);
            this.logger.log('✅ High-frequency trip synchronization completed.');
        } catch (error) {
            if (error.message?.includes('too high') || error.message?.includes('1006')) {
                this.jimiRateLimitedUntil = Date.now() + this.JIMI_RATE_LIMIT_BACKOFF_MS;
                this.logger.warn(`🚫 Jimi rate limit hit during trip sync. Pausing for ${this.JIMI_RATE_LIMIT_BACKOFF_MS / 60000} minutes.`);
            } else {
                this.logger.error(`❌ High-frequency trip synchronization failed: ${error.message}`);
            }
        } finally {
            this.isTripSyncing = false;
        }
    }

    @Cron(CronExpression.EVERY_DAY_AT_1AM)
    async handleDailyTripReports() {
        this.logger.log('📊 Starting daily deep-scan Jimi trip report synchronization...');

        const now = new Date();
        const past = new Date(now.getTime() - 24 * 60 * 60 * 1000); // Deep scan: last 24 hours

        const format = (date: Date) => date.toISOString().replace('T', ' ').split('.')[0];
        const startTime = format(past);
        const endTime = format(now);

        try {
            await this.syncTripReports(startTime, endTime);
            this.logger.log('✅ Daily deep-scan synchronization completed.');
        } catch (error) {
            this.logger.error(`❌ Daily deep-scan synchronization failed: ${error.message}`);
        }
    }

    /**
     * Fetches summarized trip segments from Jimi and saves them as Trips.
     */
    async syncTripReports(startTime: string, endTime: string) {
        this.logger.log(`Syncing trip reports from ${startTime} to ${endTime}`);
        // 1. Get full device list to identify account ownership per IMEI
        const fullDeviceList = await this.jimiClient.getDeviceList();
        if (!fullDeviceList || !Array.isArray(fullDeviceList)) {
            this.logger.warn('No devices found during trip report sync.');
            return;
        }

        const accountMap = new Map<string, string[]>(); // account -> imei[]
        fullDeviceList.forEach((d: any) => {
            const acc = d.account || 'MainAccount'; // Fallback if account is missing
            const list = accountMap.get(acc) || [];
            list.push(d.imei);
            accountMap.set(acc, list);
        });

        // 2. Fetch our local vehicles linked to these devices
        const localVehicles = await this.vehicleRepository.find({
            where: { imei: In(fullDeviceList.map((d: any) => d.imei)) }
        });
        if (localVehicles.length === 0) {
            this.logger.warn('No local vehicles matched with Jimi device list.');
            return;
        }

        const vehicleMap = new Map<string, Vehicle>();
        localVehicles.forEach(v => vehicleMap.set(v.imei, v));

        this.logger.log(`🔍 Syncing Trip Reports for ${localVehicles.length} vehicles across ${accountMap.size} account groups...`);

        let totalCreated = 0;
        let totalSkipped = 0;

        for (const [account, accountImeis] of accountMap.entries()) {
            const localImeis = accountImeis.filter(imei => vehicleMap.has(imei));
            if (localImeis.length === 0) continue;

            const imeisBatch = localImeis.join(',');
            const currentAccount = account === 'MainAccount' ? undefined : account;

            this.logger.log(`📡 Fetching trips for account group: ${account} (${localImeis.length} vehicles)...`);

            try {
                // 1. Attempt to fetch standard trip reports (Aggregated by Jimi's Trip Engine)
                const tripsResult = await this.jimiClient.getTripsReport(imeisBatch, startTime, endTime, currentAccount);

                // inTotal contains period-level summary including totalFuel across all trips
                const inTotal = tripsResult?.inTotal || {};
                let tripData: any[] = Array.isArray(tripsResult?.list)
                    ? [...tripsResult.list]
                    : Array.isArray(tripsResult)
                        ? [...tripsResult]
                        : [];

                // Log period total fuel if available
                if (inTotal.totalFuel != null) {
                    this.logger.log(`⛽ Period total fuel for account ${account}: ${inTotal.totalFuel}L`);
                }

                // Per-vehicle fallback: Any vehicle in this account not returned by Jimi's standard ACC Trip Engine
                // (e.g. VL863 trackers or vehicles with alternate ACC wiring) falls back to Jimi's Mileage Report
                // chunked into batches of 10 IMEIs so other vehicles in the batch never mask missing trips.
                const coveredImeis = new Set(
                    tripData.map((t: any) => String(t?.imei || '').trim()).filter(Boolean),
                );
                const missingImeis = localImeis.filter((imei) => !coveredImeis.has(String(imei).trim()));

                if (missingImeis.length > 0) {
                    let fallbackCount = 0;
                    for (let i = 0; i < missingImeis.length; i += 10) {
                        const chunk = missingImeis.slice(i, i + 10);
                        try {
                            const mileageSegments = await this.jimiClient.getMileageReport(
                                chunk.join(','),
                                startTime,
                                endTime,
                            );
                            if (Array.isArray(mileageSegments) && mileageSegments.length > 0) {
                                for (const m of mileageSegments) {
                                    const distMeters = parseFloat(m.distance || '0') || 0;
                                    if (distMeters < 200) continue; // skip sub-200m yard shuffles
                                    tripData.push({
                                        imei: m.imei,
                                        beginTime: m.startTime || m.beginTime,
                                        endTime: m.endTime,
                                        startAddress: m.startAddress || `${m.startLat},${m.startLng}`,
                                        endAddress: m.endAddress || `${m.endLat},${m.endLng}`,
                                        distance: m.distance, // Meters in mileage report
                                        startMileage: m.startMileage, // Meters
                                        endMileage: m.endMileage, // Meters
                                        avgSpeed: m.avgSpeed,
                                        topSpeed: m.maxSpeed || m.topSpeed,
                                    });
                                    fallbackCount++;
                                }
                            }
                        } catch (mileErr: any) {
                            this.logger.warn(`⚠️ Mileage fallback chunk failed (${chunk.length} IMEIs): ${mileErr?.message}`);
                        }
                    }
                    if (fallbackCount > 0) {
                        this.logger.log(`🔄 Merged ${fallbackCount} per-vehicle mileage fallback trip segments for ${account}.`);
                    }
                }

                if (tripData.length === 0) {
                    this.logger.log(`ℹ️ No trip data found for account group: ${account}`);
                    continue;
                }

                // 2. Fetch Idling/Parking Reports
                let idlingMap = new Map<string, any[]>();
                try {
                    const idlingData = await this.jimiClient.getParkingReport(imeisBatch, startTime, endTime, 'on', currentAccount);
                    if (idlingData && Array.isArray(idlingData)) {
                        idlingData.forEach(item => {
                            const list = idlingMap.get(item.imei) || [];
                            list.push(item);
                            idlingMap.set(item.imei, list);
                        });
                    }
                } catch (idleError) {
                    this.logger.warn(`⚠️ Failed to fetch idling report for account ${account}: ${idleError.message}`);
                }

                for (const segment of tripData) {
                    const vehicle = vehicleMap.get(segment.imei);
                    if (!vehicle) continue;

                    // Update vehicle's trackerOil with period totalFuel from inTotal if available
                    const imeiTotal = Array.isArray(inTotal)
                        ? inTotal.find((t: any) => t.imei === segment.imei)
                        : inTotal;
                    if (imeiTotal?.totalFuel != null) {
                        vehicle.trackerOil = parseFloat(imeiTotal.totalFuel);
                        await this.vehicleRepository.save(vehicle);
                    }

                    const segmentStart = new Date(segment.beginTime || segment.startTime);
                    const segmentEnd = segment.endTime ? new Date(segment.endTime) : null;

                    const existingTrip = await this.tripRepository.findOne({
                        where: { vehicleId: vehicle.id, startTime: segmentStart }
                    });

                    if (existingTrip) {
                        totalSkipped++;
                        continue;
                    }

                    // Check if there is a scheduled or in-progress trip for this vehicle around this departure time (-3h to +12h)
                    const windowMin = new Date(segmentStart.getTime() - 3 * 60 * 60 * 1000);
                    const windowMax = new Date(segmentStart.getTime() + 12 * 60 * 60 * 1000);
                    const matchingScheduledTrip = await this.tripRepository.findOne({
                        where: [
                            { vehicleId: vehicle.id, status: 'scheduled', scheduledStartTime: Between(windowMin, windowMax) },
                            { vehicleId: vehicle.id, status: 'scheduled', startTime: Between(windowMin, windowMax) },
                            { vehicleId: vehicle.id, status: 'in-progress', scheduledStartTime: Between(windowMin, windowMax) },
                        ],
                        order: { startTime: 'ASC' },
                    });

                    let tripIdlingMinutes = 0;
                    const vehicleIdling = idlingMap.get(segment.imei) || [];
                    vehicleIdling.forEach(idle => {
                        const idleStart = new Date(idle.startTime);
                        if (idleStart >= segmentStart && (!segmentEnd || idleStart <= segmentEnd)) {
                            tripIdlingMinutes += idle.duration ? Math.round(parseInt(idle.duration) / 60) : 0;
                        }
                    });

                    // Jimi mileage report distance is in meters, standard trip distance is also meters usually
                    // We store distance in KM.
                    const distanceKm = segment.distance ? parseFloat(segment.distance) / 1000 : 0;

                    let segEfficiency = segment.oilWear ? parseFloat(segment.oilWear) : 0;
                    let segFuel = segment.fuel ? parseFloat(segment.fuel) : 0;

                    if (segEfficiency <= 0) {
                        if (segFuel > 0 && distanceKm > 0) {
                            segEfficiency = (segFuel / distanceKm) * 100;
                        } else if (vehicle.fuelBaseline && Number(vehicle.fuelBaseline) > 0) {
                            segEfficiency = Number(vehicle.fuelBaseline);
                        } else if (vehicle.trackerOil && vehicle.trackerOil > 0 && vehicle.deviceAccumulatedMileage && vehicle.deviceAccumulatedMileage > 0) {
                            const derived = (vehicle.trackerOil / vehicle.deviceAccumulatedMileage) * 100;
                            if (derived >= 4 && derived <= 50) {
                                segEfficiency = derived;
                            }
                        }
                        if (segEfficiency <= 0 && distanceKm > 0) {
                            segEfficiency = 12.0;
                        }
                    }

                    if (segFuel <= 0 && distanceKm > 0 && segEfficiency > 0) {
                        segFuel = (distanceKm * segEfficiency) / 100;
                    }

                    const resolvedStartLocation = await this.geocodingService.resolveAddressIfCoordinates(
                        segment.startAddress || 'Unknown Start'
                    );
                    const resolvedEndLocation = await this.geocodingService.resolveAddressIfCoordinates(
                        segment.endAddress || 'Unknown Destination'
                    );

                    const startShort = (resolvedStartLocation || 'Start').split(',')[0].trim();
                    const endShort = (resolvedEndLocation || 'Destination').split(',')[0].trim();
                    const autoTripName = `${startShort} → ${endShort}`;

                    if (matchingScheduledTrip) {
                        const configuredLimit = Number(matchingScheduledTrip.maxSpeed || 0);
                        const reportedTopSpeed = (segment.maxSpeed || segment.topSpeed) ? parseFloat(segment.maxSpeed || segment.topSpeed) : 0;
                        if (configuredLimit > 0 && reportedTopSpeed > configuredLimit) {
                            await this.handlePushAlarm({
                                imei: vehicle.imei,
                                alertTypeId: '1',
                                alarmName: `Speeding violation (${Math.round(reportedTopSpeed)} km/h > ${configuredLimit} km/h limit)`,
                                alarmTime: segmentEnd ? segmentEnd.toISOString() : segmentStart.toISOString(),
                                lat: vehicle.lastLatitude,
                                lng: vehicle.lastLongitude,
                                speed: reportedTopSpeed,
                            }).catch(() => {});
                        }
                        if (!matchingScheduledTrip.scheduledStartTime && matchingScheduledTrip.startTime) {
                            matchingScheduledTrip.scheduledStartTime = matchingScheduledTrip.startTime;
                        }
                        matchingScheduledTrip.startTime = segmentStart;
                        matchingScheduledTrip.endTime = segmentEnd;
                        matchingScheduledTrip.status = 'completed';
                        matchingScheduledTrip.distance = distanceKm;
                        matchingScheduledTrip.startMileage = segment.startMileage ? parseFloat(segment.startMileage) / 1000 : matchingScheduledTrip.startMileage;
                        matchingScheduledTrip.endMileage = segment.endMileage ? parseFloat(segment.endMileage) / 1000 : null;
                        matchingScheduledTrip.idlingDuration = tripIdlingMinutes;
                        matchingScheduledTrip.fuelConsumption = Number(segFuel.toFixed(2));
                        matchingScheduledTrip.fuelEfficiency = Number(segEfficiency.toFixed(2));
                        if (!matchingScheduledTrip.startLocation) matchingScheduledTrip.startLocation = resolvedStartLocation;
                        if (!matchingScheduledTrip.endLocation) matchingScheduledTrip.endLocation = resolvedEndLocation;
                        if (!matchingScheduledTrip.driverName && vehicle.assignedDriver) {
                            matchingScheduledTrip.driverName = vehicle.assignedDriver;
                        }
                        await this.tripRepository.save(matchingScheduledTrip);
                        totalCreated++;
                        continue;
                    }

                    const trip = this.tripRepository.create({
                        vehicleId: vehicle.id,
                        tripName: autoTripName,
                        driverName: vehicle.assignedDriver || undefined,
                        startTime: segmentStart,
                        endTime: segmentEnd,
                        startLocation: resolvedStartLocation,
                        endLocation: resolvedEndLocation,
                        distance: distanceKm,
                        status: 'completed',
                        startMileage: segment.startMileage ? parseFloat(segment.startMileage) / 1000 : null,
                        endMileage: segment.endMileage ? parseFloat(segment.endMileage) / 1000 : null,
                        idlingDuration: tripIdlingMinutes,
                        fuelConsumption: Number(segFuel.toFixed(2)),
                        fuelEfficiency: Number(segEfficiency.toFixed(2)),
                        maxSpeed: (segment.maxSpeed || segment.topSpeed) ? parseFloat(segment.maxSpeed || segment.topSpeed) : 0,
                        avgSpeed: segment.avgSpeed ? parseFloat(segment.avgSpeed) : 0,
                    });

                    await this.tripRepository.save(trip);
                    totalCreated++;
                }
            } catch (err) {
                this.logger.error(`❌ Fatal trip sync error for account ${account}: ${err.message}`);
            }
        }

        this.logger.log(`🏁 Trip Sync Finished: ${totalCreated} new trips, ${totalSkipped} duplicates skipped.`);
    }

    /**
     * Syncs all vehicles that have an IMEI
     */
    async syncAllVehicles(startTime?: string, endTime?: string) {
        this.logger.log(`Starting syncAllVehicles (Range: ${startTime || 'None'} to ${endTime || 'None'})`);
        const imeisWithDevices = await this.getImeisWithDevices();
        const vehicles = await this.vehicleRepository.find({
            where: { imei: In(imeisWithDevices) }
        });

        if (vehicles.length === 0) {
            this.logger.log('No vehicles with valid IMEIs found for sync.');
            return;
        }

        this.logger.log(`Syncing ${vehicles.length} vehicles from Jimi...`);

        // Jimi allows batch location/obd requests by comma-separated IMEIs
        const imeis = vehicles.map(v => v.imei).join(',');

        try {
            // 1. Get real-time location and mileage for SPECIFIC vehicles in our database (Batch)
            this.logger.log(`📡 Fetching real-time status for batch: ${vehicles.length} IMEIs...`);
            const locations = await this.jimiClient.getLocation(imeis);
            
            let obdData: any[] = [];
            try {
                obdData = await this.jimiClient.getObdData(
                    imeis,
                    undefined, // uses jimi.userId from config
                    startTime,
                    endTime,
                );
            } catch (obdError) {
                this.logger.warn(`⚠️ Failed to fetch OBD data for batch: ${obdError.message}. Proceeding without OBD data.`);
            }

            this.logger.log(`📥 Received ${locations?.length || 0} locations and ${obdData?.length || 0} OBD records.`);
            if (obdData?.length > 0) {
                this.logger.log(`🔍 OBD sample keys: ${Object.keys(obdData[0]).join(', ')}`);
                // this.logger.log(`🔍 OBD sample data: ${JSON.stringify(obdData[0])}`);
            } else {
                this.logger.debug(`OBD API returned no records for IMEIs: ${imeis.substring(0, 50)}... (normal when parked or non-OBD)`);
            }

            // 3. Optional: Get historical reports for the interval (if provided)
            let mileageReportMap = new Map<string, any>();
            let trackListMap = new Map<string, any[]>();
            let deviceDetailMap = new Map<string, any>();
            let alarmMap = new Map<string, any[]>();

            if (startTime && endTime) {
                this.logger.log(`🕒 Fetching batch reports and throttled granular details...`);
                try {
                    // Batchable Reports
                    const [mileageReport, allAlarms] = await Promise.all([
                        this.jimiClient.getMileageReport(imeis, startTime, endTime),
                        this.jimiClient.getAlarmList(imeis, startTime, endTime)
                    ]);

                    if (mileageReport && Array.isArray(mileageReport)) {
                        mileageReport.forEach(item => mileageReportMap.set(item.imei, item));
                        this.logger.log(`📊 Found ${mileageReport.length} mileage report entries.`);
                    }

                    if (allAlarms && Array.isArray(allAlarms)) {
                        // Alarms API returns a flat list for all IMEIs, we need to group them
                        allAlarms.forEach(alarm => {
                            const current = alarmMap.get(alarm.imei) || [];
                            current.push(alarm);
                            alarmMap.set(alarm.imei, current);
                        });
                        this.logger.log(`🚨 Found ${allAlarms.length} alarms in sync period.`);
                    }

                    // Sequential/Throttled Per-Vehicle Fetches (Only for non-batchable APIs)
                    let trackCount = 0;
                    let detailCount = 0;

                    for (const v of vehicles) {
                        try {
                            // 1. Track List (Per-IMEI only)
                            const track = await this.jimiClient.getTrackList(v.imei, startTime, endTime);
                            if (track) {
                                trackListMap.set(v.imei, track);
                                trackCount++;
                            }
                            await new Promise(resolve => setTimeout(resolve, 500)); // Respect Rate Limits

                            // 2. Device Detail (Per-IMEI only & mostly static)
                            // Only fetch if static info is missing to save requests
                            if (!v.iccid || !v.trackerModel) {
                                const detail = await this.jimiClient.getDeviceDetail(v.imei);
                                if (detail) {
                                    deviceDetailMap.set(v.imei, detail);
                                    detailCount++;
                                }
                                await new Promise(resolve => setTimeout(resolve, 500)); // Respect Rate Limits
                            }
                        } catch (e) {
                            this.logger.warn(`⚠️ Sequential fetch failed for ${v.imei}: ${e.message}`);
                        }
                    }

                    this.logger.log(`🏁 Sequential Fetch Finished: Breadcrumbs (${trackCount}), Details (${detailCount}), Alarms mapped.`);
                } catch (reportError) {
                    this.logger.warn(`⚠️  Failed to fetch batch reports: ${reportError.message}`);
                }
            }

            // Always fetch device detail for vehicles missing static info (outside date-range guard)
            for (const v of vehicles) {
                // Re-fetch if: tracker model is missing OR service expiry is missing/expired
                const needsDetail = !v.trackerModel || !v.serviceExpiry;
                if (needsDetail && !deviceDetailMap.has(v.imei)) {
                    try {
                        const detail = await this.jimiClient.getDeviceDetail(v.imei);
                        if (detail) {
                            deviceDetailMap.set(v.imei, detail);
                            this.logger.log(`📋 Fetched device detail for ${v.imei} (${v.plateNumber})`);
                        }
                        await new Promise(resolve => setTimeout(resolve, 500));
                    } catch (e) {
                        this.logger.warn(`⚠️ Device detail fetch failed for ${v.imei}: ${e.message}`);
                    }
                }
            }

            const locationMap = new Map<string, any>();
            if (locations && Array.isArray(locations)) {
                locations.forEach(loc => locationMap.set(loc.imei, loc));
            }

            const obdMap = new Map<string, any>();
            if (obdData && Array.isArray(obdData)) {
                // data.result is an array of OBD records — multiple entries per IMEI possible.
                // Keep only the latest record per IMEI (highest reportTime or last in array).
                obdData.forEach(obd => {
                    const existing = obdMap.get(obd.imei);
                    if (!existing) {
                        obdMap.set(obd.imei, obd);
                    } else {
                        // Prefer the record with the more recent reportTime
                        const existingTime = new Date(existing.reportTime || existing.gpsTime || 0).getTime();
                        const newTime = new Date(obd.reportTime || obd.gpsTime || 0).getTime();
                        if (newTime >= existingTime) {
                            obdMap.set(obd.imei, obd);
                        }
                    }
                });
                this.logger.log(`📡 OBD map built: ${obdMap.size} unique IMEIs from ${obdData.length} records.`);
            }



            // 4. Update vehicles
            this.logger.log(`💾 Committing updates to database for ${vehicles.length} vehicles...`);
            const updatePromises = vehicles.map(async (vehicle) => {
                const loc = locationMap.get(vehicle.imei);
                const obd = obdMap.get(vehicle.imei);
                const detail = deviceDetailMap.get(vehicle.imei);
                const screenshot = null; // Placeholder for future if needed, or just remove

                const periodMileage = mileageReportMap.get(vehicle.imei);
                const trackPoints = trackListMap.get(vehicle.imei);
                const vehicleAlarms = alarmMap.get(vehicle.imei) || [];

                let updated = false;
                let hasHardwareFuelReading = false;
                const previousMileage = vehicle.currentMileage; // Change detection anchor
                const prevStoredTrackerOil = vehicle.trackerOil != null ? Number(vehicle.trackerOil) : null;
                const prevLocationUpdate = vehicle.lastLocationUpdate;
                const prevLat = vehicle.lastLatitude != null ? Number(vehicle.lastLatitude) : null;
                const prevLng = vehicle.lastLongitude != null ? Number(vehicle.lastLongitude) : null;

                // Priority 1: Real-time Location & Status Fetch
                if (loc) {
                    vehicle.lastLatitude = parseFloat(loc.lat);
                    vehicle.lastLongitude = parseFloat(loc.lng);
                    vehicle.lastLocationUpdate = new Date();
                    
                    if (loc.speed !== undefined) {
                        vehicle.currentSpeed = parseFloat(loc.speed);
                        if (vehicle.currentSpeed > 0) {
                            const activeTrip = await this.tripRepository.findOne({
                                where: [
                                    { vehicleId: vehicle.id, status: 'in-progress' },
                                    { vehicleId: vehicle.id, status: 'scheduled' },
                                ],
                                order: { startTime: 'DESC' },
                            });

                            // Calculate live vehicle odometer right here before updating active trip progress
                            const liveLocMileage = loc.currentMileage != null ? parseFloat(loc.currentMileage) : null;
                            const currentLiveOdo =
                                liveLocMileage != null && !isNaN(liveLocMileage) && liveLocMileage > 0
                                    ? Math.max(
                                          Number(vehicle.currentMileage || 0),
                                          (vehicle.baseOdometer || 0) + Math.max(0, liveLocMileage - (vehicle.initialDeviceMileage || 0)),
                                      )
                                    : Number(vehicle.currentMileage || 0);

                            // Auto-detect actual departure when a scheduled or dispatched (stationary) vehicle begins moving (>= 5 km/h)
                            const isAwaitingDeparture =
                                activeTrip &&
                                (activeTrip.status === 'scheduled' ||
                                    (activeTrip.status === 'in-progress' && activeTrip.startMileage == null && Number(activeTrip.distance || 0) === 0));

                            if (isAwaitingDeparture && vehicle.currentSpeed >= 5) {
                                const plannedTime = activeTrip.scheduledStartTime || activeTrip.startTime;
                                const nowMs = Date.now();
                                const plannedMs = plannedTime ? new Date(plannedTime).getTime() : nowMs;
                                // Within -3 hours early to +12 hours late of scheduled start (or already manually dispatched)
                                if (activeTrip.status === 'in-progress' || (nowMs >= plannedMs - 3 * 60 * 60 * 1000 && nowMs <= plannedMs + 12 * 60 * 60 * 1000)) {
                                    if (!activeTrip.scheduledStartTime && activeTrip.startTime) {
                                        activeTrip.scheduledStartTime = activeTrip.startTime;
                                    }
                                    const actualDeparture = loc.gpsTime ? new Date(loc.gpsTime) : new Date();
                                    activeTrip.startTime = isNaN(actualDeparture.getTime()) ? new Date() : actualDeparture;
                                    activeTrip.status = 'in-progress';
                                    activeTrip.startMileage = currentLiveOdo > 0 ? currentLiveOdo : 0.01;
                                    await this.tripRepository.save(activeTrip);
                                    this.logger.log(`🚀 Locked Actual GPS Departure for Trip "${activeTrip.tripName}" (${vehicle.plateNumber}): Scheduled=${activeTrip.scheduledStartTime?.toISOString()}, Actual Departure=${activeTrip.startTime.toISOString()}`);
                                }
                            } else if (activeTrip && activeTrip.status === 'in-progress' && activeTrip.startMileage != null && currentLiveOdo > 0) {
                                // Live distance update while trip is in progress
                                const liveCovered = Math.max(0, Number((currentLiveOdo - Number(activeTrip.startMileage)).toFixed(2)));
                                if (liveCovered > Number(activeTrip.distance || 0)) {
                                    activeTrip.distance = liveCovered;
                                    const eff = Number(activeTrip.fuelEfficiency || vehicle.fuelBaseline || 12);
                                    activeTrip.fuelConsumption = Number(((liveCovered * eff) / 100).toFixed(2));
                                    await this.tripRepository.save(activeTrip);
                                }
                            }

                            // Resolve effective speed limit: scheduled trip override -> vehicle limit -> company base speed limit
                            let companyBaseSpeed = 0;
                            if (!activeTrip?.maxSpeed && !vehicle.speedLimit && vehicle.companyId) {
                                try {
                                    const coRows = await this.vehicleRepository.manager.query(
                                        `SELECT (preferences->>'baseSpeedLimit')::float as "baseSpeedLimit",
                                                (preferences->'onboarding'->>'baseSpeedLimit')::float as "obSpeedLimit"
                                         FROM companies WHERE id = $1 LIMIT 1`,
                                        [vehicle.companyId],
                                    );
                                    companyBaseSpeed = Number(coRows?.[0]?.baseSpeedLimit || coRows?.[0]?.obSpeedLimit || 0);
                                } catch {
                                    companyBaseSpeed = 0;
                                }
                            }
                            const speedLimit = Number(
                                activeTrip?.maxSpeed ||
                                (vehicle as any).speedLimit ||
                                companyBaseSpeed ||
                                0,
                            );
                            if (speedLimit > 0 && vehicle.currentSpeed > speedLimit) {
                                vehicleAlarms.push({
                                    imei: vehicle.imei,
                                    alertTypeId: '1',
                                    alertTypeName: `Speeding violation (${Math.round(vehicle.currentSpeed)} km/h > ${speedLimit} km/h limit)`,
                                    alarmTime: new Date().toISOString(),
                                    lat: vehicle.lastLatitude,
                                    lng: vehicle.lastLongitude,
                                    speed: vehicle.currentSpeed,
                                });
                            }

                            // Also scan granular breadcrumb trackPoints in this sync window so brief overspeeding peaks between 10m polls are caught
                            if (speedLimit > 0 && Array.isArray(trackPoints) && trackPoints.length > 0) {
                                const overspeedPoints = trackPoints.filter(tp => Number(tp.speed ?? tp.gpsSpeed ?? 0) > speedLimit);
                                if (overspeedPoints.length > 0) {
                                    // Pick the peak overspeed point in this window
                                    const peakPoint = overspeedPoints.reduce((maxP, p) =>
                                        Number(p.speed ?? p.gpsSpeed ?? 0) > Number(maxP.speed ?? maxP.gpsSpeed ?? 0) ? p : maxP
                                    , overspeedPoints[0]);
                                    const peakSpeed = Number(peakPoint.speed ?? peakPoint.gpsSpeed ?? 0);
                                    vehicleAlarms.push({
                                        imei: vehicle.imei,
                                        alertTypeId: '1',
                                        alertTypeName: `Speeding violation (${Math.round(peakSpeed)} km/h > ${speedLimit} km/h limit)`,
                                        alarmTime: peakPoint.gpsTime ? new Date(peakPoint.gpsTime).toISOString() : new Date().toISOString(),
                                        lat: peakPoint.lat ?? vehicle.lastLatitude,
                                        lng: peakPoint.lng ?? vehicle.lastLongitude,
                                        speed: peakSpeed,
                                    });
                                }
                            }
                        }
                    }
                    
                    // --- Real-Time Status Mapping ---
                    // accStatus: "1" = Ignition ON, "0" = Ignition OFF
                    if (loc.accStatus !== undefined) {
                        vehicle.ignitionStatus = loc.accStatus === "1" || loc.accStatus === 1;
                    }
                    if (vehicle.ignitionStatus === false) {
                        vehicle.airFlow = 0;
                        vehicle.currentRPM = 0;
                    }
                    
                    // status: "1" = Online, "0" = Offline
                    if (loc.status !== undefined) {
                        vehicle.isOnline = loc.status === "1" || loc.status === 1;
                    }

                    // hbTime: Heartbeat timestamp
                    if (loc.hbTime) {
                        vehicle.lastHeartbeat = new Date(loc.hbTime);
                    }

                    updated = true;

                    // location.trackerOil — on detail endpoint this is fuel % (e.g. "22.00%")
                    // on the device list endpoint it may be raw sensor voltage — only parse if it looks like a percentage
                    // Hardware Fuel Level Sensor Parsing (JimiIoT trackerOil / trackerOils):
                    // Supports:
                    //   1) Percentage strings ("85.00%") or bare 0-100 numbers (e.g. OBD PID 0x2F / calibrated %)
                    //   2) Volume in Litres ("45.50L", "180L") from wired RS485 / analog capacitive/ultrasonic sensors
                    //   3) Multi-tank / extended RS485 sensor arrays in loc.trackerOils
                    const capacity =
                        vehicle.tankCapacity && Number(vehicle.tankCapacity) > 0
                            ? Number(vehicle.tankCapacity)
                            : 70;

                    const parseOilReading = (raw: any): { pct: number | null; litres: number | null } => {
                        if (raw == null) return { pct: null, litres: null };
                        if (typeof raw === 'object') {
                            const inner =
                                raw.oil ?? raw.oilVolume ?? raw.volume ?? raw.liters ?? raw.litres ?? raw.value ?? raw.percent ?? raw.percentage;
                            return parseOilReading(inner);
                        }
                        const s = String(raw).trim();
                        if (!s) return { pct: null, litres: null };
                        if (/%/.test(s)) {
                            const val = parseFloat(s.replace(/[^0-9.\-]/g, ''));
                            if (!isNaN(val) && val >= 0 && val <= 100) {
                                return { pct: val, litres: (val / 100) * capacity };
                            }
                            return { pct: null, litres: null };
                        }
                        if (/l$/i.test(s) || /\bl(?:iters?|itres?)\b/i.test(s)) {
                            const val = parseFloat(s.replace(/[^0-9.\-]/g, ''));
                            if (!isNaN(val) && val >= 0 && val <= Math.max(capacity * 1.25, 2000)) {
                                const clampedL = Math.min(val, capacity);
                                const computedPct = Math.round(((clampedL / capacity) * 100) * 10) / 10;
                                return { pct: computedPct, litres: Math.round(clampedL * 100) / 100 };
                            }
                            return { pct: null, litres: null };
                        }
                        const num = parseFloat(s);
                        if (!isNaN(num) && num >= 0 && num <= 100) {
                            return { pct: num, litres: (num / 100) * capacity };
                        }
                        return { pct: null, litres: null };
                    };

                    let hwFuel: { pct: number | null; litres: number | null } = { pct: null, litres: null };
                    if (loc.trackerOil != null && String(loc.trackerOil).trim() !== '') {
                        hwFuel = parseOilReading(loc.trackerOil);
                    } else if (loc.trackerOils != null) {
                        const arr = Array.isArray(loc.trackerOils)
                            ? loc.trackerOils
                            : typeof loc.trackerOils === 'string' && loc.trackerOils.trim().startsWith('[')
                                ? (() => { try { return JSON.parse(loc.trackerOils); } catch { return [loc.trackerOils]; } })()
                                : [loc.trackerOils];
                        let totalLitres = 0;
                        let matchedAny = false;
                        for (const probe of arr) {
                            const parsed = parseOilReading(probe);
                            if (parsed.litres != null) {
                                totalLitres += parsed.litres;
                                matchedAny = true;
                            }
                        }
                        if (matchedAny) {
                            const clampedL = Math.min(totalLitres, capacity);
                            hwFuel = {
                                litres: Math.round(clampedL * 100) / 100,
                                pct: Math.round(((clampedL / capacity) * 100) * 10) / 10,
                            };
                        }
                    }

                    if (hwFuel.pct !== null && hwFuel.litres !== null) {
                        const pctVal = hwFuel.pct;
                        if (pctVal > 0) {
                            hasHardwareFuelReading = true;
                            vehicle.useVirtualFuelTracking = false;
                        }
                        const hwPctKey = `_last_hw_pct_${vehicle.id}`;
                        const prevHwPct: number | undefined = (this as any)[hwPctKey];
                        (this as any)[hwPctKey] = pctVal;
                        const isRealHwRefuel = prevHwPct !== undefined && pctVal > prevHwPct + 2;

                        if (!vehicle.useVirtualFuelTracking || isRealHwRefuel) {
                            vehicle.fuelLevel = pctVal;
                            vehicle.remainingFuelPercentage = pctVal;
                            vehicle.remainingFuel = hwFuel.litres;
                            this.logger.debug(
                                `⛽ Hardware fuel sensor updated for ${vehicle.plateNumber}: ${pctVal}% (${hwFuel.litres.toFixed(1)}L)`,
                            );
                        }
                    } else if (loc.trackerOil) {
                        this.logger.debug(
                            `📍 trackerOil raw value for ${vehicle.plateNumber}: ${loc.trackerOil} (unrecognized unit, skipping)`,
                        );
                    }

                    // location.currentMileage — most precise mileage, use as highest priority source
                    if (loc.currentMileage != null) {
                        const locMileage = parseFloat(loc.currentMileage);
                        if (!isNaN(locMileage) && locMileage > 0) {
                            vehicle.deviceAccumulatedMileage = locMileage;
                        }
                    }
                }


                // --- STEP 1: Odometer Resolution (Priority: detail > location > obd) ---
                let rawDeviceMileage: number | null = null;
                if (detail?.currentMileage != null) {
                    rawDeviceMileage = parseFloat(detail.currentMileage);
                } else if (loc?.currentMileage != null) {
                    rawDeviceMileage = parseFloat(loc.currentMileage);
                } else if (obd) {
                    if (obd.odometerReading != null) rawDeviceMileage = parseFloat(obd.odometerReading);
                    else if (obd.totalMileage != null) rawDeviceMileage = parseFloat(obd.totalMileage) / 1000;
                }

                // Capture pre-update fuel level for station refuel delta detection
                const prevRemainingFuel = vehicle.remainingFuel != null ? Number(vehicle.remainingFuel) : null;

                // --- STEP 2: OBD Diagnostics (ALWAYS run if OBD data is available, independent of mileage) ---
                if (obd) {
                    // Instantaneous RPM — API field is currentRPM per jimi.device.obd.list spec
                    const rpmValue = obd.currentRPM ?? obd.engine_rpm ?? obd.engineRpm ?? obd.rpm ?? obd.instantaneousRpm ?? obd.obdRpm;
                    if (rpmValue != null) vehicle.currentRPM = parseFloat(rpmValue);

                    // Coolant Temperature
                    const coolantValue = obd.coolant_temp ?? obd.coolantTemp ?? obd.coolant_temperature ?? obd.coolantTemperature ?? obd.waterTemp ?? obd.water_temp;
                    if (coolantValue != null) vehicle.coolantTemp = parseFloat(coolantValue);

                    // Battery Voltage (note: Jimi API actually misspells this as "vehicleBatterVoltage" in millivolts, e.g. 14300 = 14.3V)
                    const batteryValue =
                        obd.vehicleBatterVoltage ??
                        obd.vehicle_battery_voltage ??
                        obd.vehicleBatteryVoltage ??
                        obd.batteryVoltage ??
                        obd.battery_voltage ??
                        obd.externalVoltage ??
                        obd.external_voltage;
                    if (batteryValue != null) {
                        const parsedBatt = parseFloat(batteryValue);
                        if (!isNaN(parsedBatt) && parsedBatt > 0) {
                            vehicle.batteryVoltage = parsedBatt > 100 ? Number((parsedBatt / 1000).toFixed(2)) : parsedBatt;
                        }
                    }

                    // Remaining Fuel (Volume in Liters)
                    const remainFuelVol = obd.remainingFuel ?? obd.remaining_fuel;
                    if (remainFuelVol != null) {
                        const parsedVol = parseFloat(remainFuelVol);
                        if (!isNaN(parsedVol) && parsedVol > 0) {
                            hasHardwareFuelReading = true;
                            vehicle.useVirtualFuelTracking = false;
                        }
                        const hwVolKey = `_last_hw_vol_${vehicle.id}`;
                        const prevHwVol: number | undefined = (this as any)[hwVolKey];
                        if (!isNaN(parsedVol)) (this as any)[hwVolKey] = parsedVol;
                        const isRealHwVolRefuel = prevHwVol !== undefined && parsedVol > prevHwVol + 1;

                        if (!isNaN(parsedVol) && (!vehicle.useVirtualFuelTracking || isRealHwVolRefuel)) {
                            vehicle.remainingFuel = parsedVol;
                            const capacity = vehicle.tankCapacity && Number(vehicle.tankCapacity) > 0 ? Number(vehicle.tankCapacity) : 70;
                            vehicle.fuelLevel = (parsedVol / capacity) * 100;
                            vehicle.remainingFuelPercentage = vehicle.fuelLevel;
                        }
                    }

                    // Remaining Fuel Percentage (%)
                    const fuelPctRaw = obd.remainingFuelPercentage ?? obd.remaining_fuel_percentage ?? obd.oilPercent ?? obd.oil_percent ?? obd.fuelLevel ?? obd.fuel_level;
                    if (fuelPctRaw != null) {
                        const fuelPct = parseFloat(fuelPctRaw);
                        if (!isNaN(fuelPct) && fuelPct >= 0 && fuelPct <= 100) {
                            if (fuelPct > 0) {
                                hasHardwareFuelReading = true;
                                vehicle.useVirtualFuelTracking = false;
                            }
                            const hwPctKey = `_last_hw_pct_${vehicle.id}`;
                            const prevHwPct: number | undefined = (this as any)[hwPctKey];
                            (this as any)[hwPctKey] = fuelPct;
                            const isRealHwPctRefuel = prevHwPct !== undefined && fuelPct > prevHwPct + 2;

                            if (!vehicle.useVirtualFuelTracking || isRealHwPctRefuel) {
                                vehicle.fuelLevel = fuelPct;
                                vehicle.remainingFuelPercentage = fuelPct;
                                const capacity = vehicle.tankCapacity && Number(vehicle.tankCapacity) > 0 ? Number(vehicle.tankCapacity) : 70;
                                vehicle.remainingFuel = (fuelPct / 100) * capacity;
                            }
                        }
                    }

                    // Device Accumulated Mileage (comes in Meters from Jimi → convert to KM; never overwrite with a smaller value)
                    const accMileage = obd.deviceAccumulatedMileage ?? obd.device_accumulated_mileage ?? obd.accMileage;
                    if (accMileage != null) {
                        const obdKm = parseFloat(accMileage) / 1000;
                        if (!isNaN(obdKm) && obdKm > Number(vehicle.deviceAccumulatedMileage || 0)) {
                            vehicle.deviceAccumulatedMileage = obdKm;
                        }
                    }

                    // Engine Total Fuel Used (trackerOil)
                    const trackerOilValue = obd.engineTotalFuelUsed ?? obd.engine_total_fuel_used ?? obd.totalFuelUsed ?? obd.fuel_consumption ?? obd.fuelConsumption;
                    if (trackerOilValue != null) vehicle.trackerOil = parseFloat(trackerOilValue);

                    // Fuel Consumption Avg (L/100km) — can update fuelBaseline if not set from device detail
                    const fuelAvg = obd.fuelConsumptionAvg ?? obd.fuel_consumption_avg ?? obd.avgFuelConsumption;
                    if (fuelAvg != null && vehicle.fuelBaseline == null) {
                        vehicle.fuelBaseline = parseFloat(fuelAvg);
                    }

                    // Time Since Engine Start (seconds)
                    const engineStartTime =
                        obd.engineCurrentRunningTime ??
                        obd.timeSinceEngineStart ??
                        obd.time_since_engine_start ??
                        obd.engineRunTime ??
                        obd.engine_run_time;
                    if (engineStartTime != null) vehicle.timeSinceEngineStart = parseFloat(engineStartTime);

                    // Mass Air Flow (g/s)
                    const airFlowValue = obd.airFlow ?? obd.air_flow ?? obd.massAirFlow ?? obd.mass_air_flow ?? obd.maf;
                    if (airFlowValue != null) vehicle.airFlow = parseFloat(airFlowValue);

                    // Intake Air Temperature (°C)
                    const intakeAirValue =
                        obd.intakeManifoldTemperature ??
                        obd.engineInletAirTemperature ??
                        obd.engine_inlet_air_temperature ??
                        obd.intakeAirTemp ??
                        obd.intake_air_temp ??
                        obd.intakeAirTemperature ??
                        obd.iat;
                    if (intakeAirValue != null) vehicle.intakeAirTemp = parseFloat(intakeAirValue);

                    // Accelerator Pedal Position (%)
                    const accelPedal = obd.acceleratorPedalPosition ?? obd.accelerator_pedal_position ?? obd.pedalPosition ?? obd.pedal_position;
                    if (accelPedal != null) vehicle.acceleratorPedalPosition = parseFloat(accelPedal);

                    // Relative Throttle Opening (%)
                    const relThrottle = obd.relativeThrottleOpening ?? obd.relative_throttle_opening ?? obd.relativeThrottle ?? obd.relative_throttle;
                    if (relThrottle != null) vehicle.relativeThrottleOpening = parseFloat(relThrottle);

                    // Absolute Throttle Opening (%)
                    const absThrottle = obd.absoluteThrottleOpening ?? obd.absolute_throttle_opening ?? obd.absoluteThrottle ?? obd.absolute_throttle ?? obd.throttlePosition ?? obd.throttle_position;
                    if (absThrottle != null) vehicle.absoluteThrottleOpening = parseFloat(absThrottle);

                    this.logger.debug(`🔬 OBD Diagnostics for ${vehicle.plateNumber}: RPM=${vehicle.currentRPM}, Coolant=${vehicle.coolantTemp}°C, FuelPct=${vehicle.fuelLevel}%, Battery=${vehicle.batteryVoltage}V`);
                    updated = true;
                }

                let newMileage: number | null = null;
                if (rawDeviceMileage !== null) {
                    // Auto-Initialize baseline if it hasn't been set yet (device was offline at registration)
                    if (vehicle.initialDeviceMileage === null) {
                        vehicle.initialDeviceMileage = rawDeviceMileage;
                        this.logger.log(`Locked in initial device mileage for vehicle ${vehicle.plateNumber}: ${rawDeviceMileage} km`);
                    }

                    // Calculate relative odometer: Base (User Input at Installation) + (Current Device - Initial Device at Installation)
                    const mileageOffset = Math.max(0, rawDeviceMileage - (vehicle.initialDeviceMileage || 0));
                    newMileage = Math.max(Number(vehicle.currentMileage || 0), (vehicle.baseOdometer || 0) + mileageOffset);
                }

                // Compute GPS breadcrumb road distance fallback when device odometer is absent.
                // Prefer summing the 10-minute Jimi trackPoints polyline (accurate on curved roads & immune
                // to 10-second live-positions updates) before falling back to straight-line prevLat -> curLat.
                let gpsDistanceKm = 0;
                if (rawDeviceMileage === null) {
                    if (Array.isArray(trackPoints) && trackPoints.length >= 2) {
                        const sortedPts = trackPoints
                            .filter((p: any) => p?.lat != null && p?.lng != null && (Number(p.lat) !== 0 || Number(p.lng) !== 0))
                            .sort((a: any, b: any) => {
                                const ta = a.gpsTime ? new Date(String(a.gpsTime).replace(' ', 'T') + 'Z').getTime() : 0;
                                const tb = b.gpsTime ? new Date(String(b.gpsTime).replace(' ', 'T') + 'Z').getTime() : 0;
                                return ta - tb;
                            });
                        let sumKm = 0;
                        for (let i = 1; i < sortedPts.length; i++) {
                            const seg = this.haversineKm(
                                Number(sortedPts[i - 1].lat),
                                Number(sortedPts[i - 1].lng),
                                Number(sortedPts[i].lat),
                                Number(sortedPts[i].lng),
                            );
                            // Filter out sub-5m GPS drift jitter and >5km single-point teleport glitches
                            if (seg >= 0.005 && seg <= 5.0) {
                                sumKm += seg;
                            }
                        }
                        if (sumKm >= 0.03 && sumKm <= 200) {
                            gpsDistanceKm = Math.round(sumKm * 1000) / 1000;
                        }
                    }

                    if (
                        gpsDistanceKm === 0 &&
                        loc &&
                        prevLat != null &&
                        prevLng != null &&
                        prevLat !== 0 &&
                        prevLng !== 0 &&
                        vehicle.lastLatitude != null &&
                        vehicle.lastLongitude != null &&
                        vehicle.lastLatitude !== 0 &&
                        vehicle.lastLongitude !== 0
                    ) {
                        const dist = this.haversineKm(prevLat, prevLng, Number(vehicle.lastLatitude), Number(vehicle.lastLongitude));
                        if (dist >= 0.03 && dist <= 200) {
                            gpsDistanceKm = dist;
                        }
                    }
                }

                // Virtual Fuel Calculation & Derivation ONLY when vehicle has been explicitly calibrated into virtual tracking
                // (never auto-initialize uncalibrated tracked vehicles or overwrite hardware-tracked vehicles on empty OBD polls).
                if (loc || obd || detail || rawDeviceMileage !== null) {
                    const shouldTrackVirtually =
                        !hasHardwareFuelReading &&
                        Boolean(vehicle.useVirtualFuelTracking);

                    if (shouldTrackVirtually) {
                        const capacity = vehicle.tankCapacity && Number(vehicle.tankCapacity) > 0 ? Number(vehicle.tankCapacity) : 70;
                        const tankClassBaseline =
                            capacity >= 200 ? 30.0 :
                            capacity >= 90 ? 20.0 :
                            capacity >= 70 ? 15.5 :
                            capacity >= 55 ? 12.0 : 10.0;
                        const baseline =
                            vehicle.fuelBaseline && Number(vehicle.fuelBaseline) > 0
                                ? Number(vehicle.fuelBaseline)
                                : tankClassBaseline;
                        let consumedFuel = 0;

                        // Pure Odometer-Based Virtual Fuel Tracking:
                        // Fuel reduces strictly and deterministically from actual distance moved
                        // (odometer delta, falling back to GPS distance only if odometer is unavailable).
                        // Zero stationary/MAF/idling phantom deductions; tank only increases on ESN card
                        // refuels, uploaded receipts, or manual re-calibration.
                        const rawDistanceKm =
                            newMileage !== null && vehicle.currentMileage != null && newMileage > Number(vehicle.currentMileage)
                                ? newMileage - Number(vehicle.currentMileage)
                                : gpsDistanceKm;
                        // Guard against corrupted GPS/odometer jumps (> 80 km in a single 10-min poll)
                        const distanceTraveled = rawDistanceKm > 0 && rawDistanceKm < 80 ? rawDistanceKm : 0;

                        if (distanceTraveled > 0) {
                            consumedFuel = (distanceTraveled * baseline) / 100;
                            this.logger.debug(
                                `📉 Virtual Fuel (Pure Odometer) for ${vehicle.plateNumber}: Deducted ${consumedFuel.toFixed(3)}L (dist=${distanceTraveled.toFixed(2)}km, rate=${baseline} L/100km)`,
                            );
                        }

                        if (vehicle.remainingFuel == null) {
                            const usedSoFar = vehicle.trackerOil != null && vehicle.trackerOil > 0 ? (vehicle.trackerOil % capacity) : 7.5;
                            vehicle.remainingFuel = Math.max(10, Math.round((capacity - usedSoFar) * 1000) / 1000);
                        }

                        if (consumedFuel > 0) {
                            vehicle.remainingFuel = Math.max(0, Math.round((Number(vehicle.remainingFuel) - consumedFuel) * 1000) / 1000);
                        }

                        vehicle.fuelLevel = Math.round(((Number(vehicle.remainingFuel) / capacity) * 100) * 10) / 10;
                        vehicle.remainingFuelPercentage = vehicle.fuelLevel;
                        vehicle.useVirtualFuelTracking = true;
                        updated = true;
                    }
                }

                if (newMileage !== null) {
                    vehicle.currentMileage = newMileage;
                    updated = true;
                } else if (gpsDistanceKm > 0) {
                    vehicle.currentMileage = Math.round(((Number(vehicle.currentMileage || 0) + gpsDistanceKm)) * 100) / 100;
                    updated = true;
                }

                if ((obd && obd.vin) || (detail && detail.vin)) {
                    vehicle.vin = detail?.vin || obd?.vin; // Prefer detail VIN
                    updated = true;
                }

                // Sync Static Device Info
                if (detail) {
                    if (detail.iccid) {
                        vehicle.iccid = detail.iccid;
                        updated = true;
                    }

                    // Service Expiry — actual field is "expiration" per Jimi API
                    const expiryRaw = detail.expiration ?? detail.service_life ?? detail.expiration_date ?? detail.serviceExpiryDate;
                    if (expiryRaw) {
                        vehicle.serviceExpiry = new Date(expiryRaw);
                        updated = true;
                    }

                    // Activation Date — actual field is "activationTime" per Jimi API
                    const activationRaw = detail.activationTime ?? detail.activation_time ?? detail.activationDate ?? detail.activation_date ?? detail.out_time;
                    if (activationRaw) {
                        vehicle.activationDate = new Date(activationRaw);
                        updated = true;
                    }

                    if (detail.mcType) {
                        vehicle.trackerModel = detail.mcType;
                        updated = true;
                    }
                    if (detail.fuel_100km != null) {
                        vehicle.fuelBaseline = parseFloat(detail.fuel_100km);
                        updated = true;
                    }
                }

                if (updated) {
                    // Fetch up to 6 recent telemetry logs (~60 min) to pick a clean >= 1 km moving anchor (or >= 5 min idling anchor)
                    const recentLogs = await this.telemetryRepository.find({
                        where: { vehicleId: vehicle.id },
                        order: { timestamp: 'DESC' },
                        take: 6,
                    });

                    let consumptionResult = null;
                    if (recentLogs.length > 0 && vehicle.remainingFuel != null) {
                        const currentMileageNum = Number(vehicle.currentMileage || 0);
                        const currentSpeedNum = loc?.speed ? parseFloat(loc.speed) : 0;
                        const nowIso = vehicle.lastLocationUpdate
                            ? vehicle.lastLocationUpdate.toISOString()
                            : new Date().toISOString();
                        const nowMs = new Date(nowIso).getTime();

                        let anchorLog = recentLogs.find((l) => l.remainingFuel != null) || null;
                        if (anchorLog && currentSpeedNum > 2) {
                            // Walk back through recent logs (stopping before any refuel jump) to find a >= 1.0 km baseline
                            for (const candidate of recentLogs) {
                                if (candidate.remainingFuel == null) continue;
                                const dist = currentMileageNum - Number(candidate.mileage || 0);
                                const fuelJump = Number(vehicle.remainingFuel) - Number(candidate.remainingFuel);
                                if (fuelJump >= 5) break; // do not span across a refuel event
                                anchorLog = candidate;
                                if (dist >= 1.0) break;
                            }
                        } else if (anchorLog && currentSpeedNum <= 2 && Number(vehicle.currentRPM || 0) > 0) {
                            // Walk back to find a >= 5 minute idling window without crossing a refuel
                            for (const candidate of recentLogs) {
                                if (candidate.remainingFuel == null) continue;
                                const fuelJump = Number(vehicle.remainingFuel) - Number(candidate.remainingFuel);
                                if (fuelJump >= 5) break;
                                anchorLog = candidate;
                                const elapsedMin = candidate.timestamp ? (nowMs - candidate.timestamp.getTime()) / 60000 : 0;
                                if (elapsedMin >= 5) break;
                            }
                        }

                        if (anchorLog && anchorLog.remainingFuel != null) {
                            const snapshotA = {
                                odometerReading: Number(anchorLog.mileage || 0),
                                remainingFuel: Number(anchorLog.remainingFuel),
                                currentSpeed: Number(anchorLog.speed || 0),
                                currentRPM: Number(anchorLog.rpm || 0),
                                dataReportTime: anchorLog.timestamp ? anchorLog.timestamp.toISOString() : new Date(Date.now() - 30 * 1000).toISOString(),
                            };
                            const snapshotB = {
                                odometerReading: currentMileageNum,
                                remainingFuel: Number(vehicle.remainingFuel),
                                currentSpeed: currentSpeedNum,
                                currentRPM: Number(vehicle.currentRPM || 0),
                                dataReportTime: nowIso,
                            };
                            consumptionResult = this.fuelConsumptionService.calculate(snapshotA, snapshotB, {
                                consumption: vehicle.currentFuelConsumption,
                                method: vehicle.currentConsumptionMethod,
                            });
                        }
                    }

                    // Save the smoothed calculation on the vehicle entity itself for instantaneous real-time gauges
                    if (vehicle.ignitionStatus === false) {
                        // Clear real-time consumption if vehicle is off
                        vehicle.currentFuelConsumption = null;
                        vehicle.currentConsumptionMethod = null;
                    } else if (consumptionResult) {
                        vehicle.currentFuelConsumption = consumptionResult.consumption;
                        vehicle.currentConsumptionMethod = consumptionResult.method;

                        // Auto-learn long-term fuelBaseline (L/100km) from real hardware tank sensors (never circularly from virtual tracking)
                        if (
                            !vehicle.useVirtualFuelTracking &&
                            consumptionResult.method === 'L/100KM' &&
                            !consumptionResult.isAnomaly &&
                            consumptionResult.consumption != null &&
                            consumptionResult.consumption >= 5 &&
                            consumptionResult.consumption <= 45
                        ) {
                            const prevBase = Number(vehicle.fuelBaseline || 0);
                            const learned =
                                prevBase > 0
                                    ? 0.15 * consumptionResult.consumption + 0.85 * prevBase
                                    : consumptionResult.consumption;
                            vehicle.fuelBaseline = Math.round(learned * 10) / 10;
                        }
                    }

                    const savedVehicle = await this.vehicleRepository.save(vehicle);
                    this.logger.log(`✅ Database Update: Vehicle ${vehicle.plateNumber} (IMEI: ${vehicle.imei}) status synced.`);
                    if (vehicle.companyId) {
                        await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`).catch(() => {});
                    }

                    // 1. Create specialized Odometer Reading record (ONLY if it changed)
                    if (vehicle.currentMileage !== undefined && vehicle.currentMileage !== null && vehicle.currentMileage !== previousMileage) {
                        const odometer = this.odometerRepository.create({
                            vehicleId: vehicle.id,
                            reading: vehicle.currentMileage,
                        });
                        await this.odometerRepository.save(odometer);
                        this.logger.log(`📊 Odometer Table: Recorded Change: ${previousMileage} -> ${vehicle.currentMileage} KM for ${vehicle.plateNumber}.`);
                    }

                    // 2. Create structured telemetry log for history
                    const telemetry = this.telemetryRepository.create({
                        imei: vehicle.imei,
                        vehicleId: vehicle.id,
                        latitude: vehicle.lastLatitude,
                        longitude: vehicle.lastLongitude,
                        speed: loc?.speed ? parseFloat(loc.speed) : undefined,
                        mileage: vehicle.currentMileage,
                        rpm: vehicle.currentRPM,
                        fuelLevel: vehicle.fuelLevel,
                        remainingFuelPercentage: vehicle.remainingFuelPercentage,
                        coolantTemp: vehicle.coolantTemp,
                        timeSinceEngineStart: vehicle.timeSinceEngineStart,
                        airFlow: vehicle.airFlow,
                        intakeAirTemp: vehicle.intakeAirTemp,
                        acceleratorPedalPosition: vehicle.acceleratorPedalPosition,
                        relativeThrottleOpening: vehicle.relativeThrottleOpening,
                        absoluteThrottleOpening: vehicle.absoluteThrottleOpening,
                        remainingFuel: vehicle.remainingFuel,
                        fuelConsumption: consumptionResult?.consumption ?? null,
                        consumptionMethod: consumptionResult?.method ?? null,
                        isRefuelEvent: consumptionResult?.isRefuelEvent ?? false,
                        isAnomaly: consumptionResult?.isAnomaly ?? false,
                        rawPayload: {
                            location: loc,
                            obd: obd,
                            detail: detail,
                            periodMileage: periodMileage,
                            trackPoints: trackPoints
                        },
                        timestamp: vehicle.lastLocationUpdate,
                    });

                    await this.telemetryRepository.save(telemetry);
                    this.logger.log(`📝 Telemetry Log: Saved new path/data for Vehicle ${vehicle.plateNumber}.`);

                    // Station-anchored refuel detection & live pump price auto-discovery (non-blocking)
                    await this.stationRefuelDetector.evaluateTelemetryPoint({
                        vehicle,
                        prevRemainingFuel,
                        newRemainingFuel: vehicle.remainingFuel != null ? Number(vehicle.remainingFuel) : null,
                        lat: vehicle.lastLatitude != null ? Number(vehicle.lastLatitude) : null,
                        lng: vehicle.lastLongitude != null ? Number(vehicle.lastLongitude) : null,
                        speed: Number(vehicle.currentSpeed || 0),
                        timestamp: vehicle.lastLocationUpdate || new Date(),
                    }).catch((err) => {
                        this.logger.debug(`Station refuel detector skipped for ${vehicle.plateNumber}: ${err.message}`);
                    });

                    // 3. Save new Alarms (with deduplication)
                    if (vehicleAlarms.length > 0) {
                        for (const alarm of vehicleAlarms) {
                            const rawTime = alarm.alarmTime || alarm.alarm_time || alarm.positioningTime || alarm.positioning_time || alarm.time;
                            const alarmDate = rawTime ? new Date(rawTime) : new Date();
                            const alertTypeId = String(alarm.alertTypeId || alarm.alert_type_id || alarm.alarm_type || alarm.alarmType || 'unknown');
                            if (['41', '120', '241', 'ACC_ON', 'ACC_OFF', '197', '198', '1001', '1002'].includes(alertTypeId)) continue;
                            const rawTypeName = alarm.alertTypeName || alarm.alert_type_name || alarm.alarm_type_name || alarm.alarmName || alertTypeId;
                            const JIMI_ALARM_LABELS: Record<string, string> = {
                                '2': 'Power Cut Off Alert',
                                '3': 'Vibration Alert',
                                '4': 'Power Disconnect Alert',
                                '9': 'Device Removal / Tamper Alert',
                                '14': 'External Power Cut Alert',
                                '22': 'OBD / Device Unplug Alert',
                                '23': 'Disassembly / Light Sensor Tamper',
                                '24': 'GPS Antenna Cut Alert',
                                '25': 'Internal Low Battery Alert',
                                '44': 'Collision Alert',
                                '45': 'Harsh Acceleration Alert',
                                '46': 'Harsh Braking Alert',
                                '47': 'Harsh Cornering Alert',
                                '48': 'Harsh Cornering Alert',
                                '134': 'Harsh Acceleration Alert',
                                '135': 'Harsh Braking Alert',
                                '136': 'Harsh Acceleration Alert',
                                '137': 'Harsh Braking Alert',
                                '50': 'Cover Open Tamper Alert',
                                '99': 'Device Pull-Out Alert',
                                '100': 'Device Disassembly Alert',
                                '191': 'Device Plug-out Alert',
                                '224': 'Device Plug-in Alert',
                                'carFault': 'Vehicle Fault Alert',
                            };
                            const alertTypeName = (rawTypeName === alertTypeId && JIMI_ALARM_LABELS[alertTypeId])
                                ? JIMI_ALARM_LABELS[alertTypeId]
                                : rawTypeName;
                            const posTime = alarm.positioningTime || alarm.positioning_time;

                            const exists = await this.alarmRepository.findOne({
                                where: {
                                    imei: vehicle.imei,
                                    alarmTime: alarmDate,
                                    alertTypeId: alertTypeId,
                                },
                            });

                            if (!exists) {
                                const alarmEntity = this.alarmRepository.create({
                                    vehicleId: vehicle.id,
                                    imei: vehicle.imei,
                                    alertTypeId: alertTypeId,
                                    alertTypeName: alertTypeName,
                                    alarmType: alertTypeName || alertTypeId,
                                    alarmTime: alarmDate,
                                    positioningTime: posTime ? new Date(posTime) : undefined,
                                    geoid: alarm.geoid || alarm.geo_id,
                                    latitude: (alarm.lat ?? alarm.latitude) ? parseFloat(alarm.lat ?? alarm.latitude) : undefined,
                                    longitude: (alarm.lng ?? alarm.longitude) ? parseFloat(alarm.lng ?? alarm.longitude) : undefined,
                                    speed: (alarm.speed != null) ? parseFloat(alarm.speed) : undefined,
                                    rawPayload: alarm,
                                    status: 'active',
                                });
                                await this.alarmRepository.save(alarmEntity);
                                this.logger.log(`🚨 Alarm Recorded: ${alertTypeName} (${alertTypeId}) for Vehicle ${vehicle.plateNumber}.`);

                                // --- SAFETY INCIDENT PROMOTION ---
                                await this.promoteAlarmToIncident(vehicle, alarmEntity);
                            }
                        }
                    }

                    return savedVehicle;
                }
            });

            await Promise.allSettled(updatePromises);
            this.logger.log(`🚀 Jimi Sync cycle complete.`);
        } catch (error) {
            this.logger.error(`❌ Jimi Sync Pipeline Failed: ${error.message}`);
            throw error;
        }
    }

    private readonly unknownWebhookImeiLoggedAt = new Map<string, number>();

    /**
     * Handle a single real-time alarm pushed via Tracksolid Pro Chapter 7.1 Webhook (jimi.push.device.alarm).
     */
    async handlePushAlarm(alarm: Record<string, any>): Promise<boolean> {
        const imei = String(alarm.imei || '').trim();
        if (!imei) return false;

        // Match either primary tracker IMEI or secondary JC181 dashcam cameraImei
        const vehicle = await this.vehicleRepository.findOne({
            where: [{ imei }, { cameraImei: imei } as any],
        });
        if (!vehicle) {
            const now = Date.now();
            const lastLogged = this.unknownWebhookImeiLoggedAt.get(imei) || 0;
            if (now - lastLogged > 6 * 60 * 60 * 1000) {
                this.unknownWebhookImeiLoggedAt.set(imei, now);
                this.logger.warn(`⚠️ Jimi webhook alarm ignored: unregistered IMEI ${imei} (suppressing repeat warnings for 6h)`);
            } else {
                this.logger.debug(`Jimi webhook alarm ignored: unregistered IMEI ${imei}`);
            }
            return false;
        }

        const rawTime = alarm.alarmTime || alarm.alarm_time || alarm.positioningTime || alarm.positioning_time || alarm.time;
        const alarmDate = rawTime ? new Date(rawTime) : new Date();
        const alertTypeId = String(alarm.alertTypeId || alarm.alert_type_id || alarm.alarmType || alarm.alarm_type || 'unknown');
        if (['41', '120', '241', 'ACC_ON', 'ACC_OFF', '197', '198', '1001', '1002'].includes(alertTypeId)) {
            return false;
        }
        const rawPushName = alarm.alarmName || alarm.alertTypeName || alarm.alert_type_name || alarm.alarm_type_name || alertTypeId;
        const JIMI_PUSH_LABELS: Record<string, string> = {
            '2': 'Power Cut Off Alert',
            '3': 'Vibration Alert',
            '4': 'Power Disconnect Alert',
            '9': 'Device Removal / Tamper Alert',
            '14': 'External Power Cut Alert',
            '22': 'OBD / Device Unplug Alert',
            '23': 'Disassembly / Light Sensor Tamper',
            '24': 'GPS Antenna Cut Alert',
            '25': 'Internal Low Battery Alert',
            '44': 'Collision Alert',
            '48': 'Harsh Cornering Alert',
            '50': 'Cover Open Tamper Alert',
            '99': 'Device Pull-Out Alert',
            '100': 'Device Disassembly Alert',
            '191': 'Device Plug-out Alert',
            '224': 'Device Plug-in Alert',
            'carFault': 'Vehicle Fault Alert',
        };
        const alertTypeName = (rawPushName === alertTypeId && JIMI_PUSH_LABELS[alertTypeId])
            ? JIMI_PUSH_LABELS[alertTypeId]
            : rawPushName;
        const posTime = alarm.positioningTime || alarm.positioning_time;

        // Update vehicle GPS/online state if coordinates were pushed
        const lat = (alarm.lat ?? alarm.latitude) != null ? parseFloat(alarm.lat ?? alarm.latitude) : NaN;
        const lng = (alarm.lng ?? alarm.longitude) != null ? parseFloat(alarm.lng ?? alarm.longitude) : NaN;
        if (!isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0)) {
            vehicle.lastLatitude = lat;
            vehicle.lastLongitude = lng;
            vehicle.lastLocationUpdate = new Date();
        }
        vehicle.isOnline = true;
        vehicle.lastHeartbeat = new Date();
        await this.vehicleRepository.save(vehicle);

        if (vehicle.companyId) {
            await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`).catch(() => {});
        }

        const exists = await this.alarmRepository.findOne({
            where: {
                imei,
                alarmTime: alarmDate,
                alertTypeId,
            },
        });

        if (exists) {
            return false;
        }

        const alarmEntity = this.alarmRepository.create({
            vehicleId: vehicle.id,
            imei,
            alertTypeId,
            alertTypeName,
            alarmType: alertTypeName || alertTypeId,
            alarmTime: alarmDate,
            positioningTime: posTime ? new Date(posTime) : undefined,
            geoid: alarm.geoid || alarm.geo_id,
            latitude: !isNaN(lat) ? lat : undefined,
            longitude: !isNaN(lng) ? lng : undefined,
            speed: alarm.speed != null ? parseFloat(alarm.speed) : undefined,
            rawPayload: alarm,
            status: 'active',
        });

        await this.alarmRepository.save(alarmEntity);
        this.logger.log(`🚨 Webhook Alarm Recorded: ${alertTypeName} (${alertTypeId}) for Vehicle ${vehicle.plateNumber}.`);
        await this.promoteAlarmToIncident(vehicle, alarmEntity);
        return true;
    }

    /**
     * Maps raw hardware clones into higher-level Safety Incidents linked to a Driver.
     */
    private async promoteAlarmToIncident(vehicle: Vehicle, alarm: TelemetryAlarm): Promise<void> {
        this.logger.debug(`Promoting alarm to incident for ${vehicle.plateNumber}: ${alarm.alarmType}`);
        // Only promote specific behavioral alarms
        let type: IncidentType | null = null;
        let severity: IncidentSeverity = IncidentSeverity.MEDIUM;
        let description = alarm.alertTypeName || 'Unknown driving violation';

        const typeId = String(alarm.alertTypeId);
        const typeName = (alarm.alertTypeName || '').toLowerCase();

        if (typeId === '1' || typeName.includes('speed')) {
            type = IncidentType.SPEEDING;
            severity = IncidentSeverity.HIGH;
            description = (alarm.alertTypeName && alarm.alertTypeName.toLowerCase().includes('limit'))
                ? alarm.alertTypeName
                : `Speeding detected: ${alarm.speed ? Math.round(Number(alarm.speed)) : 'N/A'} km/h.`;
        } else if (
            ['31', '46', '135', '137'].includes(typeId) ||
            typeName.includes('braking') ||
            typeName.includes('brake') ||
            typeName.includes('decel')
        ) {
            type = IncidentType.HARSH_BRAKING;
            severity = IncidentSeverity.HIGH;
            description = 'Harsh braking / rapid deceleration detected.';
        } else if (
            ['30', '45', '134', '136'].includes(typeId) ||
            typeName.includes('acceleration') ||
            typeName.includes('rapid accel') ||
            typeName.includes('sharp accel') ||
            typeName.includes('harsh accel')
        ) {
            type = IncidentType.HARSH_ACCELERATION;
            severity = IncidentSeverity.MEDIUM;
            description = 'Harsh acceleration / rapid acceleration detected.';
        } else if (typeId === '28' || typeName.includes('idling') || typeName.includes('idle violation')) {
            type = IncidentType.IDLE_VIOLATION;
            severity = IncidentSeverity.LOW;
            description = 'Excessive idling detected.';
        } else if (typeId === '83' || typeName.includes('oil stealing')) {
            type = IncidentType.FUEL_THEFT;
            severity = IncidentSeverity.CRITICAL;
            description = 'Potential fuel theft detected (abnormal drop).';
        } else if (typeId === '113' || typeName.includes('oil level increase')) {
            type = IncidentType.FUEL_INCREASE;
            severity = IncidentSeverity.LOW;
            description = 'Fuel level increase detected (Refueling).';
        } else if (typeId === '115' || typeName.includes('oil sense timeout') || typeName.includes('fuel sensor')) {
            type = IncidentType.OIL_SENSOR_FAULT;
            severity = IncidentSeverity.MEDIUM;
            description = 'Fuel sensor timeout detected. Hardware inspection required.';
        } else if (typeId === '227' || typeName.includes('overheat') || typeName.includes('coolant')) {
            type = IncidentType.ENGINE_OVERHEATING;
            severity = IncidentSeverity.CRITICAL;
            const coolant = vehicle.coolantTemp != null ? ` (${vehicle.coolantTemp}°C)` : '';
            description = `Engine overheating detected${coolant}. Immediate inspection required.`;
        } else if (
            ['2', '4', '9', '14', '22', '23', '24', '50', '99', '100', '191'].includes(typeId) ||
            typeName.includes('tamper') ||
            typeName.includes('power cut') ||
            typeName.includes('power off') ||
            typeName.includes('power disconnect') ||
            typeName.includes('unplug') ||
            typeName.includes('plug-out') ||
            typeName.includes('plug out') ||
            typeName.includes('pull out') ||
            typeName.includes('pull-out') ||
            typeName.includes('removal') ||
            typeName.includes('disassembl') ||
            typeName.includes('cover open') ||
            typeName.includes('light sensor') ||
            typeName.includes('antenna') ||
            typeName.includes('jamming') ||
            typeName.includes('sim change')
        ) {
            type = IncidentType.DEVICE_TAMPER;
            severity = IncidentSeverity.CRITICAL;
            const rawLabel = alarm.alertTypeName || `Alarm #${typeId}`;
            description = `Device tamper detected (${rawLabel}). Immediate security inspection required.`;
        }

        if (!type) {
            this.logger.debug(`Alarm type ${typeId} (${typeName}) not mapped to safety incident.`);
            return;
        }

        // Resolve driver: prefer the driver assigned to an active/overlapping trip at alarmTime, else vehicle.driverId / assignedDriver
        let driverId = vehicle.driverId;
        const alarmAt = alarm.alarmTime || new Date();
        const activeTrip = await this.tripRepository
            .createQueryBuilder('trip')
            .where('trip.vehicleId = :vehicleId', { vehicleId: vehicle.id })
            .andWhere('trip.status IN (:...statuses)', { statuses: ['in-progress', 'scheduled', 'completed'] })
            .andWhere('trip.startTime <= :alarmAt', { alarmAt })
            .andWhere('(trip.endTime IS NULL OR trip.endTime >= :alarmAt)', { alarmAt })
            .orderBy('trip.startTime', 'DESC')
            .getOne();

        const candidateDriverName = activeTrip?.driverName || vehicle.assignedDriver;
        if ((!driverId || activeTrip?.driverName) && candidateDriverName && vehicle.companyId) {
            const trimmed = candidateDriverName.trim();
            if (trimmed && trimmed.toLowerCase() !== 'unassigned') {
                let matchedDriver = await this.driverRepository
                    .createQueryBuilder('d')
                    .where('d.companyId = :companyId', { companyId: vehicle.companyId })
                    .andWhere("LOWER(TRIM(CONCAT(d.firstName, ' ', d.lastName))) = LOWER(:fullName)", { fullName: trimmed })
                    .getOne();
                if (!matchedDriver) {
                    const parts = trimmed.split(/\s+/);
                    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'driver';
                    const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
                    matchedDriver = await this.driverRepository.save(
                        this.driverRepository.create({
                            firstName: parts[0],
                            lastName: parts.slice(1).join(' ') || '-',
                            email: `${slug}.${suffix}@fleetos.local`,
                            phoneNumber: 'N/A',
                            licenseNumber: `PENDING-${suffix.toUpperCase()}`,
                            companyId: vehicle.companyId,
                        }),
                    );
                }
                driverId = matchedDriver.id;
                if (!vehicle.driverId) {
                    await this.vehicleRepository.update(vehicle.id, { driverId: matchedDriver.id }).catch(() => {});
                }
            }
        }

        const isHardwareSecurityIncident = [
            IncidentType.DEVICE_TAMPER,
            IncidentType.FUEL_THEFT,
            IncidentType.ENGINE_OVERHEATING,
            IncidentType.OIL_SENSOR_FAULT,
        ].includes(type);

        if (!driverId && !isHardwareSecurityIncident) {
            this.logger.warn(`⚠️ Could not create Safety Incident for ${vehicle.plateNumber}: No driver assigned.`);
            return;
        }

        try {
            const incident = this.incidentRepository.create({
                vehicleId: vehicle.id,
                driverId: driverId || null,
                type,
                severity,
                timestamp: alarm.alarmTime,
                description,
            });

            await this.incidentRepository.save(incident);
            if (vehicle.companyId) {
                await this.cacheManager.del(`driver_intelligence_${vehicle.companyId}`).catch(() => {});

                // Fire Email / SMS alert for Critical or High incidents (non-blocking)
                const alertCategory =
                    type === IncidentType.DEVICE_TAMPER
                        ? 'device_tamper'
                        : type === IncidentType.FUEL_THEFT
                        ? 'fuel_theft'
                        : 'safety_alarm';
                const alertSeverity =
                    severity === IncidentSeverity.CRITICAL
                        ? 'Critical'
                        : severity === IncidentSeverity.HIGH
                        ? 'High'
                        : 'Medium';

                if (alertSeverity === 'Critical' || alertSeverity === 'High') {
                    this.alertNotificationService
                        .dispatchAlert({
                            companyId: vehicle.companyId,
                            category: alertCategory,
                            severity: alertSeverity,
                            title: String(type),
                            description: description || `${type} detected on ${vehicle.plateNumber}`,
                            vehicleId: vehicle.id,
                            vehiclePlate: vehicle.plateNumber,
                            driverName: vehicle.assignedDriver || null,
                            latitude: alarm.latitude ?? vehicle.lastLatitude ?? null,
                            longitude: alarm.longitude ?? vehicle.lastLongitude ?? null,
                            timestamp: alarm.alarmTime || new Date(),
                        })
                        .catch((err) => this.logger.warn(`Alert dispatch error: ${err?.message}`));
                }
            }
            this.logger.log(`🛡️  Safety Incident Generated: ${type} for Driver ID ${driverId} (Vehicle: ${vehicle.plateNumber})`);
        } catch (err) {
            this.logger.error(`❌ Failed to promote alarm to incident: ${err.message}`);
        }
    }

    /**
     * Nightly auto-calibration of each vehicle's real-world fuelBaseline (L/100km)
     * from actual refuel-to-refuel fuel card purchases divided by odometer distance
     * covered between the first and last fill-up in the last 90 days.
     */
    @Cron('0 30 2 * * *')
    async learnFuelBaselinesFromPurchases(): Promise<void> {
        try {
            const manager = this.vehicleRepository.manager;
            const priceRows = await manager
                .query(
                    `SELECT "pricePerLitre" FROM regional_fuel_prices WHERE "fuelType" = 'PMS' ORDER BY "updatedAt" DESC LIMIT 1`,
                )
                .catch(() => []);
            const nationalPmsPrice = Number(priceRows?.[0]?.pricePerLitre) > 200 ? Number(priceRows[0].pricePerLitre) : 1350;

            const candidates: Array<{
                vehicleId: string;
                plateNumber: string;
                fuelBaseline: number | null;
                txCount: number;
                firstTxAt: Date;
                lastTxAt: Date;
                spendAfterFirst: number;
            }> = await manager.query(`
                WITH ranked AS (
                    SELECT
                        t."vehicleId",
                        ABS(t.amount)::float AS amt,
                        t."createdAt",
                        ROW_NUMBER() OVER (PARTITION BY t."vehicleId" ORDER BY t."createdAt" ASC) AS rn,
                        COUNT(*) OVER (PARTITION BY t."vehicleId") AS cnt
                    FROM transactions t
                    WHERE t."vehicleId" IS NOT NULL
                      AND t.type = 'card_spend'
                      AND t.status = 'completed'
                      AND ABS(t.amount) >= 3000
                      AND t."createdAt" >= NOW() - INTERVAL '90 days'
                )
                SELECT
                    r."vehicleId",
                    v."plateNumber",
                    v."fuelBaseline",
                    MAX(r.cnt)::int AS "txCount",
                    MIN(r."createdAt") AS "firstTxAt",
                    MAX(r."createdAt") AS "lastTxAt",
                    SUM(CASE WHEN r.rn > 1 THEN r.amt ELSE 0 END)::float AS "spendAfterFirst"
                FROM ranked r
                JOIN vehicles v ON v.id = r."vehicleId"
                WHERE r.cnt >= 2 AND v.imei IS NOT NULL AND v.imei != ''
                GROUP BY r."vehicleId", v."plateNumber", v."fuelBaseline"
            `);

            let updatedCount = 0;
            for (const row of candidates) {
                if (!row.spendAfterFirst || row.spendAfterFirst <= 0) continue;
                const odoRows = await manager.query(
                    `
                    SELECT
                        (SELECT mileage::float FROM telemetry_logs
                         WHERE "vehicleId" = $1 AND mileage > 0 AND timestamp <= $2 + INTERVAL '6 hours'
                         ORDER BY ABS(EXTRACT(EPOCH FROM (timestamp - $2))) ASC LIMIT 1) AS "firstOdo",
                        (SELECT mileage::float FROM telemetry_logs
                         WHERE "vehicleId" = $1 AND mileage > 0 AND timestamp <= $3 + INTERVAL '6 hours'
                         ORDER BY ABS(EXTRACT(EPOCH FROM (timestamp - $3))) ASC LIMIT 1) AS "lastOdo"
                    `,
                    [row.vehicleId, row.firstTxAt, row.lastTxAt],
                );
                const firstOdo = Number(odoRows?.[0]?.firstOdo || 0);
                const lastOdo = Number(odoRows?.[0]?.lastOdo || 0);
                const deltaKm = lastOdo - firstOdo;
                if (deltaKm < 40 || deltaKm > 5000) continue;

                const estLitres = row.spendAfterFirst / nationalPmsPrice;
                if (estLitres < 8) continue;

                const observedLPer100 = (estLitres / deltaKm) * 100;
                if (observedLPer100 < 6 || observedLPer100 > 45) continue;

                const prevBase = Number(row.fuelBaseline || 0);
                const learned = prevBase > 0 ? 0.35 * observedLPer100 + 0.65 * prevBase : observedLPer100;
                const rounded = Math.round(learned * 10) / 10;

                await this.vehicleRepository.update({ id: row.vehicleId }, { fuelBaseline: rounded });
                updatedCount++;
                this.logger.log(
                    `🧠 Learned fuelBaseline for ${row.plateNumber}: ${rounded} L/100km (observed ${observedLPer100.toFixed(1)} from ${estLitres.toFixed(1)}L / ${deltaKm.toFixed(1)}km)`,
                );
            }
            if (updatedCount > 0) {
                this.logger.log(`🧠 Auto-learned fuelBaseline for ${updatedCount} vehicle(s) from refuel history.`);
            }
        } catch (err: any) {
            this.logger.warn(`Failed nightly fuelBaseline auto-learning: ${err?.message}`);
        }
    }

    private async getImeisWithDevices(): Promise<string[]> {
        this.logger.log('Fetching IMEIs with devices from JimiClient...');
        try {
            const list = await this.jimiClient.getDeviceList();
            const imeis = (list || []).map((d: any) => d.imei);
            this.logger.log(`Found ${imeis.length} IMEIs in Jimi account.`);
            return imeis;
        } catch (error) {
            this.logger.error(`Failed to fetch device list from Jimi: ${error.message}`);
            return [];
        }
    }

    private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371;
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((lat1 * Math.PI) / 180) *
                Math.cos((lat2 * Math.PI) / 180) *
                Math.sin(dLon / 2) *
                Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
