import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import {
  NIGERIA_STATE_SHAPES,
  NIGERIA_VIEWBOX,
  type NigeriaStateShape,
} from '@/data/nigeriaStatesPaths';

interface NigeriaFleetMapCardProps {
  vehicles: any[];
  isLoading?: boolean;
  accent?: 'teal' | 'orange';
}

type MapLayer = 'vehicles' | 'moving' | 'alerts';

const LABELED_HUBS = new Set([
  'Lagos',
  'Abuja (FCT)',
  'Rivers',
  'Kano',
  'Oyo',
  'Enugu',
  'Kaduna',
  'Borno',
  'Sokoto',
]);

const DEFAULT_HUB_NAMES = ['Lagos', 'Abuja (FCT)', 'Rivers', 'Kano', 'Oyo', 'Enugu'];

const matchNearestState = (v: any): NigeriaStateShape | null => {
  const lat = Number(v.latitude ?? v.lat ?? v.lastLocation?.latitude);
  const lng = Number(v.longitude ?? v.lng ?? v.lon ?? v.lastLocation?.longitude);
  if (!isNaN(lat) && !isNaN(lng) && lat >= 3.5 && lat <= 14.5 && lng >= 2.0 && lng <= 15.2) {
    let best = NIGERIA_STATE_SHAPES[0]!;
    let bestDist = Infinity;
    for (const st of NIGERIA_STATE_SHAPES) {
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
    const found = NIGERIA_STATE_SHAPES.find(
      (s) =>
        text.includes(s.name.toLowerCase()) ||
        (s.name === 'Abuja (FCT)' && (text.includes('abuja') || text.includes('fct')))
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
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const stateStats = useMemo(() => {
    const map = new Map<
      string,
      { shape: NigeriaStateShape; total: number; moving: number; parked: number; alerts: number }
    >();
    NIGERIA_STATE_SHAPES.forEach((shape) => {
      map.set(shape.id, { shape, total: 0, moving: 0, parked: 0, alerts: 0 });
    });

    (vehicles || []).forEach((v: any) => {
      const st = matchNearestState(v);
      if (!st) return;
      const entry = map.get(st.id)!;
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

  const maxLayerVal = useMemo(() => {
    let max = 0;
    stateStats.forEach((s) => {
      const val = layer === 'vehicles' ? s.total : layer === 'moving' ? s.moving : s.alerts;
      if (val > max) max = val;
    });
    return max;
  }, [stateStats, layer]);

  const topStates = useMemo(() => {
    const all = Array.from(stateStats.values());
    const active = all
      .filter((s) => s.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
    if (active.length > 0) return active;
    return DEFAULT_HUB_NAMES.map((name) => all.find((s) => s.shape.name === name)!).filter(Boolean);
  }, [stateStats]);

  const hovered = hoveredId ? stateStats.get(hoveredId) || null : null;
  const activeCount = useMemo(
    () => Array.from(stateStats.values()).filter((s) => s.total > 0).length,
    [stateStats]
  );

  const getStateFill = (val: number, isHovered: boolean): string => {
    if (val <= 0) {
      if (isHovered) return accent === 'teal' ? '#ccfbf1' : '#ffedd5';
      return '#eef2f6';
    }
    const ratio = maxLayerVal > 0 ? val / maxLayerVal : 1;
    if (layer === 'alerts') {
      if (ratio > 0.66) return '#e11d48';
      if (ratio > 0.33) return '#fb7185';
      return '#fda4af';
    }
    if (accent === 'teal') {
      if (ratio > 0.66) return '#0f766e';
      if (ratio > 0.33) return '#14b8a6';
      return '#5eead4';
    }
    if (ratio > 0.66) return '#c2410c';
    if (ratio > 0.33) return '#f97316';
    return '#fdba74';
  };

  const activePill =
    accent === 'teal' ? 'bg-[#1f7a5a] text-white' : 'bg-orange-600 text-white';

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
              : 'Hover any Nigerian state to inspect live fleet presence'}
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
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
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
          {/* Official 36 States + FCT Choropleth SVG Map */}
          <div className="md:col-span-8 relative rounded-xl bg-slate-50/70 border border-zinc-200/70 p-2.5">
            <svg
              viewBox={NIGERIA_VIEWBOX}
              className="w-full h-auto max-h-[275px] select-none"
              role="img"
              aria-label="Map of Nigeria with all 36 states and FCT showing live fleet distribution"
            >
              {NIGERIA_STATE_SHAPES.map((st) => {
                const stat = stateStats.get(st.id)!;
                const val =
                  layer === 'vehicles'
                    ? stat.total
                    : layer === 'moving'
                    ? stat.moving
                    : stat.alerts;
                const isHovered = hoveredId === st.id;
                return (
                  <path
                    key={st.id}
                    d={st.d}
                    fill={getStateFill(val, isHovered)}
                    stroke={isHovered ? (accent === 'teal' ? '#0f766e' : '#c2410c') : '#ffffff'}
                    strokeWidth={isHovered ? 1.8 : 1.1}
                    strokeLinejoin="round"
                    className="transition-colors duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredId(st.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  />
                );
              })}

              {/* State Labels & Active Count Badges */}
              {NIGERIA_STATE_SHAPES.map((st) => {
                const stat = stateStats.get(st.id)!;
                const val =
                  layer === 'vehicles'
                    ? stat.total
                    : layer === 'moving'
                    ? stat.moving
                    : stat.alerts;
                const showLabel = LABELED_HUBS.has(st.name) || val > 0;
                if (!showLabel) return null;
                const shortLabel = st.name === 'Abuja (FCT)' ? 'FCT' : st.name;
                return (
                  <g
                    key={`lbl-${st.id}`}
                    transform={`translate(${st.cx}, ${st.cy})`}
                    className="pointer-events-none"
                  >
                    {val > 0 && (
                      <circle
                        r={8}
                        fill={layer === 'alerts' ? '#be123c' : accent === 'teal' ? '#115e59' : '#9a3412'}
                        stroke="#ffffff"
                        strokeWidth={1.4}
                      />
                    )}
                    {val > 0 ? (
                      <text
                        y={3.2}
                        textAnchor="middle"
                        className="fill-white font-bold"
                        style={{ fontSize: '8.5px' }}
                      >
                        {val}
                      </text>
                    ) : (
                      <text
                        y={3}
                        textAnchor="middle"
                        className="fill-slate-500 font-semibold"
                        style={{ fontSize: '8.5px' }}
                      >
                        {shortLabel}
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
                  {hovered.shape.name}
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
                  key={s.shape.id}
                  onMouseEnter={() => setHoveredId(s.shape.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                    hoveredId === s.shape.id
                      ? 'bg-teal-50/80 ring-1 ring-teal-200'
                      : 'bg-zinc-50/80 hover:bg-zinc-100/70'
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
                    <span className="font-medium text-zinc-800 truncate">{s.shape.name}</span>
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
