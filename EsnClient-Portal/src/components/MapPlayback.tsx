import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Popup, Circle, Polygon, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-rotatedmarker";
import { format } from "date-fns";
import { getSecurityOverview, type GeofenceRecord } from "@/services/securityApi";
import { MAP_TILE_LAYERS as TILE_LAYERS, type MapStyle } from "@/config/mapTiles";

// react-leaflet type definitions are mismatched in this version — cast to any
const AnyMapContainer = MapContainer as React.ComponentType<any>;
const AnyTileLayer = TileLayer as React.ComponentType<any>;
const AnyPolyline = Polyline as React.ComponentType<any>;
const AnyMarker = Marker as React.ComponentType<any>;
const AnyPopup = Popup as React.ComponentType<any>;
const AnyCircle = Circle as React.ComponentType<any>;
const AnyPolygon = Polygon as React.ComponentType<any>;

// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

const createVehicleIcon = () =>
  L.divIcon({
    className: "esn-vehicle-marker-icon",
    html: `
      <div class="esn-car-wrap">
        <div class="esn-speed-pill">
          <span class="esn-speed-dot"></span>
          <span class="esn-speed-text">0 km/h</span>
        </div>
        <div class="esn-car-stage">
          <div class="esn-car-halo"></div>
          <div class="esn-car-rotator">
            <svg width="46" height="46" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" class="esn-car-svg">
              <defs>
                <linearGradient id="esnBodyGrad" x1="18" y1="10" x2="46" y2="54" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#FFFFFF"/>
                  <stop offset="55%" stop-color="#F1F5F9"/>
                  <stop offset="100%" stop-color="#CBD5E1"/>
                </linearGradient>
                <linearGradient id="esnGlassGrad" x1="32" y1="18" x2="32" y2="47" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#1E293B"/>
                  <stop offset="50%" stop-color="#0F172A"/>
                  <stop offset="100%" stop-color="#334155"/>
                </linearGradient>
                <linearGradient id="esnRoofGrad" x1="24" y1="26" x2="40" y2="41" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#FFFFFF"/>
                  <stop offset="100%" stop-color="#E2E8F0"/>
                </linearGradient>
                <linearGradient id="esnBeamGrad" x1="32" y1="13" x2="32" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.72"/>
                  <stop offset="100%" stop-color="#FEF08A" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <!-- Subtle Headlight Cones (toggled when moving/ignition ON) -->
              <g class="esn-headlight-beams" style="opacity:0.85;">
                <path d="M22 14 L15 2 L28 2 L27 14 Z" fill="url(#esnBeamGrad)"/>
                <path d="M37 14 L36 2 L49 2 L42 14 Z" fill="url(#esnBeamGrad)"/>
              </g>
              <!-- Side Mirrors -->
              <path d="M19 25 L14.5 26.8 C13.8 27.1 13.8 28.4 14.7 28.6 L19.2 28.8 Z" fill="#E2E8F0" stroke="#64748B" stroke-width="0.9"/>
              <path d="M45 25 L49.5 26.8 C50.2 27.1 50.2 28.4 49.3 28.6 L44.8 28.8 Z" fill="#E2E8F0" stroke="#64748B" stroke-width="0.9"/>
              <!-- Main Sculpted Chassis -->
              <rect x="19" y="10" width="26" height="44" rx="11" fill="url(#esnBodyGrad)" stroke="#475569" stroke-width="1.35"/>
              <!-- Hood Creases -->
              <path d="M24 14 L25.5 21" stroke="#CBD5E1" stroke-width="1" stroke-linecap="round"/>
              <path d="M40 14 L38.5 21" stroke="#CBD5E1" stroke-width="1" stroke-linecap="round"/>
              <!-- Panoramic Cabin Glass -->
              <path d="M22.5 24 C23.5 19.5 27 18.2 32 18.2 C37 18.2 40.5 19.5 41.5 24 L40.6 44.5 C39.8 47.4 36.5 48.2 32 48.2 C27.5 48.2 24.2 47.4 23.4 44.5 Z" fill="url(#esnGlassGrad)"/>
              <!-- Roof Panel -->
              <rect x="24.5" y="26.5" width="15" height="14.5" rx="4" fill="url(#esnRoofGrad)" stroke="#94A3B8" stroke-width="0.7"/>
              <!-- Windshield Glint -->
              <path d="M25.5 21.3 C28 20.3 36 20.3 38.5 21.3" stroke="#94A3B8" stroke-width="1" stroke-linecap="round" opacity="0.55"/>
              <!-- LED Headlights -->
              <path d="M22 12.2 C23.5 11.2 25.5 11.2 26.8 12.2" stroke="#FEF08A" stroke-width="2" stroke-linecap="round"/>
              <path d="M37.2 12.2 C38.5 11.2 40.5 11.2 42 12.2" stroke="#FEF08A" stroke-width="2" stroke-linecap="round"/>
              <!-- LED Taillights / Brake Glow -->
              <rect class="esn-brakelights" x="21.5" y="51.2" width="6.5" height="2" rx="1" fill="#EF4444"/>
              <rect class="esn-brakelights" x="36" y="51.2" width="6.5" height="2" rx="1" fill="#EF4444"/>
            </svg>
          </div>
        </div>
      </div>
    `,
    iconSize: [96, 86],
    iconAnchor: [48, 52],
  });

