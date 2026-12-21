import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class GeocodingService {
    private readonly logger = new Logger(GeocodingService.name);
    // In-memory cache with TTL for BOTH hits (24h) and misses (6h) to prevent repeated external calls
    private readonly locationCache = new Map<string, { coords: { lat: number; lng: number } | null; expiresAt: number }>();
    private readonly reverseCache = new Map<string, { value: string | null; expiresAt: number }>();
    private readonly gasStationCache = new Map<
        string,
        {
            value: {
                name: string;
                address: string | null;
                state: string | null;
                latitude: number;
                longitude: number;
                distanceMeters: number;
            } | null;
            expiresAt: number;
        }
    >();
    private readonly providerCooldownUntil: Record<string, number> = {};
    private static readonly COORD_REGEX = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/;
    private static readonly HIT_TTL_MS = 24 * 60 * 60 * 1000;
    private static readonly MISS_TTL_MS = 6 * 60 * 60 * 1000;
    private static readonly COOLDOWN_MS = 10 * 60 * 1000;

    constructor(private readonly httpService: HttpService) {}

    private isCoolingDown(provider: string): boolean {
        return (this.providerCooldownUntil[provider] || 0) > Date.now();
    }

    private noteProviderError(provider: string, err: any, context: string) {
        const status = Number(err?.response?.status || 0);
        if (status === 429 || status === 629 || status === 503 || status === 403) {
            this.providerCooldownUntil[provider] = Date.now() + GeocodingService.COOLDOWN_MS;
            this.logger.warn(`Geocoder "${provider}" rate-limited (HTTP ${status}); pausing for 10m (${context}).`);
        } else {
            this.logger.debug(`Geocoder "${provider}" failed for ${context}: ${err?.message}`);
        }
    }

    /**
     * If the input string is formatted as "lat,lng" coordinates, resolves it to a street address
     * via Photon (OpenStreetMap) reverse geocoding. Otherwise returns the original string.
     */
    async resolveAddressIfCoordinates(locStr: string | null | undefined): Promise<string> {
        if (!locStr) return 'N/A';
        const trimmed = locStr.trim();
        if (!GeocodingService.COORD_REGEX.test(trimmed)) {
            return trimmed;
        }
        const [latStr, lngStr] = trimmed.split(',').map(s => s.trim());
        const lat = parseFloat(latStr);
        const lng = parseFloat(lngStr);
        if (isNaN(lat) || isNaN(lng)) return trimmed;

        const resolved = await this.reverseGeocode(lat, lng);
        return resolved || trimmed;
    }

    /**
     * Normalizes, splits comma-separated address segments, and deduplicates case-insensitively
     * so repeated names like "Opebi, Kosofe, Opebi" can never occur.
     */
    private formatAddressParts(rawParts: (string | null | undefined)[]): string | null {
        const seen = new Set<string>();
        const cleaned: string[] = [];

        for (const raw of rawParts) {
            if (!raw) continue;
            const segments = String(raw).split(',');
            for (const seg of segments) {
                const trimmed = seg.trim();
                if (!trimmed) continue;
                // Skip pure numeric postal codes
                if (/^\d{4,}$/.test(trimmed)) continue;
                const norm = trimmed.toLowerCase().replace(/\s+/g, ' ');
                if (seen.has(norm)) continue;
                seen.add(norm);
                cleaned.push(trimmed);
            }
        }

        return cleaned.length > 0 ? cleaned.join(', ') : null;
    }

    /**
     * Reverse geocodes GPS coordinates (lat, lng) into a human-readable street address.
     * Uses Photon (OpenStreetMap) first for accurate Nigerian street/suburb/LGA boundaries,
     * with Esri ArcGIS World Geocoder as fallback.
     */
    async reverseGeocode(lat: number, lng: number): Promise<string | null> {
        const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
        const cached = this.reverseCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.value;
        }

        // 1. Primary: Photon (OpenStreetMap) — accurate street, suburb, and LGA names in Nigeria
        if (!this.isCoolingDown('photon_rev')) {
            try {
                const url = `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`;
                const response = await firstValueFrom(
                    this.httpService.get(url, {
                        timeout: 5000,
                        headers: { 'User-Agent': 'FleetOS/1.0 (https://energysmartng.com)' },
                    }),
                );
                const props = response.data?.features?.[0]?.properties;
                if (props) {
                    const streetPart = props.street
                        ? (props.housenumber ? `${props.housenumber} ${props.street}` : props.street)
                        : props.name;
                    const formatted = this.formatAddressParts([
                        streetPart,
                        props.district || props.suburb || props.locality,
                        props.city || props.town || props.county,
                        props.state,
                    ]);
                    if (formatted) {
                        this.reverseCache.set(key, { value: formatted, expiresAt: Date.now() + GeocodingService.HIT_TTL_MS });
                        return formatted;
                    }
                }
            } catch (err) {
                this.noteProviderError('photon_rev', err, `[${lat}, ${lng}]`);
            }
        }

        // 2. Fallback: Esri ArcGIS World Geocoder
        // Note: ArcGIS City/LGA polygons in Lagos can be mis-shifted (e.g., Opebi -> Kosofe),
        // so when Neighborhood/District is present alongside MetroArea/Region, prefer MetroArea/Region.
        if (!this.isCoolingDown('arcgis_rev')) {
            try {
                const arcUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?location=${lng},${lat}&f=pjson`;
                const arcRes = await firstValueFrom(this.httpService.get(arcUrl, { timeout: 5000 }));
                const addr = arcRes.data?.address;
                if (addr) {
                    const primaryStreet = addr.Address || addr.ShortLabel || addr.PlaceName;
                    const localArea = addr.Neighborhood || addr.District;
                    const cityOrMetro = localArea && addr.MetroArea ? addr.MetroArea : (addr.City || addr.MetroArea);
                    const formatted = this.formatAddressParts([
                        primaryStreet,
                        localArea,
                        cityOrMetro,
                        addr.Region,
                    ]);
                    if (formatted) {
                        this.reverseCache.set(key, { value: formatted, expiresAt: Date.now() + GeocodingService.HIT_TTL_MS });
                        return formatted;
                    }
                }
            } catch (err) {
                this.noteProviderError('arcgis_rev', err, `[${lat}, ${lng}]`);
            }
        }

        this.reverseCache.set(key, { value: null, expiresAt: Date.now() + GeocodingService.MISS_TTL_MS });
        return null;
    }

    /**
     * Resolves a merchant name or address into GPS coordinates using Esri ArcGIS (primary)
     * with Photon fallback. Caches both hits and misses and applies a rate-limit circuit breaker.
     */
    async getCoordinates(merchantName: string): Promise<{ lat: number; lng: number } | null> {
        if (!merchantName || merchantName === 'Unknown Station' || merchantName === 'N/A') {
            return null;
        }

        const normalizedQuery = merchantName.trim().toLowerCase();
        if (!normalizedQuery) return null;

        // 1. Check Cache (hits & negative misses)
        const cached = this.locationCache.get(normalizedQuery);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.coords;
        }

        const isWithinNigeria = (lat: number, lng: number): boolean =>
            Number.isFinite(lat) &&
            Number.isFinite(lng) &&
            lat >= 4.0 &&
            lat <= 14.2 &&
            lng >= 2.5 &&
            lng <= 15.0;

        // 2. Primary: Esri ArcGIS World Geocoder (strictly scoped to Nigeria)
        if (!this.isCoolingDown('arcgis_fwd')) {
            try {
                const arcUrl = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(merchantName.trim())}&sourceCountry=NGA&maxLocations=1&f=pjson`;
                const arcRes = await firstValueFrom(this.httpService.get(arcUrl, { timeout: 5000 }));
                const cand = arcRes.data?.candidates?.[0];
                if (cand?.location?.y != null && cand?.location?.x != null && (cand.score == null || cand.score >= 75)) {
                    const lat = Number(cand.location.y);
                    const lng = Number(cand.location.x);
                    if (isWithinNigeria(lat, lng)) {
                        const coordinates = { lat, lng };
                        this.locationCache.set(normalizedQuery, { coords: coordinates, expiresAt: Date.now() + GeocodingService.HIT_TTL_MS });
                        return coordinates;
                    }
                }
            } catch (err) {
                this.noteProviderError('arcgis_fwd', err, `"${merchantName}"`);
            }
        }

        // 3. Fallback: Photon (OpenStreetMap, bounded to Nigeria bbox)
        if (!this.isCoolingDown('photon_fwd')) {
            try {
                const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(merchantName.trim())}&bbox=2.5,4.0,15.0,14.0&limit=1`;
                const photonRes = await firstValueFrom(this.httpService.get(photonUrl, { timeout: 5000 }));
                const geom = photonRes.data?.features?.[0]?.geometry?.coordinates;
                if (Array.isArray(geom) && geom.length >= 2) {
                    const lat = Number(geom[1]);
                    const lng = Number(geom[0]);
                    if (isWithinNigeria(lat, lng)) {
                        const coordinates = { lat, lng };
                        this.locationCache.set(normalizedQuery, { coords: coordinates, expiresAt: Date.now() + GeocodingService.HIT_TTL_MS });
                        return coordinates;
                    }
                }
            } catch (err) {
                this.noteProviderError('photon_fwd', err, `"${merchantName}"`);
            }
        }

        // Cache negative result so unresolved merchants are not re-queried in loops
        this.locationCache.set(normalizedQuery, { coords: null, expiresAt: Date.now() + GeocodingService.MISS_TTL_MS });
        return null;
    }

    /**
     * Estimates driving road distance in kilometres between two location names
     * using Nominatim geocoding + OSRM routing (with Haversine x 1.3 fallback).
     */
    async estimateRoadDistanceKm(fromLocation: string, toLocation: string): Promise<number | null> {
        const geocodeWithArcGis = async (query: string): Promise<{ lat: number; lng: number } | null> => {
            return this.getCoordinates(query);
        };

        const resolvePlace = async (place: string): Promise<{ lat: number; lng: number } | null> => {
            const trimmed = (place || '').trim();
            if (!trimmed) return null;
            const withCountry = trimmed.toLowerCase().includes('nigeria') ? trimmed : `${trimmed}, Lagos, Nigeria`;
            const withNigeria = trimmed.toLowerCase().includes('nigeria') ? trimmed : `${trimmed}, Nigeria`;

            // 1. ArcGIS handles Nigerian street addresses (e.g. "Olatunde Street, Omole, Ikeja") reliably
            const arcExact = await geocodeWithArcGis(withCountry);
            if (arcExact) return arcExact;

            // 2. Nominatim direct + Nigeria
            const direct = await this.getCoordinates(trimmed);
            if (direct) return direct;
            const nomNigeria = await this.getCoordinates(withNigeria);
            if (nomNigeria) return nomNigeria;

            // 3. Progressive comma-stripped fallback (e.g. "Olatunde Street, Omole, Ikeja" -> "Omole, Ikeja, Lagos, Nigeria")
            const parts = trimmed.split(',').map(p => p.trim()).filter(Boolean);
            for (let i = 1; i < parts.length; i++) {
                const sub = parts.slice(i).join(', ');
                const subQuery = sub.toLowerCase().includes('nigeria') ? sub : `${sub}, Lagos, Nigeria`;
                const found = (await geocodeWithArcGis(subQuery)) || (await this.getCoordinates(subQuery));
                if (found) return found;
            }
            return null;
        };

        const [fromCoords, toCoords] = await Promise.all([
            resolvePlace(fromLocation),
            resolvePlace(toLocation),
        ]);

        if (!fromCoords || !toCoords) {
            return null;
        }

        // Try OSRM public driving route
        try {
            const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${fromCoords.lng},${fromCoords.lat};${toCoords.lng},${toCoords.lat}?overview=false`;
            const res = await firstValueFrom(this.httpService.get(osrmUrl, { timeout: 4000 }));
            const meters = res.data?.routes?.[0]?.distance;
            if (typeof meters === 'number' && meters > 0) {
                return Math.round((meters / 1000) * 10) / 10;
            }
        } catch (err) {
            this.logger.debug(`OSRM routing fallback for "${fromLocation}" -> "${toLocation}": ${err.message}`);
        }

        // Haversine straight-line distance * 1.3 road winding factor
        const R = 6371;
        const dLat = ((toCoords.lat - fromCoords.lat) * Math.PI) / 180;
        const dLon = ((toCoords.lng - fromCoords.lng) * Math.PI) / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((fromCoords.lat * Math.PI) / 180) *
                Math.cos((toCoords.lat * Math.PI) / 180) *
                Math.sin(dLon / 2) *
                Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(R * c * 1.3 * 10) / 10;
    }

    /**
     * Find the nearest named filling station (Gas Station POI) via Esri ArcGIS World Geocoder.
     * Cached by ~110m GPS grid cell for 24h (hits) / 6h (misses).
     */
    async findNearestGasStationArcGIS(
        lat: number,
        lng: number,
        maxDistanceMeters = 450,
    ): Promise<{
        name: string;
        address: string | null;
        state: string | null;
        latitude: number;
        longitude: number;
        distanceMeters: number;
    } | null> {
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
            return null;
        }
        const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
        const cached = this.gasStationCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.value;
        }

        if (this.isCoolingDown('arcgis_poi')) {
            return null;
        }

        const genericNames = new Set([
            'gas station',
            'petrol station',
            'filling station',
            'fuel station',
            'fuel',
            'station',
            'service station',
        ]);

        try {
            const url =
                `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates` +
                `?f=json&category=Gas%20Station&location=${lng},${lat}&maxLocations=6&outFields=PlaceName,Place_addr,Region,City`;
            const res = await firstValueFrom(this.httpService.get(url, { timeout: 5000 }));
            const candidates: any[] = Array.isArray(res.data?.candidates) ? res.data.candidates : [];

            let best: {
                name: string;
                address: string | null;
                state: string | null;
                latitude: number;
                longitude: number;
                distanceMeters: number;
            } | null = null;

            for (const cand of candidates) {
                const cLat = Number(cand?.location?.y);
                const cLng = Number(cand?.location?.x);
                if (!Number.isFinite(cLat) || !Number.isFinite(cLng)) continue;

                const dLat = ((cLat - lat) * Math.PI) / 180;
                const dLng = ((cLng - lng) * Math.PI) / 180;
                const a =
                    Math.sin(dLat / 2) ** 2 +
                    Math.cos((lat * Math.PI) / 180) * Math.cos((cLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
                const distM = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                if (distM > maxDistanceMeters) continue;

                const rawName = String(cand?.attributes?.PlaceName || cand?.address || '').trim();
                if (!rawName || genericNames.has(rawName.toLowerCase())) continue;

                if (!best || distM < best.distanceMeters) {
                    const addr = String(cand?.attributes?.Place_addr || cand?.address || '').trim() || null;
                    const region = String(cand?.attributes?.Region || '').trim() || null;
                    best = {
                        name: rawName,
                        address: addr,
                        state: region,
                        latitude: cLat,
                        longitude: cLng,
                        distanceMeters: Math.round(distM),
                    };
                }
            }

            this.gasStationCache.set(key, {
                value: best,
                expiresAt: Date.now() + (best ? GeocodingService.HIT_TTL_MS : GeocodingService.MISS_TTL_MS),
            });
            return best;
        } catch (err) {
            this.noteProviderError('arcgis_poi', err, `GasStation[${lat},${lng}]`);
            return null;
        }
    }
}
