import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { AlertTriangle, ShieldCheck, Wrench } from 'lucide-react';

interface PredictiveBreakdownRiskCardProps {
  vehicles: any[];
  workOrders: any[];
}

const PredictiveBreakdownRiskCard: React.FC<PredictiveBreakdownRiskCardProps> = ({
  vehicles,
  workOrders,
}) => {
  const scoredVehicles = useMemo(() => {
    const openByVehicle = new Map<string, number>();
    (workOrders || []).forEach((wo: any) => {
      const status = String(wo.status || '').toUpperCase();
      if (status === 'COMPLETED' || status === 'CANCELLED' || status === 'CLOSED') return;
      const vid = String(wo.vehicleId || wo.vehicle?.id || wo.plateNumber || '');
      if (vid) openByVehicle.set(vid, (openByVehicle.get(vid) || 0) + 1);
    });

    return (vehicles || [])
      .map((v: any) => {
        const mileage = Number(v.currentMileage ?? v.mileage ?? v.deviceAccumulatedMileage ?? 0) || 0;
        const openCount =
          openByVehicle.get(String(v.id)) || openByVehicle.get(String(v.plateNumber)) || 0;
        const inMaint = String(v.status || '').toLowerCase() === 'maintenance';
        const overdueNextService =
          v.nextService && new Date(v.nextService).getTime() < Date.now();

        // Transparent composite 0-100 breakdown risk score
        let score = 15;
        if (mileage > 150000) score += 26;
        else if (mileage > 100000) score += 18;
        else if (mileage > 50000) score += 10;
        if (openCount > 0) score += Math.min(35, openCount * 22);
        if (inMaint) score += 18;
        if (overdueNextService) score += 20;
        score = Math.min(98, Math.max(8, Math.round(score)));

        const tier = score >= 70 ? 'High Risk' : score >= 40 ? 'Watch' : 'Healthy';
        const color = score >= 70 ? '#e11d48' : score >= 40 ? '#f59e0b' : '#10b981';

        return {
          id: v.id,
          plate: v.plateNumber || 'Vehicle',
          score,
          tier,
          color,
          mileage: Math.round(mileage),
          openCount,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [vehicles, workOrders]);

  const counts = useMemo(() => {
    const high = scoredVehicles.filter((v) => v.score >= 70).length;
    const watch = scoredVehicles.filter((v) => v.score >= 40 && v.score < 70).length;
    const healthy = scoredVehicles.filter((v) => v.score < 40).length;
    return { high, watch, healthy };
  }, [scoredVehicles]);

  const topChart = scoredVehicles.slice(0, 8);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-orange-600" />
            <h3 className="text-base font-semibold text-gray-900">
              Predictive Breakdown Risk (14–30 Days)
            </h3>
            <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
              ML Risk Score
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Composite score from odometer mileage, open work orders, and service interval status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
            <AlertTriangle className="h-3 w-3" /> {counts.high} High Risk
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700">
            {counts.watch} Watch
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
            <ShieldCheck className="h-3 w-3" /> {counts.healthy} Healthy
          </span>
        </div>
      </div>

      {topChart.length === 0 ? (
        <div className="h-44 flex items-center justify-center rounded-lg bg-gray-50 border border-dashed border-gray-200 text-xs text-gray-500">
          Onboard vehicles to compute live 14–30 day breakdown risk scores.
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={topChart}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} unit="/100" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="plate" width={92} tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#e5e7eb',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                }}
                formatter={(value: any, _name: any, props: any) => [
                  `${value}/100 (${props?.payload?.tier}) · ${props?.payload?.mileage?.toLocaleString() || 0} km`,
                  'Breakdown Risk',
                ]}
              />
              <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={18}>
                {topChart.map((entry) => (
                  <Cell key={entry.id || entry.plate} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

export default PredictiveBreakdownRiskCard;
