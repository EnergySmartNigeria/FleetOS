import React, { useEffect, useState, useMemo } from 'react';
import {
  AreaChart,
  Area,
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

const CustomDot = (props: any) => {
  const { cx, cy, payload } = props;
  if (!cx || !cy) return null;

  if (payload.isRefuel) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={5.5}
        fill="#f97316"
        stroke="#ffffff"
        strokeWidth={2}
      />
    );
  }
  if (payload.isTheft) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={5.5}
        fill="#ef4444"
        stroke="#ffffff"
        strokeWidth={2}
      />
    );
  }
  if (payload.showDot) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={3.5}
        fill="#f97316"
        stroke="#ffffff"
        strokeWidth={1.5}
      />
    );
  }
  return null;
};

const CustomTooltip = ({ active, payload, label, metricMode }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const pct = data.rawFuel != null ? Number(data.rawFuel).toFixed(1) : '0.0';
    const litres = data.litresFuel != null ? Number(data.litresFuel).toFixed(1) : '0.0';
    const speed = data.gpsSpeed != null ? Math.round(data.gpsSpeed) : 0;
    const isMoving = speed > 2;

    return (
      <div className="bg-white p-3.5 border border-gray-100 rounded-xl shadow-xl z-50 min-w-[200px]">
        <p className="text-xs font-semibold text-gray-500 mb-2">{label}</p>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-gray-500">Fuel Level:</span>
            <span className="font-bold text-gray-900">{pct}% ({litres} L)</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-500">Vehicle State:</span>
            <span className={`font-semibold ${isMoving ? 'text-green-600' : 'text-gray-600'}`}>
              {isMoving ? `Driving (${speed} km/h)` : 'Parked / Idling'}
            </span>
          </div>
        </div>

        {data.isRefuel && (
          <div className="mt-2.5 text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-1 rounded-md flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
            Top-up Event: +{data.fuelIncrease?.toFixed(1)}{metricMode === 'liters' ? 'L' : '%'}
          </div>
        )}
        {data.isTheft && (
          <div className="mt-2.5 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-1 rounded-md flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            Rapid Drop: -{data.fuelDecrease?.toFixed(1)}{metricMode === 'liters' ? 'L' : '%'}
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

  const processedData = useMemo(() => {
    const result: any[] = [];
    const capacity = tankCapacity && Number(tankCapacity) > 0 ? Number(tankCapacity) : 70;
    const fuelPoints = data.filter((p) => p.fuelLevel != null || p.remainingFuel != null);
    const step = Math.max(1, Math.floor(fuelPoints.length / 10));

    fuelPoints.forEach((point, index) => {
      let fuelIncrease = 0;
      let fuelDecrease = 0;
      const fuel =
        point.fuelLevel != null
          ? Number(point.fuelLevel)
          : (Number(point.remainingFuel) / capacity) * 100;
      const litres = (fuel / 100) * capacity;

      if (index > 0) {
        const prevFuel = result[index - 1].rawFuel;
        if (fuel > prevFuel) {
          fuelIncrease = fuel - prevFuel;
        } else if (fuel < prevFuel) {
          fuelDecrease = prevFuel - fuel;
        }
      }

      const isStationary = point.gpsSpeed === 0;
      const refuel = point.isRefuelEvent || fuelIncrease >= 5;
      const theft = point.isAnomaly || (fuelDecrease >= 5 && isStationary);
      const showDot = index === 0 || index === fuelPoints.length - 1 || index % step === 0;

      result.push({
        ...point,
        formattedTime: (() => {
          if (!point.gpsTime) return '';
          try {
            const clean = String(point.gpsTime).includes('T') ? point.gpsTime : String(point.gpsTime).replace(' ', 'T');
            const d = new Date(clean);
            return isNaN(d.getTime()) ? String(point.gpsTime) : d.toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
          } catch {
            return String(point.gpsTime || '');
          }
        })(),
        rawFuel: fuel,
        litresFuel: litres,
        displayFuel: metricMode === 'liters' ? Math.round(litres * 10) / 10 : Math.round(fuel * 10) / 10,
        fuelIncrease: metricMode === 'liters' ? (fuelIncrease / 100) * capacity : fuelIncrease,
        fuelDecrease: metricMode === 'liters' ? (fuelDecrease / 100) * capacity : fuelDecrease,
        isRefuel: refuel,
        isTheft: theft,
        showDot,
      });
    });
    return result;
  }, [data, tankCapacity, metricMode]);

  const capacityNum = tankCapacity && Number(tankCapacity) > 0 ? Number(tankCapacity) : 70;
  const currentLitresDisplay = remainingLitres != null && remainingLitres > 0
    ? remainingLitres.toFixed(1)
    : ((currentFuelLevel / 100) * capacityNum).toFixed(1);

  const yDomain = metricMode === 'liters' ? [0, capacityNum] : [0, 100];
  const yTicks = metricMode === 'liters'
    ? [0, Math.round(capacityNum * 0.25), Math.round(capacityNum * 0.5), Math.round(capacityNum * 0.75), capacityNum]
    : [0, 25, 50, 75, 100];

  return (
    <div className="bg-white rounded-lg p-5 shadow-sm border border-gray-200 w-full mt-6">
      {/* Header section matching Dashboard card styling */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-gray-900">Vehicle Fuel Monitoring</h3>
            {isVirtual && (
              <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                Virtual Tracking
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Vehicle: <span className="font-semibold text-gray-700">{vehicleName}</span> • Current Fuel:{' '}
            <span className="font-semibold text-orange-600">{currentFuelLevel.toFixed(1)}%</span> ({currentLitresDisplay} L)
          </p>
        </div>

        {/* Action Toggles: Metric (L/% ) & Date Range */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Unit Toggle */}
          <div className="flex items-center bg-gray-100 p-0.5 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setMetricMode('percent')}
              className={`px-2.5 py-1 font-semibold rounded-md transition-all ${
                metricMode === 'percent'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Fuel (%)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('liters')}
              className={`px-2.5 py-1 font-semibold rounded-md transition-all ${
                metricMode === 'liters'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Volume (L)
            </button>
          </div>

          {/* Date range selector */}
          <div className="flex items-center bg-gray-100 p-0.5 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setDateRange('24h')}
              className={`px-2.5 py-1 font-semibold rounded-md transition-all ${
                dateRange === '24h' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Last 24h
            </button>
            <button
              type="button"
              onClick={() => setDateRange('7d')}
              className={`px-2.5 py-1 font-semibold rounded-md transition-all ${
                dateRange === '7d' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => setDateRange('30d')}
              className={`px-2.5 py-1 font-semibold rounded-md transition-all ${
                dateRange === '30d' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Last 30 Days
            </button>
          </div>
        </div>
      </div>

      {/* Main Visualization */}
      <div className="h-64 sm:h-72 w-full relative">
        {loading && (
          <div className="absolute inset-0 z-10 bg-white/70 flex items-center justify-center">
            <div className="flex flex-col items-center">
              <div className="w-7 h-7 border-3 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xs text-gray-500 font-semibold mt-2">Loading Fuel Telemetry...</p>
            </div>
          </div>
        )}
        
        {error && !loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <p className="text-red-500 font-semibold text-xs bg-red-50 border border-red-200 px-4 py-2 rounded-lg">{error}</p>
          </div>
        )}

        {!loading && processedData.length === 0 && !error && (
          <div className="absolute inset-0 z-10 flex items-center justify-center text-xs text-gray-400">
            No telemetry points recorded for this range.
          </div>
        )}

        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={processedData} margin={{ top: 10, right: 10, left: -22, bottom: 0 }}>
            <defs>
              <linearGradient id="fuelLevelGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#f97316" stopOpacity={0.25} />
                <stop offset="100%" stopColor="#f97316" stopOpacity={0.02} />
              </linearGradient>
            </defs>

            {/* Subtle horizontal grid lines */}
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />

            <XAxis
              dataKey="formattedTime"
              tick={{ fontSize: 9.5, fill: '#9ca3af' }}
              tickMargin={8}
              minTickGap={30}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={yDomain}
              ticks={yTicks}
              tick={{ fontSize: 9.5, fill: '#9ca3af' }}
              tickFormatter={(val) => metricMode === 'liters' ? `${Math.round(val)}L` : `${Math.round(val)}%`}
              axisLine={false}
              tickLine={false}
            />

            <Tooltip content={<CustomTooltip metricMode={metricMode} tankCapacity={capacityNum} />} />

            {/* Main Smooth Monotone Spline Curve with Gradient Fill */}
            <Area
              type="monotone"
              dataKey="displayFuel"
              stroke="#f97316"
              strokeWidth={2.5}
              fill="url(#fuelLevelGradient)"
              dot={<CustomDot />}
              activeDot={{ r: 5, fill: '#f97316', stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Footer Row: Legend & Efficiency Badge */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mt-4 pt-3 border-t border-gray-100">
        {/* Sleek Legend matching Dashboard */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
            <span className="text-gray-500">Fuel Level</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-600 border border-white shadow-xs" />
            <span className="text-gray-500">Top-Up Event</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 border border-white shadow-xs" />
            <span className="text-gray-500">Suspected Drop</span>
          </div>
        </div>

        {/* Vehicle Baseline / Efficiency Badge */}
        {fuelBaseline ? (
          <span className="text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-full">
            Vehicle Baseline: {fuelBaseline} L/100km
          </span>
        ) : (
          <span className="text-xs font-medium text-gray-500 bg-gray-50 border border-gray-200 px-2.5 py-0.5 rounded-full">
            Tank Capacity: {capacityNum} L
          </span>
        )}
      </div>
    </div>
  );
};

export default FleetFuelChart;
