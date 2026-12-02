import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, DataSource } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { FuelStation } from './entities/fuel-station.entity';
import { FuelLog } from './entities/fuel-log.entity';
import { StationPriceObservation, PriceObservationStatus } from './entities/station-price-observation.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';
import { GeocodingService } from '../fleet/geocoding.service';
import { RegionalFuelPriceService } from './regional-fuel-price.service';

interface ActiveStationVisit {
    stationId: string;
    stationName: string;
    stationState: string;
    arrivedAt: number;
    lastSeenAt: number;
    fuelBefore: number | null;
    lat: number;
    lng: number;
}

@Injectable()
export class StationRefuelDetectorService implements OnModuleInit {
    private readonly logger = new Logger(StationRefuelDetectorService.name);
    private readonly activeVisits = new Map<string, ActiveStationVisit>();
    private readonly osmGridCache = new Map<string, { checkedAt: number; stationId: string | null }>();
    private readonly OSM_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
    private readonly STATION_RADIUS_M = 120;
    private readonly MIN_REFUEL_DELTA_L = 5;

    constructor(
        @InjectRepository(FuelStation)
        private readonly stationRepo: Repository<FuelStation>,
        @InjectRepository(FuelLog)
        private readonly fuelLogRepo: Repository<FuelLog>,
        @InjectRepository(StationPriceObservation)
        private readonly observationRepo: Repository<StationPriceObservation>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepo: Repository<Vehicle>,
        @InjectRepository(Transaction)
        private readonly txRepo: Repository<Transaction>,
        @InjectRepository(TelemetryLog)
        private readonly telemetryRepo: Repository<TelemetryLog>,
        private readonly dataSource: DataSource,
        private readonly geocodingService: GeocodingService,
        private readonly regionalFuelPriceService: RegionalFuelPriceService,
    ) {}

    async onModuleInit() {
        await this.dataSource.query(`
            CREATE TABLE IF NOT EXISTS "station_price_observations" (
                "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
                "vehicleId" varchar(64) NOT NULL,
                "vehiclePlate" varchar(40) NOT NULL,
                "stationId" varchar(64),
                "stationName" varchar(160) NOT NULL,
                "stationState" varchar(80) NOT NULL DEFAULT 'Lagos',
                "fuelType" varchar(16) NOT NULL DEFAULT 'PMS',
                "amountPaid" numeric(12,2) NOT NULL,
                "litresAdded" numeric(10,2) NOT NULL,
                "calculatedPricePerLitre" numeric(10,2) NOT NULL,
                "benchmarkPriceAtTime" numeric(10,2),
                "variancePercent" numeric(6,2),
                "transactionId" varchar(64),
                "status" varchar(20) NOT NULL DEFAULT 'PENDING',
                "reviewedBy" varchar(120),
                "reviewedAt" timestamp,
                "notes" text,
                "detectedAt" timestamp NOT NULL DEFAULT NOW(),
                "createdAt" timestamp NOT NULL DEFAULT NOW(),
                "updatedAt" timestamp NOT NULL DEFAULT NOW()
            )
        `).catch((err) => {
            this.logger.warn(`station_price_observations table ensure skipped: ${err.message}`);
        });
    }

