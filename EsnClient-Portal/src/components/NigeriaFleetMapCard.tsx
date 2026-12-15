import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';

interface NigeriaFleetMapCardProps {
  vehicles: any[];
  isLoading?: boolean;
  accent?: 'teal' | 'orange';
}

interface NigeriaStateNode {
  code: string;
  name: string;
  zone: 'SW' | 'SE' | 'SS' | 'NC' | 'NW' | 'NE';
  lat: number;
  lng: number;
  hub?: boolean;
}

const NIGERIA_STATES: NigeriaStateNode[] = [
  { code: 'LA', name: 'Lagos', zone: 'SW', lat: 6.52, lng: 3.38, hub: true },
  { code: 'OG', name: 'Ogun', zone: 'SW', lat: 7.00, lng: 3.45, hub: true },
  { code: 'OY', name: 'Oyo', zone: 'SW', lat: 7.85, lng: 3.93, hub: true },
  { code: 'OS', name: 'Osun', zone: 'SW', lat: 7.56, lng: 4.52 },
  { code: 'ON', name: 'Ondo', zone: 'SW', lat: 7.10, lng: 4.84 },
  { code: 'EK', name: 'Ekiti', zone: 'SW', lat: 7.72, lng: 5.31 },
  { code: 'FC', name: 'Abuja (FCT)', zone: 'NC', lat: 9.06, lng: 7.49, hub: true },
  { code: 'KW', name: 'Kwara', zone: 'NC', lat: 8.50, lng: 4.55 },
  { code: 'KO', name: 'Kogi', zone: 'NC', lat: 7.73, lng: 6.69 },
  { code: 'NI', name: 'Niger', zone: 'NC', lat: 9.93, lng: 5.60 },
  { code: 'NA', name: 'Nasarawa', zone: 'NC', lat: 8.54, lng: 8.32 },
  { code: 'BE', name: 'Benue', zone: 'NC', lat: 7.34, lng: 8.74 },
  { code: 'PL', name: 'Plateau', zone: 'NC', lat: 9.22, lng: 9.52 },
  { code: 'RI', name: 'Rivers', zone: 'SS', lat: 4.84, lng: 6.92, hub: true },
  { code: 'DE', name: 'Delta', zone: 'SS', lat: 5.70, lng: 5.93 },
  { code: 'ED', name: 'Edo', zone: 'SS', lat: 6.34, lng: 5.63 },
  { code: 'BY', name: 'Bayelsa', zone: 'SS', lat: 4.77, lng: 6.07 },
  { code: 'AK', name: 'Akwa Ibom', zone: 'SS', lat: 5.01, lng: 7.85 },
  { code: 'CR', name: 'Cross River', zone: 'SS', lat: 5.87, lng: 8.60 },
  { code: 'EN', name: 'Enugu', zone: 'SE', lat: 6.45, lng: 7.51, hub: true },
  { code: 'AN', name: 'Anambra', zone: 'SE', lat: 6.22, lng: 6.94 },
  { code: 'AB', name: 'Abia', zone: 'SE', lat: 5.45, lng: 7.52 },
  { code: 'IM', name: 'Imo', zone: 'SE', lat: 5.57, lng: 7.06 },
  { code: 'EB', name: 'Ebonyi', zone: 'SE', lat: 6.26, lng: 8.01 },
  { code: 'KN', name: 'Kano', zone: 'NW', lat: 12.00, lng: 8.52, hub: true },
  { code: 'KD', name: 'Kaduna', zone: 'NW', lat: 10.52, lng: 7.44, hub: true },
  { code: 'KT', name: 'Katsina', zone: 'NW', lat: 12.99, lng: 7.60 },
  { code: 'SO', name: 'Sokoto', zone: 'NW', lat: 13.06, lng: 5.24 },
  { code: 'KB', name: 'Kebbi', zone: 'NW', lat: 11.49, lng: 4.23 },
  { code: 'ZA', name: 'Zamfara', zone: 'NW', lat: 12.17, lng: 6.25 },
  { code: 'JI', name: 'Jigawa', zone: 'NW', lat: 12.23, lng: 9.56 },
  { code: 'BO', name: 'Borno', zone: 'NE', lat: 11.83, lng: 13.15 },
  { code: 'YO', name: 'Yobe', zone: 'NE', lat: 12.29, lng: 11.44 },
  { code: 'BA', name: 'Bauchi', zone: 'NE', lat: 10.31, lng: 9.84 },
  { code: 'GO', name: 'Gombe', zone: 'NE', lat: 10.29, lng: 11.17 },
  { code: 'AD', name: 'Adamawa', zone: 'NE', lat: 9.33, lng: 12.40 },
  { code: 'TA', name: 'Taraba', zone: 'NE', lat: 7.99, lng: 10.77 },
];

