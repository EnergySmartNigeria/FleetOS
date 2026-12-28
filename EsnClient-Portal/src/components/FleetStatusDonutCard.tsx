import React, { useMemo, useState } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';

interface FleetStatusDonutCardProps {
  vehicles: any[];
  isLoading?: boolean;
  accent?: 'teal' | 'orange';
}

type DonutMode = 'status' | 'fuel';

const FleetStatusDonutCard: React.FC<FleetStatusDonutCardProps> = ({
  vehicles,
  isLoading = false,
  accent = 'teal',
}) => {
  const [mode, setMode] = useState<DonutMode>('status');

  const statusSlices = useMemo(() => {
    let moving = 0;
    let idling = 0;
    let parked = 0;
    let offline = 0;

    (vehicles || []).forEach((v: any) => {
      const speed = Number(v.currentSpeed ?? v.speed ?? 0) || 0;
      const rpm = Number(v.currentRPM ?? 0) || 0;
      const isOnline =
        v.isOnline === true ||
        String(v.status || '').toLowerCase() === 'active' ||
        String(v.status || '').toLowerCase() === 'moving' ||
        speed > 0;

      if (speed > 2) moving += 1;
      else if (isOnline && (rpm > 0 || Number(v.timeSinceEngineStart || 0) > 0)) idling += 1;
      else if (isOnline) parked += 1;
      else offline += 1;
    });

    return [
      { name: 'Moving', value: moving, color: '#0d9488' },
      { name: 'Idling', value: idling, color: '#f59e0b' },
      { name: 'Parked', value: parked, color: '#0284c7' },
      { name: 'Offline', value: offline, color: '#94a3b8' },
    ];
  }, [vehicles]);

  const fuelSlices = useMemo(() => {
    let healthy = 0;
    let watch = 0;
    let low = 0;
    let uncalibrated = 0;

    (vehicles || []).forEach((v: any) => {
      const pct =
        v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
          ? Number(v.remainingFuelPercentage)
          : null;
      if (pct == null) uncalibrated += 1;
      else if (pct < 20) low += 1;
      else if (pct < 40) watch += 1;
      else healthy += 1;
    });

    return [
      { name: 'Healthy (>40%)', value: healthy, color: '#10b981' },
      { name: 'Watch (20–40%)', value: watch, color: '#f59e0b' },
      { name: 'Low (<20%)', value: low, color: '#f43f5e' },
      { name: 'No Sensor', value: uncalibrated, color: '#cbd5e1' },
    ];
  }, [vehicles]);

  const energyMix = useMemo(() => {
    let pms = 0;
    let diesel = 0;
    let cng = 0;
    let ev = 0;

    (vehicles || []).forEach((v: any) => {
      const raw = String(v.energyType || v.fuelType || 'PMS').toUpperCase();
      if (raw.includes('EV') || raw.includes('ELEC')) ev += 1;
      else if (raw.includes('CNG') || raw.includes('GAS')) cng += 1;
      else if (raw.includes('DIESEL') || raw.includes('AGO')) diesel += 1;
      else pms += 1;
    });

    return [
      { key: 'PMS', label: 'PMS', count: pms, color: '#f97316' },
      { key: 'AGO', label: 'Diesel', count: diesel, color: '#3b82f6' },
      { key: 'CNG', label: 'CNG', count: cng, color: '#10b981' },
      { key: 'EV', label: 'EV', count: ev, color: '#8b5cf6' },
    ];
  }, [vehicles]);

  const healthMetrics = useMemo(() => {
    const list = vehicles || [];
    let onlineCount = 0;
    let fuelSum = 0;
    let fuelTracked = 0;
    let attentionCount = 0;

    list.forEach((v: any) => {
      const speed = Number(v.currentSpeed ?? v.speed ?? 0) || 0;
      const isOnline =
        v.isOnline === true ||
        String(v.status || '').toLowerCase() === 'active' ||
        String(v.status || '').toLowerCase() === 'moving' ||
        speed > 0;
      if (isOnline) onlineCount += 1;

      const pct =
        v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
          ? Number(v.remainingFuelPercentage)
          : v.fuelLevel != null && !isNaN(Number(v.fuelLevel))
            ? Number(v.fuelLevel)
            : null;
      if (pct != null && pct >= 0 && pct <= 100) {
        fuelSum += pct;
        fuelTracked += 1;
      }

      const lowFuel = pct != null && pct < 20;
      const hasAlert = String(v.status || '').toUpperCase() === 'ALERT';
      if (lowFuel || hasAlert || !isOnline) {
        attentionCount += 1;
      }
    });

    const totalCount = list.length;
    const onlinePct = totalCount > 0 ? Math.round((onlineCount / totalCount) * 100) : 0;
    const avgFuelPct = fuelTracked > 0 ? Math.round(fuelSum / fuelTracked) : null;

    return {
      onlineCount,
      totalCount,
      onlinePct,
      avgFuelPct,
      fuelTracked,
      attentionCount,
    };
  }, [vehicles]);

  const slices = mode === 'status' ? statusSlices : fuelSlices;
  const total = vehicles?.length || 0;
  const chartSlices =
    total > 0
      ? slices.filter((s) => s.value > 0)
      : [{ name: 'No Vehicles', value: 1, color: '#e4e4e7' }];

  const activePill =
    accent === 'teal' ? 'bg-teal-600 text-white' : 'bg-orange-600 text-white';

  return (
    <div className="bg-white rounded-2xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col h-full">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base font-semibold text-zinc-950">
            {mode === 'status' ? 'Fleet Status Breakdown' : 'Tank Fuel Health'}
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            {mode === 'status'
              ? 'Live ignition & movement split'
              : 'Hardware fuel-probe distribution'}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-zinc-100 p-0.5">
          <button
            type="button"
            onClick={() => setMode('status')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              mode === 'status' ? activePill : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Status
          </button>
          <button
            type="button"
            onClick={() => setMode('fuel')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              mode === 'fuel' ? activePill : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Tank Health
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-4">
          <div>
            <div className="relative h-44 w-full">
              <ResponsiveContainer width="100%" height={176} minWidth={0}>
                <PieChart>
                  <Pie
                    data={chartSlices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={76}
                    paddingAngle={total > 0 ? 3 : 0}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {chartSlices.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  {total > 0 && (
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        color: '#f8fafc',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#f8fafc' }}
                    />
                  )}
                </PieChart>
              </ResponsiveContainer>

              {/* Centered Total */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-zinc-950 tabular-nums">{total}</span>
                <span className="text-[11px] font-medium text-zinc-500">
                  {total === 1 ? 'Vehicle' : 'Vehicles'}
                </span>
              </div>
            </div>

            {/* 2x2 Legend */}
            <div className="grid grid-cols-2 gap-2 mt-2">
              {slices.map((s) => {
                const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
                return (
                  <div
                    key={s.name}
                    className="flex items-center justify-between rounded-lg bg-zinc-50/90 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="text-zinc-700 font-medium truncate">{s.name}</span>
                    </div>
                    <span className="font-semibold text-zinc-900 tabular-nums ml-1">
                      {s.value}
                      <span className="text-[10px] font-normal text-zinc-400 ml-1">{pct}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fleet Energy Mix Bar */}
          <div className="pt-3 border-t border-zinc-100">
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-semibold text-zinc-700 uppercase tracking-wider text-[10px]">
                Fleet Energy Mix
              </span>
              <span className="text-zinc-400 tabular-nums">
                {energyMix.filter((e) => e.count > 0).map((e) => `${e.label} ${e.count}`).join(' · ') || 'No assets'}
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-md bg-zinc-100">
              {total > 0 ? (
                energyMix
                  .filter((e) => e.count > 0)
                  .map((e) => (
                    <div
                      key={e.key}
                      style={{
                        width: `${(e.count / total) * 100}%`,
                        backgroundColor: e.color,
                      }}
                      title={`${e.label}: ${e.count} (${Math.round((e.count / total) * 100)}%)`}
                    />
                  ))
              ) : (
                <div className="w-full bg-zinc-200" />
              )}
            </div>
          </div>

          {/* Bottom 3 Fleet Health Summary Tiles (aligns with Heatmap's bottom 3 tiles) */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                IoT Online
              </div>
              <div className="mt-1 text-sm font-bold text-emerald-500 tabular-nums">
                {healthMetrics.onlineCount}/{healthMetrics.totalCount}
              </div>
              <div className="text-[10px] text-zinc-500 tabular-nums">
                {healthMetrics.onlinePct}% active
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Avg Fuel
              </div>
              <div className="mt-1 text-sm font-bold text-sky-500 tabular-nums">
                {healthMetrics.avgFuelPct != null ? `${healthMetrics.avgFuelPct}%` : '—'}
              </div>
              <div className="text-[10px] text-zinc-500 tabular-nums">
                {healthMetrics.fuelTracked} tracked
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Attention
              </div>
              <div
                className={`mt-1 text-sm font-bold tabular-nums ${
                  healthMetrics.attentionCount > 0 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              >
                {healthMetrics.attentionCount}
              </div>
              <div className="text-[10px] text-zinc-500">
                {healthMetrics.attentionCount > 0 ? 'low / offline' : 'all clear'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FleetStatusDonutCard;
