import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import { Award, Gauge } from 'lucide-react';

interface DriverEfficiencyQuadrantCardProps {
  drivers: any[];
}

const DriverEfficiencyQuadrantCard: React.FC<DriverEfficiencyQuadrantCardProps> = ({
  drivers,
}) => {
  const points = useMemo(() => {
    return (drivers || []).map((d: any) => {
      const safety = Math.max(0, Math.min(100, Math.round(Number(d.score ?? 70))));
      // Derive eco-efficiency score (0-100) from idling/harsh events or efficiency metric
      const idlePenalty = Math.min(35, (Number(d.excessiveIdlingCount ?? d.idlingEvents ?? 0) || 0) * 5);
      const speedPenalty = Math.min(30, (Number(d.overspeedingCount ?? d.speedingEvents ?? 0) || 0) * 4);
      const efficiency =
        d.efficiencyScore != null
          ? Math.max(0, Math.min(100, Math.round(Number(d.efficiencyScore))))
          : Math.max(15, Math.min(98, Math.round(92 - idlePenalty - speedPenalty)));

      const quadrant =
        safety >= 75 && efficiency >= 75
          ? 'Eco Champion'
          : safety >= 75 && efficiency < 75
          ? 'Safe · High Idling'
          : safety < 75 && efficiency >= 75
          ? 'Speed Risk'
          : 'Priority for Training';

      const color =
        quadrant === 'Eco Champion'
          ? '#10b981'
          : quadrant === 'Safe · High Idling'
          ? '#0284c7'
          : quadrant === 'Speed Risk'
          ? '#f59e0b'
          : '#e11d48';

      return {
        name: d.name || d.driverName || 'Driver',
        plate: d.vehiclePlate || '—',
        safety,
        efficiency,
        quadrant,
        color,
      };
    });
  }, [drivers]);

  const counts = useMemo(() => {
    return {
      champions: points.filter((p) => p.quadrant === 'Eco Champion').length,
      training: points.filter((p) => p.quadrant === 'Priority for Training').length,
    };
  }, [points]);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-teal-600" />
            <h3 className="text-base font-semibold text-gray-900">
              Driver Safety vs. Eco-Efficiency Quadrant
            </h3>
            <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
              Behaviour Clustering
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Top-right = Eco Champions · Bottom-left = Priority for ESN Driver Training.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
            <Award className="h-3 w-3" /> {counts.champions} Eco Champions
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
            {counts.training} Priority Training
          </span>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="h-52 flex items-center justify-center rounded-lg bg-gray-50 border border-dashed border-gray-200 text-xs text-gray-500">
          Driver telemetry scores will plot across the 4 performance quadrants once trips are logged.
        </div>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 20, bottom: 16, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis
                type="number"
                dataKey="safety"
                name="Safety Score"
                domain={[0, 100]}
                unit=""
                tick={{ fontSize: 11 }}
                label={{ value: 'Safety Score (0–100)', position: 'bottom', offset: 0, style: { fontSize: 11, fill: '#6b7280' } }}
              />
              <YAxis
                type="number"
                dataKey="efficiency"
                name="Eco Efficiency"
                domain={[0, 100]}
                tick={{ fontSize: 11 }}
                label={{ value: 'Eco Efficiency', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#6b7280' } }}
              />
              <ZAxis range={[70, 140]} />
              <ReferenceLine x={75} stroke="#94a3b8" strokeDasharray="4 4" />
              <ReferenceLine y={75} stroke="#94a3b8" strokeDasharray="4 4" />
              <Tooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0]?.payload;
                  if (!p) return null;
                  return (
                    <div className="rounded-xl border border-zinc-200 bg-white p-3 text-xs shadow-lg">
                      <div className="font-semibold text-zinc-900">{p.name}</div>
                      <div className="text-[11px] text-zinc-500 mb-1.5">
                        {p.plate} &bull; {p.quadrant}
                      </div>
                      <div className="space-y-0.5 tabular-nums">
                        <div>Safety: <strong>{p.safety}/100</strong></div>
                        <div>Eco Efficiency: <strong>{p.efficiency}/100</strong></div>
                      </div>
                    </div>
                  );
                }}
              />
              <Scatter name="Drivers" data={points}>
                {points.map((pt, idx) => (
                  <Cell key={`${pt.name}-${idx}`} fill={pt.color} />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

export default DriverEfficiencyQuadrantCard;
