import React, { useEffect, useState, useMemo } from 'react';
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { getVehiclePlayback } from '@/services/vehicleService';
import type { TrackPoint } from '@/services/vehicleService';

interface FleetFuelChartProps {
  vehicleId: string;
  vehicleName: string;
  currentFuelLevel: number;
  tankCapacity?: number;
  fuelBaseline?: number;
  remainingLitres?: number;
  isVirtual?: boolean;
}

interface TopUpInterval {
  fromLabel: string;
  toLabel: string;
  startOdo: number;
  endOdo: number;
  distanceKm: number;
}

const fmtKm = (val: number | null | undefined) =>
  val != null && Number.isFinite(val)
    ? `${val.toLocaleString(undefined, { maximumFractionDigits: 1 })} km`
    : '—';

const CustomDot = (props: any) => {
  const { cx, cy, payload } = props;
  if (!cx || !cy) return null;

  if (payload.isRefuel) {
    return <circle cx={cx} cy={cy} r={6} fill="#A855F7" stroke="#fff" strokeWidth={2} />;
  }
  if (payload.isTheft) {
    return (
      <polygon
        points={`${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}`}
        fill="#EF4444"
      />
    );
  }
  return null;
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg z-50 min-w-[220px]">
        <p className="text-sm font-semibold text-gray-900 mb-1.5">{label}</p>
        <div className="space-y-1 text-xs">
          <p className="text-gray-600 flex justify-between gap-3">
            <span>Fuel Level:</span>
            <span className="font-bold text-gray-900">
              {data.rawFuel?.toFixed(1)}% ({data.litresFuel?.toFixed(1)} L)
            </span>
          </p>
          <p className="text-gray-600 flex justify-between gap-3">
            <span>Odometer:</span>
            <span className="font-bold text-gray-900">{fmtKm(data.effectiveOdometer)}</span>
          </p>
          <p className="text-gray-600 flex justify-between gap-3">
            <span>{data.hasPrevTopUpInWindow ? 'Since Last Top-Up:' : 'Distance in Range:'}</span>
            <span className="font-bold text-blue-600">
              {data.distanceFromAnchor != null ? `+${data.distanceFromAnchor.toFixed(1)} km` : '—'}
            </span>
          </p>
          <p className="text-gray-600 flex justify-between gap-3">
            <span>Speed:</span>
            <span className="font-bold text-gray-900">{Math.round(data.gpsSpeed || 0)} km/h</span>
          </p>
        </div>

        {data.isRefuel && (
          <div className="mt-2 text-xs font-bold text-purple-700 bg-purple-50 border border-purple-100 px-2.5 py-1.5 rounded">
            <div>
              Refuel Event: +{data.fuelIncreasePct?.toFixed(1)}% (+{data.fuelIncreaseLitres?.toFixed(1)} L)
            </div>
            {data.topUpIntervalDist != null && (
              <div className="font-semibold text-[11px] text-purple-600 mt-0.5">
                {data.topUpHasPrev
                  ? `Distance from previous top-up: ${data.topUpIntervalDist.toFixed(1)} km (${fmtKm(data.topUpPrevOdo)} → ${fmtKm(data.effectiveOdometer)})`
                  : `Odometer at Top-Up: ${fmtKm(data.effectiveOdometer)}`}
              </div>
            )}
          </div>
        )}
        {data.isTheft && (
          <div className="mt-2 text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded">
            Potential Theft: -{data.fuelDecreasePct?.toFixed(1)}% (-{data.fuelDecreaseLitres?.toFixed(1)} L)
          </div>
        )}
      </div>
    );
  }
  return null;
};

