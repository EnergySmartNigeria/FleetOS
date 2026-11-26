import { Injectable, NotFoundException, BadRequestException, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, DataSource } from 'typeorm';
import { Trip, TripStop } from './entities/trip.entity';
import { OdometerReading } from './entities/odometer-reading.entity';
import { Driver } from '../fleet/entities/driver.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { FleetService } from '../fleet/fleet.service';
import { JimiSyncService } from '../fleet/jimi-sync.service';
import { GeocodingService } from '../fleet/geocoding.service';
import { VehicleEfficiencyResponseDto, TripAnalyticsResponseDto } from './dto/trip-response.dto';
import { PlanTripFuelDto, TripFuelPlanResponseDto } from './dto/trip.dto';

@Injectable()
export class TripsService implements OnModuleInit {
    private readonly logger = new Logger(TripsService.name);

    constructor(
        @InjectRepository(Trip)
        private readonly tripRepository: Repository<Trip>,
        @InjectRepository(OdometerReading)
        private readonly odometerRepository: Repository<OdometerReading>,
        @InjectRepository(Driver)
        private readonly driverRepository: Repository<Driver>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        private readonly dataSource: DataSource,
        private readonly fleetService: FleetService,
        private readonly jimiSyncService: JimiSyncService,
        private readonly geocodingService: GeocodingService,
    ) { }

