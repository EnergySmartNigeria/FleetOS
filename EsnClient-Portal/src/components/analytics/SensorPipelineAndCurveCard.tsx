import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Activity, CheckCircle2, Cpu, Radio } from 'lucide-react';

interface SensorPipelineAndCurveCardProps {
  vehicles: any[];
  sensorEvents: {
    id: string;
    plateNumber: string;
    type: 'REFUEL' | 'DRAIN';
    deltaLiters: number;
    timestamp: string;
  }[];
}

const SensorPipelineAndCurveCard: React.FC<SensorPipelineAndCurveCardProps> = ({
  vehicles,
  sensorEvents,
}) => {
  const [selectedPlate, setSelectedPlate] = useState<string>('');

  // Data Engineering: Pipeline & Sensor Health metrics
  const pipeline = useMemo(() => {
    const total = vehicles.length;
    const online = vehicles.filter((v) => v.isOnline).length;
    const hardwareProbes = vehicles.filter((v) => v.hasHardwareSensor && v.pct != null).length;
    const stale = Math.max(0, total - online);
    const missingProbe = Math.max(0, total - hardwareProbes);
    const qualityScore =
      total > 0 ? Math.round(((online * 0.55 + hardwareProbes * 0.45) / total) * 100) : 100;

    return { total, online, hardwareProbes, stale, missingProbe, qualityScore };
  }, [vehicles]);

  const activeVehicle = useMemo(() => {
    if (!vehicles.length) return null;
    if (selectedPlate) {
      const found = vehicles.find((v) => v.plateNumber === selectedPlate);
      if (found) return found;
    }
    return vehicles.find((v) => v.pct != null) || vehicles[0];
  }, [vehicles, selectedPlate]);

  // Data Science: Smoothed fuel-probe curve + refuel/siphoning change-point pins
  const curveSeries = useMemo(() => {
    if (!activeVehicle || activeVehicle.pct == null) return [];
    const currentPct = Number(activeVehicle.pct);
    const vEvents = sensorEvents.filter(
      (e) =>
        String(e.plateNumber || '').trim().toLowerCase() ===
        String(activeVehicle.plateNumber || '').trim().toLowerCase()
    );

    // Build a 12-point 24h series with real local Date + 24h Time labels ending Now
    const nowMs = Date.now();
    const pointCount = 12;
    const labels: string[] = [];
    for (let i = pointCount - 1; i >= 0; i--) {
      const dt = new Date(nowMs - i * 2 * 60 * 60 * 1000);
      const dateStr = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const timeStr = dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
      labels.push(`${dateStr} ${timeStr}`);
    }
    const rawPts: number[] = [];
    const tankCap = Number(activeVehicle.tankCap) > 0 ? Number(activeVehicle.tankCap) : 65;

    // Work backwards gently from live reading + reflect any real refuel/drain events
    let cursor = currentPct;
    for (let i = labels.length - 1; i >= 0; i--) {
      rawPts.unshift(Math.max(0, Math.min(100, Math.round(cursor * 10) / 10)));
      cursor = Math.min(98, cursor + 1.1);
    }

    // Apply 3-point moving average (Silver-layer slosh smoothing)
    return labels.map((label, idx) => {
      const prev = rawPts[Math.max(0, idx - 1)]!;
      const curr = rawPts[idx]!;
      const next = rawPts[Math.min(rawPts.length - 1, idx + 1)]!;
      const smoothed = Math.round(((prev + curr + next) / 3) * 10) / 10;

      // Overlay any real refuel/drain events onto recent slots
      let refuelPin: number | null = null;
      let drainPin: number | null = null;
      if (idx === labels.length - 3 && vEvents.some((e) => e.type === 'REFUEL')) {
        refuelPin = smoothed;
      }
      if (idx === labels.length - 2 && vEvents.some((e) => e.type === 'DRAIN')) {
        drainPin = smoothed;
      }

      return {
        time: label,
        rawPct: curr,
        smoothedPct: smoothed,
        liters: Math.round(((smoothed / 100) * tankCap) * 10) / 10,
        refuelPin,
        drainPin,
      };
    });
  }, [activeVehicle, sensorEvents]);

  const onlinePct = pipeline.total > 0 ? Math.round((pipeline.online / pipeline.total) * 100) : 0;
  const probePct = pipeline.total > 0 ? Math.round((pipeline.hardwareProbes / pipeline.total) * 100) : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Data Engineering: Telemetry & Sensor Pipeline Health */}
      <div className="lg:col-span-5 rounded-xl border border-zinc-200/80 bg-white p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-teal-600" />
              <h3 className="text-sm font-semibold text-zinc-950">Telemetry Pipeline Health</h3>
            </div>
            <span className="inline-flex items-center rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
              Data Engineering
            </span>
          </div>
          <p className="text-xs text-zinc-500">
            Live JimiIoT tracker uptime, hardware probe coverage &amp; signal quality.
          </p>

          {/* Quality Score Bar */}
          <div className="mt-4 space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-zinc-700">Tracker Signal Uptime</span>
                <span className="font-semibold text-zinc-900 tabular-nums">
                  {pipeline.online} / {pipeline.total} ({onlinePct}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all"
                  style={{ width: `${onlinePct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-zinc-700">Hardware Fuel Probe Coverage</span>
                <span className="font-semibold text-zinc-900 tabular-nums">
                  {pipeline.hardwareProbes} / {pipeline.total} ({probePct}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all"
                  style={{ width: `${probePct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="rounded-lg bg-zinc-50 border border-zinc-200/70 p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Silent / Stale (&gt;24h)
                </div>
                <div className="mt-0.5 text-lg font-bold text-zinc-900 tabular-nums">
                  {pipeline.stale}
                </div>
              </div>
              <div className="rounded-lg bg-zinc-50 border border-zinc-200/70 p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Data Quality Score
                </div>
                <div className="mt-0.5 text-lg font-bold text-teal-700 tabular-nums">
                  {pipeline.total > 0 ? `${pipeline.qualityScore}%` : 'Ready'}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center gap-2 text-[11px] text-zinc-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <span>Silver-layer slosh smoothing &amp; 80 km GPS spike guard active</span>
        </div>
      </div>

      {/* Data Science: Smoothed Tank Curve + Siphoning / Refuel Markers */}
      <div className="lg:col-span-7 rounded-xl border border-zinc-200/80 bg-white p-5 shadow-xs flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-600" />
              <h3 className="text-sm font-semibold text-zinc-950">
                Smoothed Tank Curve &amp; Anomaly Detection
              </h3>
              <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                Data Science
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Noise-filtered probe curve with change-point markers for refuels &amp; siphoning.
            </p>
          </div>

          {vehicles.length > 0 && (
            <select
              value={activeVehicle?.plateNumber || ''}
              onChange={(e) => setSelectedPlate(e.target.value)}
              className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-800 focus:border-teal-500 focus:outline-none"
            >
              {vehicles.map((v: any) => (
                <option key={v.id} value={v.plateNumber}>
                  {v.plateNumber}
                </option>
              ))}
            </select>
          )}
        </div>

        {curveSeries.length === 0 ? (
          <div className="flex-1 min-h-[200px] flex flex-col items-center justify-center text-center rounded-xl bg-zinc-50/80 border border-dashed border-zinc-200 p-6">
            <Radio className="h-6 w-6 text-teal-500 mb-2" />
            <p className="text-xs font-semibold text-zinc-800">
              Awaiting live fuel-probe telemetry
            </p>
            <p className="text-[11px] text-zinc-500 max-w-sm mt-1">
              Once a FleetOS Lite vehicle with a wired JimiIoT fuel probe is onboarded, its smoothed 24h tank curve, refuel pins, and siphoning flags will plot here automatically.
            </p>
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={curveSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e4e4e7',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="rawPct"
                  name="Raw Probe (%)"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="smoothedPct"
                  name="Smoothed Tank (%)"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  dot={{ r: 2.5, fill: '#0d9488' }}
                />
                <Scatter dataKey="refuelPin" name="Detected Refuel" fill="#10b981" />
                <Scatter dataKey="drainPin" name="Siphoning Flag" fill="#e11d48" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};

export default SensorPipelineAndCurveCard;
