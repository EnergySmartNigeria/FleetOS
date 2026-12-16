import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Moon, TrendingUp } from 'lucide-react';
import api from '@/services/api';

interface FleetActivityHeatmapCardProps {
  vehicles: any[];
  recentTransactions?: any[];
  isLoading?: boolean;
  accent?: 'teal' | 'orange';
  isLite?: boolean;
}

type HeatmapLayer = 'activity' | 'refuels' | 'alerts';
type HeatmapWindow = '7d' | '30d' | 'all';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const TIME_BLOCKS = [
  { id: 0, label: '00:00–04:00', fullLabel: '00:00 – 04:00 (12–4 AM)', afterHours: true },
  { id: 1, label: '04:00–08:00', fullLabel: '04:00 – 08:00 (4–8 AM)', afterHours: false },
  { id: 2, label: '08:00–12:00', fullLabel: '08:00 – 12:00 (8 AM–12 PM)', afterHours: false },
  { id: 3, label: '12:00–16:00', fullLabel: '12:00 – 16:00 (12–4 PM)', afterHours: false },
  { id: 4, label: '16:00–20:00', fullLabel: '16:00 – 20:00 (4–8 PM)', afterHours: false },
  { id: 5, label: '20:00–24:00', fullLabel: '20:00 – 24:00 (8 PM–12 AM)', afterHours: true },
] as const;

interface CellBucket {
  dayIdx: number;
  blockIdx: number;
  count: number;
  secondaryVal: number; // km for activity, NGN or L for refuels, critical count for alerts
}

const toMonZeroDay = (date: Date): number => (date.getDay() + 6) % 7; // Mon=0 .. Sun=6
const toBlockIdx = (date: Date): number => Math.min(5, Math.floor(date.getHours() / 4));