    async onModuleInit() {
        try {
            await this.dataSource.query(
                `ALTER TABLE trips ADD COLUMN IF NOT EXISTS stops jsonb NOT NULL DEFAULT '[]'::jsonb;`,
            );
        } catch (err: any) {
            this.logger.warn(`trips.stops column ensure warning: ${err?.message || err}`);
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

    private async evaluateStopAutoArrival(trip: Trip): Promise<TripStop[]> {
        const stops: TripStop[] = Array.isArray(trip.stops) ? [...trip.stops] : [];
        if (trip.status !== 'in-progress' || stops.length === 0) return stops;
        const vLat = Number(trip.vehicle?.lastLatitude);
        const vLng = Number(trip.vehicle?.lastLongitude);
        if (Number.isNaN(vLat) || Number.isNaN(vLng) || (vLat === 0 && vLng === 0)) return stops;

        let changed = false;
        const nowIso = new Date().toISOString();
        for (const s of stops) {
            if (s.status === 'pending' && s.lat != null && s.lng != null) {
                const distKm = this.haversineKm(vLat, vLng, Number(s.lat), Number(s.lng));
                if (distKm <= 0.3) {
                    s.status = 'arrived';
                    s.arrivedAt = nowIso;
                    s.autoDetected = true;
                    changed = true;
                }
            }
        }
        if (changed) {
            await this.tripRepository.update(trip.id, { stops }).catch(() => {});
            trip.stops = stops;
        }
        return stops;
    }

    private async resolveOrCreateDriver(
        companyId: string | undefined,
        driverName?: string,
        driverId?: string,
    ): Promise<Driver | null> {
        if (!companyId) return null;
        if (driverId) {
            const byId = await this.driverRepository.findOne({ where: { id: driverId, companyId } });
            if (byId) return byId;
        }
        const trimmed = (driverName || '').trim();
        if (!trimmed || trimmed.toLowerCase() === 'unassigned') return null;

        const parts = trimmed.split(/\s+/);
        const firstName = parts[0];
        const lastName = parts.slice(1).join(' ') || '-';

        const existing = await this.driverRepository
            .createQueryBuilder('d')
            .where('d.companyId = :companyId', { companyId })
            .andWhere('LOWER(TRIM(CONCAT(d.firstName, \' \', d.lastName))) = LOWER(:fullName)', { fullName: trimmed })
            .getOne();

        if (existing) return existing;

        const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'driver';
        const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        const created = this.driverRepository.create({
            firstName,
            lastName,
            email: `${slug}.${suffix}@fleetos.local`,
            phoneNumber: 'N/A',
            licenseNumber: `PENDING-${suffix.toUpperCase()}`,
            companyId,
        });
        return this.driverRepository.save(created);
    }

    async findAllTrips(userId: string, companyId?: string): Promise<any[]> {
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        const trips = await this.tripRepository.find({
            relations: ['vehicle'],
            where: { vehicle: vehicleWhere },
            order: { startTime: 'DESC' },
        });
        const enriched: any[] = [];
        for (const trip of trips) {
            const stops = await this.evaluateStopAutoArrival(trip);
            const startLoc = trip.startLocation && trip.startLocation !== 'Unknown Start' ? trip.startLocation : '';
            const endLoc = trip.endLocation && trip.endLocation !== 'Unknown Destination' ? trip.endLocation : '';
            const derivedName =
                trip.tripName ||
                (startLoc && endLoc
                    ? `${startLoc.split(',')[0]} → ${endLoc.split(',')[0]}`
                    : endLoc
                    ? `Trip to ${endLoc.split(',')[0]}`
                    : startLoc
                    ? `Trip from ${startLoc.split(',')[0]}`
                    : 'Fleet Journey');
            enriched.push({
                ...trip,
                stops,
                tripName: derivedName,
                plateNumber: trip.vehicle?.plateNumber || 'Unknown Plate',
                driverName: trip.driverName || trip.vehicle?.assignedDriver || 'Unassigned',
            });
        }
        return enriched;
    }

    async scheduleTrip(userId: string, createDto: any, companyId?: string): Promise<Trip> {
        const vehicle = await this.fleetService.findOne(userId, createDto.vehicleId, companyId);
        const resolvedDriver = await this.resolveOrCreateDriver(
            vehicle.companyId || companyId,
            createDto.driverName,
            createDto.driverId,
        );
        const driverFullName = resolvedDriver
            ? `${resolvedDriver.firstName} ${resolvedDriver.lastName === '-' ? '' : resolvedDriver.lastName}`.trim()
            : (createDto.driverName || undefined);

        if (resolvedDriver && !vehicle.driverId) {
            await this.vehicleRepository.update(vehicle.id, {
                driverId: resolvedDriver.id,
                assignedDriver: driverFullName,
            });
        }

        const { driverId: _ignoredDriverId, stops: rawStops, ...tripPayload } = createDto;
        const plannedStart = tripPayload.scheduledStartTime
            ? new Date(tripPayload.scheduledStartTime)
            : (tripPayload.startTime ? new Date(tripPayload.startTime) : new Date());

        // Normalize & geocode intermediate stops (if any)
        const normalizedStops: TripStop[] = Array.isArray(rawStops)
            ? rawStops
                .filter((s: any) => s && String(s.location || '').trim().length > 0)
                .map((s: any, idx: number) => ({
                    id: s.id || `stop-${idx + 1}-${Date.now().toString(36)}`,
                    order: idx + 1,
                    location: String(s.location).trim(),
                    type: (['dropoff', 'pickup', 'fuel', 'checkpoint'].includes(s.type) ? s.type : 'dropoff') as TripStop['type'],
                    notes: s.notes ? String(s.notes).trim() : null,
                    plannedDwellMins: Math.max(0, Math.min(240, Number(s.plannedDwellMins ?? 15))),
                    lat: null,
                    lng: null,
                    legDistanceKm: null,
                    eta: null,
                    status: 'pending' as const,
                    arrivedAt: null,
                    completedAt: null,
                    autoDetected: false,
                }))
            : [];

        // Geocode each stop for GPS auto-arrival
        for (const stop of normalizedStops) {
            const coords = await this.geocodingService.getCoordinates(stop.location).catch(() => null);
            if (coords) {
                stop.lat = coords.lat;
                stop.lng = coords.lng;
            }
        }

        // Compute multi-leg planned distance & cumulative ETAs (Origin -> Stop 1 -> ... -> Destination)
        let plannedDistance = Number(tripPayload.plannedDistance || 0);
        let cursorTimeMs = plannedStart.getTime();
        if (!plannedDistance && tripPayload.startLocation && tripPayload.endLocation) {
            const waypoints = [
                tripPayload.startLocation,
                ...normalizedStops.map((s) => s.location),
                tripPayload.endLocation,
            ];
            let totalKm = 0;
            for (let i = 0; i < waypoints.length - 1; i++) {
                const legKm =
                    (await this.geocodingService
                        .estimateRoadDistanceKm(waypoints[i], waypoints[i + 1])
                        .catch(() => null)) || 12.0;
                totalKm += legKm;
                const legDriveMins = Math.max(8, Math.round((legKm / 40) * 60));
                cursorTimeMs += legDriveMins * 60000;
                if (i < normalizedStops.length) {
                    normalizedStops[i].legDistanceKm = Number(legKm.toFixed(1));
                    normalizedStops[i].eta = new Date(cursorTimeMs).toISOString();
                    cursorTimeMs += (normalizedStops[i].plannedDwellMins || 15) * 60000;
                }
            }
            plannedDistance = Number(totalKm.toFixed(1));
        }

        const effL100km = Number(vehicle.fuelBaseline) > 0 ? Number(vehicle.fuelBaseline) : 12;
        const estimatedFuel = plannedDistance > 0 ? Number(((plannedDistance * effL100km) / 100).toFixed(2)) : undefined;
        const estimatedCost = estimatedFuel != null ? Math.round(estimatedFuel * 1350) : undefined;
        const eta =
            plannedDistance > 0
                ? new Date(
                    normalizedStops.length > 0 && cursorTimeMs > plannedStart.getTime()
                        ? cursorTimeMs
                        : plannedStart.getTime() + Math.max(15, Math.round((plannedDistance / 40) * 60)) * 60000,
                )
                : undefined;

        const trip = this.tripRepository.create({
            ...tripPayload,
            stops: normalizedStops,
            startTime: plannedStart,
            scheduledStartTime: plannedStart,
            ...(plannedDistance > 0 ? { plannedDistance } : {}),
            ...(estimatedFuel != null ? { estimatedFuel } : {}),
            ...(estimatedCost != null ? { estimatedCost } : {}),
            ...(eta ? { eta } : {}),
            driverName: driverFullName,
            vehicleId: vehicle.id,
            status: 'scheduled',
        });
        return this.tripRepository.save(trip) as unknown as Promise<Trip>;
    }

    async updateTripStopStatus(
        userId: string,
        tripId: string,
        stopId: string,
        status: 'pending' | 'arrived' | 'completed' | 'skipped',
        companyId?: string,
    ): Promise<Trip> {
        const allowed = ['pending', 'arrived', 'completed', 'skipped'];
        if (!allowed.includes(status)) {
            throw new BadRequestException(`Invalid stop status: ${status}`);
        }
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        const trip = await this.tripRepository.findOne({
            where: { id: tripId, vehicle: vehicleWhere },
            relations: ['vehicle'],
        });
        if (!trip) throw new NotFoundException('Trip not found');

        const stops: TripStop[] = Array.isArray(trip.stops) ? [...trip.stops] : [];
        const target = stops.find((s) => s.id === stopId);
        if (!target) throw new NotFoundException('Stop not found on this trip');

        const nowIso = new Date().toISOString();
        target.status = status;
        if (status === 'arrived' && !target.arrivedAt) {
            target.arrivedAt = nowIso;
            target.autoDetected = false;
        } else if (status === 'completed') {
            if (!target.arrivedAt) target.arrivedAt = nowIso;
            target.completedAt = nowIso;
        } else if (status === 'pending') {
            target.arrivedAt = null;
            target.completedAt = null;
            target.autoDetected = false;
        }

        trip.stops = stops;
        return this.tripRepository.save(trip);
    }

    async updateTrip(userId: string, id: string, updateDto: any, companyId?: string): Promise<Trip> {
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        const trip = await this.tripRepository.findOne({
            where: { id, vehicle: vehicleWhere },
            relations: ['vehicle'],
        });
        if (!trip) throw new NotFoundException('Trip not found');
        Object.assign(trip, updateDto);
        return this.tripRepository.save(trip) as unknown as Promise<Trip>;
    }

    async completeTrip(userId: string, id: string, completionDto: any, companyId?: string): Promise<Trip> {
        const trip = await this.updateTrip(userId, id, {
            ...completionDto,
            status: 'completed',
            endTime: new Date(),
        }, companyId);

        // Record final odometer reading if provided
        if (completionDto.endOdometer) {
            await this.recordOdometer(userId, {
                vehicleId: trip.vehicleId,
                reading: completionDto.endOdometer,
            }, companyId);
        }

        return trip;
    }

    async findAllOdometerReadings(userId: string, companyId?: string): Promise<OdometerReading[]> {
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        return this.odometerRepository.find({
            relations: ['vehicle'],
            where: { vehicle: vehicleWhere },
            order: { createdAt: 'DESC' },
        });
    }

    async recordOdometer(userId: string, createDto: any, companyId?: string): Promise<OdometerReading> {
        const vehicle = await this.fleetService.findOne(userId, createDto.vehicleId, companyId);
        const reading = this.odometerRepository.create({
            vehicleId: vehicle.id,
            reading: createDto.reading,
        });
        return this.odometerRepository.save(reading) as unknown as Promise<OdometerReading>;
    }

    async getVehicleEfficiencies(userId: string, companyId?: string): Promise<VehicleEfficiencyResponseDto[]> {
        const vehicles = await this.fleetService.findAll(userId, companyId);
        const report: VehicleEfficiencyResponseDto[] = [];

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        for (const vehicle of vehicles) {
            const hasIot = Boolean(vehicle.imei && vehicle.imei.trim() !== '');

            // Use the best available odometer: currentMileage (properly calculated by jimi-sync)
            // falls back to baseOdometer + deviceAccumulatedMileage if currentMileage is not set yet
            const currentOdometer = vehicle.currentMileage > 0
                ? vehicle.currentMileage
                : (vehicle.baseOdometer || 0) + (vehicle.deviceAccumulatedMileage || 0);

            // If vehicle does NOT have Jimi IoT / IMEI, no consumption rate or efficiency can be gotten or applied
            if (!hasIot) {
                report.push({
                    vehicleId: vehicle.id,
                    plateNumber: vehicle.plateNumber,
                    efficiencyScore: 0,
                    fuelEconomy: 'No IoT',
                    avgFuelEfficiency: 0,
                    totalDistance30Days: 0,
                    currentOdometer: Number(currentOdometer.toFixed(1)),
                });
                continue;
            }

            // Get last 10 completed trips with fuel data for efficiency calculation
            const lastTrips = await this.tripRepository.find({
                where: { vehicleId: vehicle.id, status: 'completed' },
                order: { startTime: 'DESC' },
                take: 10,
            });

            // Calculate total distance in last 30 days
            const trips30Days = await this.tripRepository.find({
                where: {
                    vehicleId: vehicle.id,
                    status: 'completed',
                    startTime: MoreThanOrEqual(thirtyDaysAgo),
                },
            });
            const totalDistance30Days = trips30Days.reduce((acc, t) => acc + Number(t.distance || 0), 0);

            // --- Efficiency calculation ---
            // Strategy 1: trips with explicit fuelEfficiency (L/100km) field populated
            let validTrips = lastTrips.filter(t => Number(t.fuelEfficiency) > 0);

            // Strategy 2: derive efficiency from fuelConsumption and distance
            const derivedTrips = lastTrips
                .filter(t => Number(t.fuelConsumption) > 0 && Number(t.distance) > 0)
                .map(t => ({
                    ...t,
                    // L/100km = (fuelConsumption / distance) * 100
                    fuelEfficiency: (Number(t.fuelConsumption) / Number(t.distance)) * 100,
                }));

            if (validTrips.length === 0 && derivedTrips.length > 0) {
                validTrips = derivedTrips as any;
            }

            let avgEfficiency = validTrips.length > 0
                ? validTrips.reduce((acc, t) => acc + Number(t.fuelEfficiency), 0) / validTrips.length
                : 0;

            // Strategy 3: Use currentFuelConsumption or fuelBaseline (L/100km)
            if (avgEfficiency === 0 && vehicle.currentFuelConsumption && Number(vehicle.currentFuelConsumption) > 0) {
                avgEfficiency = Number(vehicle.currentFuelConsumption);
            } else if (avgEfficiency === 0 && vehicle.fuelBaseline > 0) {
                avgEfficiency = Number(vehicle.fuelBaseline);
            }

            // Strategy 4: Derive from trackerOil (total fuel used by device, in Liters)
            //   and deviceAccumulatedMileage (total km driven by device). This works even when trips have no fuel data.
            const deviceMileageKm = vehicle.deviceAccumulatedMileage > 0 ? vehicle.deviceAccumulatedMileage : currentOdometer;
            if (avgEfficiency === 0 && vehicle.trackerOil > 0 && deviceMileageKm > 10) {
                // L/100km = (totalFuelUsed / totalDeviceKm) * 100
                const derivedFromDevice = (vehicle.trackerOil / deviceMileageKm) * 100;
                // Sanity check: reject unrealistic values
                if (derivedFromDevice >= 4 && derivedFromDevice <= 50) {
                    avgEfficiency = derivedFromDevice;
                }
            }

            if (lastTrips.length === 0 && avgEfficiency === 0) {
                report.push({
                    vehicleId: vehicle.id,
                    plateNumber: vehicle.plateNumber,
                    efficiencyScore: 0,
                    fuelEconomy: 'No data',
                    avgFuelEfficiency: 0,
                    totalDistance30Days: Number(totalDistance30Days.toFixed(2)),
                    currentOdometer: Number(currentOdometer.toFixed(1)),
                });
                continue;
            }

            // Score: 100% = perfect (low consumption).
            // Reference: 8 L/100km = 100%, 25 L/100km = 0%
            const BEST_L100KM = 8;
            const WORST_L100KM = 25;
            const score = avgEfficiency > 0
                ? Math.max(0, Math.min(100, Math.round(((WORST_L100KM - avgEfficiency) / (WORST_L100KM - BEST_L100KM)) * 100)))
                : 0;

            // Present as km/L for the card display (more intuitive for drivers)
            const kmPerLitre = avgEfficiency > 0 ? (100 / avgEfficiency) : 0;

            let fuelEconomyStr: string;
            if (avgEfficiency > 0) {
                const suffix = validTrips.length > 0 ? '' : (vehicle.currentFuelConsumption || vehicle.fuelBaseline > 0) ? ' (baseline)' : ' (estimated)';
                fuelEconomyStr = `${kmPerLitre.toFixed(1)} km/L${suffix}`;
            } else {
                fuelEconomyStr = 'No data';
            }

            report.push({
                vehicleId: vehicle.id,
                plateNumber: vehicle.plateNumber,
                efficiencyScore: score,
                fuelEconomy: fuelEconomyStr,
                avgFuelEfficiency: Number(avgEfficiency.toFixed(2)),
                totalDistance30Days: Number(totalDistance30Days.toFixed(2)),
                currentOdometer: Number(currentOdometer.toFixed(1)),
            });
        }

        return report;
    }

    /**
     * Returns KPI summary for the Trip Management dashboard.
     */
    async getTripSummary(userId: string, companyId?: string): Promise<{
        activeTrips: number;
        completedToday: number;
        scheduledUpcoming: number;
        scheduledToday: number;
        averageFuelEfficiency: number;
        routeOptimizationScore: number;
    }> {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date(todayStart);
        todayEnd.setDate(todayEnd.getDate() + 1);

        const vehicleWhere: any = companyId ? { companyId } : { userId };

        const [active, completedToday, scheduledTrips, recentCompleted] = await Promise.all([
            this.tripRepository.count({
                where: { vehicle: vehicleWhere, status: 'in-progress' },
                relations: ['vehicle'],
            }),
            this.tripRepository.count({
                where: [
                    { vehicle: vehicleWhere, status: 'completed', endTime: MoreThanOrEqual(todayStart) },
                    { vehicle: vehicleWhere, status: 'completed', startTime: MoreThanOrEqual(todayStart) },
                ],
                relations: ['vehicle'],
            }),
            this.tripRepository.find({
                where: { vehicle: vehicleWhere, status: 'scheduled' },
                relations: ['vehicle'],
            }),
            this.tripRepository.find({
                where: { vehicle: vehicleWhere, status: 'completed' },
                relations: ['vehicle'],
                order: { startTime: 'DESC' },
                take: 30,
            }),
        ]);

        const scheduled = scheduledTrips.length;
        const scheduledToday = scheduledTrips.filter(t => {
            const st = t.scheduledStartTime || t.startTime;
            if (!st) return false;
            const d = new Date(st);
            return d >= todayStart && d < todayEnd;
        }).length;

        const validTrips = recentCompleted.filter(t => Number(t.fuelEfficiency) > 0);
        const avgEff = validTrips.length > 0
            ? validTrips.reduce((s, t) => s + Number(t.fuelEfficiency), 0) / validTrips.length
            : 0;

        // Convert L/100km to calibrated percent efficiency score (0–100) matching getVehicleEfficiencies (8 L/100km = 100%, 25 L/100km = 0%)
        const BEST_L100KM = 8;
        const WORST_L100KM = 25;
        const efficiencyPercent = avgEff > 0
            ? Math.max(0, Math.min(100, Math.round(((WORST_L100KM - avgEff) / (WORST_L100KM - BEST_L100KM)) * 100)))
            : 0;

        // Calculate real Route Optimization score across recent completed trips:
        // Evaluates each trip against its vehicle's baseline fuel rate, idling duration, and scheduled departure/ETA adherence
        let optScoreSum = 0;
        for (const t of recentCompleted) {
            let tripScore = 100;
            // 1. Idling penalty (-2% per 5 minutes of idling, max -25%)
            const idleMins = Number(t.idlingDuration || 0);
            if (idleMins > 0) {
                tripScore -= Math.min(25, Math.round((idleMins / 5) * 2));
            }
            // 2. Fuel consumption vs vehicle baseline penalty
            const baselineRate = Number(t.vehicle?.fuelBaseline) > 0 ? Number(t.vehicle.fuelBaseline) : 12;
            const actualRate = Number(t.fuelEfficiency) > 0 ? Number(t.fuelEfficiency) : baselineRate;
            if (actualRate > baselineRate) {
                const overRatio = (actualRate - baselineRate) / baselineRate;
                tripScore -= Math.min(35, Math.round(overRatio * 60));
            }
            // 3. Late departure / arrival penalty if scheduled
            if (t.scheduledStartTime && t.startTime) {
                const delayMins = (new Date(t.startTime).getTime() - new Date(t.scheduledStartTime).getTime()) / 60000;
                if (delayMins > 15) {
                    tripScore -= Math.min(25, Math.round((delayMins - 15) / 3));
                }
            }
            if (t.eta && t.endTime && new Date(t.endTime) > new Date(t.eta)) {
                const lateMins = (new Date(t.endTime).getTime() - new Date(t.eta).getTime()) / 60000;
                if (lateMins > 10) {
                    tripScore -= Math.min(20, Math.round(lateMins / 3));
                }
            }
            optScoreSum += Math.max(40, Math.min(100, tripScore));
        }
        const routeOptimizationScore = recentCompleted.length > 0
            ? Math.round(optScoreSum / recentCompleted.length)
            : 0;

        return {
            activeTrips: active,
            completedToday,
            scheduledUpcoming: scheduled,
            scheduledToday,
            averageFuelEfficiency: efficiencyPercent,
            routeOptimizationScore,
        };
    }

    /**
     * Returns full Trip Analytics data including statistics, costs and trends
     */
    async getTripAnalytics(userId: string, companyId?: string): Promise<TripAnalyticsResponseDto> {
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        // Fetch all completed trips for this fleet to aggregate data
        const allCompletedTrips = await this.tripRepository.find({
            where: { vehicle: vehicleWhere, status: 'completed' },
            relations: ['vehicle'],
        });

        const totalTrips = allCompletedTrips.length;
        let totalDistance = 0;
        let validEfficiencySum = 0;
        let validEfficiencyCount = 0;
        let onTimeCount = 0;

        const now = new Date();
        const startOfThisWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        let thisWeekCount = 0;
        let thisMonthCount = 0;

        for (const trip of allCompletedTrips) {
            totalDistance += Number(trip.distance) || 0;
            if (trip.fuelEfficiency > 0) {
                validEfficiencySum += Number(trip.fuelEfficiency);
                validEfficiencyCount++;
            }
            
            // Real heuristic: arrived before ETA or if no ETA is set, assume on time
            if (trip.eta && trip.endTime) {
                if (new Date(trip.endTime) <= new Date(trip.eta)) {
                    onTimeCount++;
                }
            } else {
                // If no ETA tracked, it's considered on-time for the sake of metric
                onTimeCount++;
            }

            if (trip.endTime && new Date(trip.endTime) >= startOfThisWeek) {
                thisWeekCount++;
            }
            if (trip.endTime && new Date(trip.endTime) >= startOfThisMonth) {
                thisMonthCount++;
            }
        }

        const rawAvgEff = validEfficiencyCount > 0 ? (validEfficiencySum / validEfficiencyCount) : 0;
        const efficiencyPercent = rawAvgEff > 0 ? Math.max(0, Math.min(100, Math.round(100 - rawAvgEff * 4))) : 0;
        const onTimeRate = totalTrips > 0 ? Math.round((onTimeCount / totalTrips) * 100) : 0; 

        // Estimated fuel saved heuristics based on optimized routes
        const estimatedFuelSaved = Math.round((totalDistance / 100) * 1.5) || 0; 
        const estimatedCostSavings = estimatedFuelSaved * 800 || 0;

        // Calculate route optimization based on planned vs actual distance
        let totalPlanned = 0;
        let totalActual = 0;
        for (const t of allCompletedTrips) {
            if (t.plannedDistance && t.distance) {
                totalPlanned += Number(t.plannedDistance);
                totalActual += Number(t.distance);
            }
        }
        let routeOptimizationPercent = 0;
        if (totalActual > 0 && totalPlanned >= totalActual) {
            routeOptimizationPercent = Math.round((totalActual / totalPlanned) * 100);
        } else if (totalPlanned > 0 && totalActual > totalPlanned) {
            // Negative optimization, we'll cap it
            routeOptimizationPercent = Math.max(0, Math.round((totalPlanned / totalActual) * 100));
        }

        return {
            statistics: {
                totalTrips: totalTrips,
                totalDistance: totalDistance,
                avgFuelEfficiency: efficiencyPercent,
                onTimeRate: onTimeRate,
            },
            costAnalysis: {
                fuelSavedLiters: estimatedFuelSaved,
                costSavingsNgn: estimatedCostSavings,
                routeOptimizationPercent: routeOptimizationPercent,
            },
            performanceTrends: {
                thisWeek: thisWeekCount,
                thisMonth: thisMonthCount,
                efficiency: efficiencyPercent > 0 ? Math.round(efficiencyPercent / 10) : 0, // Mock trend change based on current score
            }
        };
    }

    /**
     * Returns all currently in-progress trips with enriched progress data.
     */
    async getActiveTrips(userId: string, companyId?: string): Promise<any[]> {
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        const trips = await this.tripRepository.find({
            where: { vehicle: vehicleWhere, status: 'in-progress' },
            relations: ['vehicle'],
            order: { startTime: 'DESC' },
        });

        const results = [];
        for (const trip of trips) {
            let dirty = false;
            const vehicle = trip.vehicle;

            // 1. Ensure plannedDistance is populated so progress % can be calculated
            let plannedKm = Number(trip.plannedDistance) || 0;
            if ((plannedKm <= 0 || plannedKm === 25) && trip.startLocation && trip.endLocation) {
                const routedKm = await this.geocodingService
                    .estimateRoadDistanceKm(trip.startLocation, trip.endLocation)
                    .catch(() => null);
                if (routedKm && routedKm > 0) {
                    plannedKm = routedKm;
                    trip.plannedDistance = plannedKm;
                    dirty = true;
                } else if (plannedKm <= 0) {
                    plannedKm = 25.0;
                    trip.plannedDistance = plannedKm;
                    dirty = true;
                }
            } else if (plannedKm <= 0) {
                plannedKm = 25.0;
            }

            // 2. Fetch live GPS location/mileage from Jimi for this active vehicle
            let liveOdo = Number(vehicle?.currentMileage || 0);
            let liveSpeed = Number(vehicle?.currentSpeed || 0);
            let liveLat = Number(vehicle?.lastLatitude || 0);
            let liveLng = Number(vehicle?.lastLongitude || 0);
            let liveTime = new Date().toISOString();
            if (vehicle?.imei) {
                const liveLoc = await this.fleetService.getRealTimeLocation(userId, vehicle.id, companyId).catch(() => null);
                if (liveLoc) {
                    liveSpeed = Number(liveLoc.speed || 0);
                    liveLat = Number(liveLoc.lat || liveLat);
                    liveLng = Number(liveLoc.lng || liveLng);
                    liveTime = liveLoc.lastUpdate || liveTime;
                    if (liveLoc.currentMileage != null && Number(liveLoc.currentMileage) > 0) {
                        const deviceKm = Number(liveLoc.currentMileage);
                        const initKm = vehicle.initialDeviceMileage != null ? Number(vehicle.initialDeviceMileage) : deviceKm;
                        const formulaOdo = Number(vehicle.baseOdometer || 0) + Math.max(0, deviceKm - initKm);
                        liveOdo = Math.max(liveOdo, formulaOdo);
                        if (liveOdo > Number(vehicle.currentMileage || 0) || liveSpeed !== Number(vehicle.currentSpeed || 0)) {
                            await this.vehicleRepository.update(vehicle.id, {
                                currentMileage: liveOdo,
                                deviceAccumulatedMileage: Math.max(Number(vehicle.deviceAccumulatedMileage || 0), deviceKm),
                                currentSpeed: liveSpeed,
                            }).catch(() => {});
                        }
                    }
                }
            }

            // 2b. Fetch GPS breadcrumb trail since trip start for BOTH live distance & overspeeding checks
            const speedLimit = Number(trip.maxSpeed || 0);
            let isOverspeeding = false;
            let peakRecordedSpeed = liveSpeed;
            let gpsTrackDistanceKm = 0;

            const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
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
            };

            if (vehicle?.imei) {
                const tripAnchorDate = trip.startTime || trip.scheduledStartTime || new Date(Date.now() - 3600000);
                const tripStartStr = new Date(tripAnchorDate).toISOString();
                const playback = await this.fleetService
                    .getPlaybackData(userId, vehicle.id, tripStartStr, new Date().toISOString(), companyId)
                    .catch(() => null);

                const pts = (playback?.points || []).filter(
                    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0),
                );

                // Compute cumulative GPS track distance across breadcrumbs + current live position
                if (pts.length >= 2) {
                    let sumKm = 0;
                    for (let i = 1; i < pts.length; i++) {
                        const seg = haversineKm(pts[i - 1].lat, pts[i - 1].lng, pts[i].lat, pts[i].lng);
                        if (seg >= 0.015 && seg <= 5.0) {
                            sumKm += seg;
                        }
                    }
                    if (liveLat !== 0 || liveLng !== 0) {
                        const tail = haversineKm(pts[pts.length - 1].lat, pts[pts.length - 1].lng, liveLat, liveLng);
                        if (tail >= 0.015 && tail <= 5.0) {
                            sumKm += tail;
                        }
                    }
                    gpsTrackDistanceKm = Number(sumKm.toFixed(2));
                }

                // Speed limit enforcement (live speed + breadcrumb peaks)
                if (speedLimit > 0) {
                    if (liveSpeed > speedLimit) {
                        isOverspeeding = true;
                        await this.jimiSyncService.handlePushAlarm({
                            imei: vehicle.imei,
                            alertTypeId: '1',
                            alarmName: `Speeding violation (${Math.round(liveSpeed)} km/h > ${speedLimit} km/h limit)`,
                            alarmTime: liveTime,
                            lat: liveLat,
                            lng: liveLng,
                            speed: liveSpeed,
                        }).catch(() => {});
                    }
                    const overspeedPts = pts.filter(p => Number(p.gpsSpeed || 0) > speedLimit);
                    if (overspeedPts.length > 0) {
                        const peakPt = overspeedPts.reduce(
                            (maxP, p) => (Number(p.gpsSpeed || 0) > Number(maxP.gpsSpeed || 0) ? p : maxP),
                            overspeedPts[0],
                        );
                        peakRecordedSpeed = Math.max(peakRecordedSpeed, Number(peakPt.gpsSpeed || 0));
                        isOverspeeding = true;
                        await this.jimiSyncService.handlePushAlarm({
                            imei: vehicle.imei,
                            alertTypeId: '1',
                            alarmName: `Speeding violation (${Math.round(peakRecordedSpeed)} km/h > ${speedLimit} km/h limit)`,
                            alarmTime: peakPt.gpsTime ? new Date(peakPt.gpsTime).toISOString() : liveTime,
                            lat: peakPt.lat || liveLat,
                            lng: peakPt.lng || liveLng,
                            speed: peakRecordedSpeed,
                        }).catch(() => {});
                    }
                }
            }

            // 3. Check if vehicle has started moving or already accumulated odometer/GPS distance
            if (trip.startMileage == null && liveOdo > 0) {
                const anchorTime = trip.startTime || trip.scheduledStartTime || trip.createdAt;
                const earliestOdoRow = anchorTime
                    ? await this.odometerRepository.findOne({
                          where: { vehicleId: trip.vehicleId, createdAt: MoreThanOrEqual(anchorTime) },
                          order: { createdAt: 'ASC' },
                      })
                    : null;

                if (earliestOdoRow && Number(earliestOdoRow.reading) > 0 && liveOdo > Number(earliestOdoRow.reading)) {
                    trip.startMileage = Number(earliestOdoRow.reading);
                    dirty = true;
                } else if (liveSpeed >= 5 || gpsTrackDistanceKm >= 0.1) {
                    if (!trip.scheduledStartTime && trip.startTime) {
                        trip.scheduledStartTime = trip.startTime;
                    }
                    trip.startTime = new Date();
                    trip.startMileage = liveOdo;
                    dirty = true;
                }
            }

            // 4. Calculate live covered distance from max(odometer delta, GPS track Haversine distance, saved distance)
            let coveredKm = Number(trip.distance) || 0;
            const odoDeltaKm =
                trip.startMileage != null && liveOdo > Number(trip.startMileage)
                    ? Number((liveOdo - Number(trip.startMileage)).toFixed(2))
                    : 0;
            const bestLiveDistance = Math.max(coveredKm, odoDeltaKm, gpsTrackDistanceKm);
            if (bestLiveDistance > coveredKm) {
                coveredKm = bestLiveDistance;
                trip.distance = coveredKm;
                dirty = true;
            }

            // 5. Compute live fuel used and estimated cost
            const effL100km = Number(trip.fuelEfficiency || vehicle?.fuelBaseline || 12);
            let fuelUsed = Number(trip.fuelConsumption || 0);
            if (coveredKm > 0) {
                const calcFuel = Number(((coveredKm * effL100km) / 100).toFixed(2));
                if (calcFuel > fuelUsed) {
                    fuelUsed = calcFuel;
                    trip.fuelConsumption = fuelUsed;
                    dirty = true;
                }
            }
            const estFuel = Number(trip.estimatedFuel) || Number(((plannedKm * effL100km) / 100).toFixed(2));
            const estCost = Number(trip.estimatedCost) || Math.round(estFuel * 1350);
            const eta =
                trip.eta ||
                new Date((trip.startTime ? new Date(trip.startTime).getTime() : Date.now()) + Math.max(15, Math.round((plannedKm / 40) * 60)) * 60000);

            if (dirty) {
                await this.tripRepository.save(trip).catch(() => {});
            }

            const awaitingMovement = trip.startMileage == null && coveredKm === 0 && liveSpeed < 5;
            const rawPct = plannedKm > 0 ? Math.round((coveredKm / plannedKm) * 100) : 0;
            const progressPct = coveredKm > 0 ? Math.max(2, Math.min(100, rawPct)) : (!awaitingMovement && liveSpeed > 0 ? 2 : 0);

            const evaluatedStops = await this.evaluateStopAutoArrival(trip);

            results.push({
                id: trip.id,
                stops: evaluatedStops,
                tripName: trip.tripName || `${trip.startLocation} to ${trip.endLocation}`,
                vehicleId: trip.vehicleId,
                plateNumber: vehicle?.plateNumber,
                driverName: trip.driverName || vehicle?.assignedDriver || 'Unassigned',
                status: trip.status,
                startLocation: trip.startLocation,
                endLocation: trip.endLocation,
                currentLocation: trip.currentLocation,
                startTime: trip.startTime,
                scheduledStartTime: trip.scheduledStartTime,
                awaitingMovement,
                eta,
                distance: coveredKm,
                plannedDistance: Number(plannedKm.toFixed(1)),
                progressPercent: progressPct,
                estimatedFuel: estFuel,
                estimatedCost: estCost,
                fuelConsumption: fuelUsed,
                maxSpeed: speedLimit > 0 ? speedLimit : undefined,
                currentSpeed: Math.round(liveSpeed),
                peakSpeed: Math.round(peakRecordedSpeed),
                isOverspeeding: isOverspeeding || peakRecordedSpeed > (speedLimit || Infinity),
            });
        }

        return results;
    }

