import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Activity,
  Clock,
  Download,
  Flame,
  Gauge,
  Moon,
  RefreshCw,
  Search,
} from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import IdlingWasteCalculatorCard from '@/components/tools/IdlingWasteCalculatorCard';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import api from '@/services/api';

type UtilTab = 'utilization' | 'idling' | 'after-hours';

interface TripRecord {
  id: string;
  plateNumber: string;
  driverName: string;
  startTime: string;
  endTime?: string | undefined;
  distanceKm: number;
  durationMins: number;
  idleMins: number;
  isAfterHours: boolean;
  isWeekend: boolean;
}

const UtilizationIdlingPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { fleetSummary, isLoading } = useAppSelector((state) => state.vehicles);

  const [activeTab, setActiveTab] = useState<UtilTab>('utilization');
  const [searchQuery, setSearchQuery] = useState('');
  const [workStartHour, setWorkStartHour] = useState<number>(6);
  const [workEndHour, setWorkEndHour] = useState<number>(19);
  const [idleBurnRateLph, setIdleBurnRateLph] = useState<number>(1.2);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      await dispatch(fetchFleetSummary());
      try {
        const res = await api.get('/client/trips');
        const raw: any[] = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.trips)
          ? res.data.trips
          : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
        const mapped: TripRecord[] = raw.map((t: any, idx: number) => {
          const startStr = t.startTime || t.startedAt || t.createdAt || new Date().toISOString();
          const d = new Date(startStr);
          const hr = d.getHours();
          const day = d.getDay();
          const isWeekend = day === 0 || day === 6;
          const isAfterHours = hr < workStartHour || hr >= workEndHour || isWeekend;
          return {
            id: String(t.id || idx),
            plateNumber: t.plateNumber || t.vehicle?.plateNumber || 'Unknown',
            driverName: t.driverName || t.driver?.name || 'Unassigned',
            startTime: startStr,
            endTime: t.endTime || t.endedAt,
            distanceKm: Number(t.distanceKm ?? t.distance ?? 0) || 0,
            durationMins: Number(t.durationMinutes ?? t.durationMins ?? 0) || 0,
            idleMins: Number(t.idleMinutes ?? t.idleMins ?? 0) || 0,
            isAfterHours,
            isWeekend,
          };
        });
        setTrips(mapped);
      } catch {
        setTrips([]);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const vehicles = useMemo(() => (Array.isArray(fleetSummary) ? fleetSummary : []), [fleetSummary]);

  // Re-evaluate after-hours flag dynamically when user adjusts workday hours
  const evaluatedTrips = useMemo(() => {
    return trips.map((t) => {
      const d = new Date(t.startTime);
      const hr = d.getHours();
      const day = d.getDay();
      const isWeekend = day === 0 || day === 6;
      const isAfterHours = hr < workStartHour || hr >= workEndHour || isWeekend;
      return { ...t, isWeekend, isAfterHours };
    });
  }, [trips, workStartHour, workEndHour]);

  const vehicleRows = useMemo(() => {
    return vehicles.map((v: any) => {
      const plateKey = String(v.plateNumber || '').trim().toLowerCase();
      const vTrips = evaluatedTrips.filter(
        (t) => String(t.plateNumber || '').trim().toLowerCase() === plateKey
      );
      const speed = Number(v.currentSpeed ?? v.speed ?? 0) || 0;
      const rpm = Number(v.currentRPM ?? 0) || 0;
      const isOnline =
        v.isOnline === true ||
        String(v.status || '').toLowerCase() === 'active' ||
        String(v.status || '').toLowerCase() === 'moving' ||
        speed > 0;
      const isCurrentlyIdling = isOnline && speed === 0 && (rpm > 0 || Number(v.timeSinceEngineStart || 0) > 0);
      const stateLabel = speed > 0 ? 'Moving' : isCurrentlyIdling ? 'Idling' : isOnline ? 'Parked' : 'Offline';

      const totalTripMins = vTrips.reduce((s, t) => s + t.durationMins, 0);
      const totalIdleMins = vTrips.reduce((s, t) => s + t.idleMins, 0) + (isCurrentlyIdling ? Math.round(Number(v.timeSinceEngineStart || 0) / 60) : 0);
      const activeHours = Math.round((totalTripMins / 60) * 10) / 10;
      const idleHours = Math.round((totalIdleMins / 60) * 10) / 10;
      const idleFuelWastedL = Math.round(idleHours * idleBurnRateLph * 10) / 10;
      const odometerKm = Number(v.currentMileage ?? v.mileage ?? v.deviceAccumulatedMileage ?? 0) || 0;
      const utilizationPct =
        totalTripMins > 0 ? Math.min(100, Math.round((totalTripMins / (8 * 60)) * 100)) : speed > 0 ? 15 : 0;

      return {
        ...v,
        speed,
        isOnline,
        isCurrentlyIdling,
        stateLabel,
        activeHours,
        idleHours,
        idleFuelWastedL,
        odometerKm,
        utilizationPct,
        afterHoursCount: vTrips.filter((t) => t.isAfterHours).length,
      };
    });
  }, [vehicles, evaluatedTrips, idleBurnRateLph]);

  const stats = useMemo(() => {
    const total = vehicleRows.length;
    const activeCount = vehicleRows.filter((v) => v.stateLabel === 'Moving' || v.utilizationPct > 0).length;
    const avgUtilization =
      total > 0 ? Math.round(vehicleRows.reduce((s, v) => s + v.utilizationPct, 0) / total) : 0;
    const totalDistanceKm = evaluatedTrips.reduce((s, t) => s + t.distanceKm, 0);
    const totalIdleHours =
      Math.round(vehicleRows.reduce((s, v) => s + v.idleHours, 0) * 10) / 10;
    const totalIdleFuelL =
      Math.round(totalIdleHours * idleBurnRateLph * 10) / 10;
    const afterHoursTrips = evaluatedTrips.filter((t) => t.isAfterHours).length;
    return {
      total,
      activeCount,
      avgUtilization,
      totalDistanceKm,
      totalIdleHours,
      totalIdleFuelL,
      afterHoursTrips,
    };
  }, [vehicleRows, evaluatedTrips, idleBurnRateLph]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vehicleRows;
    return vehicleRows.filter(
      (v) =>
        String(v.plateNumber || '').toLowerCase().includes(q) ||
        String(v.make || '').toLowerCase().includes(q) ||
        String(v.model || '').toLowerCase().includes(q) ||
        String(v.assignedDriver || v.driver?.name || '').toLowerCase().includes(q)
    );
  }, [vehicleRows, searchQuery]);

  const idlingRows = useMemo(
    () =>
      filteredRows
        .filter((v) => v.isCurrentlyIdling || v.idleHours > 0)
        .sort((a, b) => b.idleHours - a.idleHours),
    [filteredRows]
  );

  const afterHoursList = useMemo(
    () => evaluatedTrips.filter((t) => t.isAfterHours),
    [evaluatedTrips]
  );

  const chartData = useMemo(
    () =>
      vehicleRows.slice(0, 10).map((v) => ({
        plate: v.plateNumber,
        activeHours: v.activeHours,
        idleHours: v.idleHours,
      })),
    [vehicleRows]
  );

  const handleExportCsv = () => {
    const headers = ['Plate Number', 'State', 'Odometer (km)', 'Active Hours', 'Idle Hours', 'Est. Idle Fuel Wasted (L)', 'Efficiency (L/100km)', 'Utilization (%)'];
    const rows = filteredRows.map((v) => [
      v.plateNumber || '',
      v.stateLabel,
      v.odometerKm.toFixed(0),
      v.activeHours,
      v.idleHours,
      v.idleFuelWastedL,
      v.fuelBaseline ?? '',
      v.utilizationPct,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleetos-lite-utilization-idling-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <PageHeader />
      <main className="flex-1 overflow-y-auto px-6 py-6 bg-zinc-50">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight text-zinc-950">
                  Utilization &amp; Idling
                </h2>
                <span className="inline-flex items-center rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 ring-1 ring-inset ring-teal-200/80">
                  Ignition &amp; Odometer Analytics
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-1">
                Identify excessive engine idling, after-hours vehicle movement, and underutilized assets directly from JimiIoT ACC ignition and GPS telemetry.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadData}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          {/* Policy Controls Bar */}
          <div className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3 flex flex-wrap items-center gap-4 text-xs">
            <span className="font-semibold text-zinc-700">Operating Policy:</span>
            <label className="inline-flex items-center gap-1.5 text-zinc-600">
              Workday Start
              <select
                value={workStartHour}
                onChange={(e) => setWorkStartHour(Number(e.target.value))}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-900"
              >
                {[5, 6, 7, 8, 9].map((h) => (
                  <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-600">
              Workday End
              <select
                value={workEndHour}
                onChange={(e) => setWorkEndHour(Number(e.target.value))}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-900"
              >
                {[17, 18, 19, 20, 21, 22].map((h) => (
                  <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-600">
              Est. Idle Burn
              <select
                value={idleBurnRateLph}
                onChange={(e) => setIdleBurnRateLph(Number(e.target.value))}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-900"
              >
                <option value={0.8}>0.8 L/hr (Sedan)</option>
                <option value={1.2}>1.2 L/hr (SUV / Van)</option>
                <option value={2.5}>2.5 L/hr (Heavy Truck)</option>
              </select>
            </label>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Fleet Utilization</span>
                <Activity className="h-4 w-4 text-teal-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-zinc-950 tabular-nums">
                  {stats.avgUtilization}%
                </span>
                <span className="text-xs text-zinc-500">
                  {stats.activeCount}/{stats.total} active
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Active drive time vs. 8h shift benchmark</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Distance Logged</span>
                <Gauge className="h-4 w-4 text-sky-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-zinc-950 tabular-nums">
                  {stats.totalDistanceKm.toLocaleString(undefined, { maximumFractionDigits: 0 })} km
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Total GPS odometer trip distance</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Excessive Idling</span>
                <Flame className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-zinc-950 tabular-nums">
                  {stats.totalIdleHours} hrs
                </span>
                <span className="text-xs text-amber-700 font-medium tabular-nums">
                  ~{stats.totalIdleFuelL} L wasted
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Engine ON (ACC) at 0 km/h</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">After-Hours Usage</span>
                <Moon className="h-4 w-4 text-indigo-500" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-zinc-950 tabular-nums">
                  {stats.afterHoursTrips}
                </span>
                <span className="text-xs text-zinc-500">trips flagged</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">
                Outside {String(workStartHour).padStart(2, '0')}:00–{String(workEndHour).padStart(2, '0')}:00 or weekends
              </p>
            </div>
          </div>

          {/* Chart (only shown when fleet vehicles exist) */}
          {chartData.length > 0 && (
            <div className="rounded-xl border border-zinc-200/80 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-zinc-900 mb-3">
                Active Driving vs. Engine Idling Hours (Top 10 Vehicles)
              </h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis dataKey="plate" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="h" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="activeHours" name="Active Driving (hrs)" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="idleHours" name="Idling (hrs)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Tabs + Table */}
          <div className="rounded-xl border border-zinc-200/80 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-zinc-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-zinc-100 p-1">
                {(
                  [
                    { id: 'utilization', label: `Fleet Utilization (${vehicleRows.length})` },
                    { id: 'idling', label: `Idling Watchlist (${idlingRows.length})` },
                    { id: 'after-hours', label: `After-Hours Usage (${afterHoursList.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab !== 'after-hours' && (
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search plate or driver..."
                    className="h-8 w-52 rounded-lg border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {activeTab === 'utilization' && (
              <div className="overflow-x-auto">
                {isLoading && vehicles.length === 0 ? (
                  <div className="p-10 text-center text-xs text-zinc-500">Loading utilization telemetry...</div>
                ) : filteredRows.length === 0 ? (
                  <div className="p-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-600">
                      <Clock className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-zinc-900">
                      No FleetOS Lite vehicles onboarded yet
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                      Once vehicles are onboarded to FleetOS Lite, active driving hours, engine idling waste, odometer distance, and utilization scores will populate automatically.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        <th className="px-4 py-3">Vehicle</th>
                        <th className="px-4 py-3">Live State</th>
                        <th className="px-4 py-3">Odometer</th>
                        <th className="px-4 py-3">Active / Idle</th>
                        <th className="px-4 py-3">Est. Idle Waste</th>
                        <th className="px-4 py-3 w-44">Utilization</th>
                        <th className="px-4 py-3 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {filteredRows.map((v: any) => (
                        <tr key={v.id} className="hover:bg-zinc-50/70">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-zinc-900">{v.plateNumber}</div>
                            <div className="text-[11px] text-zinc-500">
                              {v.assignedDriver || v.driver?.name || `${v.make || ''} ${v.model || ''}`.trim() || 'Unassigned'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                v.stateLabel === 'Moving'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : v.stateLabel === 'Idling'
                                  ? 'bg-amber-50 text-amber-700'
                                  : v.stateLabel === 'Parked'
                                  ? 'bg-sky-50 text-sky-700'
                                  : 'bg-zinc-100 text-zinc-600'
                              }`}
                            >
                              {v.stateLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-zinc-700">
                            {v.odometerKm.toLocaleString(undefined, { maximumFractionDigits: 0 })} km
                          </td>
                          <td className="px-4 py-3 tabular-nums text-zinc-700">
                            {v.activeHours}h / <span className="text-amber-700">{v.idleHours}h</span>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-zinc-700">
                            {v.idleFuelWastedL} L
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 rounded-full bg-zinc-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-teal-500"
                                  style={{ width: `${Math.max(2, v.utilizationPct)}%` }}
                                />
                              </div>
                              <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-zinc-700">
                                {v.utilizationPct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => navigate(`/vehicles/${v.id}`)}
                              className="text-xs font-medium text-teal-700 hover:text-teal-900"
                            >
                              Inspect &rarr;
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {activeTab === 'idling' && (
              <div className="p-6">
                {idlingRows.length === 0 ? (
                  <div className="py-8 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                      <Flame className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-zinc-900">
                      No excessive idling detected
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                      Vehicles left running with ignition ON (`ACC = 1`) at `0 km/h` will be ranked here by wasted hours and estimated fuel burned.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {idlingRows.map((v: any) => (
                      <div key={v.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold text-zinc-900">
                            {v.plateNumber} &bull; {v.idleHours} hrs idle (~{v.idleFuelWastedL} L burned)
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {v.assignedDriver || v.driver?.name || 'Unassigned driver'} &bull; Status: {v.stateLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(`/vehicles/${v.id}`)}
                          className="text-xs font-medium text-teal-700 hover:text-teal-900"
                        >
                          View Vehicle &rarr;
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'after-hours' && (
              <div className="p-6">
                {afterHoursList.length === 0 ? (
                  <div className="py-8 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                      <Moon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-zinc-900">
                      No after-hours or weekend movement flagged
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                      Any trip starting outside {String(workStartHour).padStart(2, '0')}:00–{String(workEndHour).padStart(2, '0')}:00 or on Saturday/Sunday will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {afterHoursList.map((t) => (
                      <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold text-zinc-900">
                            {t.plateNumber} &bull; {t.distanceKm.toFixed(1)} km ({t.durationMins} mins)
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {t.driverName} &bull; Started {new Date(t.startTime).toLocaleString()}
                          </div>
                        </div>
                        <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                          {t.isWeekend ? 'Weekend' : 'After-Hours'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <IdlingWasteCalculatorCard
            totalIdleMinutes={evaluatedTrips.reduce((s, t) => s + (t.idleMins || 0), 0)}
            vehicleCount={vehicles.length}
            defaultBurnRateLph={idleBurnRateLph}
          />
        </div>
      </main>
    </DashboardLayout>
  );
};

export default UtilizationIdlingPage;
