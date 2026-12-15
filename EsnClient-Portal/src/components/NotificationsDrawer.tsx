import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCheck,
  Droplets,
  ExternalLink,
  Gauge,
  LifeBuoy,
  MapPin,
  Plus,
  Send,
  X,
  ZapOff,
} from 'lucide-react';
import { useAppSelector } from '@/store';
import api from '@/services/api';
import {
  SUPPORT_PORTAL_BASE,
  getFleetOsEnv,
  openSupportPortalSso,
} from '@/utils/supportSso';

export interface NotificationItem {
  id: string;
  category: 'fuel' | 'tamper' | 'safety' | 'geofence' | 'support';
  severity: 'critical' | 'high' | 'medium' | 'info';
  title: string;
  message: string;
  plateNumber?: string | undefined;
  vehicleId?: string | undefined;
  ticketNumber?: string | undefined;
  ticketStatus?: string | undefined;
  timestamp: string;
}

export interface SupportCategory {
  id: string | number;
  category_name: string;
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
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(ids).slice(-250)));
  } catch {
    // ignore storage errors
  }
};

export const useNotificationsFeed = (isLite = false) => {
  const fleetSummary = useAppSelector((state) => state.vehicles.fleetSummary);
  const [remoteItems, setRemoteItems] = useState<NotificationItem[]>([]);
  const [supportItems, setSupportItems] = useState<NotificationItem[]>([]);
  const [supportCategories, setSupportCategories] = useState<SupportCategory[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadIds());
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      // 1. Telemetry / Fraud alerts (automatically Lite-isolated via api.ts)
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

      // 2. Synced ESN Support Portal tickets (1-click JWT auth)
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      if (token && token !== 'undefined' && token !== 'null') {
        try {
          const res = await fetch(
            `${SUPPORT_PORTAL_BASE}/api/tickets.php?tier=${isLite ? 'FLEETOS_LITE' : 'FLEETOS'}&env=${getFleetOsEnv()}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
                'X-FleetOS-Tier': isLite ? 'FLEETOS_LITE' : 'FLEETOS',
                'X-FleetOS-Env': getFleetOsEnv(),
              },
            }
          );
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data?.categories)) {
              setSupportCategories(data.categories);
            }
            const tList: any[] = Array.isArray(data?.tickets) ? data.tickets : [];
            const mappedTickets: NotificationItem[] = tList.map((t: any) => {
              const status = String(t.status || 'Open');
              const isResolved = /resolv|clos|done/i.test(status);
              return {
                id: `support-${t.ticket_number}-${status.toLowerCase()}`,
                category: 'support',
                severity: isResolved ? 'info' : 'medium',
                title: `Support ${t.ticket_number} · ${status}`,
                message: t.subject || 'Support ticket update',
                ticketNumber: t.ticket_number,
                ticketStatus: status,
                timestamp: t.updated_at || t.created_at || new Date().toISOString(),
              };
            });
            setSupportItems(mappedTickets);
          }
        } catch {
          // Support portal unreachable or CORS not yet uploaded; fail silently
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLite]);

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

    return [...supportItems, ...derived, ...remoteItems].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [fleetSummary, remoteItems, supportItems]);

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

  return {
    items,
    unreadCount,
    readIds,
    loading,
    supportCategories,
    refresh,
    markRead,
    markAllRead,
  };
};

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  items: NotificationItem[];
  readIds: Set<string>;
  supportCategories?: SupportCategory[];
  onRefresh?: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  isLite?: boolean;
}

const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  items,
  readIds,
  supportCategories = [],
  onRefresh,
  onMarkRead,
  onMarkAllRead,
  isLite = true,
}) => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | 'unread' | 'support' | 'fuel' | 'tamper' | 'safety'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('');
  const [ticketPlate, setTicketPlate] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'unread') return !readIds.has(item.id);
      if (filter === 'support') return item.category === 'support';
      if (filter === 'fuel') return item.category === 'fuel';
      if (filter === 'tamper') return item.category === 'tamper';
      if (filter === 'safety') return item.category === 'safety' || item.category === 'geofence';
      return true;
    });
  }, [items, readIds, filter]);

  if (!open) return null;

  const getIcon = (cat: NotificationItem['category']) => {
    switch (cat) {
      case 'support':
        return <LifeBuoy className="h-4 w-4 text-sky-600" />;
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

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDesc.trim()) {
      setTicketFeedback({ type: 'error', text: 'Please enter a subject and description.' });
      return;
    }
    const token = localStorage.getItem('token');
    if (!token) {
      setTicketFeedback({ type: 'error', text: 'Please sign in again to submit a ticket.' });
      return;
    }

    setSubmitting(true);
    setTicketFeedback(null);
    try {
      const res = await fetch(`${SUPPORT_PORTAL_BASE}/api/tickets.php`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-FleetOS-Tier': isLite ? 'FLEETOS_LITE' : 'FLEETOS',
          'X-FleetOS-Env': getFleetOsEnv(),
        },
        body: JSON.stringify({
          subject: ticketSubject.trim(),
          description: ticketDesc.trim(),
          category_id: ticketCategory || undefined,
          plate: ticketPlate.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Could not submit ticket right now.');
      }
      setTicketFeedback({
        type: 'success',
        text: `Ticket ${data.ticket?.ticket_number || ''} submitted! Updates will appear here.`,
      });
      setTicketSubject('');
      setTicketPlate('');
      setTicketDesc('');
      setComposeOpen(false);
      setFilter('support');
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setTicketFeedback({
        type: 'error',
        text: err?.message || 'Unable to reach Support Portal right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const accentBtn = isLite
    ? 'bg-[#1f7a5a] hover:bg-teal-800 text-white'
    : 'bg-orange-600 hover:bg-orange-700 text-white';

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
              <h2 className="text-sm font-semibold text-zinc-950">Notifications &amp; Support</h2>
              <p className="text-[11px] text-zinc-500">
                Live alerts, fuel sensors &amp; ESN Support updates
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setComposeOpen((p) => !p);
                setTicketFeedback(null);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${accentBtn}`}
            >
              <Plus className="h-3.5 w-3.5" />
              New Ticket
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {ticketFeedback && (
          <div
            className={`px-5 py-2.5 text-xs font-medium border-b ${
              ticketFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {ticketFeedback.text}
          </div>
        )}

        {/* Inline Quick Ticket Composer */}
        {composeOpen && (
          <form
            onSubmit={handleSubmitTicket}
            className="px-5 py-4 border-b border-zinc-200 bg-zinc-50/80 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900">
                Submit Support Ticket ({isLite ? 'FleetOS Lite' : 'FleetOS'})
              </span>
              <button
                type="button"
                onClick={() => openSupportPortalSso(isLite, 'submit-ticket.php')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                Full Portal <ExternalLink className="h-3 w-3" />
              </button>
            </div>

            <input
              type="text"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Subject (e.g. Fuel sensor calibration check)"
              required
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-teal-500 focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-700 focus:border-teal-500 focus:outline-none"
              >
                <option value="">Category (auto)</option>
                {supportCategories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.category_name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={ticketPlate}
                onChange={(e) => setTicketPlate(e.target.value)}
                placeholder="Vehicle plate (optional)"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <textarea
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              rows={3}
              required
              placeholder="Describe the issue..."
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-teal-500 focus:outline-none resize-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer ${accentBtn}`}
              >
                <Send className="h-3 w-3" />
                {submitting ? 'Sending...' : 'Send Ticket'}
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="px-5 py-3 border-b border-zinc-100 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' },
                { id: 'support', label: 'Support' },
                { id: 'fuel', label: 'Fuel' },
                { id: 'tamper', label: 'Tamper' },
                { id: 'safety', label: 'Safety' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === tab.id
                    ? isLite
                      ? 'bg-[#1f7a5a] text-white'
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
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 shrink-0 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Read all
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
                Fleet alerts, fuel sensor warnings, and ESN Support ticket updates will appear here automatically.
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
                    if (item.category === 'support') {
                      openSupportPortalSso(isLite, 'submit-ticket.php');
                    } else if (item.vehicleId) {
                      navigate(`/vehicles/${item.vehicleId}`);
                    } else {
                      navigate(isLite ? '/live-alerts' : '/fraud-center');
                    }
                  }}
                  className={`w-full text-left px-5 py-3.5 hover:bg-zinc-50 transition-colors flex items-start gap-3 cursor-pointer ${
                    isRead ? 'opacity-70' : item.category === 'support' ? 'bg-sky-50/40' : 'bg-teal-50/25'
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
                            item.severity === 'critical'
                              ? 'bg-rose-500'
                              : item.category === 'support'
                              ? 'bg-sky-500'
                              : 'bg-teal-500'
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
                      {item.ticketNumber && (
                        <span className="font-mono font-semibold text-sky-700">
                          {item.ticketNumber}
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
          <button
            type="button"
            onClick={() => openSupportPortalSso(isLite, 'index.php')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-950 cursor-pointer"
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            Open Support Portal
            <ExternalLink className="h-3 w-3 opacity-60" />
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(isLite ? '/live-alerts' : '/fraud-center');
            }}
            className={`text-xs font-semibold cursor-pointer ${
              isLite ? 'text-teal-700 hover:text-teal-900' : 'text-orange-600 hover:text-orange-800'
            }`}
          >
            Live Alerts &rarr;
          </button>
        </div>
      </aside>
    </div>
  );
};

export default NotificationsDrawer;