const FleetActivityHeatmapCard: React.FC<FleetActivityHeatmapCardProps> = ({
  vehicles,
  recentTransactions = [],
  isLoading = false,
  accent = 'teal',
  isLite = false,
}) => {
  const [layer, setLayer] = useState<HeatmapLayer>('activity');
  const [windowRange, setWindowRange] = useState<HeatmapWindow>('30d');
  const [trips, setTrips] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<CellBucket | null>(null);

  const dateMeta = useMemo(() => {
    const now = new Date();
    const fmtShort = (d: Date) =>
      d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const fmtFull = (d: Date) =>
      d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    const start7 = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    const start30 = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);

    // Map Mon(0)..Sun(6) to its exact calendar date within the last 7 days
    const weekdayDate7d: string[] = Array(7).fill('');
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
      weekdayDate7d[toMonZeroDay(d)] = fmtShort(d);
    }

    const rangeLabel =
      windowRange === '7d'
        ? `${fmtShort(start7)} – ${fmtFull(now)}`
        : windowRange === '30d'
        ? `${fmtShort(start30)} – ${fmtFull(now)}`
        : `All History · thru ${fmtFull(now)}`;

    return { rangeLabel, weekdayDate7d };
  }, [windowRange]);

  useEffect(() => {
    let active = true;
    setLoadingRemote(true);
    Promise.all([
      api
        .get('/client/trips')
        .then((res) =>
          Array.isArray(res.data)
            ? res.data
            : Array.isArray(res.data?.trips)
            ? res.data.trips
            : Array.isArray(res.data?.data)
            ? res.data.data
            : []
        )
        .catch(() => []),
      api
        .get('/client/fraud/alerts')
        .then((res) =>
          Array.isArray(res.data)
            ? res.data
            : Array.isArray(res.data?.alerts)
            ? res.data.alerts
            : Array.isArray(res.data?.data)
            ? res.data.data
            : []
        )
        .catch(() => []),
    ])
      .then(([tList, aList]) => {
        if (!active) return;
        setTrips(tList);
        setAlerts(aList);
      })
      .finally(() => {
        if (active) setLoadingRemote(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const matrix = useMemo(() => {
    const grid: CellBucket[][] = DAYS.map((_, dIdx) =>
      TIME_BLOCKS.map((__, bIdx) => ({
        dayIdx: dIdx,
        blockIdx: bIdx,
        count: 0,
        secondaryVal: 0,
      }))
    );

    const cutoffMs =
      windowRange === '7d'
        ? Date.now() - 7 * 24 * 60 * 60 * 1000
        : windowRange === '30d'
        ? Date.now() - 30 * 24 * 60 * 60 * 1000
        : 0;
    const inWindow = (dt: Date) => cutoffMs === 0 || dt.getTime() >= cutoffMs;

    if (layer === 'activity') {
      trips.forEach((t: any) => {
        const ts = t.startTime || t.startedAt || t.createdAt;
        if (!ts) return;
        const dt = new Date(ts);
        if (isNaN(dt.getTime()) || !inWindow(dt)) return;
        const cell = grid[toMonZeroDay(dt)]![toBlockIdx(dt)]!;
        cell.count += 1;
        cell.secondaryVal += Number(t.distanceKm ?? t.distance ?? 0) || 0;
      });
      // Fallback: if trips endpoint has 0 rows yet, plot active/moving vehicles' last telemetry ping
      if (trips.length === 0 && vehicles.length > 0) {
        vehicles.forEach((v: any) => {
          const ts = v.lastLocation?.timestamp || v.updatedAt;
          if (!ts) return;
          const dt = new Date(ts);
          if (isNaN(dt.getTime()) || !inWindow(dt)) return;
          const cell = grid[toMonZeroDay(dt)]![toBlockIdx(dt)]!;
          cell.count += 1;
        });
      }
    } else if (layer === 'refuels') {
      if (!isLite) {
        (recentTransactions || []).forEach((tx: any) => {
          const ts = tx.createdAt || tx.timestamp || tx.date;
          if (!ts) return;
          const dt = new Date(ts);
          if (isNaN(dt.getTime()) || !inWindow(dt)) return;
          const cell = grid[toMonZeroDay(dt)]![toBlockIdx(dt)]!;
          cell.count += 1;
          cell.secondaryVal += Math.abs(Number(tx.amount ?? 0)) || 0;
        });
      } else {
        // FleetOS Lite: sensor-detected refuel alerts
        alerts
          .filter((a: any) => {
            const raw = `${a.fraudType || a.type || a.title || ''}`.toLowerCase();
            return raw.includes('refuel') || raw.includes('fill');
          })
          .forEach((a: any) => {
            const ts = a.detectedAt || a.createdAt || a.timestamp;
            if (!ts) return;
            const dt = new Date(ts);
            if (isNaN(dt.getTime()) || !inWindow(dt)) return;
            const cell = grid[toMonZeroDay(dt)]![toBlockIdx(dt)]!;
            cell.count += 1;
            cell.secondaryVal += Math.abs(Number(a.actualLiters ?? a.deltaLiters ?? 0)) || 0;
          });
      }
    } else {
      // Alerts layer
      alerts.forEach((a: any) => {
        const ts = a.detectedAt || a.createdAt || a.timestamp;
        if (!ts) return;
        const dt = new Date(ts);
        if (isNaN(dt.getTime()) || !inWindow(dt)) return;
        const cell = grid[toMonZeroDay(dt)]![toBlockIdx(dt)]!;
        cell.count += 1;
        const sev = String(a.severity || '').toLowerCase();
        if (sev.includes('crit') || sev.includes('high')) cell.secondaryVal += 1;
      });
      // Include live low-fuel or overspeeding vehicles
      vehicles.forEach((v: any) => {
        const pct =
          v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
            ? Number(v.remainingFuelPercentage)
            : null;
        const speed = Number(v.currentSpeed ?? v.speed ?? 0) || 0;
        if ((pct != null && pct < 20) || speed > (Number(v.speedLimit) || 100)) {
          const dt = new Date(v.updatedAt || Date.now());
          if (isNaN(dt.getTime()) || !inWindow(dt)) return;
          const cell = grid[toMonZeroDay(dt)]![toBlockIdx(dt)]!;
          cell.count += 1;
          cell.secondaryVal += 1;
        }
      });
    }

    return grid;
  }, [layer, windowRange, trips, alerts, vehicles, recentTransactions, isLite]);

  const summary = useMemo(() => {
    let maxVal = 0;
    let totalEvents = 0;
    let afterHoursEvents = 0;
    let peakCell: CellBucket | null = null;
    const dayTotals = DAYS.map(() => 0);

    matrix.forEach((row, dIdx) => {
      row.forEach((cell, bIdx) => {
        totalEvents += cell.count;
        dayTotals[dIdx] = (dayTotals[dIdx] || 0) + cell.count;
        if (TIME_BLOCKS[bIdx]!.afterHours || dIdx >= 5) {
          afterHoursEvents += cell.count;
        }
        if (cell.count > maxVal) {
          maxVal = cell.count;
          peakCell = cell;
        }
      });
    });

    let busiestDayIdx = 0;
    let busiestDayCount = 0;
    dayTotals.forEach((cnt, idx) => {
      if (cnt > busiestDayCount) {
        busiestDayCount = cnt;
        busiestDayIdx = idx;
      }
    });

    return {
      maxVal,
      totalEvents,
      afterHoursEvents,
      peakLabel:
        peakCell && (peakCell as CellBucket).count > 0
          ? `${DAYS[(peakCell as CellBucket).dayIdx]} · ${TIME_BLOCKS[(peakCell as CellBucket).blockIdx]!.label}`
          : '—',
      peakCount: peakCell ? (peakCell as CellBucket).count : 0,
      busiestDay: busiestDayCount > 0 ? DAYS[busiestDayIdx] : '—',
      busiestDayCount,
    };
  }, [matrix]);

  const getCellColor = (count: number): string => {
    if (count <= 0 || summary.maxVal <= 0) return '#f1f5f9';
    const ratio = count / summary.maxVal;
    if (layer === 'alerts') {
      if (ratio > 0.75) return '#be123c';
      if (ratio > 0.5) return '#e11d48';
      if (ratio > 0.25) return '#fb7185';
      return '#ffe4e6';
    }
    if (accent === 'teal') {
      if (ratio > 0.75) return '#115e59';
      if (ratio > 0.5) return '#0d9488';
      if (ratio > 0.25) return '#5eead4';
      return '#ccfbf1';
    }
    if (ratio > 0.75) return '#c2410c';
    if (ratio > 0.5) return '#f97316';
    if (ratio > 0.25) return '#fdba74';
    return '#ffedd5';
  };

  const getCellTextColor = (count: number): string => {
    if (count <= 0 || summary.maxVal <= 0) return 'text-zinc-400';
    return count / summary.maxVal > 0.5 ? 'text-white' : 'text-zinc-800';
  };

  const activePill =
    accent === 'teal' ? 'bg-[#1f7a5a] text-white' : 'bg-orange-600 text-white';

  const scaleSwatches =
    layer === 'alerts'
      ? ['#f1f5f9', '#ffe4e6', '#fb7185', '#e11d48', '#be123c']
      : accent === 'teal'
      ? ['#f1f5f9', '#ccfbf1', '#5eead4', '#0d9488', '#115e59']
      : ['#f1f5f9', '#ffedd5', '#fdba74', '#f97316', '#c2410c'];

  return (
    <div className="bg-white rounded-2xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col h-full">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-zinc-950">
              Fleet Operations Heatmap
            </h3>
            <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
              {dateMeta.rangeLabel}
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            {layer === 'activity'
              ? windowRange === '7d'
                ? 'Trips across the last 7 days (single week, 24h clock)'
                : windowRange === '30d'
                ? 'Combined trips across all matching weekdays in the last 30 days'
                : 'Combined trips across all matching weekdays (full history)'
              : layer === 'refuels'
              ? isLite
                ? 'Sensor-detected refuel timing & off-hours fueling checks'
                : 'Card refuel timing & off-hours spend patterns'
              : 'When overspeeding, idling, fuel drain & tamper alerts occur'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-zinc-100 p-0.5">
            {(
              [
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWindowRange(w.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  windowRange === w.id ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-lg bg-zinc-100 p-0.5">
            {(
              [
                { id: 'activity', label: 'Activity' },
                { id: 'refuels', label: 'Refuels' },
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
      </div>

      {isLoading || loadingRemote ? (
        <div className="h-60 animate-pulse rounded-xl bg-zinc-100" />
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-4">
          {/* Heatmap Matrix */}
          <div className="overflow-x-auto">
            <div className="min-w-[420px]">
              {/* Column Headers */}
              <div className={`grid ${windowRange === '7d' ? 'grid-cols-[76px_repeat(6,minmax(0,1fr))]' : 'grid-cols-[44px_repeat(6,minmax(0,1fr))]'} gap-1.5 mb-1.5`}>
                <div />
                {TIME_BLOCKS.map((blk) => (
                  <div
                    key={blk.id}
                    className="flex items-center justify-center gap-1 text-[10px] font-semibold text-zinc-500"
                  >
                    {blk.afterHours && <Moon className="h-2.5 w-2.5 text-indigo-400" />}
                    <span>{blk.label}</span>
                  </div>
                ))}
              </div>

              {/* 7 Day Rows */}
              <div className="space-y-1.5">
                {matrix.map((row, dIdx) => (
                  <div
                    key={DAYS[dIdx]}
                    className={`grid ${windowRange === '7d' ? 'grid-cols-[76px_repeat(6,minmax(0,1fr))]' : 'grid-cols-[44px_repeat(6,minmax(0,1fr))]'} gap-1.5 items-center`}
                  >
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        dIdx >= 5 ? 'text-indigo-500' : 'text-zinc-500'
                      }`}
                    >
                      {windowRange === '7d'
                        ? `${DAYS[dIdx]} ${dateMeta.weekdayDate7d[dIdx] || ''}`
                        : DAYS[dIdx]}
                    </span>
                    {row.map((cell) => {
                      const isHovered =
                        hoveredCell?.dayIdx === cell.dayIdx &&
                        hoveredCell?.blockIdx === cell.blockIdx;
                      return (
                        <div
                          key={`${cell.dayIdx}-${cell.blockIdx}`}
                          onMouseEnter={() => setHoveredCell(cell)}
                          onMouseLeave={() => setHoveredCell(null)}
                          style={{ backgroundColor: getCellColor(cell.count) }}
                          className={`h-7 rounded-md flex items-center justify-center text-[11px] font-semibold tabular-nums transition-all cursor-pointer ${getCellTextColor(
                            cell.count
                          )} ${isHovered ? 'ring-2 ring-zinc-900/70 scale-[1.03]' : ''}`}
                        >
                          {cell.count > 0 ? cell.count : ''}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Hover Detail Bar + Intensity Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 border-t border-zinc-100 pt-3">
            <div className="min-w-0 truncate">
              {hoveredCell ? (
                <span className="font-medium text-zinc-800">
                  {windowRange === '7d'
                    ? `${DAYS[hoveredCell.dayIdx]}, ${dateMeta.weekdayDate7d[hoveredCell.dayIdx] || ''}`
                    : `${DAYS[hoveredCell.dayIdx]}s (${dateMeta.rangeLabel})`}{' '}
                  &bull; {TIME_BLOCKS[hoveredCell.blockIdx]!.fullLabel}:{' '}
                  <strong>{hoveredCell.count}</strong>{' '}
                  {layer === 'activity'
                    ? `trip(s)${hoveredCell.secondaryVal > 0 ? ` (${Math.round(hoveredCell.secondaryVal)} km)` : ''}`
                    : layer === 'refuels'
                    ? isLite
                      ? `refuel(s)${hoveredCell.secondaryVal > 0 ? ` (${hoveredCell.secondaryVal.toFixed(0)} L)` : ''}`
                      : `refuel(s)${hoveredCell.secondaryVal > 0 ? ` (₦${Math.round(hoveredCell.secondaryVal).toLocaleString()})` : ''}`
                    : `alert(s)`}
                </span>
              ) : (
                <span>Hover any block to inspect shift volume &amp; off-hours activity</span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] text-zinc-400 mr-0.5">Less</span>
              {scaleSwatches.map((hex) => (
                <span
                  key={hex}
                  style={{ backgroundColor: hex }}
                  className="h-3 w-3 rounded-[3px] border border-zinc-200/70"
                />
              ))}
              <span className="text-[10px] text-zinc-400 ml-0.5">More</span>
            </div>
          </div>

          {/* 3 Instant Operational Takeaway Pills */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-zinc-50 border border-zinc-200/70 px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <TrendingUp className="h-3 w-3 text-teal-600" />
                Peak Window
              </div>
              <div className="mt-0.5 text-xs font-semibold text-zinc-900 truncate">
                {summary.peakLabel}
              </div>
            </div>

            <div className="rounded-lg bg-zinc-50 border border-zinc-200/70 px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <Moon className="h-3 w-3 text-indigo-500" />
                After-Hours
              </div>
              <div
                className={`mt-0.5 text-xs font-semibold tabular-nums ${
                  summary.afterHoursEvents > 0 ? 'text-amber-700' : 'text-zinc-900'
                }`}
              >
                {summary.afterHoursEvents} events
              </div>
            </div>

            <div className="rounded-lg bg-zinc-50 border border-zinc-200/70 px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <Flame className="h-3 w-3 text-orange-500" />
                Busiest Day
              </div>
              <div className="mt-0.5 text-xs font-semibold text-zinc-900">
                {summary.busiestDay}
                {summary.busiestDayCount > 0 ? ` (${summary.busiestDayCount})` : ''}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FleetActivityHeatmapCard;