    /**
     * Transitions a trip between statuses: start, pause, cancel.
     */
    async updateTripStatus(userId: string, id: string, action: 'start' | 'pause' | 'cancel', companyId?: string): Promise<Trip> {
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        const trip = await this.tripRepository.findOne({
            where: { id, vehicle: vehicleWhere },
            relations: ['vehicle'],
        });
        if (!trip) throw new NotFoundException('Trip not found');

        if (action === 'start') {
            if (!trip.scheduledStartTime && trip.startTime) {
                trip.scheduledStartTime = trip.startTime;
            }
            trip.status = 'in-progress';
            const isMovingNow = Number(trip.vehicle?.currentSpeed || 0) >= 5;
            if (isMovingNow) {
                trip.startTime = new Date();
                if (trip.vehicle?.currentMileage) {
                    trip.startMileage = trip.vehicle.currentMileage;
                }
            } else {
                // Vehicle hasn't moved yet: mark as dispatched but keep startMileage null until GPS detects movement
                trip.startMileage = null as any;
            }
            if (trip.driverName && trip.vehicle) {
                const resolvedDriver = await this.resolveOrCreateDriver(trip.vehicle.companyId || companyId, trip.driverName);
                if (resolvedDriver) {
                    await this.vehicleRepository.update(trip.vehicleId, {
                        driverId: resolvedDriver.id,
                        assignedDriver: trip.driverName,
                    });
                }
            }
        } else if (action === 'pause') {
            trip.status = 'paused';
        } else if (action === 'cancel') {
            trip.status = 'cancelled';
            trip.endTime = new Date();
        }

        return this.tripRepository.save(trip) as unknown as Promise<Trip>;
    }

