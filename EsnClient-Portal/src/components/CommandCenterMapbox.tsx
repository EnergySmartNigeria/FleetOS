import React, { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MAPBOX_STYLES, MAPBOX_TOKEN, type MapStyle } from '@/config/mapTiles';
import type { GeofenceRecord } from '@/services/securityApi';
import {
  buildGeofencesGeoJson,
  computeBearingDeg,
  ensure3DBuildingsLayer,
  interpolateAngleDeg,
} from '@/utils/mapboxUtils';

export interface CommandCenterMappedVehicle {
  id: string;
  plate: string;
  make: string;
  model: string;
  speed: string;
  flag: string;
  status: 'Good' | 'Idling' | 'Alert' | 'Offline' | string;
  lat: number | null;
  lng: number | null;
  displayLat: number;
  displayLng: number;
  heading?: number | null;
  address: string | null;
  consumptionLabel: string;
  ignition?: boolean;
}

interface CommandCenterMapboxProps {
  vehicles: CommandCenterMappedVehicle[];
  geofences: GeofenceRecord[];
  showGeofences: boolean;
  mapStyle: MapStyle;
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string) => void;
  fitFleetTrigger: number;
  isFullscreen: boolean;
}

const STATUS_COLORS: Record<string, { main: string; glow: string; badgeBg: string; badgeText: string }> = {
  Good: { main: '#10b981', glow: 'rgba(16, 185, 129, 0.5)', badgeBg: '#d1fae5', badgeText: '#065f46' },
  Idling: { main: '#f59e0b', glow: 'rgba(245, 158, 11, 0.5)', badgeBg: '#fef3c7', badgeText: '#92400e' },
  Alert: { main: '#ef4444', glow: 'rgba(239, 68, 68, 0.6)', badgeBg: '#fee2e2', badgeText: '#991b1b' },
  Offline: { main: '#6b7280', glow: 'rgba(107, 114, 128, 0.3)', badgeBg: '#f3f4f6', badgeText: '#374151' },
};

