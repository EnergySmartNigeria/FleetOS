import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCheck,
  Droplets,
  Gauge,
  MapPin,
  X,
  ZapOff,
} from 'lucide-react';
import { useAppSelector } from '@/store';
import api from '@/services/api';

export interface NotificationItem {
  id: string;
  category: 'fuel' | 'tamper' | 'safety' | 'geofence';
  severity: 'critical' | 'high' | 'medium' | 'info';
  title: string;
  message: string;
  plateNumber?: string | undefined;
  vehicleId?: string | undefined;
  timestamp: string;
}

const READ_STORAGE_KEY = 'fleetos_notifications_read_ids';

const loadReadIds = (): Set<string> => {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
};

const saveReadIds = (ids: Set<string>) => {
  try {
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // ignore storage errors
  }
};

export const useNotificationsFeed = () => {
  const fleetSummary = useAppSelector((state) => state.vehicles.fleetSummary);
  const [remoteItems, setRemoteItems] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadIds());
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const collected: NotificationItem[] = [];
      try {
        const res = await api.get('/client/fraud/alerts');
        const list: any[] = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.alerts)
          ? res.data.alerts
          : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
        list.slice(0, 20).forEach((a: any, idx: number) => {
          const raw = `${a.fraudType || a.type || a.title || ''}`.toLowerCase();
          const category: NotificationItem['category'] =
            raw.includes('power') || raw.includes('tamper') || raw.includes('sos')
              ? 'tamper'
              : raw.includes('fuel') || raw.includes('siphon') || raw.includes('drain')
              ? 'fuel'
              : raw.includes('geo')
              ? 'geofence'
              : 'safety';
          const sevRaw = String(a.severity || '').toLowerCase();
          const severity: NotificationItem['severity'] =
            sevRaw.includes('crit') || category === 'tamper'
              ? 'critical'
              : sevRaw.includes('high') || category === 'fuel'
              ? 'high'
              : 'medium';
          collected.push({
            id: `alert-${a.id || idx}`,
            category,
            severity,
            title: a.title || 'Telemetry Alert',
            message: a.description || a.message || 'Hardware event detected.',
            plateNumber: a.vehiclePlate || a.plateNumber || a.vehicle?.plateNumber,
            vehicleId: a.vehicleId || a.vehicle?.id,
            timestamp: a.detectedAt || a.createdAt || a.timestamp || new Date().toISOString(),
          });
        });
      } catch {
        // ignore if endpoint unavailable
      }
      setRemoteItems(collected);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const items = useMemo(() => {
    const derived: NotificationItem[] = [];
    const vehicles = Array.isArray(fleetSummary) ? fleetSummary : [];
    vehicles.forEach((v: any) => {
      const pct =
        v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage))
          ? Number(v.remainingFuelPercentage)
          : null;
      if (pct != null && pct < 20) {
        derived.push({
          id: `low-fuel-${v.id}`,
          category: 'fuel',
          severity: pct < 10 ? 'critical' : 'high',
          title: `Low Tank Level (${pct.toFixed(1)}%)`,
          message: `${v.plateNumber} fuel sensor reports ${pct.toFixed(1)}% remaining.`,
          plateNumber: v.plateNumber,
          vehicleId: v.id,
          timestamp: v.updatedAt || new Date().toISOString(),
        });
      }
      const speed = Number(v.currentSpeed ?? v.speed ?? 0) || 0;
      const limit = Number(v.speedLimit ?? 100) || 100;
      if (speed > limit) {
        derived.push({
          id: `speed-${v.id}`,
          category: 'safety',
          severity: speed > limit + 20 ? 'critical' : 'high',
          title: `Overspeeding (${Math.round(speed)} km/h)`,
          message: `${v.plateNumber} exceeded ${limit} km/h limit.`,
          plateNumber: v.plateNumber,
          vehicleId: v.id,
          timestamp: v.updatedAt || new Date().toISOString(),
        });
      }
    });

    return [...derived, ...remoteItems].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [fleetSummary, remoteItems]);

  const unreadCount = useMemo(
    () => items.filter((i) => !readIds.has(i.id)).length,
    [items, readIds]
  );

  const markRead = (id: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveReadIds(next);
      return next;
    });
  };

  const markAllRead = () => {
    setReadIds((prev) => {
      const next = new Set(prev);
      items.forEach((i) => next.add(i.id));
      saveReadIds(next);
      return next;
    });
  };

  return { items, unreadCount, readIds, loading, refresh, markRead, markAllRead };
};

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  items: NotificationItem[];
  readIds: Set<string>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  isLite?: boolean;
}

