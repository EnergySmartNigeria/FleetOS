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
  ReferenceLine,
} from 'recharts';
import { getVehiclePlayback } from '@/services/vehicleService';
import type { TrackPoint } from '@/services/vehicleService';
import { getFuelHistory } from '@/services/fuelService';
import type { FuelHistoryLog } from '@/services/fuelService';

interface FleetFuelChartProps {
  vehicleId: string;
  vehicleName: string;
  currentFuelLevel: number;
}

const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  if (!lat1 || !lng1 || !lat2 || !lng2) return 0;
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Ignore GPS glitch jumps (> 10 km between adjacent breadcrumbs) or tiny stationary jitter (< 0.015 km)
  if (!Number.isFinite(dist) || dist < 0.015 || dist > 10) return 0;
  return dist;
};

const formatDuration = (hours: number | null | undefined): string => {
  if (hours == null || !Number.isFinite(hours) || hours <= 0) return '';
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
};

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
      <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg z-50 min-w-[210px]">
        <p className="text-sm font-semibold text-gray-900 mb-1">{label}</p>
        <p className="text-sm text-gray-600">
          Fuel Level: <span className="font-bold">{data.rawFuel?.toFixed(1)}%</span>
        </p>
        <p className="text-sm text-gray-600">
          Speed: <span className="font-bold">{data.gpsSpeed} km/h</span>
        </p>
        {typeof data.kmSinceLastRefuel === 'number' && data.kmSinceLastRefuel > 0 && (
          <p className="text-xs text-gray-500 mt-1">
            KM since last fill:{' '}
            <span className="font-bold text-gray-800">{data.kmSinceLastRefuel.toFixed(1)} km</span>
          </p>
        )}

        {data.isRefuel && (
          <div className="mt-2 text-xs font-bold text-purple-700 bg-purple-50 border border-purple-100 px-2.5 py-1.5 rounded-lg space-y-1">
            <div>Refuel Event: +{data.fuelIncrease?.toFixed(1)}%</div>
            {typeof data.kmBeforeNextFill === 'number' && (
              <div className="text-emerald-700 font-semibold">
                {data.isOngoingPeriod ? 'KM driven since fill' : 'KM before next fill'}:{' '}
                <span className="font-bold">{data.kmBeforeNextFill.toFixed(1)} km</span>
                {data.hoursBeforeNextFill ? (
                  <span className="text-gray-500 font-normal">
                    {' '}
                    ({data.isOngoingPeriod ? 'ongoing • ' : ''}
                    {formatDuration(data.hoursBeforeNextFill)})
                  </span>
                ) : null}
              </div>
            )}
          </div>
        )}
        {data.isTheft && (
          <div className="mt-2 text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded">
            Potential Theft: -{data.fuelDecrease?.toFixed(1)}%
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
}) => {
  const [dateRange, setDateRange] = useState<'24h' | '7d' | '30d'>('7d');
  const [data, setData] = useState<TrackPoint[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelHistoryLog[]>([]);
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

        const [playbackRes, historyRes] = await Promise.allSettled([
          getVehiclePlayback(vehicleId, start.toISOString(), now.toISOString()),
          getFuelHistory({ vehicleId, page: 1, limit: 8 }),
        ]);

        if (playbackRes.status === 'fulfilled') {
          setData(playbackRes.value.points || []);
        } else {
          setError(playbackRes.reason?.message || 'Failed to fetch fuel history');
          setData([]);
        }

        if (historyRes.status === 'fulfilled') {
          setFuelLogs(historyRes.value.data || []);
        } else {
          setFuelLogs([]);
        }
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

  const processedData = useMemo(() => {
    const result: any[] = [];
    let lastValidFuel: number | null = null;
    let cumKm = 0;
    let prevLat: number | null = null;
    let prevLng: number | null = null;

    data.forEach((point) => {
      const lat = Number(point.lat);
      const lng = Number(point.lng);
      if (prevLat !== null && prevLng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
        cumKm += haversineKm(prevLat, prevLng, lat, lng);
      }
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
        prevLat = lat;
        prevLng = lng;
      }

      // Only plot real percentage readings (avoid mixing remainingFuel litres onto 0-100% axis)
      if (point.fuelLevel == null || isNaN(Number(point.fuelLevel))) {
        return;
      }
      const fuel = Math.max(0, Math.min(100, Number(point.fuelLevel)));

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

      // Refuel only happens when stationary, with a meaningful jump (>=8%) and non-zero prior reading
      const hadPositivePrior = result.length > 0 && result[result.length - 1].rawFuel > 0;
      const refuel = isStationary && hadPositivePrior && (Boolean(point.isRefuelEvent) || fuelIncrease >= 8);
      // Theft only flagged when stationary, non-zero reading (ignore key-off 0% dropouts), and >=10% drop
      const theft = isStationary && hadPositivePrior && fuel > 0 && fuelDecrease >= 10;

      result.push({
        ...point,
        formattedTime: new Date(point.gpsTime).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        rawFuel: fuel,
        movingFuel: isMoving ? fuel : null,
        stationaryFuel: isStationary ? fuel : null,
        fuelIncrease,
        fuelDecrease,
        isRefuel: refuel,
        isTheft: theft,
        cumKm,
        kmSinceLastRefuel: 0,
        kmBeforeNextFill: null as number | null,
        hoursBeforeNextFill: null as number | null,
        isOngoingPeriod: false,
      });
    });

    // Annotate distance driven between consecutive refuel events on the graph
    const refuelIndices: number[] = [];
    let lastRefuelKm: number | null = null;
    result.forEach((pt, idx) => {
      if (pt.isRefuel) {
        refuelIndices.push(idx);
        lastRefuelKm = pt.cumKm;
      }
      if (lastRefuelKm !== null) {
        pt.kmSinceLastRefuel = Math.max(0, pt.cumKm - lastRefuelKm);
      }
    });

    const lastIdx = result.length - 1;
    refuelIndices.forEach((rIdx, pos) => {
      const curr = result[rIdx];
      const nextIdx = pos + 1 < refuelIndices.length ? refuelIndices[pos + 1] : lastIdx;
      const next = result[nextIdx];
      const isOngoing = pos + 1 >= refuelIndices.length;

      const distKm = Math.max(0, (next?.cumKm ?? curr.cumKm) - curr.cumKm);
      const currMs = new Date(curr.gpsTime).getTime();
      const nextMs = new Date(next?.gpsTime ?? curr.gpsTime).getTime();
      const hours = Number.isFinite(currMs) && Number.isFinite(nextMs)
        ? Math.max(0, (nextMs - currMs) / (1000 * 60 * 60))
        : null;

      curr.kmBeforeNextFill = Number(distKm.toFixed(1));
      curr.hoursBeforeNextFill = hours != null ? Number(hours.toFixed(1)) : null;
      curr.isOngoingPeriod = isOngoing;
    });

    return result;
  }, [data]);

  const sensorRefuelMarkers = useMemo(
    () => processedData.filter((p) => p.isRefuel),
    [processedData],
  );

  // Build unified fuelling cycles list (prefer backend Fuel Logs with exact odometer/GPS kmBeforeNextFill, fallback to sensor-detected refuels)
  const fuellingCycles = useMemo(() => {
    const logCycles = fuelLogs
      .filter((log) => log.kmBeforeNextFill != null)
      .slice(0, 6)
      .map((log) => ({
        id: log.id,
        dateLabel: log.dateTime,
        subtitle: log.location || `${log.litres}L ${log.productType}`,
        kmBeforeNextFill: Number(log.kmBeforeNextFill),
        hoursBeforeNextFill: log.hoursBeforeNextFill ?? null,
        isOngoingPeriod: Boolean(log.isOngoingPeriod),
        amountLabel: log.cost > 0 ? `₦${Number(log.cost).toLocaleString()}` : null,
      }));

    if (logCycles.length > 0) return logCycles;

    return [...sensorRefuelMarkers]
      .reverse()
      .slice(0, 6)
      .map((pt, idx) => ({
        id: `sensor-${idx}-${pt.gpsTime}`,
        dateLabel: pt.formattedTime,
        subtitle: `Sensor refuel (+${pt.fuelIncrease?.toFixed(1)}%)`,
        kmBeforeNextFill: Number(pt.kmBeforeNextFill ?? 0),
        hoursBeforeNextFill: pt.hoursBeforeNextFill ?? null,
        isOngoingPeriod: Boolean(pt.isOngoingPeriod),
        amountLabel: null as string | null,
      }));
  }, [fuelLogs, sensorRefuelMarkers]);

  const avgKmPerFill = useMemo(() => {
    const completed = fuellingCycles.filter((c) => !c.isOngoingPeriod && c.kmBeforeNextFill > 0);
    const pool = completed.length > 0 ? completed : fuellingCycles.filter((c) => c.kmBeforeNextFill > 0);
    if (pool.length === 0) return null;
    const total = pool.reduce((sum, c) => sum + c.kmBeforeNextFill, 0);
    return Number((total / pool.length).toFixed(1));
  }, [fuellingCycles]);

  const hasFuelTelemetry = useMemo(
    () => processedData.some((p) => p.rawFuel > 0) || currentFuelLevel > 0,
    [processedData, currentFuelLevel],
  );

  return (
    <div className="bg-white p-6 border border-gray-100 rounded-[24px] shadow-sm w-full mt-6">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-3">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Vehicle Fuel Monitoring</h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-gray-500 mt-1">
            <span>
              Vehicle: <span className="font-bold text-gray-800">{vehicleName}</span>
            </span>
            <span>•</span>
            <span>
              Current Fuel: <span className="font-bold text-blue-600">{currentFuelLevel.toFixed(1)}%</span>
            </span>
            {avgKmPerFill !== null && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="6" cy="19" r="3" />
                    <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
                    <circle cx="18" cy="5" r="3" />
                  </svg>
                  Avg {avgKmPerFill.toLocaleString()} km / fill
                </span>
              </>
            )}
          </div>
        </div>

        {/* Date range selector */}
        <div className="mt-2 md:mt-0 flex items-center bg-gray-50 border border-gray-200 rounded-xl p-1 self-start md:self-auto">
          <button
            onClick={() => setDateRange('24h')}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors ${
              dateRange === '24h' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Last 24h
          </button>
          <button
            onClick={() => setDateRange('7d')}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors ${
              dateRange === '7d' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Last 7 Days
          </button>
          <button
            onClick={() => setDateRange('30d')}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors ${
              dateRange === '30d' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Last 30 Days
          </button>
        </div>
      </div>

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
          <ComposedChart data={hasFuelTelemetry ? processedData : []} margin={{ top: 22, right: 16, left: -10, bottom: 0 }}>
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
              domain={[0, 100]}
              tick={{ fontSize: 11, fill: '#6B7280', fontWeight: 600 }}
              tickFormatter={(val) => `${val}%`}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />

            {/* Refuel markers with distance driven before next fuelling */}
            {hasFuelTelemetry &&
              sensorRefuelMarkers.slice(0, 6).map((pt, idx) => (
                <ReferenceLine
                  key={`refuel-line-${idx}-${pt.gpsTime}`}
                  x={pt.formattedTime}
                  stroke="#A855F7"
                  strokeDasharray="4 4"
                  strokeOpacity={0.65}
                  label={{
                    value:
                      typeof pt.kmBeforeNextFill === 'number'
                        ? `${pt.kmBeforeNextFill} km${pt.isOngoingPeriod ? ' →' : ''}`
                        : 'Refuel',
                    position: 'top',
                    fill: '#7E22CE',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
              ))}
            
            {/* Shading for Moving Periods */}
            <Area
              type="stepAfter"
              dataKey="movingFuel"
              stroke="none"
              fill="#D1FAE5" // Light green
              fillOpacity={0.6}
              connectNulls={false}
              isAnimationActive={false}
            />
            
            {/* Shading for Stationary Periods */}
            <Area
              type="stepAfter"
              dataKey="stationaryFuel"
              stroke="none"
              fill="#F3F4F6" // Light gray
              fillOpacity={0.6}
              connectNulls={false}
              isAnimationActive={false}
            />

            {/* Main Fuel Line */}
            <Line
              type="monotone"
              dataKey="rawFuel"
              stroke="#3B82F6" // Neutral blue
              strokeWidth={2}
              dot={<CustomDot />}
              activeDot={{ r: 6, fill: '#3B82F6', stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Distance Covered Between Fuellings Strip */}
      {fuellingCycles.length > 0 && (
        <div className="mt-5 pt-4 border-t border-gray-100">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 22V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
                  <path d="M15 11h2a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2v0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 4" />
                  <path d="M3 22h12" />
                  <path d="M7 9h4" />
                </svg>
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  KM Driven Before Next Fuelling
                </h4>
                <p className="text-[11px] text-gray-500">
                  Distance covered during each fuelling period
                </p>
              </div>
            </div>
            {avgKmPerFill !== null && (
              <span className="text-xs font-bold text-gray-700 bg-gray-50 border border-gray-200 px-3 py-1 rounded-full">
                Average: <span className="text-emerald-700">{avgKmPerFill.toLocaleString()} km</span> / fill
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {fuellingCycles.map((cycle) => (
              <div
                key={cycle.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50/70 border border-gray-200/80"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900 truncate">{cycle.dateLabel}</p>
                  <p className="text-[11px] text-gray-500 truncate mt-0.5">
                    {cycle.subtitle}
                    {cycle.amountLabel ? ` • ${cycle.amountLabel}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      cycle.isOngoingPeriod
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {cycle.kmBeforeNextFill.toLocaleString()} km
                  </span>
                  <p className="text-[10px] font-medium text-gray-500 mt-0.5">
                    {cycle.isOngoingPeriod
                      ? `Since fill${cycle.hoursBeforeNextFill ? ` • ${formatDuration(cycle.hoursBeforeNextFill)}` : ''}`
                      : `Before next fill${cycle.hoursBeforeNextFill ? ` • ${formatDuration(cycle.hoursBeforeNextFill)}` : ''}`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-6 mt-6 pt-4 border-t border-gray-100">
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
          <span className="text-xs font-bold text-gray-600">Refuel (with KM before next fill)</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 bg-[#EF4444] rotate-45 transform border border-white shadow-sm"></div>
          <span className="text-xs font-bold text-gray-600">Suspected Theft (stationary ≥10% drop)</span>
        </div>
      </div>
    </div>
  );
};

export default FleetFuelChart;
