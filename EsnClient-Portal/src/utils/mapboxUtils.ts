import type { GeofenceRecord } from '@/services/securityApi';
import { MAPBOX_TOKEN } from '@/config/mapTiles';

export const computeBearingDeg = (
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  fallback = 0,
): number => {
  const dLat = toLat - fromLat;
  const cosLat = Math.cos((fromLat * Math.PI) / 180);
  const dLng = (toLng - fromLng) * cosLat;
  if (Math.abs(dLat) < 1e-6 && Math.abs(dLng) < 1e-6) return fallback;
  const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
  return (angle + 360) % 360;
};

export const interpolateAngleDeg = (from: number, to: number, t: number): number => {
  const diff = ((to - from + 540) % 360) - 180;
  return (from + diff * t + 360) % 360;
};

export const parseGeofenceCircle = (geom: string): [number, number] | null => {
  const parts = (geom || '').split(',').map((s) => parseFloat(s.trim()));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return [parts[0] as number, parts[1] as number];
};

export const parseGeofencePolygon = (geom: string): Array<[number, number]> =>
  (geom || '')
    .split('#')
    .map((p) => p.split(',').map((s) => parseFloat(s.trim())))
    .filter((p) => p.length === 2 && !Number.isNaN(p[0]) && !Number.isNaN(p[1])) as Array<[number, number]>;

/**
 * Convert FleetOS circle/polygon geofences into a Mapbox GeoJSON FeatureCollection ([lng, lat] order).
 */
export const buildGeofencesGeoJson = (geofences: GeofenceRecord[]) => {
  const features: any[] = [];
  for (const gf of geofences) {
    const color =
      gf.color || (gf.zoneCategory === 'RESTRICTED' ? '#ef4444' : gf.zoneCategory === 'DEPOT' ? '#2563eb' : '#10b981');
    if (gf.boundaryType === 'CIRCLE') {
      const center = parseGeofenceCircle(gf.geom);
      if (!center) continue;
      const [lat, lng] = center;
      const radiusMeters = gf.radius || 500;
      const ring: [number, number][] = [];
      const earthR = 6371000;
      const latRad = (lat * Math.PI) / 180;
      const dLat = (radiusMeters / earthR) * (180 / Math.PI);
      const dLng = ((radiusMeters / earthR) * (180 / Math.PI)) / Math.max(0.1, Math.cos(latRad));
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * 2 * Math.PI;
        ring.push([lng + Math.cos(theta) * dLng, lat + Math.sin(theta) * dLat]);
      }
      features.push({
        type: 'Feature',
        properties: {
          id: gf.id,
          name: gf.name,
          zoneCategory: gf.zoneCategory,
          radiusKm: (radiusMeters / 1000).toFixed(1),
          color,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      });
    } else {
      const pts = parseGeofencePolygon(gf.geom);
      if (pts.length < 3) continue;
      const ring = pts.map(([lat, lng]) => [lng, lat] as [number, number]);
      const first = ring[0]!;
      const last = ring[ring.length - 1]!;
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([first[0], first[1]]);
      }
      features.push({
        type: 'Feature',
        properties: {
          id: gf.id,
          name: gf.name,
          zoneCategory: gf.zoneCategory,
          radiusKm: null,
          color,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      });
    }
  }
  return {
    type: 'FeatureCollection' as const,
    features,
  };
};

/**
 * Add subtle 3D extruded buildings when supported by the loaded Mapbox style (Street / Dark).
 */
export const ensure3DBuildingsLayer = (map: any) => {
  try {
    if (!map.getSource('composite') || map.getLayer('esn-3d-buildings')) return;
    const layers = map.getStyle()?.layers || [];
    const labelLayerId = layers.find((l: any) => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
    const isDark = String(map.getStyle()?.name || '').toLowerCase().includes('night');
    map.addLayer(
      {
        id: 'esn-3d-buildings',
        source: 'composite',
        'source-layer': 'building',
        filter: ['==', 'extrude', 'true'],
        type: 'fill-extrusion',
        minzoom: 14.5,
        paint: {
          'fill-extrusion-color': isDark ? '#1e293b' : '#cbd5e1',
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.2, ['get', 'height']],
          'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.2, ['get', 'min_height']],
          'fill-extrusion-opacity': 0.55,
        },
      },
      labelLayerId,
    );
  } catch {
    // Non-vector styles (e.g. pure satellite) or custom layers may omit composite buildings
  }
};

/**
 * Snap noisy GPS breadcrumbs onto actual road geometry using the Mapbox Map Matching API.
 * Deduplicates consecutive static points and chunks into <= 85-coord windows cleanly.
 */
export const matchRouteWithMapbox = async (
  points: Array<{ lat: number; lng: number }>,
): Promise<[number, number][] | null> => {
  if (!MAPBOX_TOKEN || points.length < 2) return null;

  const deduped: Array<{ lat: number; lng: number }> = [];
  for (const pt of points) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.abs(prev.lat - pt.lat) > 0.00012 || Math.abs(prev.lng - pt.lng) > 0.00012) {
      deduped.push({ lat: pt.lat, lng: pt.lng });
    }
  }
  if (deduped.length < 2) return null;

  const matchedLngLat: [number, number][] = [];
  const CHUNK = 85;
  for (let start = 0; start < deduped.length; start += CHUNK - 1) {
    const slice = deduped.slice(start, Math.min(deduped.length, start + CHUNK));
    if (slice.length < 2) break;
    const coordStr = slice.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    const radiuses = slice.map(() => '25').join(';');
    const url =
      `https://api.mapbox.com/matching/v5/mapbox/driving/${coordStr}` +
      `?geometries=geojson&overview=full&steps=false&tidy=true&radiuses=${radiuses}&access_token=${MAPBOX_TOKEN}`;
    try {
      const resp = await fetch(url);
      if (!resp.ok) {
        slice.forEach((p) => matchedLngLat.push([p.lng, p.lat]));
        continue;
      }
      const json: any = await resp.json();
      const coords: [number, number][] | undefined = json?.matchings?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        if (matchedLngLat.length > 0) coords.shift();
        matchedLngLat.push(...coords);
      } else {
        slice.forEach((p) => matchedLngLat.push([p.lng, p.lat]));
      }
    } catch {
      slice.forEach((p) => matchedLngLat.push([p.lng, p.lat]));
    }
  }

  return matchedLngLat.length >= 2 ? matchedLngLat : null;
};
