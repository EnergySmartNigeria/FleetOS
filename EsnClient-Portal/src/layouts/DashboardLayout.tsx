import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BellRing,
  Car,
  CreditCard,
  Droplets,
  ExternalLink,
  FileCheck2,
  Fuel,
  Gauge,
  LayoutGrid,
  LifeBuoy,
  Map as MapIcon,
  MapPin,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  ReceiptText,
  Route,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Sun,
  TrendingUp,
  UserCircle,
  Users,
  Video,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useAppSelector } from '@/store';
import { isFleetOsLiteMode } from '@/utils/platformMode';
import NotificationsDrawer, { useNotificationsFeed } from '@/components/NotificationsDrawer';
import esnLogo from '@/assets/esn.jpeg';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

interface SidebarItem {
  id: string;
  label: string;
  path: string;
  section: string;
  icon: LucideIcon;
  liteOnly?: boolean;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { id: 'overview', label: 'Overview', path: '/dashboard', section: 'Core', icon: LayoutGrid },
  { id: 'command-center', label: 'Command Center', path: '/command-center', section: 'Core', icon: MapIcon },
  { id: 'ai-agents', label: 'AI Agents', path: '/ai-agents', section: 'Core', icon: Sparkles },

  { id: 'vehicles', label: 'Vehicles', path: '/vehicles', section: 'Fleet & Fuel', icon: Car },
  { id: 'fuel-sensor-monitor', label: 'Fuel Sensor Monitor', path: '/fuel-sensor-monitor', section: 'Fleet & Fuel', icon: Droplets, liteOnly: true },
  { id: 'utilization-idling', label: 'Utilization & Idling', path: '/utilization-idling', section: 'Fleet & Fuel', icon: Activity, liteOnly: true },
  { id: 'live-alerts', label: 'Live Alerts', path: '/live-alerts', section: 'Fleet & Fuel', icon: BellRing, liteOnly: true },
  { id: 'fuel-activity', label: 'Fuel Activity', path: '/fuel-activity', section: 'Fleet & Fuel', icon: Fuel },
  { id: 'fuel-forecast-ml', label: 'Fuel Forecast', path: '/fuel-forecast-ml', section: 'Fleet & Fuel', icon: TrendingUp },
  { id: 'fuel-stations', label: 'Filling Stations', path: '/fuel-stations', section: 'Fleet & Fuel', icon: MapPin },
  { id: 'trip-mgt', label: 'Trip Management', path: '/trip-mgt', section: 'Fleet & Fuel', icon: Route },

  { id: 'cards', label: 'Cards', path: '/cards', section: 'Cards & Finance', icon: CreditCard },
  { id: 'transactions', label: 'Transactions', path: '/transactions', section: 'Cards & Finance', icon: ReceiptText },
  { id: 'fraud-center', label: 'Fraud Center', path: '/fraud-center', section: 'Cards & Finance', icon: ShieldAlert },
  { id: 'reports', label: 'Reports', path: '/reports', section: 'Cards & Finance', icon: BarChart3 },

  { id: 'driver-profiles', label: 'Driver Profiles', path: '/drivers', section: 'Safety & Compliance', icon: Users },
  { id: 'driver-intelligence', label: 'Driver Intelligence', path: '/driver-intelligence', section: 'Safety & Compliance', icon: Gauge },
  { id: 'driver-camera', label: 'Driver Camera', path: '/driver-camera', section: 'Safety & Compliance', icon: Video },
  { id: 'geofences-security', label: 'Geofences & Security', path: '/geofences-security', section: 'Safety & Compliance', icon: Shield },
  { id: 'compliance-documents', label: 'Compliance & Docs', path: '/compliance', section: 'Safety & Compliance', icon: FileCheck2 },
  { id: 'vehicle-maintenance', label: 'Maintenance', path: '/vehicle-maintenance', section: 'Safety & Compliance', icon: Wrench },

  { id: 'profile', label: 'Profile', path: '/profile', section: 'Account', icon: UserCircle },
  { id: 'integrations', label: 'Integrations', path: '/integrations', section: 'Account', icon: Plug },
  { id: 'settings', label: 'Settings', path: '/settings', section: 'Account', icon: Settings },
];

