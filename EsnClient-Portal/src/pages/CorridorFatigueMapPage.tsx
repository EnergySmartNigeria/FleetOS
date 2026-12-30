import React, { useEffect, useRef, useState, useCallback } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Flame, Moon, RefreshCw, MapPin, Navigation, AlertTriangle } from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import api from '@/services/api';
import { MAPBOX_STYLES, MAPBOX_TOKEN, type MapStyle } from '@/config/mapTiles';

interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  weight: number;
  pingCount?: number;
  eventCount?: number;
  avgSpeedKmh: number;
  peakHourWat: string;
  corridor: string;
  state: string;
  source: 'YOUR_FLEET' | 'NATIONAL_BENCHMARK';
  riskLevel: 'HIGH' | 'MODERATE';
  note?: string;
}

interface HotspotRow {
  id: string;
  type: 'CONGESTION' | 'FATIGUE' | 'BOTH';
  corridor: string;
  state: string;
  lat: number;
  lng: number;
  avgSpeedKmh: number;
  eventCount: number;
  peakHourWat: string;
  source: 'YOUR_FLEET' | 'NATIONAL_BENCHMARK';
  riskLevel: 'HIGH' | 'MODERATE';
}

interface CorridorFatigueResponse {
  generatedAt: string;
  windowDays: number;
  summary: {
    vehiclesMonitored: number;
    totalTelemetryPings: number;
    heavyCrawlSharePct: number;
    fleetCongestionZones: number;
    fleetNightFatigueEvents: number;
    fleetFatigueZones: number;
    nationalCorridorsMapped: number;
    topCongestedCorridor: string;
    topFatigueZone: string;
  };
  congestionPoints: MapPoint[];
  fatiguePoints: MapPoint[];
  hotspots: HotspotRow[];
}

const NIGERIA_PRESETS: Array<{ id: string; label: string; center: [number, number]; zoom: number }> = [
  { id: 'all', label: 'All Nigeria', center: [8.1, 8.9], zoom: 5.5 },
  { id: 'lagos', label: 'Lagos Metro', center: [3.42, 6.52], zoom: 10.5 },
  { id: 'lag-ibd', label: 'Lagos–Ibadan', center: [3.55, 6.82], zoom: 9.2 },
  { id: 'ph', label: 'Port Harcourt–Aba', center: [7.08, 4.88], zoom: 9.8 },
  { id: 'abj', label: 'Abuja–Kaduna', center: [7.46, 9.45], zoom: 8.2 },
  { id: 'se', label: 'Onitsha–Benin', center: [6.4, 6.32], zoom: 8.5 },
];