const createVehicleMarkerDom = (v: CommandCenterMappedVehicle, bearing: number, isSelected: boolean): HTMLDivElement => {
  const theme = STATUS_COLORS[v.status] || STATUS_COLORS['Good']!;
  const speedNum = parseFloat(String(v.speed || '0')) || 0;
  const isMoving = v.status === 'Good' && speedNum > 1;

  const root = document.createElement('div');
  root.className = 'cc-mb-vehicle';
  root.style.cssText = 'width:44px;height:44px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;';

  root.innerHTML = `
    <div class="cc-mb-stage" style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
      <div class="cc-mb-halo" style="
        position:absolute;inset:2px;border-radius:9999px;
        background:radial-gradient(circle, ${theme.glow} 0%, transparent 72%);
        border:1.5px solid ${isSelected ? '#ffffff' : theme.main};
        box-shadow:${isSelected ? `0 0 0 3px #ffffff, 0 0 18px ${theme.glow}` : `0 0 12px ${theme.glow}`};
        animation:${isMoving || v.status === 'Alert' ? 'ccMbPulse 1.8s ease-out infinite' : 'none'};
        opacity:${v.status === 'Offline' ? '0.45' : '0.95'};
      "></div>
      <div class="cc-mb-rotator" style="
        position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center;
        transform:rotate(${bearing}deg) ${isSelected ? 'scale(1.15)' : ''};
        transition:transform 0.25s ease;
      ">
        <svg width="32" height="32" viewBox="0 0 64 64" fill="none" style="filter:drop-shadow(0 4px 6px rgba(0,0,0,0.65));">
          ${isMoving ? '<path d="M22 14 L15 2 L28 2 L27 14 Z M37 14 L36 2 L49 2 L42 14 Z" fill="rgba(254,240,138,0.55)"/>' : ''}
          <rect x="20" y="10" width="24" height="44" rx="10" fill="${v.status === 'Offline' ? '#cbd5e1' : '#ffffff'}" stroke="${isSelected ? '#f97316' : '#1e293b'}" stroke-width="2.2"/>
          <path d="M23 23 C24 19 27 18 32 18 C37 18 40 19 41 23 L40 44 C39 47 36 48 32 48 C28 48 25 47 24 44 Z" fill="#0f172a"/>
          <rect x="25.5" y="26.5" width="13" height="14" rx="3.5" fill="${theme.main}" fill-opacity="0.9"/>
          <rect x="22" y="51" width="6" height="2.2" rx="1" fill="#ef4444"/>
          <rect x="36" y="51" width="6" height="2.2" rx="1" fill="#ef4444"/>
        </svg>
      </div>
    </div>
    <div class="cc-mb-pill" style="
      position:absolute;top:43px;left:50%;transform:translateX(-50%);
      display:inline-flex;align-items:center;gap:4px;
      background:${isSelected ? '#ffffff' : 'rgba(13,15,20,0.92)'};
      color:${isSelected ? '#0f172a' : '#f9fafb'};
      padding:2px 7px;border-radius:9999px;font-size:9.5px;font-weight:800;letter-spacing:0.03em;
      white-space:nowrap;border:1px solid ${isSelected ? '#f97316' : 'rgba(255,255,255,0.18)'};
      box-shadow:0 3px 10px rgba(0,0,0,0.55);pointer-events:auto;
    ">
      <span style="width:6px;height:6px;border-radius:9999px;background:${theme.main};display:inline-block;"></span>
      <span>${v.plate}</span>
    </div>
  `;
  return root;
};

const buildPopupHtml = (v: CommandCenterMappedVehicle): string => {
  const theme = STATUS_COLORS[v.status] || STATUS_COLORS['Good']!;
  const addr = v.address || (v.lat != null && v.lng != null ? `${v.lat.toFixed(5)}, ${v.lng.toFixed(5)}` : 'N/A');
  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;min-width:190px;padding:2px;color:#111827;">
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e5e7eb;padding-bottom:6px;margin-bottom:6px;gap:8px;">
        <strong style="font-size:13px;">${v.plate}</strong>
        <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:6px;background:${theme.badgeBg};color:${theme.badgeText};">${v.status}</span>
      </div>
      <div style="font-size:11.5px;color:#4b5563;line-height:1.5;">
        <div><strong>Speed:</strong> ${v.speed}</div>
        <div><strong>Flag:</strong> ${v.flag}</div>
        <div><strong>Fuel Rate:</strong> ${v.consumptionLabel}</div>
        <div style="margin-top:4px;color:#6b7280;font-size:11px;line-height:1.35;">${addr}</div>
      </div>
    </div>
  `;
};