    private haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
        const R = 6371000;
        const toRad = (d: number) => (d * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(a));
    }

    private isWithinNigeria(lat: number, lng: number): boolean {
        return lat >= 4.0 && lat <= 14.2 && lng >= 2.5 && lng <= 15.0;
    }

    /**
     * Find an existing station within 120m in fuel_stations, or auto-discover
     * via OpenStreetMap Overpass (amenity=fuel) and save it to fuel_stations.
     */
    async findOrDiscoverStationAt(lat: number, lng: number): Promise<FuelStation | null> {
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !this.isWithinNigeria(lat, lng)) {
            return null;
        }

        // 1. Check known stations in our directory first
        const stations = await this.stationRepo.find();
        let best: FuelStation | null = null;
        let bestDist = Infinity;
        for (const st of stations) {
            if (st.latitude == null || st.longitude == null) continue;
            const d = this.haversineMeters(lat, lng, Number(st.latitude), Number(st.longitude));
            if (d <= this.STATION_RADIUS_M && d < bestDist) {
                bestDist = d;
                best = st;
            }
        }
        if (best) return best;

        // 2. Check cached OSM grid cell (~110m precision) to avoid repeated Overpass calls
        const gridKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
        const cached = this.osmGridCache.get(gridKey);
        if (cached && Date.now() - cached.checkedAt < this.OSM_CACHE_TTL_MS) {
            if (!cached.stationId) return null;
            return this.stationRepo.findOne({ where: { id: cached.stationId } });
        }

        // 3. Query OpenStreetMap Overpass for amenity=fuel within 120m
        try {
            const query = `[out:json][timeout:6];(node["amenity"="fuel"](around:${this.STATION_RADIUS_M},${lat},${lng});way["amenity"="fuel"](around:${this.STATION_RADIUS_M},${lat},${lng}););out center 1;`;
            const resp = await fetch('https://overpass-api.de/api/interpreter', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'FleetOS-ESN/1.18' },
                body: `data=${encodeURIComponent(query)}`,
                signal: AbortSignal.timeout(7000),
            });
            if (!resp.ok) {
                this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: null });
                return null;
            }
            const json: any = await resp.json();
            const el = Array.isArray(json?.elements) ? json.elements[0] : null;
            if (!el) {
                this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: null });
                return null;
            }

            const tags = el.tags || {};
            const stLat = el.lat ?? el.center?.lat ?? lat;
            const stLng = el.lon ?? el.center?.lon ?? lng;
            const name = (tags.name || tags.brand || tags.operator || 'Filling Station').trim();
            const brand = (tags.brand || tags.operator || 'Independent').trim();
            const address = await this.geocodingService.reverseGeocode(stLat, stLng).catch(() => null);
            const resolvedState = await this.regionalFuelPriceService.resolvePriceForLocation(address, 'PMS');

            const created = this.stationRepo.create({
                externalStationId: `osm-${el.type}-${el.id}`,
                name: name.slice(0, 155),
                brand: brand.slice(0, 75),
                state: resolvedState.matched ? resolvedState.state : 'Lagos',
                city: resolvedState.city || null,
                location: (address || `${stLat.toFixed(5)}, ${stLng.toFixed(5)}`).slice(0, 250),
                latitude: stLat,
                longitude: stLng,
                source: 'Auto-Discovered (Jimi GPS)',
                lastUpdated: new Date(),
            });
            const saved = await this.stationRepo.save(created);
            this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: saved.id });
            this.logger.log(`⛽ Auto-discovered filling station via Jimi GPS: ${saved.name} (${saved.state})`);
            return saved;
        } catch {
            this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: null });
            return null;
        }
    }

    /**
     * Evaluate a live Jimi telemetry update for station dwell & physical fuel increase.
     */
    async evaluateTelemetryPoint(params: {
        vehicle: Vehicle;
        prevRemainingFuel: number | null;
        newRemainingFuel: number | null;
        lat: number | null;
        lng: number | null;
        speed: number;
        timestamp: Date;
    }): Promise<void> {
        const { vehicle, prevRemainingFuel, newRemainingFuel, lat, lng, speed, timestamp } = params;
        if (lat == null || lng == null || !this.isWithinNigeria(lat, lng)) return;

        const nowMs = timestamp.getTime();
        const existingVisit = this.activeVisits.get(vehicle.id);

        // 1. If vehicle is stopped / creeping (<= 5 km/h), check if at a filling station
        if (speed <= 5) {
            const station = await this.findOrDiscoverStationAt(lat, lng);
            if (station) {
                if (!existingVisit || existingVisit.stationId !== station.id) {
                    const baseline =
                        prevRemainingFuel != null && prevRemainingFuel > 0
                            ? prevRemainingFuel
                            : (newRemainingFuel != null && newRemainingFuel > 0 ? newRemainingFuel : null);
                    this.activeVisits.set(vehicle.id, {
                        stationId: station.id,
                        stationName: station.name,
                        stationState: station.state || 'Lagos',
                        arrivedAt: nowMs,
                        lastSeenAt: nowMs,
                        fuelBefore: baseline,
                        lat,
                        lng,
                    });
                    this.logger.debug(`⛽ Station stop started: ${vehicle.plateNumber} at ${station.name} (fuelBefore=${baseline ?? 'N/A'}L)`);
                } else {
                    existingVisit.lastSeenAt = nowMs;
                    // Track the lowest tank reading while at the station as pre-refuel baseline
                    if (
                        newRemainingFuel != null &&
                        newRemainingFuel > 0 &&
                        (existingVisit.fuelBefore == null || newRemainingFuel < existingVisit.fuelBefore)
                    ) {
                        existingVisit.fuelBefore = newRemainingFuel;
                    }
                }
            }
        }

        // 2. Check for physical fuel increase (OBD / tank sensor vehicles only)
        const visit = this.activeVisits.get(vehicle.id);
        if (!visit) return;

        const isRecentVisit = nowMs - visit.lastSeenAt <= 25 * 60 * 1000;
        if (!isRecentVisit) {
            this.activeVisits.delete(vehicle.id);
            return;
        }

        if (
            !vehicle.useVirtualFuelTracking &&
            visit.fuelBefore != null &&
            newRemainingFuel != null &&
            newRemainingFuel > visit.fuelBefore
        ) {
            const deltaL = newRemainingFuel - visit.fuelBefore;
            if (deltaL >= this.MIN_REFUEL_DELTA_L) {
                await this.recordVerifiedStationRefuel(vehicle, visit, deltaL, timestamp);
                this.activeVisits.delete(vehicle.id);
            }
        }
    }

    /**
     * Record a confirmed physical refuel at a filling station, cross-match with Onafriq
     * card spend, and auto-update the station's live pump price when sanity-checked.
     */
    private async recordVerifiedStationRefuel(
        vehicle: Vehicle,
        visit: ActiveStationVisit,
        deltaLitres: number,
        eventTime: Date,
    ): Promise<void> {
        // Deduplicate: skip if a FuelLog for this vehicle already exists within ±30 mins
        const dedupStart = new Date(eventTime.getTime() - 30 * 60 * 1000);
        const dedupEnd = new Date(eventTime.getTime() + 30 * 60 * 1000);
        const existingLog = await this.fuelLogRepo.findOne({
            where: { vehicleId: vehicle.id, createdAt: Between(dedupStart, dedupEnd) },
        });
        if (existingLog) return;

        const fuelType = this.regionalFuelPriceService.normalizeFuelType((vehicle as any).fuelType);

        // Look for matching Onafriq card_spend within ±45 mins
        const txStart = new Date(eventTime.getTime() - 45 * 60 * 1000);
        const txEnd = new Date(eventTime.getTime() + 45 * 60 * 1000);
        const matchingTx = await this.txRepo.findOne({
            where: {
                vehicleId: vehicle.id as any,
                type: 'card_spend' as any,
                createdAt: Between(txStart, txEnd),
            },
            order: { createdAt: 'DESC' },
        });

        let finalCost = 0;
        let note = `Auto-detected station refuel (+${deltaLitres.toFixed(1)}L) at ${visit.stationName}`;

        if (matchingTx && Math.abs(Number(matchingTx.amount)) >= 3000) {
            const paid = Math.abs(Number(matchingTx.amount));
            finalCost = paid;
            const impliedPrice = Math.round((paid / deltaLitres) * 100) / 100;
            const benchmark = await this.regionalFuelPriceService.resolvePriceForLocation(visit.stationState, fuelType);
            const variancePct =
                benchmark.pricePerLitre > 0
                    ? Math.round(((impliedPrice - benchmark.pricePerLitre) / benchmark.pricePerLitre) * 10000) / 100
                    : null;

            // Queue a PENDING price observation for Admin verification (deduped within ±30m)
            const existingObs = await this.observationRepo.findOne({
                where: { vehicleId: vehicle.id, detectedAt: Between(dedupStart, dedupEnd) },
            });
            if (!existingObs && impliedPrice >= 300 && impliedPrice <= 5000) {
                const obs = this.observationRepo.create({
                    vehicleId: vehicle.id,
                    vehiclePlate: vehicle.plateNumber || 'Unknown',
                    stationId: visit.stationId,
                    stationName: visit.stationName,
                    stationState: visit.stationState || 'Lagos',
                    fuelType,
                    amountPaid: paid,
                    litresAdded: Math.round(deltaLitres * 100) / 100,
                    calculatedPricePerLitre: impliedPrice,
                    benchmarkPriceAtTime: benchmark.pricePerLitre,
                    variancePercent: variancePct,
                    transactionId: matchingTx.id,
                    status: 'PENDING',
                    notes: `Vehicle ${vehicle.plateNumber} purchased ₦${paid.toLocaleString()} for ${deltaLitres.toFixed(1)}L at ${visit.stationName} (₦${Math.round(impliedPrice).toLocaleString()}/L)`,
                    detectedAt: eventTime,
                });
                await this.observationRepo.save(obs);
                this.logger.log(
                    `🔔 Admin Price Verification Queued: ${vehicle.plateNumber} at ${visit.stationName} — ` +
                    `₦${paid.toLocaleString()} ÷ ${deltaLitres.toFixed(1)}L = ₦${Math.round(impliedPrice)}/L`,
                );
            }
            note += ` • Matched card spend ₦${paid.toLocaleString()} (₦${Math.round(impliedPrice)}/L — queued for Admin verification)`;
        } else {
            const eff = await this.regionalFuelPriceService.resolveEffectiveFuelPrice({
                fuelType,
                stationName: visit.stationName,
                addressOrState: visit.stationState,
            });
            finalCost = Math.round(deltaLitres * eff.pricePerLitre);
            note += ' • No matching Onafriq card spend (possible cash/out-of-network refuel)';
        }

        const log = this.fuelLogRepo.create({
            vehicleId: vehicle.id,
            amount: Math.round(deltaLitres * 100) / 100,
            cost: finalCost,
            odometer: vehicle.currentMileage || 0,
            location: visit.stationName,
            notes: note,
        } as any);
        await this.fuelLogRepo.save(log);
        this.logger.log(`⛽ Verified Station Refuel logged for ${vehicle.plateNumber}: +${deltaLitres.toFixed(1)}L at ${visit.stationName}`);
    }

    /**
     * Backfill Sweep (every 20 mins): catches quick refuels that happened between
     * 10-minute Jimi sync intervals by inspecting telemetry ±35m around recent card swipes.
     */
    @Cron('0 8,28,48 * * * *')
    async sweepRecentCardRefuels(): Promise<void> {
        try {
            const since = new Date(Date.now() - 90 * 60 * 1000);
            const recentTxs = await this.txRepo.find({
                where: { type: 'card_spend' as any, createdAt: MoreThanOrEqual(since) },
                order: { createdAt: 'DESC' },
                take: 30,
            });

            for (const tx of recentTxs) {
                const vehicleId = (tx as any).vehicleId;
                if (!vehicleId || Math.abs(Number(tx.amount)) < 3000) continue;

                const vehicle = await this.vehicleRepo.findOne({ where: { id: vehicleId } });
                if (!vehicle || vehicle.useVirtualFuelTracking) continue;

                const txTime = tx.createdAt || new Date();
                const logs = await this.telemetryRepo.find({
                    where: {
                        vehicleId,
                        timestamp: Between(new Date(txTime.getTime() - 35 * 60 * 1000), new Date(txTime.getTime() + 35 * 60 * 1000)),
                    },
                    order: { timestamp: 'ASC' },
                });
                if (logs.length < 2) continue;

                const fuels = logs
                    .map((l) => Number(l.remainingFuel))
                    .filter((f) => Number.isFinite(f) && f > 0);
                if (fuels.length < 2) continue;

                const minFuel = Math.min(...fuels);
                const maxFuel = Math.max(...fuels);
                const deltaL = maxFuel - minFuel;
                if (deltaL < this.MIN_REFUEL_DELTA_L) continue;

                // Find a GPS point near the refuel to identify the filling station
                const gpsPoint = logs.find(
                    (l) => l.latitude != null && l.longitude != null && this.isWithinNigeria(Number(l.latitude), Number(l.longitude)),
                );
                if (!gpsPoint) continue;

                const station = await this.findOrDiscoverStationAt(Number(gpsPoint.latitude), Number(gpsPoint.longitude));
                if (!station) continue;

                await this.recordVerifiedStationRefuel(
                    vehicle,
                    {
                        stationId: station.id,
                        stationName: station.name,
                        stationState: station.state || 'Lagos',
                        arrivedAt: txTime.getTime(),
                        lastSeenAt: txTime.getTime(),
                        fuelBefore: minFuel,
                        lat: Number(gpsPoint.latitude),
                        lng: Number(gpsPoint.longitude),
                    },
                    deltaL,
                    txTime,
                );
            }
        } catch (err) {
            this.logger.warn(`Station refuel sweep skipped: ${err.message}`);
        }
    }

    async listObservations(status?: string): Promise<{
        items: StationPriceObservation[];
        pendingCount: number;
    }> {
        const normalized = (status || 'ALL').toUpperCase();
        const where: any =
            normalized === 'PENDING' || normalized === 'APPROVED' || normalized === 'REJECTED'
                ? { status: normalized as PriceObservationStatus }
                : {};
        const [items, pendingCount] = await Promise.all([
            this.observationRepo.find({
                where,
                order: { detectedAt: 'DESC' },
                take: 100,
            }),
            this.observationRepo.count({ where: { status: 'PENDING' } }),
        ]);
        return { items, pendingCount };
    }

    async approveObservation(
        id: string,
        reviewedBy: string,
        opts?: { updateRegionalBenchmark?: boolean; notes?: string },
    ): Promise<StationPriceObservation> {
        const obs = await this.observationRepo.findOne({ where: { id } });
        if (!obs) throw new NotFoundException('Price observation not found');

        const roundedPrice = Math.round(Number(obs.calculatedPricePerLitre));
        if (obs.stationId) {
            const station = await this.stationRepo.findOne({ where: { id: obs.stationId } });
            if (station) {
                if (obs.fuelType === 'AGO') station.agoPrice = roundedPrice;
                else if (obs.fuelType === 'DPK') station.dpkPrice = roundedPrice;
                else station.pmsPrice = roundedPrice;
                station.source = `Admin Verified (${obs.vehiclePlate})`;
                station.lastUpdated = new Date();
                await this.stationRepo.save(station);
            }
        }

        if (opts?.updateRegionalBenchmark && obs.stationState) {
            await this.regionalFuelPriceService.upsert(
                {
                    state: obs.stationState,
                    fuelType: obs.fuelType,
                    pricePerLitre: roundedPrice,
                    source: `Admin Verified Refuel (${obs.stationName})`,
                },
                reviewedBy,
            );
        }

        obs.status = 'APPROVED';
        obs.reviewedBy = reviewedBy;
        obs.reviewedAt = new Date();
        if (opts?.notes) obs.notes = opts.notes;
        return this.observationRepo.save(obs);
    }

    async rejectObservation(
        id: string,
        reviewedBy: string,
        notes?: string,
    ): Promise<StationPriceObservation> {
        const obs = await this.observationRepo.findOne({ where: { id } });
        if (!obs) throw new NotFoundException('Price observation not found');
        obs.status = 'REJECTED';
        obs.reviewedBy = reviewedBy;
        obs.reviewedAt = new Date();
        if (notes) obs.notes = notes;
        return this.observationRepo.save(obs);
    }
}
