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
}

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
      <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg z-50">
        <p className="text-sm font-semibold text-gray-900 mb-1">{label}</p>
        <p className="text-sm text-gray-600">
          Fuel Level: <span className="font-bold">{data.rawFuel?.toFixed(1)}%</span>
        </p>
        <p className="text-sm text-gray-600">
          Speed: <span className="font-bold">{data.gpsSpeed} km/h</span>
        </p>

        {data.isRefuel && (
          <div className="mt-2 text-xs font-bold text-purple-600 bg-purple-50 px-2 py-1 rounded">
            Refuel Event: +{data.fuelIncrease?.toFixed(1)}%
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
          now.toISOString()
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
    let lastValidFuel: number | null = null;

    data.forEach((point) => {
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
      });
    });
    return result;
  }, [data]);

  const hasFuelTelemetry = useMemo(
    () => processedData.some((p) => p.rawFuel > 0) || currentFuelLevel > 0,
    [processedData, currentFuelLevel],
  );

  return (
    <div className="bg-white p-6 border border-gray-100 rounded-[24px] shadow-sm w-full mt-6">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Vehicle Fuel Monitoring</h3>
          <p className="text-sm font-medium text-gray-500 mt-1">
            Vehicle: <span className="font-bold text-gray-800">{vehicleName}</span> • Current Fuel:{' '}
            <span className="font-bold text-blue-600">{currentFuelLevel.toFixed(1)}%</span>
          </p>
        </div>

        {/* Date range selector */}
        <div className="mt-4 md:mt-0 flex items-center bg-gray-50 border border-gray-200 rounded-xl p-1">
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
              domain={[0, 100]}
              tick={{ fontSize: 11, fill: '#6B7280', fontWeight: 600 }}
              tickFormatter={(val) => `${val}%`}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />
            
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
          <span className="text-xs font-bold text-gray-600">Refuel (stationary ≥8%)</span>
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