const FleetFuelChart: React.FC<FleetFuelChartProps> = ({
  vehicleId,
  vehicleName,
  currentFuelLevel,
  tankCapacity = 70,
  fuelBaseline,
  remainingLitres,
  isVirtual = false,
}) => {
  const [dateRange, setDateRange] = useState<'24h' | '7d' | '30d'>('7d');
  const [metricMode, setMetricMode] = useState<'percent' | 'liters'>('percent');
  const [data, setData] = useState<TrackPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchFuelData = async () => {
      setLoading(true);
      setError(null);
      try {
        const now = new Date();
        const start = new Date();

        if (dateRange === '24h') {
          start.setHours(now.getHours() - 24);
        } else if (dateRange === '7d') {
          start.setDate(now.getDate() - 7);
        } else if (dateRange === '30d') {
          start.setDate(now.getDate() - 30);
        }

        const response = await getVehiclePlayback(
          vehicleId,
          start.toISOString(),
          now.toISOString(),
          true
        );
        setData(response.points || []);
      } catch (err: any) {
        setError(err.message || 'Failed to fetch fuel history');
      } finally {
        setLoading(false);
      }
    };

    if (vehicleId) {
      fetchFuelData();
    }
  }, [vehicleId, dateRange]);

  const capacityNum = tankCapacity && Number(tankCapacity) > 0 ? Number(tankCapacity) : 70;

  const { processedData, topUpIntervals, rangeSummary } = useMemo(() => {
    const result: any[] = [];
    const intervals: TopUpInterval[] = [];
    let lastValidFuel: number | null = null;
    let firstOdo: number | null = null;
    let lastMaxOdo: number | null = null;
    let lastTopUpOdo: number | null = null;
    let lastTopUpLabel: string | null = null;

    data.forEach((point) => {
      if (point.fuelLevel == null && point.remainingFuel == null) {
        return;
      }
      const rawPct =
        point.fuelLevel != null && !isNaN(Number(point.fuelLevel))
          ? Number(point.fuelLevel)
          : (Number(point.remainingFuel) / capacityNum) * 100;
      if (isNaN(rawPct)) return;

      const fuel = Math.max(0, Math.min(100, rawPct));
      const litres = (fuel / 100) * capacityNum;

      const rawOdo = point.mileage != null && !isNaN(Number(point.mileage)) && Number(point.mileage) > 0
        ? Number(point.mileage)
        : null;
      if (rawOdo !== null) {
        if (firstOdo === null) firstOdo = rawOdo;
        lastMaxOdo = lastMaxOdo !== null ? Math.max(lastMaxOdo, rawOdo) : rawOdo;
      }
      const effectiveOdo = lastMaxOdo;

      let fuelIncrease = 0;
      let fuelDecrease = 0;
      if (lastValidFuel !== null) {
        if (fuel > lastValidFuel) {
          fuelIncrease = fuel - lastValidFuel;
        } else if (fuel < lastValidFuel) {
          fuelDecrease = lastValidFuel - fuel;
        }
      }
      lastValidFuel = fuel;

      const isMoving = (point.gpsSpeed || 0) > 2;
      const isStationary = !isMoving;

      const hadPositivePrior = result.length > 0 && result[result.length - 1].rawFuel > 0;
      const refuel =
        Boolean(point.isRefuelEvent) ||
        (isStationary && hadPositivePrior && fuelIncrease >= 8);
      const theft =
        Boolean(point.isAnomaly) ||
        (isStationary && hadPositivePrior && fuel > 0 && fuelDecrease >= 10);

      const formattedTime = new Date(point.gpsTime).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const anchorOdo = lastTopUpOdo ?? firstOdo;
      const distanceFromAnchor =
        effectiveOdo != null && anchorOdo != null ? Math.max(0, effectiveOdo - anchorOdo) : null;

      let topUpIntervalDist: number | null = null;
      let topUpPrevOdo: number | null = null;
      let topUpHasPrev = false;

      if (refuel) {
        if (lastTopUpOdo != null && effectiveOdo != null && lastTopUpLabel) {
          topUpHasPrev = true;
          topUpPrevOdo = lastTopUpOdo;
          topUpIntervalDist = Math.max(0, effectiveOdo - lastTopUpOdo);
          intervals.push({
            fromLabel: lastTopUpLabel,
            toLabel: formattedTime,
            startOdo: lastTopUpOdo,
            endOdo: effectiveOdo,
            distanceKm: topUpIntervalDist,
          });
        } else if (effectiveOdo != null && firstOdo != null) {
          topUpPrevOdo = firstOdo;
          topUpIntervalDist = Math.max(0, effectiveOdo - firstOdo);
        }
        if (effectiveOdo != null) {
          lastTopUpOdo = effectiveOdo;
          lastTopUpLabel = formattedTime;
        }
      }

      const displayValue =
        metricMode === 'liters'
          ? Math.round(litres * 10) / 10
          : Math.round(fuel * 10) / 10;

      result.push({
        ...point,
        formattedTime,
        rawFuel: fuel,
        litresFuel: litres,
        displayFuel: displayValue,
        movingFuel: isMoving ? displayValue : null,
        stationaryFuel: isStationary ? displayValue : null,
        fuelIncreasePct: fuelIncrease,
        fuelDecreasePct: fuelDecrease,
        fuelIncreaseLitres: (fuelIncrease / 100) * capacityNum,
        fuelDecreaseLitres: (fuelDecrease / 100) * capacityNum,
        effectiveOdometer: effectiveOdo,
        hasPrevTopUpInWindow: lastTopUpOdo != null,
        distanceFromAnchor: refuel ? (topUpIntervalDist ?? 0) : distanceFromAnchor,
        topUpIntervalDist,
        topUpPrevOdo,
        topUpHasPrev,
        isRefuel: refuel,
        isTheft: theft,
      });
    });

    const totalDistanceKm =
      firstOdo != null && lastMaxOdo != null ? Math.max(0, lastMaxOdo - firstOdo) : null;
    const distSinceLastTopUp =
      lastTopUpOdo != null && lastMaxOdo != null ? Math.max(0, lastMaxOdo - lastTopUpOdo) : null;

    return {
      processedData: result,
      topUpIntervals: intervals,
      rangeSummary: {
        startOdo: firstOdo,
        endOdo: lastMaxOdo,
        totalDistanceKm,
        lastTopUpOdo,
        lastTopUpLabel,
        distSinceLastTopUp,
      },
    };
  }, [data, capacityNum, metricMode]);

  const hasFuelTelemetry = useMemo(
    () => processedData.some((p) => p.rawFuel > 0) || currentFuelLevel > 0,
    [processedData, currentFuelLevel],
  );

  const currentLitresDisplay =
    remainingLitres != null && remainingLitres >= 0
      ? remainingLitres.toFixed(1)
      : ((currentFuelLevel / 100) * capacityNum).toFixed(1);

  const yDomain: [number, number] = metricMode === 'liters' ? [0, capacityNum] : [0, 100];

  return (
    <div className="bg-white p-6 border border-gray-100 rounded-[24px] shadow-sm w-full mt-6">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-gray-900">Vehicle Fuel Monitoring</h3>
            {isVirtual && (
              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                Virtual Tracking
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-gray-500 mt-1">
            Vehicle: <span className="font-bold text-gray-800">{vehicleName}</span> • Current Fuel:{' '}
            <span className="font-bold text-blue-600">{currentFuelLevel.toFixed(1)}%</span> ({currentLitresDisplay} L)
          </p>
        </div>

        {/* Unit toggle + Date range selector */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-gray-50 border border-gray-200 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setMetricMode('percent')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                metricMode === 'percent' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Fuel (%)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('liters')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                metricMode === 'liters' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Volume (L)
            </button>
          </div>

          <div className="flex items-center bg-gray-50 border border-gray-200 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setDateRange('24h')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                dateRange === '24h' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Last 24h
            </button>
            <button
              type="button"
              onClick={() => setDateRange('7d')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                dateRange === '7d' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => setDateRange('30d')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                dateRange === '30d' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Last 30 Days
            </button>
          </div>
        </div>
      </div>

      {/* Distance & Odometer Between Top-Ups Summary Strip */}
      {!loading && rangeSummary.endOdo != null && (
        <div className="flex flex-wrap items-center gap-2.5 mb-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50/70 border border-blue-100 text-xs">
            <span className="text-gray-500 font-medium">Range Odometer:</span>
            <span className="font-bold text-gray-900">
              {fmtKm(rangeSummary.startOdo)} → {fmtKm(rangeSummary.endOdo)}
            </span>
            {rangeSummary.totalDistanceKm != null && (
              <span className="font-bold text-blue-600 ml-1">
                ({rangeSummary.totalDistanceKm.toFixed(1)} km covered)
              </span>
            )}
          </div>

          {rangeSummary.lastTopUpOdo != null && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 border border-purple-200 text-xs">
              <span className="w-2 h-2 rounded-full bg-[#A855F7]" />
              <span className="text-purple-700 font-medium">Since Last Top-Up:</span>
              <span className="font-bold text-purple-900">
                {rangeSummary.distSinceLastTopUp != null ? `${rangeSummary.distSinceLastTopUp.toFixed(1)} km` : '0.0 km'}
              </span>
              <span className="text-purple-600 font-medium">
                (Top-Up Odo: {fmtKm(rangeSummary.lastTopUpOdo)})
              </span>
            </div>
          )}

          {topUpIntervals.map((iv, idx) => (
            <div
              key={`${iv.fromLabel}-${idx}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50/60 border border-purple-100 text-xs"
            >
              <span className="text-purple-700 font-semibold">
                Top-Up #{idx + 1} → #{idx + 2}:
              </span>
              <span className="font-bold text-purple-900">{iv.distanceKm.toFixed(1)} km</span>
              <span className="text-gray-500 font-medium">
                ({fmtKm(iv.startOdo)} → {fmtKm(iv.endOdo)})
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Main Visualization */}
      <div className="h-80 w-full relative">
        {loading && (
          <div className="absolute inset-0 z-10 bg-white/70 flex items-center justify-center">
            <div className="flex flex-col items-center">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm text-gray-500 font-bold mt-2">Loading Fuel Data...</p>
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <p className="text-red-500 font-bold text-sm bg-red-50 px-4 py-2 rounded-xl">{error}</p>
          </div>
        )}

        {!loading && (!hasFuelTelemetry || processedData.length === 0) && !error && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <p className="text-gray-500 font-bold text-sm bg-gray-50 px-4 py-2 rounded-xl">
              {processedData.length === 0
                ? 'No fuel data available for the selected range.'
                : 'No fuel-level sensor telemetry reported for this vehicle.'}
            </p>
          </div>
        )}

        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={hasFuelTelemetry ? processedData : []} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
            <XAxis
              dataKey="formattedTime"
              tick={{ fontSize: 11, fill: '#6B7280', fontWeight: 600 }}
              tickMargin={10}
              minTickGap={30}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={yDomain}
              tick={{ fontSize: 11, fill: '#6B7280', fontWeight: 600 }}
              tickFormatter={(val) => (metricMode === 'liters' ? `${Math.round(val)}L` : `${Math.round(val)}%`)}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />

            {/* Shading for Moving Periods */}
            <Area
              type="stepAfter"
              dataKey="movingFuel"
              stroke="none"
              fill="#D1FAE5"
              fillOpacity={0.6}
              connectNulls={false}
              isAnimationActive={false}
            />

            {/* Shading for Stationary Periods */}
            <Area
              type="stepAfter"
              dataKey="stationaryFuel"
              stroke="none"
              fill="#F3F4F6"
              fillOpacity={0.6}
              connectNulls={false}
              isAnimationActive={false}
            />

            {/* Main Fuel Line */}
            <Line
              type="monotone"
              dataKey="displayFuel"
              stroke="#3B82F6"
              strokeWidth={2}
              dot={<CustomDot />}
              activeDot={{ r: 6, fill: '#3B82F6', stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Legend + Vehicle Baseline */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 pt-4 border-t border-gray-100">
        <div className="flex flex-wrap items-center justify-center gap-6">
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-[#3B82F6] rounded-full"></div>
            <span className="text-xs font-bold text-gray-600">Fuel Level</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-4 h-4 bg-[#D1FAE5] rounded"></div>
            <span className="text-xs font-bold text-gray-600">Moving</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-4 h-4 bg-[#F3F4F6] rounded"></div>
            <span className="text-xs font-bold text-gray-600">Stationary</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-[#A855F7] rounded-full border border-white shadow-sm"></div>
            <span className="text-xs font-bold text-gray-600">Refuel / Top-Up</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-[#EF4444] rotate-45 transform border border-white shadow-sm"></div>
            <span className="text-xs font-bold text-gray-600">Suspected Theft</span>
          </div>
        </div>

        {fuelBaseline ? (
          <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
            Vehicle Baseline: {fuelBaseline} L/100km
          </span>
        ) : (
          <span className="text-xs font-bold text-gray-600 bg-gray-50 border border-gray-200 px-2.5 py-0.5 rounded-full">
            Tank Capacity: {capacityNum} L
          </span>
        )}
      </div>
    </div>
  );
};

export default FleetFuelChart;