const ROLE_ALLOWED_IDS: Record<string, string[]> = {
  FINANCE: ['overview', 'cards', 'transactions', 'fuel-activity', 'fuel-forecast-ml', 'fuel-sensor-monitor', 'utilization-idling', 'reports', 'profile'],
  COMPLIANCE_SAFETY: ['overview', 'compliance-documents', 'driver-profiles', 'driver-intelligence', 'vehicle-maintenance', 'geofences-security', 'fraud-center', 'live-alerts', 'driver-camera', 'reports', 'profile'],
  OPERATIONS: ['overview', 'command-center', 'ai-agents', 'vehicles', 'fuel-sensor-monitor', 'utilization-idling', 'live-alerts', 'trip-mgt', 'fuel-activity', 'driver-profiles', 'compliance-documents', 'vehicle-maintenance', 'reports', 'profile'],
  EXECUTIVE_VIEWER: ['overview', 'ai-agents', 'vehicles', 'fuel-sensor-monitor', 'utilization-idling', 'live-alerts', 'compliance-documents', 'driver-profiles', 'fraud-center', 'reports', 'profile'],
  CARD_LOAD_INITIATOR: ['cards', 'profile'],
  CARD_LOAD_REVIEWER: ['cards', 'profile'],
  CARD_LOAD_APPROVER: ['cards', 'profile'],
};

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppSelector((state) => state.auth.user);

  const clientLogoSrc = user?.companyLogoUrl
    ? user.companyLogoUrl.startsWith('http')
      ? user.companyLogoUrl
      : `https://api.energysmartng.com${user.companyLogoUrl}`
    : esnLogo;

  const accessRole: string | null = (user as any)?.accessRole || null;
  const isFleetOsLite = isFleetOsLiteMode(user);

  // FleetOS Lite = FleetOS without Onafriq (hide Cards, Transactions, Filling Stations, Fuel Activity, Fuel Forecast)
  const LITE_EXCLUDED_IDS = new Set([
    'cards',
    'transactions',
    'fuel-stations',
    'fuel-activity',
    'fuel-forecast-ml',
  ]);
  const roleScopedItems =
    accessRole && ROLE_ALLOWED_IDS[accessRole]
      ? SIDEBAR_ITEMS.filter((item) => ROLE_ALLOWED_IDS[accessRole]!.includes(item.id))
      : SIDEBAR_ITEMS;
  const visibleSidebarItems = isFleetOsLite
    ? roleScopedItems
        .filter((item) => !LITE_EXCLUDED_IDS.has(item.id))
        .map((item) => {
          if (item.section === 'Cards & Finance') {
            return { ...item, section: 'Analytics & Oversight' };
          }
          if (item.section === 'Fleet & Fuel') {
            return { ...item, section: 'Fleet & Telemetry' };
          }
          return item;
        })
    : roleScopedItems.filter((item) => !item.liteOnly);

  React.useEffect(() => {
    const isCardLoadScoped =
      accessRole === 'CARD_LOAD_INITIATOR' ||
      accessRole === 'CARD_LOAD_REVIEWER' ||
      accessRole === 'CARD_LOAD_APPROVER';
    if (isCardLoadScoped && location.pathname !== '/cards' && location.pathname !== '/profile') {
      navigate(`/cards${location.search || ''}`, { replace: true });
    }
  }, [accessRole, location.pathname, location.search, navigate]);

  const sections = React.useMemo(() => {
    const map = new Map<string, SidebarItem[]>();
    for (const item of visibleSidebarItems) {
      if (!map.has(item.section)) map.set(item.section, []);
      map.get(item.section)!.push(item);
    }
    return Array.from(map.entries());
  }, [visibleSidebarItems]);

  const isActive = (path: string) => location.pathname === path;

  // FleetOS Lite dual-rail & collapsible sidebar state + Notifications Center
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem('fleetos_lite_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [sidebarTheme, setSidebarTheme] = React.useState<'light' | 'emerald'>(() => {
    try {
      return localStorage.getItem('fleetos_lite_sidebar_theme') === 'emerald' ? 'emerald' : 'light';
    } catch {
      return 'light';
    }
  });
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const { items: notifItems, unreadCount, readIds, markRead, markAllRead } = useNotificationsFeed();

  React.useEffect(() => {
    const openHandler = () => setNotificationsOpen(true);
    window.addEventListener('fleetos:open-notifications', openHandler);
    return () => window.removeEventListener('fleetos:open-notifications', openHandler);
  }, []);

  const toggleCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fleetos_lite_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const setTheme = (next: 'light' | 'emerald') => {
    setSidebarTheme(next);
    try {
      localStorage.setItem('fleetos_lite_sidebar_theme', next);
    } catch {
      // ignore
    }
  };

  const userInitials = React.useMemo(() => {
    const raw = (user?.fullName || user?.email || 'U').trim();
    const parts = raw.split(/[\s@._-]+/).filter(Boolean);
    return (parts[0]?.[0] || 'U').toUpperCase() + (parts[1]?.[0] || '').toUpperCase();
  }, [user]);

  const railShortcuts = React.useMemo(
    () => [
      { id: 'overview', label: 'Overview', path: '/dashboard', icon: LayoutGrid },
      { id: 'command-center', label: 'Command Center', path: '/command-center', icon: MapIcon },
      { id: 'fuel-sensor-monitor', label: 'Fuel Sensor Monitor', path: '/fuel-sensor-monitor', icon: Droplets },
      { id: 'utilization-idling', label: 'Utilization & Idling', path: '/utilization-idling', icon: Activity },
      { id: 'live-alerts', label: 'Live Alerts', path: '/live-alerts', icon: BellRing },
      { id: 'reports', label: 'Reports', path: '/reports', icon: BarChart3 },
    ],
    []
  );

  const isEmerald = isFleetOsLite && sidebarTheme === 'emerald';

  return (
    <div className="flex h-screen bg-zinc-50 text-zinc-950">
      {isFleetOsLite ? (
        /* FleetOS Lite Dual-Rail Collapsible Sidebar (White / Deep Emerald) */
        <aside
          className={`shrink-0 flex h-full border-r transition-all duration-200 ${
            isEmerald
              ? 'bg-[#1f7a5a] border-emerald-800/60 text-white'
              : 'bg-white border-zinc-200/80 text-zinc-900'
          }`}
        >
          {/* Left Icon Rail */}
          <div
            className={`w-[58px] shrink-0 flex flex-col items-center py-3.5 justify-between border-r ${
              isEmerald ? 'border-white/15' : 'border-zinc-200/70'
            }`}
          >
            {/* Top Brand + Quick Rail Icons */}
            <div className="flex flex-col items-center gap-3 w-full">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                title="FleetOS Lite Overview"
                className={`h-9 w-9 rounded-xl overflow-hidden flex items-center justify-center border transition-transform hover:scale-105 ${
                  isEmerald
                    ? 'border-white/25 bg-white p-0.5'
                    : 'border-teal-200 bg-teal-50 p-0.5'
                }`}
              >
                <img
                  src={esnLogo}
                  alt="ESN"
                  className="h-full w-full object-contain rounded-lg"
                />
              </button>

              <div className={`w-6 h-px ${isEmerald ? 'bg-white/20' : 'bg-zinc-200'}`} />

              <div className="flex flex-col items-center gap-2">
                {railShortcuts.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.path);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => navigate(item.path)}
                      className={`group relative h-9 w-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                        active
                          ? isEmerald
                            ? 'bg-white text-[#1f7a5a] shadow-sm'
                            : 'bg-[#1f7a5a] text-white shadow-sm'
                          : isEmerald
                          ? 'text-emerald-100/85 hover:bg-white/15 hover:text-white'
                          : 'text-zinc-500 hover:bg-teal-50 hover:text-[#1f7a5a]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {sidebarCollapsed && (
                        <span className="pointer-events-none absolute left-12 z-40 whitespace-nowrap rounded-lg bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                          {item.label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Utility Rail: Collapse, Notifications Bell, Settings, Theme Switch, Avatar */}
            <div className="flex flex-col items-center gap-2.5 w-full">
              <div className={`w-6 h-px ${isEmerald ? 'bg-white/20' : 'bg-zinc-200'}`} />

              <button
                type="button"
                onClick={toggleCollapsed}
                title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isEmerald
                    ? 'text-emerald-100 hover:bg-white/15 hover:text-white'
                    : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                title="Notifications Center"
                className={`relative h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isEmerald
                    ? 'text-emerald-100 hover:bg-white/15 hover:text-white'
                    : 'text-zinc-500 hover:bg-teal-50 hover:text-[#1f7a5a]'
                }`}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate('/settings')}
                title="Settings"
                className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isActive('/settings')
                    ? isEmerald
                      ? 'bg-white text-[#1f7a5a]'
                      : 'bg-[#1f7a5a] text-white'
                    : isEmerald
                    ? 'text-emerald-100 hover:bg-white/15 hover:text-white'
                    : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                <Settings className="h-4 w-4" />
              </button>

              {/* Light / Emerald Theme Pill Toggle */}
              <div
                className={`flex flex-col items-center gap-1 rounded-full p-1 border ${
                  isEmerald
                    ? 'border-white/25 bg-black/10'
                    : 'border-zinc-200 bg-zinc-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  title="Light Sidebar"
                  className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    !isEmerald
                      ? 'bg-[#1f7a5a] text-white shadow-xs'
                      : 'text-emerald-100 hover:text-white'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('emerald')}
                  title="Emerald Sidebar"
                  className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isEmerald
                      ? 'bg-white text-[#1f7a5a] shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-700'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate('/profile')}
                title={user?.fullName || 'Profile'}
                className={`h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-bold transition-transform hover:scale-105 cursor-pointer ${
                  isEmerald
                    ? 'bg-white text-[#1f7a5a]'
                    : 'bg-[#1f7a5a] text-white'
                }`}
              >
                {userInitials}
              </button>
            </div>
          </div>

          {/* Right Expandable Navigation Panel */}
          {!sidebarCollapsed && (
            <div className="w-[216px] flex flex-col h-full">
              {/* Brand Header */}
              <div
                className={`h-[65px] px-3.5 border-b flex items-center justify-between gap-2 ${
                  isEmerald ? 'border-white/15' : 'border-zinc-200/80'
                }`}
              >
                <img
                  src={clientLogoSrc}
                  alt={user?.companyName || 'Company Logo'}
                  className="h-8 w-auto max-w-[110px] object-contain rounded-lg border border-zinc-200/70 bg-white p-1"
                />
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                    isEmerald
                      ? 'bg-white/15 text-white ring-1 ring-inset ring-white/25'
                      : 'bg-teal-50 text-[#1f7a5a] ring-1 ring-inset ring-teal-200/80'
                  }`}
                >
                  FleetOS Lite
                </span>
              </div>

              {/* Grouped Pill Navigation */}
              <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                {sections.map(([sectionName, items]) => (
                  <div key={sectionName} className="space-y-1">
                    <div
                      className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider ${
                        isEmerald ? 'text-emerald-100/65' : 'text-zinc-400'
                      }`}
                    >
                      {sectionName}
                    </div>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.path);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.path)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 text-left rounded-full text-[13px] transition-all cursor-pointer ${
                            active
                              ? isEmerald
                                ? 'bg-white text-[#1f7a5a] font-semibold shadow-sm'
                                : 'bg-[#1f7a5a] text-white font-semibold shadow-xs'
                              : isEmerald
                              ? 'text-emerald-50/90 font-medium hover:bg-white/12 hover:text-white'
                              : 'text-zinc-600 font-medium hover:bg-teal-50/70 hover:text-[#1f7a5a]'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              active
                                ? isEmerald
                                  ? 'text-[#1f7a5a]'
                                  : 'text-white'
                                : isEmerald
                                ? 'text-emerald-100/80'
                                : 'text-zinc-400'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>

              {/* Support Footer */}
              <div
                className={`p-3 border-t ${
                  isEmerald ? 'border-white/15' : 'border-zinc-200/80'
                }`}
              >
                <a
                  href="https://support.energysmartng.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium transition-colors ${
                    isEmerald
                      ? 'bg-white/12 text-white hover:bg-white/20 border border-white/15'
                      : 'border border-zinc-200/80 bg-zinc-50/80 text-zinc-700 hover:bg-teal-50 hover:text-[#1f7a5a]'
                  }`}
                >
                  <LifeBuoy className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Client Support</span>
                  <ExternalLink className="h-3 w-3 ml-auto opacity-60 shrink-0" />
                </a>
              </div>
            </div>
          )}
        </aside>
      ) : (
        /* Full Suite Sidebar (unchanged until promoted) */
        <aside className="w-[252px] shrink-0 bg-white border-r border-zinc-200/80 flex flex-col">
          {/* Brand / Company Header */}
          <div className="h-[65px] px-4 border-b border-zinc-200/80 flex items-center gap-3">
            <img
              src={clientLogoSrc}
              alt={user?.companyName || 'Company Logo'}
              className="h-9 w-auto max-w-[148px] object-contain rounded-lg border border-zinc-200/70 bg-white p-1"
            />
            <div className="min-w-0 ml-auto">
              <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset bg-orange-50 text-orange-700 ring-orange-200/80">
                FleetOS
              </span>
            </div>
          </div>

          {/* Grouped Navigation */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {sections.map(([sectionName, items]) => (
              <div key={sectionName} className="space-y-0.5">
                <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {sectionName}
                </div>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.path);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.path)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-lg text-[13px] transition-all cursor-pointer ${
                        active
                          ? 'bg-orange-50 text-orange-700 font-semibold ring-1 ring-orange-200/80 shadow-[0_1px_2px_rgba(249,115,22,0.06)]'
                          : 'text-zinc-600 font-medium hover:bg-zinc-100/80 hover:text-zinc-950'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active ? 'text-orange-600' : 'text-zinc-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Client Support Footer */}
          <div className="p-3 border-t border-zinc-200/80">
            <a
              href="https://support.energysmartng.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 transition-colors text-xs font-medium"
            >
              <LifeBuoy className="h-4 w-4 text-orange-500 shrink-0" />
              <span>Client Support</span>
              <ExternalLink className="h-3.5 w-3.5 ml-auto text-zinc-400 shrink-0" />
            </a>
          </div>
        </aside>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden bg-zinc-50/60">
        {children}
      </div>

      {/* Notifications Center Slide-Over Drawer */}
      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        items={notifItems}
        readIds={readIds}
        onMarkRead={markRead}
        onMarkAllRead={markAllRead}
        isLite={isFleetOsLite}
      />
    </div>
  );
};

export default DashboardLayout;