const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  items,
  readIds,
  onMarkRead,
  onMarkAllRead,
  isLite = true,
}) => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | 'unread' | 'fuel' | 'tamper' | 'safety'>('all');

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'unread') return !readIds.has(item.id);
      if (filter === 'fuel') return item.category === 'fuel';
      if (filter === 'tamper') return item.category === 'tamper';
      if (filter === 'safety') return item.category === 'safety' || item.category === 'geofence';
      return true;
    });
  }, [items, readIds, filter]);

  if (!open) return null;

  const getIcon = (cat: NotificationItem['category']) => {
    switch (cat) {
      case 'fuel':
        return <Droplets className="h-4 w-4 text-rose-600" />;
      case 'tamper':
        return <ZapOff className="h-4 w-4 text-red-600" />;
      case 'geofence':
        return <MapPin className="h-4 w-4 text-indigo-600" />;
      default:
        return <Gauge className="h-4 w-4 text-amber-600" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-zinc-950/30 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Drawer */}
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-zinc-200 flex flex-col">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                isLite ? 'bg-teal-50 text-teal-700' : 'bg-orange-50 text-orange-600'
              }`}
            >
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">Notifications Center</h2>
              <p className="text-[11px] text-zinc-500">
                Live telemetry, fuel sensor &amp; security alerts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-3 border-b border-zinc-100 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' },
                { id: 'fuel', label: 'Fuel' },
                { id: 'tamper', label: 'Tamper' },
                { id: 'safety', label: 'Safety' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  filter === tab.id
                    ? isLite
                      ? 'bg-teal-600 text-white'
                      : 'bg-orange-600 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 shrink-0"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
                <Bell className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-zinc-800">You&apos;re all caught up</p>
              <p className="mt-1 text-xs text-zinc-500">
                New fuel drain, power-cut tamper, overspeeding, and geofence notifications will appear here in real time.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const isRead = readIds.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onMarkRead(item.id);
                    onClose();
                    if (item.vehicleId) {
                      navigate(`/vehicles/${item.vehicleId}`);
                    } else {
                      navigate(isLite ? '/live-alerts' : '/fraud-center');
                    }
                  }}
                  className={`w-full text-left px-5 py-3.5 hover:bg-zinc-50 transition-colors flex items-start gap-3 ${
                    isRead ? 'opacity-70' : 'bg-teal-50/25'
                  }`}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100">
                    {getIcon(item.category)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 truncate">
                        {item.title}
                      </span>
                      {!isRead && (
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            item.severity === 'critical' ? 'bg-rose-500' : 'bg-teal-500'
                          }`}
                        />
                      )}
                    </div>
                    <p className="text-xs text-zinc-600 mt-0.5 line-clamp-2">{item.message}</p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-zinc-400">
                      {item.plateNumber && (
                        <span className="font-mono font-semibold text-zinc-600">
                          {item.plateNumber}
                        </span>
                      )}
                      <span>&bull;</span>
                      <span>{new Date(item.timestamp).toLocaleString()}</span>
                    </div>
                  </div>
                  {item.severity === 'critical' ? (
                    <AlertOctagon className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-1" />
                  ) : item.severity === 'high' ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-1" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50 flex items-center justify-between">
          <span className="text-[11px] text-zinc-500">
            {items.length} notification{items.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(isLite ? '/live-alerts' : '/fraud-center');
            }}
            className={`text-xs font-semibold ${
              isLite ? 'text-teal-700 hover:text-teal-900' : 'text-orange-600 hover:text-orange-800'
            }`}
          >
            Open Live Alerts &rarr;
          </button>
        </div>
      </aside>
    </div>
  );
};

export default NotificationsDrawer;
