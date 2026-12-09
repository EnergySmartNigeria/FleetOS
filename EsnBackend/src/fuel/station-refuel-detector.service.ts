import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, In, DataSource } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { FuelStation } from './entities/fuel-station.entity';
import { FuelLog } from './entities/fuel-log.entity';
import { StationPriceObservation, PriceObservationStatus } from './entities/station-price-observation.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';
import { GeocodingService } from '../fleet/geocoding.service';
import { RegionalFuelPriceService } from './regional-fuel-price.service';
import { JimiClient } from '../common/clients/jimi.client';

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
    private readonly STATION_RADIUS_M = 150;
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
        private readonly jimiClient: JimiClient,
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

    private resolveTransactionUtcDate(tx: Partial<Transaction>): Date {
        const dStr = (tx as any).transactionDate ? String((tx as any).transactionDate).trim().slice(0, 10) : '';
        const tStr = (tx as any).transactionTime ? String((tx as any).transactionTime).trim().slice(0, 8) : '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(dStr) && /^\d{2}:\d{2}(:\d{2})?$/.test(tStr)) {
            const hhmmss = tStr.length === 5 ? `${tStr}:00` : tStr;
            const parsed = new Date(`${dStr}T${hhmmss}+01:00`);
            if (!isNaN(parsed.getTime())) return parsed;
        }
        return tx.createdAt ? new Date(tx.createdAt) : new Date();
    }

    private cleanMerchantName(raw?: string | null): string | null {
        if (!raw) return null;
        const cleaned = String(raw).replace(/\s+/g, ' ').trim();
        return cleaned.length > 0 ? cleaned.slice(0, 155) : null;
    }

    private isWithinNigeria(lat: number, lng: number): boolean {
        return lat >= 4.0 && lat <= 14.2 && lng >= 2.5 && lng <= 15.0;
    }

    /**
     * Find an existing station within 150m in fuel_stations, or auto-discover
     * nearest petrol/gas station via ArcGIS World Geocoder POI lookup and save to fuel_stations.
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

        // 2. Check cached discovery grid cell (~110m precision)
        const gridKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
        const cached = this.osmGridCache.get(gridKey);
        if (cached && Date.now() - cached.checkedAt < this.OSM_CACHE_TTL_MS) {
            if (!cached.stationId) return null;
            return this.stationRepo.findOne({ where: { id: cached.stationId } });
        }

        // 3. Query ArcGIS World Geocoder Gas Station POIs around vehicle GPS coordinates
        try {
            const arcUrl =
                `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates` +
                `?f=json&category=${encodeURIComponent('Petrol/Gasoline Station,Gas Station')}` +
                `&location=${lng},${lat}&distance=250&maxLocations=5&outFields=*`;
            const resp = await fetch(arcUrl, { signal: AbortSignal.timeout(7000) });
            if (!resp.ok) {
                this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: null });
                return null;
            }
            const json: any = await resp.json();
            const candidates: any[] = Array.isArray(json?.candidates) ? json.candidates : [];

            let closest: any = null;
            let closestDist = Infinity;
            for (const cand of candidates) {
                const cy = Number(cand?.location?.y);
                const cx = Number(cand?.location?.x);
                if (!Number.isFinite(cy) || !Number.isFinite(cx)) continue;
                const dist = this.haversineMeters(lat, lng, cy, cx);
                if (dist <= 180 && dist < closestDist) {
                    closestDist = dist;
                    closest = cand;
                }
            }

            if (!closest) {
                this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: null });
                return null;
            }

            const stLat = Number(closest.location.y);
            const stLng = Number(closest.location.x);
            const attrs = closest.attributes || {};
            const rawName = String(attrs.PlaceName || closest.address || 'Filling Station').trim();
            const placeAddr = String(attrs.Place_addr || '').trim();
            const brand = rawName.split(/\s+/)[0] || 'Independent';
            const address = placeAddr || (await this.geocodingService.reverseGeocode(stLat, stLng).catch(() => null)) || '';
            const resolvedState = await this.regionalFuelPriceService.resolvePriceForLocation(address, 'PMS');

            const streetHint = address ? address.split(',').slice(0, 2).join(',').trim() : '';
            const displayName = streetHint && !rawName.toLowerCase().includes(streetHint.toLowerCase().split(',')[0].trim())
                ? `${rawName} (${streetHint})`
                : rawName;

            const existingNear = stations.find(
                (st) => st.latitude != null && st.longitude != null && this.haversineMeters(stLat, stLng, Number(st.latitude), Number(st.longitude)) <= 80,
            );
            if (existingNear) {
                this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: existingNear.id });
                return existingNear;
            }

            const extId = `arcgis-${stLat.toFixed(5)}-${stLng.toFixed(5)}`;
            const existingByExt = await this.stationRepo.findOne({ where: { externalStationId: extId } });
            if (existingByExt) {
                this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: existingByExt.id });
                return existingByExt;
            }

            const created = this.stationRepo.create({
                externalStationId: extId,
                name: displayName.slice(0, 155),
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
            this.logger.log(`⛽ Auto-discovered filling station via Jimi GPS: ${saved.name} (${saved.state}, ${Math.round(closestDist)}m away)`);
            return saved;
        } catch {
            this.osmGridCache.set(gridKey, { checkedAt: Date.now(), stationId: null });
            return null;
        }
    }

    /**
     * Resolve exact JimiIoT GPS coordinates at the moment of a fuel card spend.
     * Queries granular Jimi track history when 10-minute polled telemetry logs missed a quick pump stop.
     */
    private async resolveJimiCoordinatesAtTime(
        vehicle: Vehicle,
        txTime: Date,
        logs: TelemetryLog[],
    ): Promise<{ lat: number | null; lng: number | null; source: 'jimi_track' | 'telemetry_stop' | 'telemetry_near' | 'vehicle_last' | 'none' }> {
        const gpsLogs = logs.filter(
            (l) => l.latitude != null && l.longitude != null && this.isWithinNigeria(Number(l.latitude), Number(l.longitude)),
        );
        const exactStopLog = gpsLogs
            .filter((l) => Number(l.speed || 0) <= 5 && Math.abs(new Date(l.timestamp).getTime() - txTime.getTime()) <= 4 * 60 * 1000)
            .sort((a, b) => Math.abs(new Date(a.timestamp).getTime() - txTime.getTime()) - Math.abs(new Date(b.timestamp).getTime() - txTime.getTime()))[0];
        if (exactStopLog) {
            return { lat: Number(exactStopLog.latitude), lng: Number(exactStopLog.longitude), source: 'telemetry_stop' };
        }

        if (vehicle.imei && vehicle.imei.trim() !== '') {
            try {
                const fmtUtc = (d: Date) => d.toISOString().replace('T', ' ').split('.')[0];
                const winStart = new Date(txTime.getTime() - 10 * 60 * 1000);
                const winEnd = new Date(txTime.getTime() + 10 * 60 * 1000);
                const track = await this.jimiClient.getTrackList(vehicle.imei, fmtUtc(winStart), fmtUtc(winEnd));
                if (Array.isArray(track) && track.length > 0) {
                    const validTrack = track.filter(
                        (pt: any) => pt.lat != null && pt.lng != null && pt.gpsTime && this.isWithinNigeria(Number(pt.lat), Number(pt.lng)),
                    );
                    const parsePtMs = (pt: any) => new Date(String(pt.gpsTime).replace(' ', 'T') + 'Z').getTime();
                    const stoppedPt = validTrack
                        .filter((pt: any) => Number(pt.gpsSpeed ?? pt.speed ?? 0) <= 5 || pt.ignition === 'OFF' || pt.accStatus === 'OFF')
                        .sort((a: any, b: any) => Math.abs(parsePtMs(a) - txTime.getTime()) - Math.abs(parsePtMs(b) - txTime.getTime()))[0];
                    const chosen = stoppedPt || validTrack
                        .slice()
                        .sort((a: any, b: any) => Math.abs(parsePtMs(a) - txTime.getTime()) - Math.abs(parsePtMs(b) - txTime.getTime()))[0];
                    if (chosen) {
                        return { lat: Number(chosen.lat), lng: Number(chosen.lng), source: 'jimi_track' };
                    }
                }
            } catch (err: any) {
                this.logger.debug(`Jimi track lookup skipped for ${vehicle.plateNumber}: ${err?.message}`);
            }
        }

        const nearestGps = gpsLogs
            .slice()
            .sort((a, b) => Math.abs(new Date(a.timestamp).getTime() - txTime.getTime()) - Math.abs(new Date(b.timestamp).getTime() - txTime.getTime()))[0];
        if (nearestGps) {
            return { lat: Number(nearestGps.latitude), lng: Number(nearestGps.longitude), source: 'telemetry_near' };
        }

        if (vehicle.lastLatitude != null && vehicle.lastLongitude != null && this.isWithinNigeria(Number(vehicle.lastLatitude), Number(vehicle.lastLongitude))) {
            return { lat: Number(vehicle.lastLatitude), lng: Number(vehicle.lastLongitude), source: 'vehicle_last' };
        }

        return { lat: null, lng: null, source: 'none' };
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

        // Look for matching Onafriq card_spend within ±60 mins of actual purchase time
        const txWindowStart = new Date(eventTime.getTime() - 24 * 60 * 60 * 1000);
        const txWindowEnd = new Date(eventTime.getTime() + 24 * 60 * 60 * 1000);
        const candidateTxs = await this.txRepo.find({
            where: {
                vehicleId: vehicle.id as any,
                type: 'card_spend' as any,
                createdAt: Between(txWindowStart, new Date(Math.max(txWindowEnd.getTime(), Date.now()))),
            },
            order: { createdAt: 'DESC' },
            take: 15,
        });
        const matchingTx =
            candidateTxs.find((tx) => Math.abs(this.resolveTransactionUtcDate(tx).getTime() - eventTime.getTime()) <= 60 * 60 * 1000) ||
            null;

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

            // Queue a PENDING price observation for Admin verification (deduped by transactionId or ±30m window)
            const existingObs = await this.observationRepo.findOne({
                where: [
                    { transactionId: matchingTx.id },
                    { vehicleId: vehicle.id, detectedAt: Between(dedupStart, dedupEnd) },
                ],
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
     * Backfill Sweep (every 20 mins): queues station price observations for tracked
     * vehicles (both hardware OBD float refuels and calibrated/virtual card spends),
     * aligning matching telemetry to the actual transaction time rather than sync time.
     */
    @Cron('0 8,28,48 * * * *')
    async sweepRecentCardRefuels(lookbackDays = 7): Promise<{ queued: number; checked: number }> {
        let queued = 0;
        let checked = 0;
        try {
            const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
            const trackedVehicles = await this.vehicleRepo
                .createQueryBuilder('v')
                .select(['v.id'])
                .where(`v.imei IS NOT NULL AND TRIM(v.imei) != ''`)
                .andWhere(`(v."useVirtualFuelTracking" = true OR v."fuelLevel" IS NOT NULL OR v."remainingFuel" IS NOT NULL)`)
                .getMany();
            const trackedIds = trackedVehicles.map((v) => v.id);
            if (trackedIds.length === 0) return { queued, checked };

            const recentTxs = await this.txRepo.find({
                where: {
                    type: 'card_spend' as any,
                    vehicleId: In(trackedIds) as any,
                    createdAt: MoreThanOrEqual(since),
                },
                order: { createdAt: 'DESC' },
                take: 150,
            });

            for (const tx of recentTxs) {
                const vehicleId = (tx as any).vehicleId;
                const paid = Math.abs(Number(tx.amount || 0));
                if (!vehicleId || paid < 3000) continue;

                const vehicle = await this.vehicleRepo.findOne({ where: { id: vehicleId } });
                const isCalibratedOrHardware =
                    vehicle &&
                    vehicle.imei &&
                    vehicle.imei.trim() !== '' &&
                    (Boolean(vehicle.useVirtualFuelTracking) ||
                        vehicle.fuelLevel != null ||
                        vehicle.remainingFuel != null);
                if (!isCalibratedOrHardware) continue;

                checked++;
                const txTime = this.resolveTransactionUtcDate(tx);
                const dedupStart = new Date(txTime.getTime() - 30 * 60 * 1000);
                const dedupEnd = new Date(txTime.getTime() + 30 * 60 * 1000);

                const existingObs = await this.observationRepo.findOne({
                    where: [
                        { transactionId: tx.id },
                        { vehicleId: vehicle.id, detectedAt: Between(dedupStart, dedupEnd) },
                    ],
                });
                if (existingObs) continue;

                const logs = await this.telemetryRepo.find({
                    where: {
                        vehicleId,
                        timestamp: Between(new Date(txTime.getTime() - 45 * 60 * 1000), new Date(txTime.getTime() + 45 * 60 * 1000)),
                    },
                    order: { timestamp: 'ASC' },
                });

                // Hardware float path when tank increase is measurable on !useVirtualFuelTracking vehicles
                const validFuelLogs = !vehicle.useVirtualFuelTracking
                    ? logs.filter((l) => l.remainingFuel != null && Number(l.remainingFuel) > 0)
                    : [];
                let hwDeltaL = 0;
                if (validFuelLogs.length >= 2) {
                    const minFuel = Math.min(...validFuelLogs.map((l) => Number(l.remainingFuel)));
                    const maxFuel = Math.max(...validFuelLogs.map((l) => Number(l.remainingFuel)));
                    if (maxFuel - minFuel >= this.MIN_REFUEL_DELTA_L) {
                        hwDeltaL = maxFuel - minFuel;
                    }
                }

                // Resolve exact JimiIoT GPS coordinates at purchase timestamp (including track history fallback)
                const { lat: refLat, lng: refLng } = await this.resolveJimiCoordinatesAtTime(vehicle, txTime, logs);

                const station = refLat != null && refLng != null ? await this.findOrDiscoverStationAt(refLat, refLng) : null;
                const fuelType = this.regionalFuelPriceService.normalizeFuelType((vehicle as any).fuelType);

                if (hwDeltaL >= this.MIN_REFUEL_DELTA_L && station) {
                    const minFuel = Math.min(...validFuelLogs.map((l) => Number(l.remainingFuel)));
                    await this.recordVerifiedStationRefuel(
                        vehicle,
                        {
                            stationId: station.id,
                            stationName: station.name,
                            stationState: station.state || 'Lagos',
                            arrivedAt: txTime.getTime(),
                            lastSeenAt: txTime.getTime(),
                            fuelBefore: minFuel,
                            lat: refLat!,
                            lng: refLng!,
                        },
                        hwDeltaL,
                        txTime,
                    );
                    queued++;
                    continue;
                }

                // For hardware-float vehicles (!useVirtualFuelTracking), only queue Price Verification when
                // the tank sensor actually measured a physical refuel jump (hwDeltaL >= MIN_REFUEL_DELTA_L).
                // For calibrated virtual vehicles (useVirtualFuelTracking === true), queue every qualifying card spend using Jimi GPS.
                if (!vehicle.useVirtualFuelTracking && hwDeltaL < this.MIN_REFUEL_DELTA_L) {
                    continue;
                }

                // Resolve regional benchmark & station label strictly from JimiIoT GPS (never trust POS merchant names)
                let stationState = station?.state || vehicle.region || 'Lagos';
                let benchmark = await this.regionalFuelPriceService.resolvePriceForLocation(stationState, fuelType);
                let jimiAddress: string | null = null;
                if (!station && refLat != null && refLng != null) {
                    const [coordResolved, revAddr] = await Promise.all([
                        this.regionalFuelPriceService.resolvePriceForCoordinates(refLat, refLng, fuelType).catch(() => null),
                        this.geocodingService.reverseGeocode(refLat, refLng).catch(() => null),
                    ]);
                    jimiAddress = revAddr;
                    if (coordResolved?.state) {
                        stationState = coordResolved.state;
                        benchmark = coordResolved;
                    }
                }

                const merchantLabel = this.cleanMerchantName((tx as any).merchantName);
                const stationName =
                    station?.name ||
                    (jimiAddress ? `Station at ${jimiAddress}` : `Unlisted Station (${stationState})`).slice(0, 155);
                const benchmarkPrice = benchmark.pricePerLitre > 0 ? Number(benchmark.pricePerLitre) : 1350;

                const litresAdded = hwDeltaL >= this.MIN_REFUEL_DELTA_L
                    ? Math.round(hwDeltaL * 100) / 100
                    : Math.round((paid / benchmarkPrice) * 100) / 100;
                const calculatedPrice = hwDeltaL >= this.MIN_REFUEL_DELTA_L
                    ? Math.round((paid / hwDeltaL) * 100) / 100
                    : benchmarkPrice;
                if (calculatedPrice < 300 || calculatedPrice > 5000) continue;

                const variancePercent = benchmarkPrice > 0
                    ? Math.round(((calculatedPrice - benchmarkPrice) / benchmarkPrice) * 10000) / 100
                    : null;

                const posSuffix = merchantLabel ? ` (POS Ref: ${merchantLabel})` : '';
                const notes = hwDeltaL >= this.MIN_REFUEL_DELTA_L
                    ? `Vehicle ${vehicle.plateNumber} purchased ₦${paid.toLocaleString()} for ${litresAdded.toFixed(1)}L at ${stationName}${posSuffix} (₦${Math.round(calculatedPrice).toLocaleString()}/L)`
                    : `Jimi GPS top-up: ₦${paid.toLocaleString()} for ${vehicle.plateNumber} at ${stationName}${posSuffix} (~${litresAdded.toFixed(1)}L @ benchmark ₦${Math.round(benchmarkPrice).toLocaleString()}/L). Verify or adjust actual pump price before approving.`;

                const obs = this.observationRepo.create({
                    vehicleId: vehicle.id,
                    vehiclePlate: vehicle.plateNumber || 'Unknown',
                    stationId: station?.id || null,
                    stationName,
                    stationState,
                    fuelType,
                    amountPaid: paid,
                    litresAdded,
                    calculatedPricePerLitre: calculatedPrice,
                    benchmarkPriceAtTime: benchmarkPrice,
                    variancePercent,
                    transactionId: tx.id,
                    status: 'PENDING',
                    notes,
                    detectedAt: txTime,
                });
                await this.observationRepo.save(obs);
                queued++;
                this.logger.log(
                    `🔔 Admin Price Verification Queued (Card Sweep): ${vehicle.plateNumber} at ${stationName} (${stationState}) — ` +
                    `₦${paid.toLocaleString()} ÷ ${litresAdded.toFixed(1)}L = ₦${Math.round(calculatedPrice)}/L`,
                );
            }
        } catch (err) {
            this.logger.warn(`Station refuel sweep skipped: ${err.message}`);
        }
        return { queued, checked };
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
        opts?: { updateRegionalBenchmark?: boolean; notes?: string; pricePerLitre?: number },
    ): Promise<StationPriceObservation> {
        const obs = await this.observationRepo.findOne({ where: { id } });
        if (!obs) throw new NotFoundException('Price observation not found');

        const overridePrice = opts?.pricePerLitre != null ? Number(opts.pricePerLitre) : null;
        if (overridePrice != null && Number.isFinite(overridePrice) && overridePrice >= 300 && overridePrice <= 5000) {
            obs.calculatedPricePerLitre = Math.round(overridePrice * 100) / 100;
            if (Number(obs.amountPaid) > 0) {
                obs.litresAdded = Math.round((Number(obs.amountPaid) / overridePrice) * 100) / 100;
            }
            const bm = Number(obs.benchmarkPriceAtTime || 0);
            if (bm > 0) {
                obs.variancePercent = Math.round(((overridePrice - bm) / bm) * 10000) / 100;
            }
        }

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