const CorridorFatigueMapPage: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [days, setDays] = useState<number>(30);
  const [layerMode, setLayerMode] = useState<'BOTH' | 'CONGESTION' | 'FATIGUE'>('BOTH');
  const [mapStyle, setMapStyle] = useState<MapStyle>('dark');
  const [activePreset, setActivePreset] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CorridorFatigueResponse | null>(null);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);

  const loadData = useCallback(async (windowDays: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/client/research-lab/corridor-fatigue-map?days=${windowDays}`);
      const payload = (res.data?.data || res.data) as CorridorFatigueResponse;
      setData(payload);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not load Nigeria corridor congestion & fatigue telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(days);
  }, [days, loadData]);

  // Initialize Mapbox GL Nigerian map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;

    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: MAPBOX_STYLES[mapStyle].styleUrl,
      center: [8.1, 8.9],
      zoom: 5.5,
      pitch: 18,
      attributionControl: false,
    });

    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new mapboxgl.FullscreenControl(), 'top-right');

    map.on('load', () => {
      map.resize();
      setMapReady(true);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Switch Mapbox style cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    setMapReady(false);
    map.setStyle(MAPBOX_STYLES[mapStyle].styleUrl);
    map.once('style.load', () => {
      setMapReady(true);
    });
  }, [mapStyle]);

  // Render Congestion Heatmap & Night-Shift Fatigue Zones layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data) return;

    const congGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: (data.congestionPoints || []).map((p) => ({
        type: 'Feature',
        properties: {
          id: p.id,
          weight: p.weight,
          corridor: p.corridor,
          state: p.state,
          avgSpeedKmh: p.avgSpeedKmh,
          peakHourWat: p.peakHourWat,
          source: p.source === 'YOUR_FLEET' ? 'Your Fleet Telemetry' : 'National Corridor Benchmark',
          riskLevel: p.riskLevel,
          kind: 'Corridor Congestion (<18 km/h)',
          count: p.pingCount ?? 0,
        },
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      })),
    };

    const fatGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: (data.fatiguePoints || []).map((p) => ({
        type: 'Feature',
        properties: {
          id: p.id,
          weight: p.weight,
          corridor: p.corridor,
          state: p.state,
          avgSpeedKmh: p.avgSpeedKmh,
          peakHourWat: p.peakHourWat,
          source: p.source === 'YOUR_FLEET' ? 'Your Fleet Telemetry' : 'National Corridor Benchmark',
          riskLevel: p.riskLevel,
          kind: 'Night-Shift Fatigue Zone (22:00–05:00 WAT)',
          count: p.eventCount ?? 0,
        },
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      })),
    };

    const upsertSource = (id: string, geojson: GeoJSON.FeatureCollection) => {
      const existing = map.getSource(id) as mapboxgl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(geojson);
      } else {
        map.addSource(id, { type: 'geojson', data: geojson });
      }
    };

    upsertSource('esn-congestion-src', congGeoJson);
    upsertSource('esn-fatigue-src', fatGeoJson);

    if (!map.getLayer('esn-congestion-heat')) {
      map.addLayer({
        id: 'esn-congestion-heat',
        type: 'heatmap',
        source: 'esn-congestion-src',
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0, 0.2, 1, 1],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 0.85, 11, 2.2],
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(249,115,22,0)',
            0.25, 'rgba(251,191,36,0.55)',
            0.55, 'rgba(249,115,22,0.82)',
            0.85, 'rgba(220,38,38,0.95)',
            1, '#991b1b',
          ],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 24, 9, 44, 13, 60],
          'heatmap-opacity': 0.85,
        },
      });
    }

    if (!map.getLayer('esn-fatigue-heat')) {
      map.addLayer({
        id: 'esn-fatigue-heat',
        type: 'heatmap',
        source: 'esn-fatigue-src',
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0, 0.2, 1, 1],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 0.9, 11, 2.3],
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(99,102,241,0)',
            0.25, 'rgba(129,140,248,0.55)',
            0.55, 'rgba(139,92,246,0.82)',
            0.85, 'rgba(192,38,211,0.92)',
            1, '#701a75',
          ],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 26, 9, 46, 13, 62],
          'heatmap-opacity': 0.82,
        },
      });
    }

    if (!map.getLayer('esn-congestion-dots')) {
      map.addLayer({
        id: 'esn-congestion-dots',
        type: 'circle',
        source: 'esn-congestion-src',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 5, 10, 9],
          'circle-color': '#f97316',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.9,
        },
      });
    }

    if (!map.getLayer('esn-fatigue-dots')) {
      map.addLayer({
        id: 'esn-fatigue-dots',
        type: 'circle',
        source: 'esn-fatigue-src',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 5, 10, 9],
          'circle-color': '#a855f7',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.9,
        },
      });
    }

    const showCong = layerMode === 'BOTH' || layerMode === 'CONGESTION';
    const showFat = layerMode === 'BOTH' || layerMode === 'FATIGUE';
    map.setLayoutProperty('esn-congestion-heat', 'visibility', showCong ? 'visible' : 'none');
    map.setLayoutProperty('esn-congestion-dots', 'visibility', showCong ? 'visible' : 'none');
    map.setLayoutProperty('esn-fatigue-heat', 'visibility', showFat ? 'visible' : 'none');
    map.setLayoutProperty('esn-fatigue-dots', 'visibility', showFat ? 'visible' : 'none');

    const handlePointClick = (e: mapboxgl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f || !f.properties || f.geometry.type !== 'Point') return;
      const p: any = f.properties;
      const coords = (f.geometry as GeoJSON.Point).coordinates as [number, number];
      new mapboxgl.Popup({ offset: 12 })
        .setLngLat(coords)
        .setHTML(`
          <div style="font-family:Inter,sans-serif;font-size:12px;color:#0f172a;min-width:210px;">
            <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:${String(p.kind).includes('Fatigue') ? '#7e22ce' : '#ea580c'};">${p.kind}</div>
            <div style="font-weight:800;font-size:13px;margin:2px 0;">${p.corridor}</div>
            <div style="color:#475569;font-size:11px;">State: <strong>${p.state}</strong> · Source: <strong>${p.source}</strong></div>
            <div style="margin-top:6px;display:flex;justify-content:space-between;font-size:11px;border-top:1px solid #e2e8f0;padding-top:5px;">
              <span>Avg Speed: <strong>${p.avgSpeedKmh} km/h</strong></span>
              <span>Peak: <strong>${p.peakHourWat}</strong></span>
            </div>
          </div>
        `)
        .addTo(map);
    };

    map.off('click', 'esn-congestion-dots', handlePointClick);
    map.off('click', 'esn-fatigue-dots', handlePointClick);
    map.on('click', 'esn-congestion-dots', handlePointClick);
    map.on('click', 'esn-fatigue-dots', handlePointClick);
  }, [mapReady, data, layerMode]);

  const flyToLocation = (lng: number, lat: number, zoom: number, presetId?: string, hotspotId?: string) => {
    if (presetId) setActivePreset(presetId);
    if (hotspotId) setSelectedHotspotId(hotspotId);
    mapRef.current?.flyTo({ center: [lng, lat], zoom, speed: 1.35, curve: 1.2 });
  };

  const s = data?.summary;

  return (
    <DashboardLayout>
      <PageHeader />
      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-7xl mx-auto space-y-5 pb-10">
        {/* Header */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
                Nigeria Commercial Freight &amp; Safety Intelligence
              </div>
              <h1 className="text-xl font-extrabold text-gray-900 mt-0.5">
                Corridor Congestion Heatmaps &amp; Night-Shift Fatigue Zones
              </h1>
              <p className="text-xs text-gray-500 mt-0.5 max-w-3xl">
                Live Nigerian Mapbox heatmap combining your fleet&apos;s IoT GPS crawl telemetry (&lt;18 km/h) and late-night driving exposure (22:00–05:00 WAT) with national commercial corridor benchmarks.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {([7, 30, 90] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    days === d
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {d}D
                </button>
              ))}
              <button
                type="button"
                onClick={() => loadData(days)}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* Plain-English Executive Brief */}
          <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-4 space-y-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-orange-700">
              Executive Brief · How to Read This Map
            </div>
            <p className="text-xs text-gray-800 leading-relaxed">
              <strong>Amber/Red Heat Zones</strong> mark heavy traffic crawl corridors (&lt;18 km/h) where stop-start idling burns excess PMS/AGO fuel. <strong>Violet/Magenta Heat Zones</strong> highlight <strong>Night-Shift Fatigue Corridors (22:00–05:00 WAT)</strong> where overnight long-haul driving concentrates accident and drowsiness risk. Click any glowing hotspot or table row below to inspect speed, peak WAT risk hours, and jump directly to that corridor.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50">
              <div className="text-[10px] font-bold uppercase text-gray-500">Heavy Crawl Share</div>
              <div className="text-xl font-extrabold text-orange-600 mt-0.5">
                {s ? `${s.heavyCrawlSharePct}%` : '--'}
              </div>
              <div className="text-[11px] text-gray-500">Fleet pings &lt;18 km/h</div>
            </div>
            <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50">
              <div className="text-[10px] font-bold uppercase text-gray-500">Night-Shift Activity</div>
              <div className="text-xl font-extrabold text-purple-600 mt-0.5">
                {s ? s.fleetNightFatigueEvents.toLocaleString() : '--'}
              </div>
              <div className="text-[11px] text-gray-500">22:00–05:00 WAT pings</div>
            </div>
            <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50">
              <div className="text-[10px] font-bold uppercase text-gray-500">Fleet Congestion Zones</div>
              <div className="text-xl font-extrabold text-gray-900 mt-0.5">
                {s ? s.fleetCongestionZones : '--'}
              </div>
              <div className="text-[11px] text-gray-500">+{s?.nationalCorridorsMapped ?? 12} national corridors</div>
            </div>
            <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50">
              <div className="text-[10px] font-bold uppercase text-gray-500">Top Congestion Corridor</div>
              <div className="text-xs font-extrabold text-gray-900 mt-1 line-clamp-2">
                {s?.topCongestedCorridor || 'Lagos – Ibadan Expressway'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50">
              <div className="text-[10px] font-bold uppercase text-gray-500">Top Night-Fatigue Zone</div>
              <div className="text-xs font-extrabold text-purple-700 mt-1 line-clamp-2">
                {s?.topFatigueZone || 'Shagamu – Ore – Benin Highway'}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Nigerian Mapbox GL Panel */}
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
            {/* Layer Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLayerMode('BOTH')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  layerMode === 'BOTH'
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                Both Layers
              </button>
              <button
                type="button"
                onClick={() => setLayerMode('CONGESTION')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 ${
                  layerMode === 'CONGESTION'
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                <Flame className="w-3.5 h-3.5" /> Congestion Heatmap
              </button>
              <button
                type="button"
                onClick={() => setLayerMode('FATIGUE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 ${
                  layerMode === 'FATIGUE'
                    ? 'bg-purple-600 text-white border-purple-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                <Moon className="w-3.5 h-3.5" /> Night-Shift Fatigue Zones
              </button>
            </div>

            {/* Nigerian Corridor Quick-Jump */}
            <div className="flex flex-wrap items-center gap-1.5">
              {NIGERIA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => flyToLocation(p.center[0], p.center[1], p.zoom, p.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                    activePreset === p.id
                      ? 'bg-orange-50 text-orange-700 border-orange-300'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <select
                value={mapStyle}
                onChange={(e) => setMapStyle(e.target.value as MapStyle)}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold border border-gray-200 bg-white text-gray-700"
              >
                <option value="dark">Dark Map</option>
                <option value="street">Streets</option>
                <option value="satellite">Satellite</option>
              </select>
            </div>
          </div>

          <div className="relative w-full h-[500px]">
            <div ref={mapContainerRef} className="w-full h-full" />

            {/* Floating Legend */}
            <div className="absolute bottom-4 left-4 bg-gray-950/90 text-white border border-gray-700 rounded-xl p-3 text-[11px] space-y-1.5 pointer-events-none">
              <div className="font-extrabold uppercase tracking-wider text-gray-300 text-[10px]">Heatmap Legend</div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-gradient-to-r from-amber-400 via-orange-500 to-red-600 inline-block" />
                <span>Corridor Congestion (&lt;18 km/h crawl)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-gradient-to-r from-indigo-400 via-purple-500 to-fuchsia-600 inline-block" />
                <span>Night-Shift Fatigue Zone (22:00–05:00 WAT)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Ranked Hotspots Table */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-gray-900">
                Ranked Congestion Corridors &amp; Night-Shift Fatigue Hotspots
              </h2>
              <p className="text-xs text-gray-500">Click any corridor to fly directly to it on the Nigerian map.</p>
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[10.5px] uppercase text-gray-500">
                  <th className="py-2.5 px-3 font-bold">Corridor / Zone</th>
                  <th className="py-2.5 px-3 font-bold">State</th>
                  <th className="py-2.5 px-3 font-bold">Zone Type</th>
                  <th className="py-2.5 px-3 font-bold">Avg Speed</th>
                  <th className="py-2.5 px-3 font-bold">Peak Risk Window</th>
                  <th className="py-2.5 px-3 font-bold">Source</th>
                  <th className="py-2.5 px-3 font-bold text-right">Map</th>
                </tr>
              </thead>
              <tbody>
                {(data?.hotspots || []).map((h) => (
                  <tr
                    key={h.id}
                    onClick={() => flyToLocation(h.lng, h.lat, 11.2, undefined, h.id)}
                    className={`border-b border-gray-100 cursor-pointer hover:bg-orange-50/50 ${
                      selectedHotspotId === h.id ? 'bg-orange-50/80' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-bold text-gray-900 flex items-center gap-1.5">
                      <MapPin className={`w-3.5 h-3.5 shrink-0 ${h.type === 'FATIGUE' ? 'text-purple-600' : 'text-orange-600'}`} />
                      {h.corridor}
                    </td>
                    <td className="py-2.5 px-3 text-gray-600">{h.state}</td>
                    <td className="py-2.5 px-3 font-bold">
                      <span className={h.type === 'FATIGUE' ? 'text-purple-600' : h.type === 'BOTH' ? 'text-red-600' : 'text-orange-600'}>
                        {h.type === 'BOTH' ? 'Congestion + Fatigue' : h.type === 'FATIGUE' ? 'Night-Shift Fatigue' : 'Traffic Congestion'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-gray-800">{h.avgSpeedKmh} km/h</td>
                    <td className="py-2.5 px-3 font-mono text-gray-700">{h.peakHourWat}</td>
                    <td className="py-2.5 px-3 text-gray-600">
                      {h.source === 'YOUR_FLEET' ? `Your Fleet (${h.eventCount} pings)` : 'National Benchmark'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <span className="inline-flex items-center gap-1 text-orange-600 font-bold">
                        <Navigation className="w-3 h-3" /> Locate
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      </main>
    </DashboardLayout>
  );
};

export default CorridorFatigueMapPage;