const startPinIcon = L.divIcon({
  className: "custom-pin-icon",
  html: `<div style="width:22px;height:22px;border-radius:9999px;background:#16a34a;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:900;">A</div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const endPinIcon = L.divIcon({
  className: "custom-pin-icon",
  html: `<div style="width:22px;height:22px;border-radius:9999px;background:#dc2626;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:900;">B</div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const createStopIcon = (isIdle: boolean) =>
  L.divIcon({
    className: "custom-stop-icon",
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:${isIdle ? "#f59e0b" : "#334155"};border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:9px;font-weight:900;">${isIdle ? "I" : "P"}</div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });

const createOverspeedIcon = (speed: number, index: number, isActive = false) =>
  L.divIcon({
    className: "custom-overspeed-icon",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div style="display:inline-flex;align-items:center;gap:4px;background:${isActive ? "#991b1b" : "#dc2626"};color:#fff;border:2px solid #fff;border-radius:999px;padding:3px 8px;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 4px 12px rgba(220,38,38,0.55);${isActive ? "transform:scale(1.1);" : ""}">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:999px;background:#fef08a;color:#991b1b;font-size:9px;font-weight:900;">!</span>
          <span>#${index + 1} · ${Math.round(speed)} km/h</span>
        </div>
        <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #dc2626;margin-top:-1px;filter:drop-shadow(0 2px 2px rgba(0,0,0,0.3));"></div>
        <div style="width:10px;height:10px;border-radius:999px;background:#dc2626;border:2px solid #fff;box-shadow:0 0 0 4px rgba(220,38,38,0.3);margin-top:1px;"></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

const haversineKm = (a: [number, number], b: [number, number]): number => {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

const parseCircleGeom = (geom: string): [number, number] | null => {
  const parts = (geom || "").split(",").map((s) => parseFloat(s.trim()));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return [parts[0] as number, parts[1] as number];
};

const parsePolygonGeom = (geom: string): Array<[number, number]> =>
  (geom || "")
    .split("#")
    .map((p) => p.split(",").map((s) => parseFloat(s.trim())))
    .filter((p) => p.length === 2 && !Number.isNaN(p[0]) && !Number.isNaN(p[1])) as Array<[number, number]>;

interface Point {
  lat: number;
  lng: number;
  gpsTime: string;
  direction: number;
  gpsSpeed: number;
  ignition: string;
}

interface MapPlaybackProps {
  points: Point[];
  speedLimit?: number;
  onProgress?: (index: number) => void;
}

const VehicleMarker = ({
  position,
  rotationAngle,
  speed,
  ignition,
}: {
  position: [number, number];
  rotationAngle: number;
  speed: number;
  ignition: string;
}) => {
  const markerRef = useRef<any>(null);
  const icon = useMemo(() => createVehicleIcon(), []);

  useEffect(() => {
    const el = markerRef.current?.getElement?.() as HTMLElement | null;
    if (!el) return;

    const rotator = el.querySelector<HTMLElement>(".esn-car-rotator");
    if (rotator) {
      rotator.style.transform = `rotate(${rotationAngle}deg)`;
    }

    const roundedSpeed = Math.round(Number(speed || 0));
    const isMoving = roundedSpeed >= 2;
    const isOverspeed = roundedSpeed > 90;
    const isIdle = !isMoving && ignition === "ON";

    const statusColor = isOverspeed
      ? "#ef4444"
      : isMoving
        ? "#10b981"
        : isIdle
          ? "#f59e0b"
          : "#64748b";

    const halo = el.querySelector<HTMLElement>(".esn-car-halo");
    if (halo) {
      halo.style.setProperty("--halo-color", statusColor);
      halo.style.opacity = isMoving || isIdle ? "1" : "0.35";
    }

    const dot = el.querySelector<HTMLElement>(".esn-speed-dot");
    if (dot) dot.style.background = statusColor;

    const label = el.querySelector<HTMLElement>(".esn-speed-text");
    if (label) {
      label.textContent = isMoving ? `${roundedSpeed} km/h` : isIdle ? "IDLE" : "PARKED";
    }

    const beams = el.querySelector<HTMLElement>(".esn-headlight-beams");
    if (beams) {
      beams.style.opacity = isMoving ? "0.9" : isIdle ? "0.4" : "0";
    }

    el.querySelectorAll<HTMLElement>(".esn-brakelights").forEach((bl: HTMLElement) => {
      bl.style.filter = !isMoving && ignition === "ON" ? "drop-shadow(0 0 4px #ef4444)" : "none";
      bl.style.opacity = !isMoving && ignition !== "ON" ? "0.45" : "1";
    });
  }, [rotationAngle, speed, ignition, position]);

  return <AnyMarker position={position} icon={icon} ref={markerRef} zIndexOffset={1000} />;
};

const MapBoundsAndFollow = ({
  allCoords,
  currentPos,
  followCar,
  isFullscreen,
  fitTrigger,
  focusCoord,
}: {
  allCoords: [number, number][];
  currentPos: [number, number];
  followCar: boolean;
  isFullscreen: boolean;
  fitTrigger: number;
  focusCoord: { pos: [number, number]; nonce: number } | null;
}) => {
  const map = useMap();
  const fittedRef = useRef(false);

  const fitAll = () => {
    map.invalidateSize();
    if (allCoords.length > 1) {
      const bounds = L.latLngBounds(allCoords);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
      }
    } else if (allCoords.length === 1 && allCoords[0]) {
      map.setView(allCoords[0], 15);
    }
  };

  useEffect(() => {
    fittedRef.current = false;
  }, [allCoords]);

  useEffect(() => {
    const timer = setTimeout(fitAll, 220);
    return () => clearTimeout(timer);
  }, [isFullscreen, fitTrigger, map]);

  useEffect(() => {
    if (!fittedRef.current && allCoords.length > 0) {
      fittedRef.current = true;
      setTimeout(fitAll, 60);
    }
  }, [allCoords, map]);

  useEffect(() => {
    if (focusCoord && focusCoord.pos[0] !== 0 && focusCoord.pos[1] !== 0) {
      map.flyTo(focusCoord.pos, Math.max(map.getZoom(), 16), { duration: 0.6 });
    }
  }, [focusCoord, map]);

  useEffect(() => {
    if (followCar && currentPos[0] !== 0 && currentPos[1] !== 0) {
      const bounds = map.getBounds();
      if (!bounds.pad(-0.15).contains(currentPos)) {
        map.panTo(currentPos, { animate: true, duration: 0.35 });
      }
    }
  }, [currentPos, followCar, map]);

  return null;
};

export default function MapPlayback({ points, speedLimit: initialSpeedLimit = 90, onProgress }: MapPlaybackProps) {
  const [speedLimit, setSpeedLimit] = useState<number>(initialSpeedLimit);
  const [activeOverspeedIdx, setActiveOverspeedIdx] = useState<number | null>(null);
  const [focusCoord, setFocusCoord] = useState<{ pos: [number, number]; nonce: number } | null>(null);
  const validPoints = useMemo(
    () => (points || []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0)),
    [points]
  );

  const allCoords = useMemo<[number, number][]>(
    () => validPoints.map((p) => [p.lat, p.lng]),
    [validPoints]
  );

  // Precompute cumulative distance (km), speed-colored segments, stops/idling, and overspeed peaks
  const analytics = useMemo(() => {
    const cumDist: number[] = [0];
    let maxSpeed = 0;
    let speedSum = 0;
    let movingSamples = 0;

    for (let i = 0; i < validPoints.length; i++) {
      const pt = validPoints[i]!;
      const spd = Number(pt.gpsSpeed || 0);
      if (spd > maxSpeed) maxSpeed = spd;
      if (spd > 2) {
        speedSum += spd;
        movingSamples++;
      }
      if (i > 0) {
        const prev = validPoints[i - 1]!;
        const seg = haversineKm([prev.lat, prev.lng], [pt.lat, pt.lng]);
        cumDist.push((cumDist[i - 1] || 0) + (seg < 25 ? seg : 0));
      }
    }

    // Speed-colored polyline chunks (merge consecutive segments of same color band)
    const speedSegments: Array<{ color: string; positions: [number, number][] }> = [];
    const bandColor = (spd: number) => (spd > speedLimit ? "#ef4444" : spd >= 60 ? "#f59e0b" : "#10b981");
    for (let i = 1; i < validPoints.length; i++) {
      const prev = validPoints[i - 1]!;
      const cur = validPoints[i]!;
      const color = bandColor(Math.max(Number(prev.gpsSpeed || 0), Number(cur.gpsSpeed || 0)));
      const last = speedSegments[speedSegments.length - 1];
      if (last && last.color === color) {
        last.positions.push([cur.lat, cur.lng]);
      } else {
        speedSegments.push({ color, positions: [[prev.lat, prev.lng], [cur.lat, cur.lng]] });
      }
    }

    // Detect stops & idling clusters (< 2 km/h for >= 3 minutes)
    const stops: Array<{
      lat: number;
      lng: number;
      startTime: string;
      endTime: string;
      durationMin: number;
      isIdle: boolean;
    }> = [];
    let stopStartIdx: number | null = null;
    for (let i = 0; i < validPoints.length; i++) {
      const spd = Number(validPoints[i]!.gpsSpeed || 0);
      const isStopped = spd < 2;
      if (isStopped && stopStartIdx === null) {
        stopStartIdx = i;
      } else if ((!isStopped || i === validPoints.length - 1) && stopStartIdx !== null) {
        const endIdx = isStopped ? i : i - 1;
        const startPt = validPoints[stopStartIdx]!;
        const endPt = validPoints[endIdx]!;
        const t0 = new Date(startPt.gpsTime).getTime();
        const t1 = new Date(endPt.gpsTime).getTime();
        const durationMin = !isNaN(t0) && !isNaN(t1) ? Math.round((t1 - t0) / 60000) : 0;
        if (durationMin >= 3) {
          const idleSamples = validPoints.slice(stopStartIdx, endIdx + 1).filter((p) => p.ignition === "ON").length;
          stops.push({
            lat: startPt.lat,
            lng: startPt.lng,
            startTime: startPt.gpsTime,
            endTime: endPt.gpsTime,
            durationMin,
            isIdle: idleSamples > (endIdx - stopStartIdx + 1) / 2,
          });
        }
        stopStartIdx = null;
      }
    }

    // Detect overspeed events (> speedLimit km/h) with exact peak pin, route stretch, duration & timeline index
    const overspeeds: Array<{
      lat: number;
      lng: number;
      speed: number;
      gpsTime: string;
      pointIndex: number;
      startIndex: number;
      endIndex: number;
      durationSec: number;
      segmentCoords: [number, number][];
    }> = [];
    let osStartIdx: number | null = null;
    let peakPt: Point | null = null;
    let peakIdx = 0;

    const flushOverspeed = (endIdx: number) => {
      if (osStartIdx === null || !peakPt) return;
      const startPt = validPoints[osStartIdx]!;
      const endPt = validPoints[endIdx]!;
      const t0 = new Date(startPt.gpsTime).getTime();
      const t1 = new Date(endPt.gpsTime).getTime();
      const durationSec = !isNaN(t0) && !isNaN(t1) ? Math.max(0, Math.round((t1 - t0) / 1000)) : 0;
      const segStart = Math.max(0, osStartIdx - 1);
      const segEnd = Math.min(validPoints.length - 1, endIdx + 1);
      const segmentCoords: [number, number][] = validPoints
        .slice(segStart, segEnd + 1)
        .map((p) => [p.lat, p.lng]);
      overspeeds.push({
        lat: peakPt.lat,
        lng: peakPt.lng,
        speed: Number(peakPt.gpsSpeed),
        gpsTime: peakPt.gpsTime,
        pointIndex: peakIdx,
        startIndex: osStartIdx,
        endIndex: endIdx,
        durationSec,
        segmentCoords,
      });
      osStartIdx = null;
      peakPt = null;
    };

    for (let i = 0; i < validPoints.length; i++) {
      const cur = validPoints[i]!;
      const spd = Number(cur.gpsSpeed || 0);
      if (spd > speedLimit) {
        if (osStartIdx === null) osStartIdx = i;
        if (!peakPt || spd > Number(peakPt.gpsSpeed || 0)) {
          peakPt = cur;
          peakIdx = i;
        }
      } else if (osStartIdx !== null) {
        flushOverspeed(i - 1);
      }
    }
    if (osStartIdx !== null) {
      flushOverspeed(validPoints.length - 1);
    }

    return {
      cumDist,
      totalKm: cumDist[cumDist.length - 1] || 0,
      maxSpeed: Math.round(maxSpeed),
      avgSpeed: movingSamples > 0 ? Math.round(speedSum / movingSamples) : 0,
      speedSegments,
      stops,
      overspeeds: overspeeds.slice(0, 20),
    };
  }, [validPoints, speedLimit]);

  const [currentPos, setCurrentPos] = useState<[number, number]>([
    validPoints[0]?.lat || 0,
    validPoints[0]?.lng || 0,
  ]);
  const [currentDirection, setCurrentDirection] = useState(validPoints[0]?.direction || 0);
  const [path, setPath] = useState<[number, number][]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Map enhancement controls
  const [mapStyle, setMapStyle] = useState<MapStyle>("street");
  const [showSpeedHeatmap, setShowSpeedHeatmap] = useState(true);
  const [showStops, setShowStops] = useState(true);
  const [showOverspeeds, setShowOverspeeds] = useState(true);
  const [showGeofences, setShowGeofences] = useState(false);
  const [geofences, setGeofences] = useState<GeofenceRecord[]>([]);
  const [followCar, setFollowCar] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);

  useEffect(() => {
    getSecurityOverview()
      .then((res) => setGeofences((res.geofences || []).filter((g) => g.isActive)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const indexRef = useRef(0);
  const isPlayingRef = useRef(false);
  const speedRef = useRef(1);
  const animationRef = useRef<number | undefined>(undefined);
  const startTimeRef = useRef<number | null>(null);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  const interpolate = (start: [number, number], end: [number, number], t: number): [number, number] => [
    start[0] + (end[0] - start[0]) * t,
    start[1] + (end[1] - start[1]) * t,
  ];

  const computeBearing = (start: [number, number], end: [number, number], fallback: number) => {
    const dLat = end[0] - start[0];
    const cosLat = Math.cos((start[0] * Math.PI) / 180);
    const dLng = (end[1] - start[1]) * cosLat;
    if (Math.abs(dLat) < 1e-6 && Math.abs(dLng) < 1e-6) return fallback;
    const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
    return (angle + 360) % 360;
  };

  const interpolateAngle = (from: number, to: number, t: number) => {
    const diff = ((to - from + 540) % 360) - 180;
    return (from + diff * t + 360) % 360;
  };

  const animate = () => {
    if (!isPlayingRef.current) return;
    const i = indexRef.current;
    if (i >= validPoints.length - 1) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      return;
    }

    const startPoint = validPoints[i]!;
    const endPoint = validPoints[i + 1]!;
    const start: [number, number] = [startPoint.lat, startPoint.lng];
    const end: [number, number] = [endPoint.lat, endPoint.lng];
    const startBearing =
      startPoint.direction || computeBearing(start, end, 0);
    const targetBearing =
      computeBearing(start, end, endPoint.direction || startBearing);

    const duration = Math.max(80, 600 / speedRef.current);

    const step = (timestamp: number) => {
      if (!isPlayingRef.current) return;
      if (!startTimeRef.current) startTimeRef.current = timestamp;
      const progress = (timestamp - startTimeRef.current) / duration;

      if (progress < 1) {
        const pos = interpolate(start, end, progress);
        setCurrentPos(pos);
        setCurrentDirection(interpolateAngle(startBearing, targetBearing, Math.min(1, progress * 1.6)));
        animationRef.current = requestAnimationFrame(step);
      } else {
        startTimeRef.current = null;
        indexRef.current = i + 1;
        setCurrentIndex(indexRef.current);
        setCurrentPos(end);
        setCurrentDirection(targetBearing);
        setPath(validPoints.slice(0, indexRef.current + 1).map((p) => [p.lat, p.lng]));
        onProgress?.(indexRef.current);
        animate();
      }
    };

    animationRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (isPlaying) {
      if (indexRef.current >= validPoints.length - 1 && validPoints.length > 1) {
        indexRef.current = 0;
        setCurrentIndex(0);
        setCurrentPos([validPoints[0]!.lat, validPoints[0]!.lng]);
        setPath([[validPoints[0]!.lat, validPoints[0]!.lng]]);
      }
      isPlayingRef.current = true;
      startTimeRef.current = null;
      animate();
    } else {
      isPlayingRef.current = false;
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      startTimeRef.current = null;
    }
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      startTimeRef.current = null;
    };
  }, [isPlaying, playbackSpeed]);

  useEffect(() => {
    if (validPoints.length > 0) {
      resetPlayback();
    }
  }, [validPoints]);

  const resetPlayback = () => {
    setIsPlaying(false);
    isPlayingRef.current = false;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    indexRef.current = 0;
    setCurrentIndex(0);
    if (validPoints.length > 0) {
      setCurrentPos([validPoints[0]!.lat, validPoints[0]!.lng]);
      setCurrentDirection(validPoints[0]!.direction || 0);
      setPath([[validPoints[0]!.lat, validPoints[0]!.lng]]);
    } else {
      setPath([]);
    }
    startTimeRef.current = null;
  };

  if (validPoints.length === 0) return null;

  const jumpToPointIndex = (val: number, flyToPoint = false) => {
    const clamped = Math.max(0, Math.min(validPoints.length - 1, val));
    indexRef.current = clamped;
    setCurrentIndex(clamped);
    const pt = validPoints[clamped];
    if (pt) {
      setCurrentPos([pt.lat, pt.lng]);
      setCurrentDirection(pt.direction || 0);
      setPath(validPoints.slice(0, clamped + 1).map((p) => [p.lat, p.lng]));
      if (flyToPoint) {
        setFocusCoord({ pos: [pt.lat, pt.lng], nonce: Date.now() });
      }
    }
    onProgress?.(clamped);
  };

  const jumpToOverspeed = (os: (typeof analytics.overspeeds)[number], idx: number) => {
    setIsPlaying(false);
    isPlayingRef.current = false;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    setShowOverspeeds(true);
    setActiveOverspeedIdx(idx);
    jumpToPointIndex(os.pointIndex, true);
  };

  const formatTimeSafe = (raw?: string) => {
    if (!raw) return "--:--:--";
    const d = new Date(raw);
    return isNaN(d.getTime()) ? "--:--:--" : format(d, "HH:mm:ss");
  };

  const currentPoint = validPoints[currentIndex] || validPoints[0]!;
  const distanceCovered = analytics.cumDist[currentIndex] || 0;
  const activeTile = TILE_LAYERS[mapStyle];

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-[9999] flex flex-col bg-white overflow-hidden"
          : "flex flex-col h-full bg-white rounded-2xl overflow-hidden shadow-xl border border-gray-100"
      }
    >
      {/* Map Content */}
      <div className="relative flex-1">
        {/* Top-Right Controls Toolbar */}
        <div className="absolute top-3 right-3 z-[1100] flex flex-wrap items-center justify-end gap-1.5 max-w-[75%]">
          {/* Map Style Switcher (Free Leaflet Layers) */}
          <div className="inline-flex bg-gray-900/90 backdrop-blur-sm border border-white/15 rounded-lg p-0.5 shadow-lg">
            {(["street", "satellite", "dark"] as MapStyle[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setMapStyle(st)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  mapStyle === st ? "bg-orange-500 text-white" : "text-gray-300 hover:text-white"
                }`}
              >
                {TILE_LAYERS[st].label}
              </button>
            ))}
          </div>

          {/* Overlay Toggles */}
          <button
            type="button"
            onClick={() => setShowSpeedHeatmap((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shadow-lg transition-colors ${
              showSpeedHeatmap
                ? "bg-emerald-600 text-white border-emerald-500"
                : "bg-gray-900/90 text-gray-300 border-white/15 hover:text-white"
            }`}
            title="Color route by speed (Green <60, Amber 60-90, Red >90 km/h)"
          >
            Speed Heat
          </button>

          <button
            type="button"
            onClick={() => setShowStops((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shadow-lg transition-colors ${
              showStops
                ? "bg-amber-600 text-white border-amber-500"
                : "bg-gray-900/90 text-gray-300 border-white/15 hover:text-white"
            }`}
            title="Show stops & idling markers (>= 3 min)"
          >
            Stops ({analytics.stops.length})
          </button>

          <div className="inline-flex items-center rounded-lg overflow-hidden border shadow-lg border-red-500/70">
            <button
              type="button"
              onClick={() => setShowOverspeeds((v) => !v)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                showOverspeeds
                  ? "bg-red-600 text-white"
                  : "bg-gray-900/90 text-gray-300 hover:text-white"
              }`}
              title={`Show overspeeding pointer pins & red zones (>${speedLimit} km/h)`}
            >
              Overspeed ({analytics.overspeeds.length})
            </button>
            <select
              aria-label="Overspeed threshold"
              value={speedLimit}
              onChange={(e) => {
                setSpeedLimit(Number(e.target.value));
                setActiveOverspeedIdx(null);
              }}
              className="bg-gray-900 text-red-200 text-[10px] font-bold px-1.5 py-1.5 border-l border-white/15 outline-none cursor-pointer"
              title="Speed limit threshold"
            >
              <option value={80}>&gt;80</option>
              <option value={90}>&gt;90</option>
              <option value={100}>&gt;100</option>
              <option value={110}>&gt;110</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowGeofences((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shadow-lg transition-colors ${
              showGeofences
                ? "bg-blue-600 text-white border-blue-500"
                : "bg-gray-900/90 text-gray-300 border-white/15 hover:text-white"
            }`}
            title="Overlay active company geofences"
          >
            Zones ({geofences.length})
          </button>

          <button
            type="button"
            onClick={() => setFollowCar((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shadow-lg transition-colors ${
              followCar
                ? "bg-orange-600 text-white border-orange-500"
                : "bg-gray-900/90 text-gray-300 border-white/15 hover:text-white"
            }`}
            title="Auto-pan camera to follow vehicle"
          >
            {followCar ? "Following" : "Free Pan"}
          </button>

          <button
            type="button"
            onClick={() => setFitTrigger((n) => n + 1)}
            className="px-2.5 py-1.5 bg-gray-900/90 hover:bg-gray-900 border border-white/15 text-gray-200 hover:text-white rounded-lg text-[11px] font-semibold shadow-lg"
            title="Fit entire trip route in view"
          >
            Fit Route
          </button>

          {/* Fullscreen / Enlarge toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            title={isFullscreen ? "Exit full screen (Esc)" : "Expand map to full screen"}
            aria-label={isFullscreen ? "Exit full screen" : "Expand map to full screen"}
            className="bg-gray-900/90 hover:bg-gray-900 backdrop-blur-sm border border-white/20 text-white px-2.5 py-1.5 rounded-lg shadow-lg transition-colors cursor-pointer flex items-center gap-1.5 text-[11px] font-semibold"
          >
            {isFullscreen ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9L4 4m0 0v5m0-5h5m6 5l5-5m0 0v5m0-5h-5m-6 6l-5 5m0 0v-5m0 5h5m6-5l5 5m0 0v-5m0 5h-5" />
                </svg>
                <span>Exit</span>
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                </svg>
                <span>Enlarge</span>
              </>
            )}
          </button>
        </div>

        <AnyMapContainer
          center={[validPoints[0]!.lat, validPoints[0]!.lng]}
          zoom={15}
          style={{ height: "100%", width: "100%" }}
          className="z-10"
        >
          <AnyTileLayer key={mapStyle} url={activeTile.url} attribution={activeTile.attribution} />

          {/* Optional Company Geofences Overlay */}
          {showGeofences &&
            geofences.map((gf) => {
              const stroke = gf.color || (gf.zoneCategory === "RESTRICTED" ? "#ef4444" : gf.zoneCategory === "DEPOT" ? "#2563eb" : "#10b981");
              if (gf.boundaryType === "CIRCLE") {
                const c = parseCircleGeom(gf.geom);
                if (!c) return null;
                return (
                  <AnyCircle
                    key={gf.id}
                    center={c}
                    radius={gf.radius || 500}
                    pathOptions={{ color: stroke, fillColor: stroke, fillOpacity: 0.14, weight: 2 }}
                  >
                    <AnyPopup>
                      <div className="text-xs">
                        <strong>{gf.name}</strong>
                        <div>{gf.zoneCategory} Zone</div>
                      </div>
                    </AnyPopup>
                  </AnyCircle>
                );
              }
              const polyPts = parsePolygonGeom(gf.geom);
              if (polyPts.length < 3) return null;
              return (
                <AnyPolygon
                  key={gf.id}
                  positions={polyPts}
                  pathOptions={{ color: stroke, fillColor: stroke, fillOpacity: 0.14, weight: 2 }}
                >
                  <AnyPopup>
                    <div className="text-xs">
                      <strong>{gf.name}</strong>
                      <div>{gf.zoneCategory} Zone</div>
                    </div>
                  </AnyPopup>
                </AnyPolygon>
              );
            })}

          {/* Full Route Track — either Speed-Colored Heatmap or Neutral Dashed */}
          {showSpeedHeatmap
            ? analytics.speedSegments.map((seg, idx) => (
                <AnyPolyline
                  key={`spd-${idx}`}
                  positions={seg.positions}
                  pathOptions={{ color: seg.color, weight: 5, opacity: 0.85 }}
                />
              ))
            : allCoords.length > 1 && (
                <AnyPolyline
                  positions={allCoords}
                  pathOptions={{ color: "#94a3b8", weight: 4, opacity: 0.55, dashArray: "6 6" }}
                />
              )}

          {/* Active Travelled Route Highlight */}
          {path.length > 1 && (
            <AnyPolyline
              positions={path}
              pathOptions={{ color: showSpeedHeatmap ? "#0f172a" : "#FF5722", weight: showSpeedHeatmap ? 3 : 5, opacity: 0.85 }}
            />
          )}

          {/* Auto-Detected Stop & Idling Pins */}
          {showStops &&
            analytics.stops.map((st, idx) => (
              <AnyMarker key={`stop-${idx}`} position={[st.lat, st.lng]} icon={createStopIcon(st.isIdle)}>
                <AnyPopup>
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-gray-900">{st.isIdle ? "Idling Stop (Ignition ON)" : "Parked Stop"}</div>
                    <div>Duration: <strong>{st.durationMin} min</strong></div>
                    <div className="text-gray-500">
                      {formatTimeSafe(st.startTime)} – {formatTimeSafe(st.endTime)}
                    </div>
                  </div>
                </AnyPopup>
              </AnyMarker>
            ))}

          {/* Highlighted Red Overspeed Road Stretches + Pointer Pins */}
          {showOverspeeds &&
            analytics.overspeeds.map((os, idx) => (
              <React.Fragment key={`os-${idx}`}>
                {os.segmentCoords.length > 1 && (
                  <AnyPolyline
                    positions={os.segmentCoords}
                    pathOptions={{
                      color: "#dc2626",
                      weight: activeOverspeedIdx === idx ? 9 : 7,
                      opacity: 0.92,
                    }}
                  />
                )}
                <AnyMarker
                  position={[os.lat, os.lng]}
                  icon={createOverspeedIcon(os.speed, idx, activeOverspeedIdx === idx)}
                  zIndexOffset={activeOverspeedIdx === idx ? 950 : 850}
                  eventHandlers={{
                    click: () => setActiveOverspeedIdx(idx),
                  }}
                >
                  <AnyPopup>
                    <div className="text-xs space-y-1 min-w-[165px]">
                      <div className="font-bold text-red-600 flex items-center justify-between gap-2">
                        <span>Overspeed #{idx + 1}</span>
                        <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-[10px]">
                          +{Math.round(os.speed - speedLimit)} km/h
                        </span>
                      </div>
                      <div>Peak Speed: <strong>{Math.round(os.speed)} km/h</strong> (Limit: {speedLimit})</div>
                      {os.durationSec > 0 && (
                        <div>Duration: <strong>{os.durationSec >= 60 ? `${Math.floor(os.durationSec / 60)}m ${os.durationSec % 60}s` : `${os.durationSec}s`}</strong></div>
                      )}
                      <div className="text-gray-500">Time: {formatTimeSafe(os.gpsTime)}</div>
                      <button
                        type="button"
                        onClick={() => jumpToOverspeed(os, idx)}
                        className="mt-1 w-full py-1 px-2 rounded bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold transition-colors"
                      >
                        Jump Playback Here
                      </button>
                    </div>
                  </AnyPopup>
                </AnyMarker>
              </React.Fragment>
            ))}

          {/* Start & Destination Markers */}
          <AnyMarker position={allCoords[0]} icon={startPinIcon} />
          {allCoords.length > 1 && <AnyMarker position={allCoords[allCoords.length - 1]} icon={endPinIcon} />}

          <VehicleMarker
            position={currentPos}
            rotationAngle={currentDirection}
            speed={Number(currentPoint?.gpsSpeed || 0)}
            ignition={currentPoint?.ignition || "OFF"}
          />

          <MapBoundsAndFollow
            allCoords={allCoords}
            currentPos={currentPos}
            followCar={isPlaying && followCar}
            isFullscreen={isFullscreen}
            fitTrigger={fitTrigger}
            focusCoord={focusCoord}
          />
        </AnyMapContainer>

        {/* Floating Trip Summary HUD (Left) */}
        <div className="absolute top-3 left-3 z-20 space-y-2 pointer-events-none">
          <div className="bg-white/95 backdrop-blur-md p-3 rounded-xl shadow-lg border border-gray-100 min-w-[165px]">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Current Speed</p>
            <div className="flex items-baseline gap-1">
              <span
                className={`text-2xl font-black ${
                  Number(currentPoint?.gpsSpeed || 0) > 90
                    ? "text-red-600"
                    : Number(currentPoint?.gpsSpeed || 0) >= 60
                      ? "text-amber-600"
                      : "text-gray-900"
                }`}
              >
                {Math.round(Number(currentPoint?.gpsSpeed || 0))}
              </span>
              <span className="text-xs font-bold text-gray-500">KM/H</span>
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-gray-100">
              <div className={`w-2 h-2 rounded-full ${currentPoint?.ignition === "ON" ? "bg-green-500 animate-pulse" : "bg-red-500"}`} />
              <span className="text-[10px] font-bold text-gray-700 uppercase">Ignition {currentPoint?.ignition || "OFF"}</span>
            </div>
          </div>

          <div className="bg-white/95 backdrop-blur-md p-3 rounded-xl shadow-lg border border-gray-100 text-[11px] space-y-1 min-w-[165px]">
            <div className="flex justify-between">
              <span className="text-gray-500">Distance:</span>
              <strong className="text-gray-900">
                {distanceCovered.toFixed(1)} / {analytics.totalKm.toFixed(1)} km
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Max / Avg:</span>
              <strong className="text-gray-900">
                {analytics.maxSpeed} / {analytics.avgSpeed} km/h
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Point:</span>
              <strong className="text-gray-900">
                {currentIndex + 1} / {validPoints.length}
              </strong>
            </div>
          </div>

          {showSpeedHeatmap && (
            <div className="bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl shadow-lg border border-gray-100 flex items-center gap-2.5 text-[10px] font-bold text-gray-700">
              <span className="flex items-center gap-1"><span className="w-2.5 h-1.5 rounded bg-emerald-500 inline-block" />&lt;60</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-1.5 rounded bg-amber-500 inline-block" />60–{speedLimit}</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-1.5 rounded bg-red-500 inline-block" />&gt;{speedLimit}</span>
            </div>
          )}
        </div>
      </div>

      {/* Clickable Overspeeding Hotspots Quick-Jump Strip */}
      {analytics.overspeeds.length > 0 && (
        <div className="px-4 py-2 bg-red-950/95 border-t border-red-800/60 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-bold text-red-200 whitespace-nowrap flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            Overspeeding Spots ({analytics.overspeeds.length}):
          </span>
          <div className="flex items-center gap-1.5">
            {analytics.overspeeds.map((os, idx) => (
              <button
                key={`jump-os-${idx}`}
                type="button"
                onClick={() => jumpToOverspeed(os, idx)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors border ${
                  activeOverspeedIdx === idx
                    ? "bg-red-500 text-white border-white shadow"
                    : "bg-red-900/70 text-red-100 border-red-700/80 hover:bg-red-700"
                }`}
                title={`Click to locate & jump to ${Math.round(os.speed)} km/h at ${formatTimeSafe(os.gpsTime)}`}
              >
                #{idx + 1} · {Math.round(os.speed)} km/h ({formatTimeSafe(os.gpsTime)})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Controls Footer */}
      <div className="p-4 bg-gray-900 text-white border-t border-white/10">
        <div className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              disabled={validPoints.length <= 1}
              className="w-12 h-12 flex items-center justify-center bg-orange-500 hover:bg-orange-600 disabled:opacity-40 rounded-full transition-all active:scale-95 shadow-lg shadow-orange-500/20"
            >
              {isPlaying ? (
                <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
              ) : (
                <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>
            <button onClick={resetPlayback} className="p-2 text-gray-400 hover:text-white transition-colors" title="Reset">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          </div>

          <div className="flex-1">
            <div className="relative flex items-center">
              <input
                type="range"
                min="0"
                max={Math.max(0, validPoints.length - 1)}
                value={currentIndex}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setActiveOverspeedIdx(null);
                  jumpToPointIndex(val, false);
                }}
                className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-orange-500 relative z-10"
              />
              {/* Red Overspeed Tick Markers along the Timeline */}
              {validPoints.length > 1 &&
                analytics.overspeeds.map((os, idx) => {
                  const pct = (os.pointIndex / (validPoints.length - 1)) * 100;
                  return (
                    <button
                      key={`tick-os-${idx}`}
                      type="button"
                      onClick={() => jumpToOverspeed(os, idx)}
                      style={{ left: `${pct}%` }}
                      title={`Overspeed #${idx + 1}: ${Math.round(os.speed)} km/h at ${formatTimeSafe(os.gpsTime)}`}
                      className="absolute -top-1.5 -translate-x-1/2 w-2.5 h-4 rounded-sm bg-red-500 hover:bg-red-400 border border-white/80 z-20 cursor-pointer shadow"
                    />
                  );
                })}
            </div>
            <div className="flex justify-between mt-2 text-[10px] font-black text-gray-400 uppercase tracking-tighter">
              <span>{formatTimeSafe(validPoints[0]?.gpsTime)}</span>
              <span className="text-orange-400">{formatTimeSafe(currentPoint?.gpsTime)}</span>
              <span>{formatTimeSafe(validPoints[validPoints.length - 1]?.gpsTime)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {[1, 2, 4, 8].map((speed) => (
              <button
                key={speed}
                onClick={() => setPlaybackSpeed(speed)}
                className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all ${
                  playbackSpeed === speed
                    ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20"
                    : "bg-gray-800 text-gray-400 hover:bg-gray-700"
                }`}
              >
                {speed}X
              </button>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        .esn-vehicle-marker-icon {
          background: transparent !important;
          border: none !important;
        }
        .esn-car-wrap {
          position: relative;
          width: 96px;
          height: 86px;
          display: flex;
          flex-direction: column;
          align-items: center;
          pointer-events: none;
        }
        .esn-speed-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 2px 8px;
          border-radius: 9999px;
          background: rgba(15, 23, 42, 0.9);
          color: #ffffff;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.02em;
          line-height: 1.3;
          white-space: nowrap;
          border: 1.5px solid rgba(255, 255, 255, 0.9);
          box-shadow: 0 3px 10px rgba(15, 23, 42, 0.35);
          margin-bottom: 2px;
        }
        .esn-speed-dot {
          width: 6px;
          height: 6px;
          border-radius: 9999px;
          background: #10b981;
          flex-shrink: 0;
        }
        .esn-car-stage {
          position: relative;
          width: 56px;
          height: 56px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .esn-car-halo {
          --halo-color: #10b981;
          position: absolute;
          width: 44px;
          height: 44px;
          border-radius: 9999px;
          background: radial-gradient(circle, color-mix(in srgb, var(--halo-color) 32%, transparent) 0%, transparent 72%);
          border: 1.5px solid color-mix(in srgb, var(--halo-color) 55%, transparent);
          animation: esnCarPulse 1.9s ease-out infinite;
        }
        @keyframes esnCarPulse {
          0% { transform: scale(0.82); opacity: 0.85; }
          70% { transform: scale(1.25); opacity: 0.12; }
          100% { transform: scale(1.3); opacity: 0; }
        }
        .esn-car-rotator {
          position: relative;
          width: 46px;
          height: 46px;
          display: flex;
          align-items: center;
          justify-content: center;
          transform-origin: center center;
          will-change: transform;
        }
        .esn-car-svg {
          filter: drop-shadow(0 5px 7px rgba(15, 23, 42, 0.42));
        }
        .leaflet-container {
          border-radius: 12px;
        }
      `}</style>
    </div>
  );
}