    async deleteTrip(userId: string, id: string, companyId?: string): Promise<void> {
        const vehicleWhere: any = companyId ? { companyId } : { userId };
        const trip = await this.tripRepository.findOne({
            where: { id, vehicle: vehicleWhere },
            relations: ['vehicle'],
        });
        if (!trip) throw new NotFoundException('Trip not found');
        await this.tripRepository.remove(trip);
    }

    async planTripFuel(userId: string, planDto: PlanTripFuelDto, companyId?: string): Promise<TripFuelPlanResponseDto> {
        // Fetch vehicle for historical efficiency
        const vehicle = await this.fleetService.findOne(userId, planDto.vehicle, companyId);
        if (!vehicle) {
            throw new NotFoundException('Vehicle not found for fuel planning');
        }

        // 1. Estimate driving distance via geocoding/OSRM, falling back to known Nigerian corridors
        const routeKey = `${planDto.fromLocation.trim().toLowerCase()}-${planDto.toLocation.trim().toLowerCase()}`;
        const routeDistances: Record<string, number> = {
            'ikoyi-ikeja': 32.5,
            'victoria island-airport': 28.0,
            'lagos-ibadan': 135.0,
            'abuja-airport': 42.0,
            'port harcourt-aba': 65.0,
            'kano-kaduna': 230.0,
        };

        const routedKm = await this.geocodingService
            .estimateRoadDistanceKm(planDto.fromLocation, planDto.toLocation)
            .catch(() => null);
        let estimatedDistance = routedKm ?? routeDistances[routeKey] ?? 40.0;

        if (planDto.includeReturn) {
            estimatedDistance *= 2;
        }

        // 2. Base Fuel Consumption (L/100km, default 12 L/100km if baseline not set)
        const baseEfficiencyL100km = vehicle.fuelBaseline > 0 ? Number(vehicle.fuelBaseline) : 12;
        const baseFuel = (estimatedDistance / 100) * baseEfficiencyL100km;
        let runningFuel = baseFuel;

        // 3. Peak-hour traffic adjustment from departureTime (+15% during weekday rush hours)
        let trafficAdjustmentPercent = 0;
        let trafficCondition = 'moderate traffic';
        if (planDto.departureTime) {
            const dep = new Date(planDto.departureTime);
            if (!isNaN(dep.getTime())) {
                const hour = dep.getHours();
                const day = dep.getDay();
                const isWeekday = day >= 1 && day <= 5;
                const isRushHour = (hour >= 7 && hour <= 10) || (hour >= 16 && hour <= 20);
                if (isWeekday && isRushHour) {
                    trafficAdjustmentPercent = 15;
                    trafficCondition = 'peak traffic';
                }
            }
        }
        const trafficAdjustmentFuel = runningFuel * (trafficAdjustmentPercent / 100);
        runningFuel += trafficAdjustmentFuel;

        // 4. Cargo Weight Penalty (+8% per 100kg)
        const cargoWeight = planDto.cargoWeight || 0;
        const cargoPenaltyRatio = cargoWeight > 0 ? (cargoWeight / 100) * 0.08 : 0;
        const cargoImpactFuel = runningFuel * cargoPenaltyRatio;
        runningFuel += cargoImpactFuel;

        // 5. Safety Buffer
        const safetyBufferPercent = planDto.safetyBuffer != null ? Number(planDto.safetyBuffer) : 15;
        const safetyBufferFuel = runningFuel * (safetyBufferPercent / 100);
        const estimatedFuel = runningFuel + safetyBufferFuel;

        // 6. Cost Estimation (Assuming 1250 NGN per liter)
        const FUEL_PRICE_PER_LITER = 1250;
        const estimatedCost = estimatedFuel * FUEL_PRICE_PER_LITER;

        // 7. Optimal speed & duration based on vehicle type and traffic
        const isTruck = vehicle.make?.toLowerCase().includes('truck');
        const optimalSpeed = isTruck ? '65 km/h' : '80 km/h';
        const avgEffectiveSpeedKmh = trafficAdjustmentPercent > 0 ? 32 : 48;
        const estimatedDurationMins = Math.max(10, Math.round((estimatedDistance / avgEffectiveSpeedKmh) * 60));

        // 8. Suggested Stops (preserve explicit 0 tank level)
        const suggestedStops = [];
        const currentTankLevel =
            planDto.currentTankLevel != null
                ? Number(planDto.currentTankLevel)
                : (vehicle.remainingFuel ?? 50);
        const sufficientFuel = currentTankLevel >= estimatedFuel;

        if (!sufficientFuel) {
            suggestedStops.push({
                location: 'Midway Fuel Station',
                reason: `Current tank (${currentTankLevel}L) is insufficient for required fuel (${estimatedFuel.toFixed(1)}L).`
            });
        }
        if (estimatedDistance > 100) {
            suggestedStops.push({
                location: 'Rest Area 1',
                reason: 'Driver fatigue prevention stop recommended for trips > 100km.'
            });
        }

        const recommendedStations = [
            { name: 'Oando Express', brand: 'Oando', detourKm: 0.8, detourMins: 5, rating: 4.7, hours: '24hrs' },
            { name: 'NNPC Mega Station', brand: 'NNPC', detourKm: 0.5, detourMins: 3, rating: 4.5, hours: '24hrs' },
            { name: 'TotalEnergies Service Station', brand: 'Total', detourKm: 1.2, detourMins: 7, rating: 4.4, hours: '24hrs' },
        ];

        return {
            estimatedDistance: Number(estimatedDistance.toFixed(1)),
            estimatedFuel: Number(estimatedFuel.toFixed(2)),
            estimatedCost: Number(estimatedCost.toFixed(2)),
            optimalSpeed,
            suggestedStops,
            baseFuel: Number(baseFuel.toFixed(2)),
            efficiencyL100km: Number(baseEfficiencyL100km.toFixed(1)),
            trafficAdjustmentFuel: Number(trafficAdjustmentFuel.toFixed(2)),
            trafficAdjustmentPercent,
            trafficCondition,
            trafficFactor: Number((1 + trafficAdjustmentPercent / 100).toFixed(2)),
            cargoImpactFuel: Number(cargoImpactFuel.toFixed(2)),
            safetyBufferFuel: Number(safetyBufferFuel.toFixed(2)),
            safetyBufferPercent,
            currentTankLevel: Number(currentTankLevel.toFixed(1)),
            sufficientFuel,
            estimatedDurationMins,
            includeReturn: Boolean(planDto.includeReturn),
            recommendedStations,
        };
    }
}