// Geographic bounds of Nigeria mapped onto SVG 560x440
const LNG_MIN = 2.4;
const LNG_MAX = 14.9;
const LAT_MIN = 4.0;
const LAT_MAX = 14.1;

const project = (lat: number, lng: number): { x: number; y: number } => {
  const x = 30 + ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * 500;
  const y = 26 + ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * 388;
  return { x, y };
};

// Clean simplified SVG border polygon of Nigeria (projected from real lon/lat outline)
const NIGERIA_BORDER_COORDS: [number, number][] = [
  [6.45, 2.75], [7.20, 2.75], [8.50, 2.75], [9.50, 3.20], [10.60, 3.65],
  [11.75, 3.62], [12.75, 4.10], [13.70, 4.35], [13.85, 5.55], [13.20, 6.70],
  [13.30, 7.80], [12.90, 9.20], [13.35, 10.60], [13.45, 12.40], [13.70, 13.55],
  [12.70, 14.35], [11.65, 14.55], [10.50, 13.55], [9.40, 13.05], [8.50, 12.25],
  [7.35, 11.55], [6.55, 10.20], [6.30, 9.25], [5.45, 8.85], [4.70, 8.50],
  [4.55, 7.65], [4.35, 6.40], [4.60, 5.65], [5.35, 5.30], [5.95, 4.85],
  [6.38, 4.15], [6.42, 3.30],
];