const CommandCenterMapbox: React.FC<CommandCenterMapboxProps> = ({
  vehicles,
  geofences,
  showGeofences,
  mapStyle,
  selectedVehicleId,
  onSelectVehicle,
  fitFleetTrigger,
  isFullscreen,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const styleLoadedRef = useRef<boolean>(false);
  const currentStyleRef = useRef<MapStyle>(mapStyle);
  const [is3D, setIs3D] = useState(true);

  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const prevStateRef = useRef<Map<string, { lat: number; lng: number; bearing: number }>>(new Map());
  const animRafRef = useRef<number | null>(null);
  const initialFitDoneRef = useRef<boolean>(false);

  const geofencesRef = useRef(geofences);
  const showGeofencesRef = useRef(showGeofences);
  geofencesRef.current = geofences;
  showGeofencesRef.current = showGeofences;

  const syncGeofenceLayers = (map: mapboxgl.Map) => {
    if (!styleLoadedRef.current) return;
    const fc = showGeofencesRef.current
      ? buildGeofencesGeoJson(geofencesRef.current)
      : { type: 'FeatureCollection' as const, features: [] };

    const src = map.getSource('cc-geofences') as mapboxgl.GeoJSONSource | undefined;
    if (src) {
      src.setData(fc as any);
      return;
    }

    map.addSource('cc-geofences', { type: 'geojson', data: fc as any });
    map.addLayer({
      id: 'cc-geofences-fill',
      type: 'fill',
      source: 'cc-geofences',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': 0.14,
      },
    });
    map.addLayer({
      id: 'cc-geofences-line',
      type: 'line',
      source: 'cc-geofences',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 2,
      },
    });

    map.on('click', 'cc-geofences-fill', (e) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      const p = f.properties as any;
      new mapboxgl.Popup({ offset: 12 })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-size:12px;color:#111827;"><strong>${p.name}</strong><div>${p.zoneCategory} Zone${p.radiusKm ? ` • ${p.radiusKm} km` : ''}</div></div>`,
        )
        .addTo(map);
    });
  };

  // Initialize Mapbox GL JS instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: MAPBOX_STYLES[mapStyle].styleUrl,
      center: [3.3792, 6.5244],
      zoom: 11,
      pitch: 42,
      bearing: 0,
      antialias: true,
    });

    map.on('style.load', () => {
      styleLoadedRef.current = true;
      ensure3DBuildingsLayer(map);
      syncGeofenceLayers(map);
    });

    mapRef.current = map;
    return () => {
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
    };
  }, []);

  // Switch Mapbox style smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentStyleRef.current === mapStyle) return;
    currentStyleRef.current = mapStyle;
    styleLoadedRef.current = false;
    map.setStyle(MAPBOX_STYLES[mapStyle].styleUrl);
  }, [mapStyle]);

  // Keep geofence overlay synchronized
  useEffect(() => {
    if (mapRef.current && styleLoadedRef.current) {
      syncGeofenceLayers(mapRef.current);
    }
  }, [geofences, showGeofences]);

  // Resize cleanly when fullscreen toggles
  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.resize(), 220);
    return () => clearTimeout(t);
  }, [isFullscreen]);

  // Toggle 2D/3D camera tilt
  useEffect(() => {
    mapRef.current?.easeTo({ pitch: is3D ? 45 : 0, duration: 450 });
  }, [is3D]);

  // Smoothly animate vehicles between telemetry updates & sync DOM markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentIds = new Set(vehicles.map((v) => v.id));
    for (const [id, marker] of markersRef.current.entries()) {
      if (!currentIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
        prevStateRef.current.delete(id);
      }
    }

    const animations: Array<{
      marker: mapboxgl.Marker;
      fromLat: number;
      fromLng: number;
      toLat: number;
      toLng: number;
      fromBearing: number;
      toBearing: number;
    }> = [];

    for (const v of vehicles) {
      const prev = prevStateRef.current.get(v.id);
      const movedEnoughForBearing = prev
        ? Math.abs(prev.lat - v.displayLat) > 0.00003 || Math.abs(prev.lng - v.displayLng) > 0.00003
        : false;
      const hasExplicitHeading = typeof v.heading === 'number' && Number.isFinite(v.heading);
      const nextBearing = hasExplicitHeading
        ? v.heading!
        : prev && movedEnoughForBearing
          ? computeBearingDeg(prev.lat, prev.lng, v.displayLat, v.displayLng, prev.bearing)
          : prev?.bearing ?? 0;
      const isSelected = selectedVehicleId === v.id;

      let marker = markersRef.current.get(v.id);
      if (!marker) {
        const el = createVehicleMarkerDom(v, nextBearing, isSelected);
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onSelectVehicle(v.id);
        });
        const popup = new mapboxgl.Popup({ offset: 26, closeButton: true }).setHTML(buildPopupHtml(v));
        marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
          .setLngLat([v.displayLng, v.displayLat])
          .setPopup(popup)
          .addTo(map);
        markersRef.current.set(v.id, marker);
      } else {
        const willAnimate = Boolean(
          prev && (Math.abs(prev.lat - v.displayLat) > 1e-6 || Math.abs(prev.lng - v.displayLng) > 1e-6),
        );
        const freshEl = createVehicleMarkerDom(v, willAnimate ? prev!.bearing : nextBearing, isSelected);
        const existingEl = marker.getElement();
        existingEl.innerHTML = freshEl.innerHTML;
        existingEl.style.zIndex = isSelected ? '20' : '5';
        marker.getPopup()?.setHTML(buildPopupHtml(v));

        if (willAnimate && prev) {
          animations.push({
            marker,
            fromLat: prev.lat,
            fromLng: prev.lng,
            toLat: v.displayLat,
            toLng: v.displayLng,
            fromBearing: prev.bearing,
            toBearing: nextBearing,
          });
        } else {
          marker.setLngLat([v.displayLng, v.displayLat]);
        }
      }

      prevStateRef.current.set(v.id, { lat: v.displayLat, lng: v.displayLng, bearing: nextBearing });
    }

    if (animations.length > 0) {
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      const t0 = performance.now();
      const DURATION = 2800;
      const tick = (now: number) => {
        const progress = Math.min(1, (now - t0) / DURATION);
        const ease = 1 - Math.pow(1 - progress, 3);
        for (const item of animations) {
          const curLat = item.fromLat + (item.toLat - item.fromLat) * ease;
          const curLng = item.fromLng + (item.toLng - item.fromLng) * ease;
          const curAng = interpolateAngleDeg(item.fromBearing, item.toBearing, ease);
          item.marker.setLngLat([curLng, curLat]);
          const rot = item.marker.getElement().querySelector<HTMLElement>('.cc-mb-rotator');
          if (rot) rot.style.transform = `rotate(${curAng}deg)`;
        }
        if (progress < 1) {
          animRafRef.current = requestAnimationFrame(tick);
        }
      };
      animRafRef.current = requestAnimationFrame(tick);
    }

    // Initial auto-fit across fleet once coordinates appear
    if (!initialFitDoneRef.current && vehicles.length > 0) {
      initialFitDoneRef.current = true;
      if (vehicles.length === 1) {
        map.flyTo({ center: [vehicles[0]!.displayLng, vehicles[0]!.displayLat], zoom: 14, pitch: is3D ? 45 : 0 });
      } else {
        const bounds = new mapboxgl.LngLatBounds();
        vehicles.forEach((v) => bounds.extend([v.displayLng, v.displayLat]));
        map.fitBounds(bounds, { padding: 70, maxZoom: 14, duration: 850 });
      }
    }
  }, [vehicles, selectedVehicleId, onSelectVehicle, is3D]);

  // Fly smoothly to selected vehicle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedVehicleId) return;
    const target = vehicles.find((v) => v.id === selectedVehicleId);
    if (target) {
      map.flyTo({
        center: [target.displayLng, target.displayLat],
        zoom: Math.max(map.getZoom(), 15),
        pitch: is3D ? 48 : 0,
        duration: 900,
      });
    }
  }, [selectedVehicleId]);

  // Fit All fleet trigger
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitFleetTrigger === 0 || vehicles.length === 0) return;
    if (vehicles.length === 1) {
      map.flyTo({ center: [vehicles[0]!.displayLng, vehicles[0]!.displayLat], zoom: 14, pitch: is3D ? 45 : 0 });
      return;
    }
    const bounds = new mapboxgl.LngLatBounds();
    vehicles.forEach((v) => bounds.extend([v.displayLng, v.displayLat]));
    map.fitBounds(bounds, { padding: 70, maxZoom: 14, pitch: is3D ? 30 : 0, duration: 800 });
  }, [fitFleetTrigger]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* Bottom-right Dark Glass Controls (Zoom + 3D Camera) */}
      <div
        className="absolute bottom-8 right-3 z-[1100] flex flex-col bg-[#111318]/95 backdrop-blur-sm border border-[#3A3F4D] rounded-lg shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setIs3D((prev) => !prev)}
          title={is3D ? 'Switch to 2D top-down view' : 'Switch to 3D Uber-style perspective'}
          className={`w-8 h-8 flex items-center justify-center text-[10px] font-black transition-colors border-b border-[#2A2E39] cursor-pointer ${
            is3D ? 'text-orange-400 bg-[#1E2330]' : 'text-gray-300 hover:text-white hover:bg-[#1E2330]'
          }`}
        >
          {is3D ? '3D' : '2D'}
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-8 h-8 flex items-center justify-center text-gray-200 hover:text-white hover:bg-[#1E2330] transition-colors border-b border-[#2A2E39] cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          title="Zoom out"
          aria-label="Zoom out"
          className="w-8 h-8 flex items-center justify-center text-gray-200 hover:text-white hover:bg-[#1E2330] transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 12h14" />
          </svg>
        </button>
      </div>

      <style>{`
        @keyframes ccMbPulse {
          0% { transform: scale(0.85); opacity: 0.9; }
          70% { transform: scale(1.3); opacity: 0.15; }
          100% { transform: scale(1.35); opacity: 0; }
        }
        .mapboxgl-popup-content {
          border-radius: 12px !important;
          padding: 10px 12px !important;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.4) !important;
        }
      `}</style>
    </div>
  );
};

export default CommandCenterMapbox;
