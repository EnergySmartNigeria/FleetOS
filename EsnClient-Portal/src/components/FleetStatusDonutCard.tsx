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

  const slices = mode === 'status' ? statusSlices : fuelSlices;
  const total = vehicles?.length || 0;
  const chartSlices =
    total > 0
      ? slices.filter((s) => s.value > 0)
      : [{ name: 'No Vehicles', value: 1, color: '#e4e4e7' }];

  const activePill =
    accent === 'teal' ? 'bg-teal-600 text-white' : 'bg-orange-600 text-white';

  return (
    <div className="bg-white rounded-2xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col">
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
        <div className="flex-1 flex flex-col justify-between">
          <div className="relative h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={78}
                  paddingAngle={total > 0 ? 3 : 0}
                  stroke="none"
                >
                  {chartSlices.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                {total > 0 && (
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e4e4e7',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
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
      )}
    </div>
  );
};

export default FleetStatusDonutCard;