const NIGERIA_PATH =
  NIGERIA_BORDER_COORDS.map(([lat, lng], idx) => {
    const { x, y } = project(lat, lng);
    return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ') + ' Z';

type MapLayer = 'vehicles' | 'moving' | 'alerts';

const matchNearestState = (v: any): NigeriaStateNode | null => {
  const lat = Number(v.latitude ?? v.lat ?? v.lastLocation?.latitude);
  const lng = Number(v.longitude ?? v.lng ?? v.lon ?? v.lastLocation?.longitude);
  if (!isNaN(lat) && !isNaN(lng) && lat >= 3.5 && lat <= 14.5 && lng >= 2.0 && lng <= 15.2) {
    let best = NIGERIA_STATES[0]!;
    let bestDist = Infinity;
    for (const st of NIGERIA_STATES) {
      const d = (st.lat - lat) ** 2 + (st.lng - lng) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = st;
      }
    }
    return best;
  }
  const text = `${v.region || ''} ${v.lastKnownAddress || ''} ${v.state || ''}`.toLowerCase();
  if (text.trim()) {
    const found = NIGERIA_STATES.find(
      (s) => text.includes(s.name.toLowerCase()) || (s.code === 'FC' && text.includes('abuja'))
    );
    if (found) return found;
  }
  return null;
};

const NigeriaFleetMapCard: React.FC<NigeriaFleetMapCardProps> = ({
  vehicles,
  isLoading = false,
  accent = 'teal',
}) => {
  const [layer, setLayer] = useState<MapLayer>('vehicles');
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const stateStats = useMemo(() => {
    const map = new Map<
      string,
      { node: NigeriaStateNode; total: number; moving: number; parked: number; alerts: number }
    >();
    NIGERIA_STATES.forEach((node) => {
      map.set(node.code, { node, total: 0, moving: 0, parked: 0, alerts: 0 });
    });

    (vehicles || []).forEach((v: any) => {
      const st = matchNearestState(v);
      if (!st) return;
      const entry = map.get(st.code)!;
      entry.total += 1;
      const speed = Number(v.currentSpeed ?? v.speed ?? 0) || 0;
      if (speed > 2) entry.moving += 1;
      else entry.parked += 1;
      const pct =
        v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
          ? Number(v.remainingFuelPercentage)
          : null;
      if ((pct != null && pct < 20) || speed > (Number(v.speedLimit) || 100)) {
        entry.alerts += 1;
      }
    });

    return map;
  }, [vehicles]);

  const topStates = useMemo(() => {
    const all = Array.from(stateStats.values());
    const active = all
      .filter((s) => s.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
    if (active.length > 0) return active;
    // Clean default regional hubs when 0 vehicles are onboarded
    return ['LA', 'FC', 'RI', 'KN', 'OY', 'EN'].map((code) => stateStats.get(code)!);
  }, [stateStats]);

  const hovered = hoveredCode ? stateStats.get(hoveredCode) || null : null;
  const activeCount = useMemo(
    () => Array.from(stateStats.values()).filter((s) => s.total > 0).length,
    [stateStats]
  );

  const activePill =
    accent === 'teal' ? 'bg-teal-600 text-white' : 'bg-orange-600 text-white';
  const primaryDot = accent === 'teal' ? '#0d9488' : '#ea580c';

  return (
    <div className="bg-white rounded-2xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-zinc-950">
              Nigeria Fleet Distribution
            </h3>
            <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
              36 States + FCT
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            {activeCount > 0
              ? `Live GPS distribution across ${activeCount} active state${activeCount === 1 ? '' : 's'}`
              : 'Live state-by-state GPS presence across Nigeria'}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-zinc-100 p-0.5">
          {(
            [
              { id: 'vehicles', label: 'Vehicles' },
              { id: 'moving', label: 'Moving' },
              { id: 'alerts', label: 'Alerts' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLayer(tab.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                layer === tab.id ? activePill : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center flex-1">
          {/* Interactive Nigeria SVG Map */}
          <div className="md:col-span-8 relative rounded-xl bg-gradient-to-br from-zinc-50 to-teal-50/30 border border-zinc-200/70 p-2">
            <svg
              viewBox="0 0 560 440"
              className="w-full h-auto max-h-[260px] select-none"
              role="img"
              aria-label="Map of Nigeria showing live fleet distribution"
            >
              {/* Subtle grid */}
              <defs>
                <radialGradient id="ngMapFill" cx="50%" cy="45%" r="60%">
                  <stop offset="0%" stopColor={accent === 'teal' ? '#ccfbf1' : '#ffedd5'} stopOpacity="0.65" />
                  <stop offset="100%" stopColor={accent === 'teal' ? '#f0fdfa' : '#fff7ed'} stopOpacity="0.9" />
                </radialGradient>
              </defs>

              {/* Nigeria landmass */}
              <path
                d={NIGERIA_PATH}
                fill="url(#ngMapFill)"
                stroke={accent === 'teal' ? '#0f766e' : '#c2410c'}
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* State Pins */}
              {NIGERIA_STATES.map((st) => {
                const stat = stateStats.get(st.code)!;
                const value =
                  layer === 'vehicles'
                    ? stat.total
                    : layer === 'moving'
                    ? stat.moving
                    : stat.alerts;
                const { x, y } = project(st.lat, st.lng);
                const isHovered = hoveredCode === st.code;
                const hasValue = value > 0;
                const radius = hasValue ? Math.min(14, 6 + Math.sqrt(value) * 2.4) : st.hub ? 4.2 : 2.6;
                const fill =
                  layer === 'alerts' && hasValue
                    ? '#e11d48'
                    : hasValue
                    ? primaryDot
                    : st.hub
                    ? '#94a3b8'
                    : '#cbd5e1';

                return (
                  <g
                    key={st.code}
                    transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredCode(st.code)}
                    onMouseLeave={() => setHoveredCode(null)}
                  >
                    {hasValue && (
                      <circle
                        r={radius + 5}
                        fill={fill}
                        fillOpacity={isHovered ? 0.28 : 0.16}
                      />
                    )}
                    <circle
                      r={isHovered ? radius + 1.5 : radius}
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth={hasValue || isHovered ? 1.8 : 1}
                    />
                    {(st.hub || hasValue) && (
                      <text
                        y={radius + 11}
                        textAnchor="middle"
                        className="fill-zinc-700 font-semibold"
                        style={{ fontSize: '9.5px' }}
                      >
                        {st.name === 'Abuja (FCT)' ? 'Abuja' : st.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Hover Tooltip */}
            {hovered && (
              <div className="absolute top-3 left-3 rounded-lg bg-zinc-950/92 text-white px-3 py-2 text-[11px] shadow-lg pointer-events-none">
                <div className="font-semibold flex items-center gap-1.5">
                  <MapPin className="h-3 w-3 text-teal-400" />
                  {hovered.node.name}
                </div>
                <div className="mt-1 text-zinc-300 space-x-2 tabular-nums">
                  <span>{hovered.total} vehicles</span>
                  <span>&bull;</span>
                  <span>{hovered.moving} moving</span>
                  <span>&bull;</span>
                  <span>{hovered.alerts} alerts</span>
                </div>
              </div>
            )}
          </div>

          {/* Right Ranked States Legend */}
          <div className="md:col-span-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              {activeCount > 0 ? 'Top Active States' : 'Key Regional Hubs'}
            </div>
            {topStates.map((s) => {
              const val =
                layer === 'vehicles' ? s.total : layer === 'moving' ? s.moving : s.alerts;
              return (
                <div
                  key={s.node.code}
                  onMouseEnter={() => setHoveredCode(s.node.code)}
                  onMouseLeave={() => setHoveredCode(null)}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                    hoveredCode === s.node.code ? 'bg-teal-50/70' : 'bg-zinc-50/80 hover:bg-zinc-100/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        val > 0
                          ? layer === 'alerts'
                            ? 'bg-rose-500'
                            : accent === 'teal'
                            ? 'bg-teal-600'
                            : 'bg-orange-500'
                          : 'bg-zinc-300'
                      }`}
                    />
                    <span className="font-medium text-zinc-800 truncate">{s.node.name}</span>
                  </div>
                  <span className="font-semibold text-zinc-900 tabular-nums">{val}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default NigeriaFleetMapCard;
