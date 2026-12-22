import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  Car,
  Download,
  Fuel,
  Gauge,
  MapPin,
  Radio,
  Search,
} from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import FleetActivityHeatmapCard from '@/components/FleetActivityHeatmapCard';
import FleetStatusDonutCard from '@/components/FleetStatusDonutCard';
import FleetStoryBriefCard from '@/components/FleetStoryBriefCard';

interface FleetOsLiteOverviewProps {
  data: any;
  isLoading: boolean;
  error: string | null;
  vehicles: any[];
  isVehiclesLoading: boolean;
  intelligenceData: any;
  isIntelligenceLoading: boolean;
}

const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse bg-zinc-200 rounded ${className}`} />
);

const FleetOsLiteOverview: React.FC<FleetOsLiteOverviewProps> = ({
  data,
  isLoading,
  error,
  vehicles,
  isVehiclesLoading,
  intelligenceData,
  isIntelligenceLoading,
}) => {
  const navigate = useNavigate();
  const [vehicleSearch, setVehicleSearch] = useState('');

  const driverByPlate = useMemo(() => {
    const map = new Map<string, any>();
    (intelligenceData?.drivers || []).forEach((d: any) => {
      if (d.vehiclePlate) {
        map.set(String(d.vehiclePlate).trim().toLowerCase(), d);
      }
    });
    return map;
  }, [intelligenceData]);

  const flaggedDrivers = useMemo(
    () =>
      (intelligenceData?.drivers || []).filter(
        (d: any) =>
          d.trainingStatus !== 'Enrolled' &&
          (d.trainingStatus === 'Recommended' || d.trainingStatus === 'Poor' || Number(d.score) < 75)
      ),
    [intelligenceData]
  );

  const avgSafetyScore = useMemo(() => {
    const drivers = intelligenceData?.drivers || [];
    if (!drivers.length) return null;
    const sum = drivers.reduce((acc: number, d: any) => acc + (Number(d.score) || 0), 0);
    return Math.round(sum / drivers.length);
  }, [intelligenceData]);

  const totalVehicles = data?.summary?.vehicleCount ?? vehicles.length;
  const onlineVehicles = useMemo(
    () =>
      vehicles.filter(
        (v: any) =>
          v.isOnline === true ||
          String(v.status || '').toLowerCase() === 'active' ||
          String(v.status || '').toLowerCase() === 'moving' ||
          Number(v.currentSpeed || v.speed || 0) > 0
      ).length,
    [vehicles]
  );

  const calibratedVehicles = useMemo(
    () =>
      vehicles.filter(
        (v: any) => v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
      ),
    [vehicles]
  );

  const lowFuelVehicles = useMemo(
    () => calibratedVehicles.filter((v: any) => Number(v.remainingFuelPercentage) < 20),
    [calibratedVehicles]
  );

  const sortedByFuel = useMemo(
    () =>
      [...calibratedVehicles]
        .sort((a: any, b: any) => Number(a.remainingFuelPercentage) - Number(b.remainingFuelPercentage))
        .slice(0, 7),
    [calibratedVehicles]
  );

  const physicalTrend = data?.physicalTopUpVsConsumptionTrend ?? [];
  const consumptionSeries = useMemo(
    () =>
      physicalTrend.map((p: any) => ({
        week: p.week,
        consumedLiters: Math.round((Number(p.consumedLiters) || 0) * 10) / 10,
        pumpedLiters: Math.round((Number(p.pumpedLiters) || 0) * 10) / 10,
      })),
    [physicalTrend]
  );

  const iotWeeks = physicalTrend.filter(
    (p: any) => p.hasIotData && p.consumptionRate != null && Number(p.consumptionRate) > 0
  );
  const avgFleetRate = iotWeeks.length
    ? (
        iotWeeks.reduce((s: number, p: any) => s + (Number(p.consumptionRate) || 0), 0) /
        iotWeeks.length
      ).toFixed(1)
    : null;

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v: any) => {
      const matchedDriver = v.plateNumber
        ? driverByPlate.get(String(v.plateNumber).trim().toLowerCase())
        : null;
      const hay = `${v.plateNumber || ''} ${v.make || ''} ${v.model || ''} ${v.assignedDriver || ''} ${matchedDriver?.name || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, vehicleSearch, driverByPlate]);

  const handleExportCSV = () => {
    const headers = ['Vehicle Plate', 'Make/Model', 'Driver', 'Fuel Level (%)', 'Remaining (L)', 'Tank Capacity (L)', 'Consumption (L/100km)', 'Odometer (km)'];
    const rows = vehicles.map((v: any) => {
      const d = v.plateNumber ? driverByPlate.get(String(v.plateNumber).trim().toLowerCase()) : null;
      return [
        `"${v.plateNumber || 'N/A'}"`,
        `"${[v.make, v.model].filter(Boolean).join(' ') || 'N/A'}"`,
        `"${d?.name || v.assignedDriver || 'Unassigned'}"`,
        v.remainingFuelPercentage != null ? Number(v.remainingFuelPercentage).toFixed(1) : '',
        v.remainingFuel != null ? Number(v.remainingFuel).toFixed(1) : '',
        v.tankCapacity || '',
        v.fuelBaseline || '',
        v.mileage != null ? Math.round(Number(v.mileage)) : '',
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleetos_lite_overview_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const kpiCards = [
    {
      label: 'Total Fleet Vehicles',
      value: isLoading && isVehiclesLoading ? null : totalVehicles,
      sub: 'Registered & tracked assets',
      icon: Car,
      iconBg: 'bg-teal-50',
      iconText: 'text-teal-700',
      onClick: () => navigate('/vehicles'),
    },
    {
      label: 'Online / Active Fleet',
      value: isVehiclesLoading ? null : `${onlineVehicles} / ${vehicles.length || totalVehicles}`,
      sub: 'Live telemetry reporting',
      icon: Radio,
      iconBg: 'bg-emerald-50',
      iconText: 'text-emerald-700',
      onClick: () => navigate('/command-center'),
    },
    {
      label: 'Low Fuel Alerts (<20%)',
      value: isVehiclesLoading ? null : lowFuelVehicles.length,
      sub: calibratedVehicles.length > 0 ? `${calibratedVehicles.length} active fuel sensor(s)` : 'Awaiting fuel sensor',
      icon: Fuel,
      iconBg: lowFuelVehicles.length > 0 ? 'bg-amber-50' : 'bg-teal-50',
      iconText: lowFuelVehicles.length > 0 ? 'text-amber-700' : 'text-teal-700',
      onClick: () => navigate('/fuel-sensor-monitor'),
    },
    {
      label: 'Avg Driver Safety Score',
      value: isIntelligenceLoading ? null : avgSafetyScore != null ? `${avgSafetyScore} / 100` : '—',
      sub: flaggedDrivers.length > 0 ? `${flaggedDrivers.length} driver(s) flagged` : 'All drivers within limits',
      icon: Gauge,
      iconBg: flaggedDrivers.length > 0 ? 'bg-red-50' : 'bg-teal-50',
      iconText: flaggedDrivers.length > 0 ? 'text-red-600' : 'text-teal-700',
      onClick: () => navigate('/driver-intelligence'),
    },
  ];

  return (
    <DashboardLayout>
      <PageHeader />

      <main className="flex-1 overflow-auto p-6 bg-zinc-50">
        <div className="max-w-full mx-auto space-y-6">
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-zinc-950 tracking-tight">Fleet Overview</h2>
              <p className="text-sm text-zinc-500 mt-0.5">
                Live vehicle telemetry, fuel levels, driver intelligence, and operational health
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/command-center')}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Live Command Center</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/ai-agents')}
                className="px-4 py-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-800 text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <i className="fi fi-rr-microchip text-teal-600 text-sm leading-none" aria-hidden="true" />
                <span>AI Agents</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium">
              Could not load fleet overview data: {error}
            </div>
          )}

          {/* 4 Pure Fleet KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={card.onClick}
                  className="bg-white rounded-2xl p-5 border border-zinc-200/90 shadow-2xs text-left w-full hover:border-teal-300 hover:shadow-sm transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className={`w-10 h-10 ${card.iconBg} ${card.iconText} rounded-xl flex items-center justify-center`}>
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs font-medium text-zinc-500 mb-1">{card.label}</p>
                  {card.value === null ? (
                    <Skeleton className="h-7 w-24" />
                  ) : (
                    <p className="text-2xl font-bold text-zinc-950 tracking-tight tabular-nums">
                      {card.value}
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-400 mt-1">{card.sub}</p>
                </button>
              );
            })}
          </div>

          {/* Executive Fleet Story Brief */}
          <FleetStoryBriefCard
            data={data}
            vehicles={vehicles}
            intelligenceData={intelligenceData}
            isLoading={isLoading && isVehiclesLoading}
            isLite={true}
          />

          {/* Driver Safety / Fuel Behaviour Alert Banner */}
          {!isIntelligenceLoading && flaggedDrivers.length > 0 && (
            <div className="bg-red-50/90 border border-red-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-900">
                    {flaggedDrivers.length} {flaggedDrivers.length === 1 ? 'driver' : 'drivers'} flagged for inefficient or unsafe driving this month
                  </p>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    Overspeeding, excessive idling, or harsh driving patterns detected from post-trip telemetry
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/driver-intelligence')}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Review Drivers
              </button>
            </div>
          )}

          {/* Executive Visual Row: Fleet Operations Heatmap + Fleet Status Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <FleetActivityHeatmapCard
                vehicles={vehicles}
                isLoading={isVehiclesLoading}
                accent="teal"
                isLite={true}
              />
            </div>
            <div className="lg:col-span-5">
              <FleetStatusDonutCard
                vehicles={vehicles}
                isLoading={isVehiclesLoading}
                accent="teal"
              />
            </div>
          </div>

          {/* Charts Row — 100% Telemetry & Physical Fuel (Zero Onafriq) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Physical Fuel Consumption Trend (Litres) */}
            <div className="bg-white rounded-2xl p-6 border border-zinc-200/90 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base font-semibold text-zinc-950">Fuel Consumption Trend</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">Weekly physical fuel volume (Litres) from telemetry</p>
                </div>
                {avgFleetRate && (
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 text-xs font-semibold border border-teal-200/70">
                    Avg {avgFleetRate} L/100km
                  </span>
                )}
              </div>
              {isLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : consumptionSeries.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-zinc-400">
                  Telemetry fuel volume data will appear as vehicles complete trips
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={consumptionSeries} margin={{ top: 10, right: 16, left: 4, bottom: 10 }}>
                      <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#71717a' }}
                        width={52}
                        tickFormatter={(v: number) => `${v}L`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderColor: '#e4e4e7',
                          borderRadius: '0.75rem',
                          fontSize: '12px',
                        }}
                        formatter={(value: any, name: any) => [`${Number(value).toLocaleString()} L`, String(name)]}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line
                        type="monotone"
                        dataKey="consumedLiters"
                        name="Fuel Consumed (L)"
                        stroke="#0d9488"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#0d9488' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="pumpedLiters"
                        name="Fuel Refilled (L)"
                        stroke="#6366f1"
                        strokeWidth={2}
                        dot={{ r: 3, fill: '#6366f1' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Live Vehicle Fuel Levels (Lowest First) */}
            <div className="bg-white rounded-2xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-semibold text-zinc-950">Vehicle Fuel Levels</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">Lowest tank levels prioritized for attention</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/fuel-sensor-monitor')}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  View all →
                </button>
              </div>
              {isVehiclesLoading ? (
                <Skeleton className="h-64 w-full" />
              ) : sortedByFuel.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-zinc-400">
                  No calibrated fuel tanks yet
                </div>
              ) : (
                <div className="space-y-3.5 flex-1">
                  {sortedByFuel.map((v: any) => {
                    const pct = Math.max(0, Math.min(100, Number(v.remainingFuelPercentage) || 0));
                    const barColor =
                      pct < 20 ? 'bg-red-500' : pct < 40 ? 'bg-amber-500' : 'bg-teal-600';
                    return (
                      <div
                        key={v.id}
                        onClick={() => navigate(`/vehicles/${encodeURIComponent(String(v.plateNumber || v.id).trim().replace(/\s+/g, '-'))}`)}
                        className="cursor-pointer group"
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-zinc-900 group-hover:text-teal-700 transition-colors">
                            {v.plateNumber}{' '}
                            <span className="font-normal text-zinc-400">
                              {[v.make, v.model].filter(Boolean).join(' ')}
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums text-zinc-700">
                            {pct.toFixed(1)}%
                            {v.remainingFuel != null && v.tankCapacity ? (
                              <span className="text-zinc-400 font-normal">
                                {' '}
                                ({Number(v.remainingFuel).toFixed(1)}L / {v.tankCapacity}L)
                              </span>
                            ) : null}
                          </span>
                        </div>
                        <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Fleet Telemetry Table (Zero Card / Onafriq Columns) */}
          <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-zinc-950">Fleet Status &amp; Telemetry</h3>
                <p className="text-xs text-zinc-500">Live fuel level, odometer, and driver assignment</p>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={vehicleSearch}
                    onChange={(e) => setVehicleSearch(e.target.value)}
                    placeholder="Search plate, make, driver..."
                    className="pl-8 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 w-56"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50/80 border-b border-zinc-100 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="px-6 py-3">Vehicle</th>
                    <th className="px-6 py-3">Driver</th>
                    <th className="px-6 py-3">Fuel Level</th>
                    <th className="px-6 py-3">Rate (L/100km)</th>
                    <th className="px-6 py-3">Odometer</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {isVehiclesLoading ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-xs text-zinc-400">
                        Loading fleet telemetry...
                      </td>
                    </tr>
                  ) : filteredVehicles.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-xs text-zinc-400">
                        No vehicles match your search.
                      </td>
                    </tr>
                  ) : (
                    filteredVehicles.map((v: any) => {
                      const d = v.plateNumber
                        ? driverByPlate.get(String(v.plateNumber).trim().toLowerCase())
                        : null;
                      const pct =
                        v.remainingFuelPercentage != null ? Number(v.remainingFuelPercentage) : null;
                      const isLow = pct != null && pct < 20;
                      const slug = encodeURIComponent(
                        String(v.plateNumber || v.id).trim().replace(/\s+/g, '-')
                      );
                      return (
                        <tr key={v.id} className="hover:bg-zinc-50/60 transition-colors">
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <div className="font-semibold text-zinc-900 font-mono text-xs">
                              {v.plateNumber}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {[v.make, v.model].filter(Boolean).join(' ') || '—'}
                            </div>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-zinc-700">
                            {d?.name || v.assignedDriver || <span className="text-zinc-400">Unassigned</span>}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            {pct != null ? (
                              <div className="flex items-center gap-2.5">
                                <div className="w-20 h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      isLow ? 'bg-red-500' : pct < 40 ? 'bg-amber-500' : 'bg-teal-600'
                                    }`}
                                    style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                                  />
                                </div>
                                <span className="text-xs font-semibold tabular-nums text-zinc-800">
                                  {pct.toFixed(1)}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-zinc-400">Not calibrated</span>
                            )}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-zinc-700 tabular-nums">
                            {v.fuelBaseline ? `${Number(v.fuelBaseline).toFixed(1)}` : '—'}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-xs text-zinc-700 tabular-nums">
                            {v.mileage != null ? `${Math.round(Number(v.mileage)).toLocaleString()} km` : '—'}
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                isLow
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : pct != null
                                  ? 'bg-teal-50 text-teal-700 border border-teal-200'
                                  : 'bg-zinc-100 text-zinc-600'
                              }`}
                            >
                              {isLow ? 'Low Fuel' : pct != null ? 'Normal' : 'Tracked'}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={() => navigate(`/vehicles/${slug}`)}
                              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer"
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>
    </DashboardLayout>
  );
};

export default FleetOsLiteOverview;
