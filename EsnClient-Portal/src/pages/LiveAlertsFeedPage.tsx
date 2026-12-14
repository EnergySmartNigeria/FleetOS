import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  Droplets,
  Gauge,
  MapPin,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ZapOff,
} from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import api from '@/services/api';

type AlertCategory =
  | 'all'
  | 'fuel_drain'
  | 'tamper'
  | 'overspeed'
  | 'geofence'
  | 'sos'
  | 'harsh';

type AlertSeverity = 'all' | 'critical' | 'high' | 'medium' | 'info';

interface LiveAlertItem {
  id: string;
  category: Exclude<AlertCategory, 'all'>;
  severity: Exclude<AlertSeverity, 'all'>;
  title: string;
  description: string;
  plateNumber: string;
  vehicleId?: string | undefined;
  location: string;
  timestamp: string;
}

const CATEGORY_META: Record<
  Exclude<AlertCategory, 'all'>,
  { label: string; icon: React.FC<{ className?: string }>; badgeClass: string }
> = {
  fuel_drain: {
    label: 'Fuel Drain',
    icon: Droplets,
    badgeClass: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
  tamper: {
    label: 'Tamper / Power-Cut',
    icon: ZapOff,
    badgeClass: 'bg-red-50 text-red-700 ring-red-200',
  },
  overspeed: {
    label: 'Overspeeding',
    icon: Gauge,
    badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
  geofence: {
    label: 'Geofence Breach',
    icon: MapPin,
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  },
  sos: {
    label: 'SOS / Emergency',
    icon: AlertOctagon,
    badgeClass: 'bg-rose-100 text-rose-800 ring-rose-300',
  },
  harsh: {
    label: 'Harsh Driving',
    icon: AlertTriangle,
    badgeClass: 'bg-orange-50 text-orange-700 ring-orange-200',
  },
};

const classifyCategory = (rawType: string): Exclude<AlertCategory, 'all'> => {
  const t = rawType.toLowerCase();
  if (t.includes('sos') || t.includes('panic') || t.includes('emergency')) return 'sos';
  if (t.includes('power') || t.includes('tamper') || t.includes('disconnect') || t.includes('cut')) return 'tamper';
  if (t.includes('fuel') || t.includes('siphon') || t.includes('drain')) return 'fuel_drain';
  if (t.includes('geo') || t.includes('fence') || t.includes('zone')) return 'geofence';
  if (t.includes('speed')) return 'overspeed';
  return 'harsh';
};

const classifySeverity = (rawSev: string, cat: Exclude<AlertCategory, 'all'>): Exclude<AlertSeverity, 'all'> => {
  const s = rawSev.toLowerCase();
  if (s.includes('crit') || cat === 'sos' || cat === 'tamper') return 'critical';
  if (s.includes('high') || cat === 'fuel_drain') return 'high';
  if (s.includes('med') || cat === 'geofence' || cat === 'overspeed') return 'medium';
  return 'info';
};

const LiveAlertsFeedPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { fleetSummary, isLoading } = useAppSelector((state) => state.vehicles);

  const [categoryFilter, setCategoryFilter] = useState<AlertCategory>('all');
  const [severityFilter, setSeverityFilter] = useState<AlertSeverity>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteAlerts, setRemoteAlerts] = useState<LiveAlertItem[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      await dispatch(fetchFleetSummary());
      const collected: LiveAlertItem[] = [];

      // 1. Fraud / telemetry anomaly alerts (automatically Lite-isolated by api.ts)
      try {
        const res = await api.get('/client/fraud/alerts');
        const list: any[] = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.alerts)
          ? res.data.alerts
          : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
        list.forEach((a: any, idx: number) => {
          const cat = classifyCategory(String(a.type || a.category || a.alertType || a.title || ''));
          collected.push({
            id: `fraud-${a.id || idx}`,
            category: cat,
            severity: classifySeverity(String(a.severity || ''), cat),
            title: a.title || a.alertType || CATEGORY_META[cat].label,
            description: a.description || a.message || 'Hardware telemetry event flagged by JimiIoT.',
            plateNumber: a.plateNumber || a.vehicle?.plateNumber || 'Unknown',
            vehicleId: a.vehicleId || a.vehicle?.id,
            location: a.location || a.address || 'GPS telemetry',
            timestamp: a.createdAt || a.timestamp || new Date().toISOString(),
          });
        });
      } catch {
        // Ignore if endpoint unavailable
      }

      // 2. Geofence alerts (automatically Lite-isolated by api.ts)
      try {
        const res = await api.get('/client/geofences/alerts');
        const list: any[] = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.alerts)
          ? res.data.alerts
          : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
        list.forEach((a: any, idx: number) => {
          collected.push({
            id: `geo-${a.id || idx}`,
            category: 'geofence',
            severity: classifySeverity(String(a.severity || 'medium'), 'geofence'),
            title: a.title || `Geofence ${a.eventType || 'Breach'}`,
            description: a.message || a.geofenceName || 'Vehicle crossed a configured geofence boundary.',
            plateNumber: a.plateNumber || a.vehicle?.plateNumber || 'Unknown',
            vehicleId: a.vehicleId || a.vehicle?.id,
            location: a.location || a.geofenceName || 'Geofence zone',
            timestamp: a.createdAt || a.timestamp || new Date().toISOString(),
          });
        });
      } catch {
        // Ignore if endpoint unavailable
      }

      setRemoteAlerts(collected);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const vehicles = useMemo(() => (Array.isArray(fleetSummary) ? fleetSummary : []), [fleetSummary]);

  // Combine remote alerts with live telemetry-derived conditions (e.g., critical low fuel or overspeeding right now)
  const allAlerts = useMemo(() => {
    const derived: LiveAlertItem[] = [];
    vehicles.forEach((v: any) => {
      const pct =
        v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
          ? Number(v.remainingFuelPercentage)
          : null;
      if (pct != null && pct < 15) {
        derived.push({
          id: `low-fuel-${v.id}`,
          category: 'fuel_drain',
          severity: pct < 10 ? 'critical' : 'high',
          title: `Low Tank Alert (${pct.toFixed(1)}%)`,
          description: `Hardware fuel probe reports ${pct.toFixed(1)}% remaining on ${v.plateNumber}.`,
          plateNumber: v.plateNumber,
          vehicleId: v.id,
          location: v.lastKnownAddress || 'Live GPS telemetry',
          timestamp: v.updatedAt || new Date().toISOString(),
        });
      }
      const speed = Number(v.currentSpeed ?? v.speed ?? 0) || 0;
      const limit = Number(v.speedLimit ?? 100) || 100;
      if (speed > limit) {
        derived.push({
          id: `speed-${v.id}`,
          category: 'overspeed',
          severity: speed > limit + 20 ? 'critical' : 'high',
          title: `Overspeeding (${Math.round(speed)} km/h)`,
          description: `Exceeded ${limit} km/h threshold.`,
          plateNumber: v.plateNumber,
          vehicleId: v.id,
          location: v.lastKnownAddress || 'Live GPS telemetry',
          timestamp: v.updatedAt || new Date().toISOString(),
        });
      }
    });

    return [...derived, ...remoteAlerts].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [vehicles, remoteAlerts]);

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAlerts.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        a.plateNumber.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q)
      );
    });
  }, [allAlerts, categoryFilter, severityFilter, searchQuery]);

  const stats = useMemo(() => {
    const critical = allAlerts.filter((a) => a.severity === 'critical').length;
    const high = allAlerts.filter((a) => a.severity === 'high').length;
    return {
      total: allAlerts.length,
      critical,
      high,
      monitoredVehicles: vehicles.length,
    };
  }, [allAlerts, vehicles]);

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
                  Live Alerts &amp; Telemetry Feed
                </h2>
                <span className="inline-flex items-center rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 ring-1 ring-inset ring-teal-200/80">
                  6 Hardware Channels
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-1">
                Unified JimiIoT event stream for device tamper / power-cut, SOS, fuel drain, overspeeding, geofence breaches, and harsh driving.
              </p>
            </div>
            <button
              type="button"
              onClick={loadData}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh Feed
            </button>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Critical Alerts</span>
                <AlertOctagon className="h-4 w-4 text-rose-600" />
              </div>
              <div className="mt-2 text-2xl font-semibold text-zinc-950 tabular-nums">
                {stats.critical}
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">SOS, power-cut tamper &amp; critical drains</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">High Priority</span>
                <ShieldAlert className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-semibold text-zinc-950 tabular-nums">
                {stats.high}
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Low fuel, overspeed &amp; geofence events</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Total Events</span>
                <BellRing className="h-4 w-4 text-teal-600" />
              </div>
              <div className="mt-2 text-2xl font-semibold text-zinc-950 tabular-nums">
                {stats.total}
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">Across all active alert channels</p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500">Trackers Monitored</span>
                <Radio className="h-4 w-4 text-sky-600" />
              </div>
              <div className="mt-2 text-2xl font-semibold text-zinc-950 tabular-nums">
                {stats.monitoredVehicles}
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">FleetOS Lite JimiIoT devices</p>
            </div>
          </div>

          {/* Filter Bar + Timeline */}
          <div className="rounded-xl border border-zinc-200/80 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-zinc-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Channels' },
                    { id: 'fuel_drain', label: 'Fuel Drain' },
                    { id: 'tamper', label: 'Tamper / Power-Cut' },
                    { id: 'overspeed', label: 'Overspeeding' },
                    { id: 'geofence', label: 'Geofence' },
                    { id: 'sos', label: 'SOS' },
                    { id: 'harsh', label: 'Harsh Driving' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      categoryFilter === cat.id
                        ? 'bg-zinc-900 text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter plate or alert..."
                    className="h-8 w-44 rounded-lg border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as AlertSeverity)}
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 focus:border-teal-500 focus:outline-none"
                >
                  <option value="all">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="info">Info</option>
                </select>
              </div>
            </div>

            {isLoading && vehicles.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-500">Loading telemetry alert stream...</div>
            ) : filteredAlerts.length === 0 ? (
              <div className="p-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-600">
                  <BellRing className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-zinc-900">
                  All clear — no active hardware alerts
                </h3>
                <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                  As FleetOS Lite trackers report tamper / power-cut events, SOS triggers, fuel drains, geofence breaches, overspeeding, or harsh driving, they will stream here in real time.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {filteredAlerts.map((alert) => {
                  const meta = CATEGORY_META[alert.category];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={alert.id}
                      className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-zinc-50/70"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${meta.badgeClass}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-900">
                              {alert.title}
                            </span>
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                              {alert.plateNumber}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                alert.severity === 'critical'
                                  ? 'bg-rose-100 text-rose-700'
                                  : alert.severity === 'high'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-zinc-100 text-zinc-600'
                              }`}
                            >
                              {alert.severity}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-600 mt-0.5">{alert.description}</p>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            {alert.location} &bull; {new Date(alert.timestamp).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigate('/command-center')}
                          className="text-xs font-medium text-zinc-600 hover:text-zinc-900"
                        >
                          View Map
                        </button>
                        {alert.vehicleId && (
                          <button
                            type="button"
                            onClick={() => navigate(`/vehicles/${alert.vehicleId}`)}
                            className="text-xs font-medium text-teal-700 hover:text-teal-900"
                          >
                            Inspect &rarr;
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </DashboardLayout>
  );
};

export default LiveAlertsFeedPage;
