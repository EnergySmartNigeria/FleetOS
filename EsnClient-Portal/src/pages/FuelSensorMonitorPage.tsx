import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Droplets,
  Fuel,
  Gauge,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import SensorPipelineAndCurveCard from '@/components/analytics/SensorPipelineAndCurveCard';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import api from '@/services/api';

type SensorTab = 'tanks' | 'refuels' | 'drains';

interface SensorFuelEvent {
  id: string;
  plateNumber: string;
  vehicleLabel: string;
  type: 'REFUEL' | 'DRAIN';
  deltaLiters: number;
  beforeLiters?: number | undefined;
  afterLiters?: number | undefined;
  timestamp: string;
  location: string;
  severity: 'info' | 'high' | 'critical';
}

const FuelSensorMonitorPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { fleetSummary, isLoading } = useAppSelector((state) => state.vehicles);

  const [activeTab, setActiveTab] = useState<SensorTab>('tanks');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'low' | 'sensor' | 'offline'>('all');
  const [sensorEvents, setSensorEvents] = useState<SensorFuelEvent[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      await dispatch(fetchFleetSummary());
      // Fetch fuel / fraud anomaly events if available (automatically isolated in FleetOS Lite)
      try {
        const res = await api.get('/client/fraud/alerts');
        const rawList: any[] = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.alerts)
          ? res.data.alerts
          : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
        const mapped: SensorFuelEvent[] = rawList
          .filter((a: any) => {
            const t = String(a.type || a.category || a.alertType || '').toLowerCase();
            return t.includes('fuel') || t.includes('siphon') || t.includes('drain') || t.includes('refuel');
          })
          .map((a: any, idx: number) => {
            const t = String(a.type || a.category || a.alertType || '').toLowerCase();
            const isRefuel = t.includes('refuel') || t.includes('fill');
            return {
              id: String(a.id || idx),
              plateNumber: a.plateNumber || a.vehicle?.plateNumber || 'Unknown',
              vehicleLabel: a.vehicleName || `${a.vehicle?.make || ''} ${a.vehicle?.model || ''}`.trim() || 'Fleet Vehicle',
              type: isRefuel ? 'REFUEL' : 'DRAIN',
              deltaLiters: Math.abs(Number(a.deltaLiters ?? a.liters ?? a.amount ?? 0)),
              beforeLiters: a.beforeLiters != null ? Number(a.beforeLiters) : undefined,
              afterLiters: a.afterLiters != null ? Number(a.afterLiters) : undefined,
              timestamp: a.createdAt || a.timestamp || new Date().toISOString(),
              location: a.location || a.address || (a.latitude && a.longitude ? `${a.latitude}, ${a.longitude}` : 'GPS telemetry'),
              severity: isRefuel ? 'info' : 'critical',
            };
          });
        setSensorEvents(mapped);
      } catch {
        setSensorEvents([]);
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

  const enrichedVehicles = useMemo(() => {
    return vehicles.map((v: any) => {
      const tankCap = Number(v.tankCapacity) || 0;
      const pct =
        v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
          ? Math.max(0, Math.min(100, Number(v.remainingFuelPercentage)))
          : v.trackerOil != null && !isNaN(Number(v.trackerOil))
          ? Math.max(0, Math.min(100, Number(v.trackerOil)))
          : null;
      const liters =
        v.remainingFuel != null && !isNaN(Number(v.remainingFuel))
          ? Number(v.remainingFuel)
          : pct != null && tankCap > 0
          ? (pct / 100) * tankCap
          : null;
      const hasHardwareSensor = v.useVirtualFuelTracking === false || v.trackerOil != null;
      const isOnline =
        v.isOnline === true ||
        String(v.status || '').toLowerCase() === 'active' ||
        String(v.status || '').toLowerCase() === 'moving' ||
        Number(v.currentSpeed || v.speed || 0) > 0;
      const isLow = pct != null && pct < 20;
      const isCritical = pct != null && pct < 10;

      return {
        ...v,
        tankCap,
        pct,
        liters,
        hasHardwareSensor,
        isOnline,
        isLow,
        isCritical,
      };
    });
  }, [vehicles]);

  const stats = useMemo(() => {
    const total = enrichedVehicles.length;
    const withSensor = enrichedVehicles.filter((v) => v.hasHardwareSensor && v.pct != null).length;
    const withAnyFuel = enrichedVehicles.filter((v) => v.pct != null);
    const avgPct =
      withAnyFuel.length > 0
        ? Math.round(withAnyFuel.reduce((acc, v) => acc + (v.pct || 0), 0) / withAnyFuel.length)
        : 0;
    const totalLiters = enrichedVehicles.reduce((acc, v) => acc + (v.liters || 0), 0);
    const lowCount = enrichedVehicles.filter((v) => v.isLow).length;
    const refuelCount = sensorEvents.filter((e) => e.type === 'REFUEL').length;
    const drainCount = sensorEvents.filter((e) => e.type === 'DRAIN').length;
    return { total, withSensor, avgPct, totalLiters, lowCount, refuelCount, drainCount };
  }, [enrichedVehicles, sensorEvents]);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedVehicles.filter((v) => {
      if (statusFilter === 'low' && !v.isLow) return false;
      if (statusFilter === 'sensor' && !v.hasHardwareSensor) return false;
      if (statusFilter === 'offline' && v.isOnline) return false;
      if (!q) return true;
      return (
        String(v.plateNumber || '').toLowerCase().includes(q) ||
        String(v.make || '').toLowerCase().includes(q) ||
        String(v.model || '').toLowerCase().includes(q) ||
        String(v.imei || '').toLowerCase().includes(q) ||
        String(v.assignedDriver || v.driver?.name || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedVehicles, searchQuery, statusFilter]);

  const refuelEvents = useMemo(
    () => sensorEvents.filter((e) => e.type === 'REFUEL'),
    [sensorEvents]
  );
  const drainEvents = useMemo(
    () => sensorEvents.filter((e) => e.type === 'DRAIN'),
    [sensorEvents]
  );

  const handleExportCsv = () => {
    const headers = ['Plate Number', 'Vehicle', 'IMEI', 'Sensor Status', 'Fuel (%)', 'Fuel (L)', 'Tank Capacity (L)', 'Rate (L/100km)'];
    const rows = filteredVehicles.map((v) => [
      v.plateNumber || '',
      `${v.make || ''} ${v.model || ''}`.trim(),
      v.imei || '',
      v.hasHardwareSensor ? 'Hardware Sensor' : 'Awaiting Sensor',
      v.pct != null ? v.pct.toFixed(1) : '',
      v.liters != null ? v.liters.toFixed(1) : '',
      v.tankCap > 0 ? v.tankCap : '',
      v.fuelBaseline != null ? v.fuelBaseline : '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleetos-lite-fuel-sensors-${new Date().toISOString().slice(0, 10)}.csv`;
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
                  Fuel Sensor Monitor
                </h2>
                <span className="inline-flex items-center rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 ring-1 ring-inset ring-teal-200/80">
                  JimiIoT Hardware Telemetry
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-1">
                Live wired fuel-probe levels (RS485 / analog), automatic sensor-detected refuels, and parked siphoning / drain detection.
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
                disabled={filteredVehicles.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Active Fuel Sensors</span>
                <Radio className="h-4 w-4 text-teal-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-zinc-950 tabular-nums">{stats.withSensor}</span>
                <span className="text-xs text-zinc-500">/ {stats.total} vehicles</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Reads trackerOil &amp; multi-tank trackerOils</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Total Fleet Fuel</span>
                <Droplets className="h-4 w-4 text-sky-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-zinc-950 tabular-nums">
                  {stats.totalLiters.toFixed(0)} L
                </span>
                <span className="text-xs text-zinc-500">avg {stats.avgPct}%</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Combined live tank volume across fleet</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Low-Tank Watchlist</span>
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-zinc-950 tabular-nums">{stats.lowCount}</span>
                <span className="text-xs text-zinc-500">below 20%</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Requires refuel scheduling soon</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Refuels &amp; Drain Alerts</span>
                <ShieldAlert className="h-4 w-4 text-rose-500" />
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="inline-flex items-center gap-1 text-lg font-semibold text-emerald-600 tabular-nums">
                  <ArrowUpRight className="h-4 w-4" />
                  {stats.refuelCount}
                </span>
                <span className="inline-flex items-center gap-1 text-lg font-semibold text-rose-600 tabular-nums">
                  <ArrowDownRight className="h-4 w-4" />
                  {stats.drainCount}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Sensor-detected fills vs. siphoning drops</p>
            </div>
          </div>

          {/* Data Engineering Pipeline Health + Data Science Smoothed Tank Curve */}
          <SensorPipelineAndCurveCard
            vehicles={enrichedVehicles}
            sensorEvents={sensorEvents}
          />

          {/* Tabs + Filters */}
          <div className="rounded-xl border border-zinc-200/80 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-zinc-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-zinc-100 p-1">
                {(
                  [
                    { id: 'tanks', label: `Live Tank Levels (${enrichedVehicles.length})` },
                    { id: 'refuels', label: `Detected Refuels (${refuelEvents.length})` },
                    { id: 'drains', label: `Siphoning / Drains (${drainEvents.length})` },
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

              {activeTab === 'tanks' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search plate, IMEI, driver..."
                      className="h-8 w-52 rounded-lg border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 focus:border-teal-500 focus:outline-none"
                  >
                    <option value="all">All Vehicles</option>
                    <option value="sensor">Hardware Sensor Active</option>
                    <option value="low">Low Tank (&lt; 20%)</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>
              )}
            </div>

            {/* Tab Content */}
            {activeTab === 'tanks' && (
              <div className="overflow-x-auto">
                {isLoading && vehicles.length === 0 ? (
                  <div className="p-10 text-center text-xs text-zinc-500">Loading fuel sensor telemetry...</div>
                ) : filteredVehicles.length === 0 ? (
                  <div className="p-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-600">
                      <Fuel className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-zinc-900">
                      No FleetOS Lite fuel sensors reporting yet
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                      Once vehicles with JimiIoT trackers and wired fuel probes are onboarded to your FleetOS Lite workspace, live tank levels in litres and percentages will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        <th className="px-4 py-3">Vehicle</th>
                        <th className="px-4 py-3">Tracker IMEI</th>
                        <th className="px-4 py-3">Sensor Source</th>
                        <th className="px-4 py-3 w-56">Live Tank Level</th>
                        <th className="px-4 py-3">Tank / Rate</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {filteredVehicles.map((v: any) => {
                        const barColor =
                          v.pct == null
                            ? 'bg-zinc-200'
                            : v.pct < 10
                            ? 'bg-rose-500'
                            : v.pct < 20
                            ? 'bg-amber-500'
                            : 'bg-teal-500';
                        return (
                          <tr key={v.id} className="hover:bg-zinc-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-zinc-900">{v.plateNumber}</div>
                              <div className="text-[11px] text-zinc-500">
                                {`${v.make || ''} ${v.model || ''}`.trim() || 'Vehicle'}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-zinc-600">
                              {v.imei || '—'}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                  v.hasHardwareSensor
                                    ? 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200'
                                    : 'bg-zinc-100 text-zinc-600'
                                }`}
                              >
                                {v.hasHardwareSensor ? 'Hardware Probe' : 'Awaiting Probe'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {v.pct != null ? (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-semibold text-zinc-900 tabular-nums">
                                      {v.pct.toFixed(1)}%
                                    </span>
                                    <span className="text-zinc-500 tabular-nums">
                                      {v.liters != null ? `${v.liters.toFixed(1)} L` : '—'}
                                    </span>
                                  </div>
                                  <div className="h-2 w-full rounded-full bg-zinc-100 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${barColor}`}
                                      style={{ width: `${Math.max(2, v.pct)}%` }}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <span className="text-zinc-400">No reading</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-zinc-600 tabular-nums">
                              {v.tankCap > 0 ? `${v.tankCap} L` : '—'}
                              {v.fuelBaseline ? ` · ${v.fuelBaseline} L/100km` : ''}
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
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {activeTab === 'refuels' && (
              <div className="p-6">
                {refuelEvents.length === 0 ? (
                  <div className="py-8 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                      <ArrowUpRight className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-zinc-900">
                      No sensor-detected refuels yet
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                      When a wired JimiIoT fuel probe detects a stationary tank increase (e.g. +10 L or more), the exact litres added, timestamp, and GPS pin are logged automatically — even for cash refuels.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {refuelEvents.map((ev) => (
                      <div key={ev.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold text-zinc-900">
                            {ev.plateNumber} &bull; +{ev.deltaLiters.toFixed(1)} L added
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {ev.location} &bull; {new Date(ev.timestamp).toLocaleString()}
                          </div>
                        </div>
                        <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          Sensor Verified
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'drains' && (
              <div className="p-6">
                {drainEvents.length === 0 ? (
                  <div className="py-8 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                      <Gauge className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-zinc-900">
                      Zero siphoning or sudden drain alerts
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                      Any sudden tank drop (&ge; 5 L or &ge; 8%) while a vehicle is parked with ignition off will trigger an instant siphoning alert here with GPS coordinates.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {drainEvents.map((ev) => (
                      <div key={ev.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold text-rose-700">
                            {ev.plateNumber} &bull; -{ev.deltaLiters.toFixed(1)} L sudden drop
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {ev.location} &bull; {new Date(ev.timestamp).toLocaleString()}
                          </div>
                        </div>
                        <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                          Critical Drain
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </DashboardLayout>
  );
};

export default FuelSensorMonitorPage;
