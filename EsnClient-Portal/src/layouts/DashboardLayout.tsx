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
  Eye,
  ExternalLink,
  FileCheck2,
  FlaskConical,
  Fuel,
  Gauge,
  LayoutGrid,
  LifeBuoy,
  Map as MapIcon,
  BatteryCharging,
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
import GeofenceAlertWatcher from '@/components/GeofenceAlertWatcher';
import FestiveSnowOverlay from '@/components/FestiveSnowOverlay';
import CommandPaletteModal from '@/components/CommandPaletteModal';
import { applyPlatformTheme, getPlatformTheme } from '@/utils/platformTheme';
import { openSupportPortalSso } from '@/utils/supportSso';
import esnLogo from '@/assets/esn.jpeg';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

interface SidebarItem {
  id: string;
  label: string;
  path: string;
  section: string;
  icon: LucideIcon | React.ComponentType<{ className?: string }>;
  liteOnly?: boolean;
}

const FlaticonAiRobotIcon: React.FC<{ className?: string }> = ({ className }) => (
  <i className={`fi fi-rr-robot inline-flex items-center justify-center leading-none text-[16px] ${className || ''}`} aria-hidden="true" />
);

const SIDEBAR_ITEMS: SidebarItem[] = [
  { id: 'overview', label: 'Overview', path: '/dashboard', section: 'Core', icon: LayoutGrid },
  { id: 'command-center', label: 'Command Center', path: '/command-center', section: 'Core', icon: MapIcon },
  { id: 'ai-agents', label: 'AI Agents', path: '/ai-agents', section: 'Core', icon: FlaticonAiRobotIcon },
  { id: 'vision-pipeline', label: 'Multimodal Vision Analysis', path: '/vision-pipeline', section: 'Core', icon: Eye },

  { id: 'vehicles', label: 'Vehicles', path: '/vehicles', section: 'Fleet & Fuel', icon: Car },
  { id: 'fuel-sensor-monitor', label: 'Fuel Sensor Monitor', path: '/fuel-sensor-monitor', section: 'Fleet & Fuel', icon: Droplets, liteOnly: true },
  { id: 'utilization-idling', label: 'Utilization & Idling', path: '/utilization-idling', section: 'Fleet & Fuel', icon: Activity, liteOnly: true },
  { id: 'live-alerts', label: 'Live Alerts', path: '/live-alerts', section: 'Fleet & Fuel', icon: BellRing, liteOnly: true },
  { id: 'fuel-activity', label: 'Fuel Activity', path: '/fuel-activity', section: 'Fleet & Fuel', icon: Fuel },
  { id: 'fuel-forecast-ml', label: 'Fuel Forecast', path: '/fuel-forecast-ml', section: 'Fleet & Fuel', icon: TrendingUp },
  { id: 'fuel-stations', label: 'Filling Stations', path: '/fuel-stations', section: 'Fleet & Fuel', icon: MapPin },
  { id: 'ev-charging-stations', label: 'EV Charging Stations', path: '/ev-charging-stations', section: 'Fleet & Fuel', icon: BatteryCharging },
  { id: 'research-lab', label: 'Energy & Transition', path: '/research-lab', section: 'Fleet & Fuel', icon: FlaskConical },
  { id: 'trip-mgt', label: 'Trip Management', path: '/trip-mgt', section: 'Fleet & Fuel', icon: Route },
  { id: 'corridor-fatigue-map', label: 'Corridor & Fatigue Map', path: '/corridor-fatigue-map', section: 'Fleet & Fuel', icon: MapIcon },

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
  // { id: 'subscription', label: 'Subscription Plan', path: '/subscription', section: 'Account', icon: Crown },
  { id: 'integrations', label: 'Integrations', path: '/integrations', section: 'Account', icon: Plug },
  { id: 'settings', label: 'Settings', path: '/settings', section: 'Account', icon: Settings },
];

const ROLE_ALLOWED_IDS: Record<string, string[]> = {
  FINANCE: ['overview', 'cards', 'transactions', 'fuel-activity', 'fuel-forecast-ml', 'fuel-sensor-monitor', 'utilization-idling', 'reports', 'profile'],
  COMPLIANCE_SAFETY: ['overview', 'vision-pipeline', 'corridor-fatigue-map', 'compliance-documents', 'driver-profiles', 'driver-intelligence', 'vehicle-maintenance', 'geofences-security', 'fraud-center', 'live-alerts', 'driver-camera', 'reports', 'profile'],
  OPERATIONS: ['overview', 'command-center', 'ai-agents', 'vision-pipeline', 'corridor-fatigue-map', 'vehicles', 'fuel-sensor-monitor', 'utilization-idling', 'live-alerts', 'ev-charging-stations', 'research-lab', 'trip-mgt', 'fuel-activity', 'driver-profiles', 'compliance-documents', 'vehicle-maintenance', 'reports', 'profile'],
  EXECUTIVE_VIEWER: ['overview', 'ai-agents', 'vision-pipeline', 'corridor-fatigue-map', 'vehicles', 'fuel-sensor-monitor', 'utilization-idling', 'live-alerts', 'ev-charging-stations', 'research-lab', 'compliance-documents', 'driver-profiles', 'fraud-center', 'reports', 'profile'],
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

  React.useEffect(() => {
    applyPlatformTheme(getPlatformTheme());
  }, []);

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

  // FleetOS Lite collapsible + hover-to-expand sidebar state + Notifications Center
  // Default: auto-collapse to icon rail & smoothly expand entire sidebar on mouse hover (optional Pin button locks it open)
  const [sidebarPinned, setSidebarPinned] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem('fleetos_lite_sidebar_pinned') === 'true';
    } catch {
      return false;
    }
  });
  const [sidebarHovered, setSidebarHovered] = React.useState<boolean>(false);
  const sidebarExpanded = sidebarPinned || sidebarHovered;
  const sidebarCollapsed = !sidebarExpanded;

  const [sidebarTheme, setSidebarTheme] = React.useState<'light' | 'brand'>(() => {
    try {
      const saved = localStorage.getItem('fleetos_sidebar_theme') || localStorage.getItem('fleetos_lite_sidebar_theme');
      return saved === 'brand' || saved === 'emerald' ? 'brand' : 'light';
    } catch {
      return 'light';
    }
  });
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const {
    items: notifItems,
    unreadCount,
    readIds,
    supportCategories,
    refresh: refreshNotifications,
    markRead,
    markAllRead,
  } = useNotificationsFeed(isFleetOsLite);

  React.useEffect(() => {
    const openHandler = () => setNotificationsOpen(true);
    window.addEventListener('fleetos:open-notifications', openHandler);
    return () => window.removeEventListener('fleetos:open-notifications', openHandler);
  }, []);

  const togglePinned = () => {
    setSidebarPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fleetos_lite_sidebar_pinned', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const setTheme = (next: 'light' | 'brand') => {
    setSidebarTheme(next);
    try {
      localStorage.setItem('fleetos_sidebar_theme', next);
    } catch {
      // ignore
    }
  };

  const isBrandDark = sidebarTheme === 'brand';
  const isEmerald = isFleetOsLite && isBrandDark;
  const isDarkNavy = !isFleetOsLite && isBrandDark;

  return (
    <div className="flex h-screen bg-zinc-50 text-zinc-950">
      {/* Unified Hover-to-Expand Sidebar for both FleetOS Full Suite & FleetOS Lite */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        className={`shrink-0 flex flex-col h-full border-r overflow-hidden transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'w-[70px]' : 'w-[252px]'
        } ${
          isEmerald
            ? 'bg-[#1f7a5a] border-emerald-800/60 text-white'
            : isDarkNavy
            ? 'bg-slate-950 border-slate-800/80 text-white'
            : 'bg-white border-zinc-200/80 text-zinc-900'
        }`}
      >
        {/* Single Clean Brand Header + Pin Toggle */}
        <div
          className={`h-[65px] shrink-0 border-b flex items-center overflow-hidden ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4 gap-2'
          } ${
            isBrandDark ? 'border-white/15' : 'border-zinc-200/80'
          }`}
        >
          {sidebarCollapsed ? (
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center border ${
                isBrandDark
                  ? 'border-white/25 bg-white p-1'
                  : isFleetOsLite
                  ? 'border-teal-200 bg-teal-50 p-1'
                  : 'border-orange-200 bg-orange-50 p-1'
              }`}
            >
              <img
                src={clientLogoSrc}
                alt={user?.companyName || 'Company Logo'}
                className="h-full w-full object-contain rounded-lg"
              />
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={clientLogoSrc}
                  alt={user?.companyName || 'Company Logo'}
                  className="h-8 w-auto max-w-[104px] object-contain rounded-lg border border-zinc-200/70 bg-white p-1 shrink-0"
                />
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                    isEmerald
                      ? 'bg-white/15 text-white ring-1 ring-inset ring-white/25'
                      : isDarkNavy
                      ? 'bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/30'
                      : isFleetOsLite
                      ? 'bg-teal-50 text-[#1f7a5a] ring-1 ring-inset ring-teal-200/80'
                      : 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200/80'
                  }`}
                >
                  {isFleetOsLite ? 'FleetOS Lite' : 'FleetOS'}
                </span>
              </div>
              <button
                type="button"
                onClick={togglePinned}
                title={sidebarPinned ? 'Unpin Sidebar (Auto-expand on hover)' : 'Pin Sidebar Open'}
                className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  sidebarPinned
                    ? isBrandDark
                      ? 'bg-white/20 text-white'
                      : isFleetOsLite
                      ? 'bg-teal-50 text-[#1f7a5a]'
                      : 'bg-orange-50 text-orange-600'
                    : isBrandDark
                    ? 'text-white/75 hover:bg-white/15 hover:text-white'
                    : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                {sidebarPinned ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>
            </>
          )}
        </div>

        {/* Unified Navigation (Zero horizontal overflow; expands entire sidebar on hover) */}
        <nav
          className={`flex-1 overflow-y-auto overflow-x-hidden py-4 ${
            sidebarCollapsed ? 'px-2.5 space-y-3' : 'px-3 space-y-5'
          }`}
        >
          {sections.map(([sectionName, items], sectionIdx) => (
            <div key={sectionName} className="space-y-1">
              {!sidebarCollapsed ? (
                <div
                  className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap ${
                    isBrandDark ? 'text-white/55' : 'text-zinc-400'
                  }`}
                >
                  {sectionName}
                </div>
              ) : (
                sectionIdx > 0 && (
                  <div
                    className={`mx-auto my-2 w-7 h-px ${
                      isBrandDark ? 'bg-white/15' : 'bg-zinc-200/80'
                    }`}
                  />
                )
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`flex items-center transition-colors cursor-pointer ${
                      sidebarCollapsed
                        ? 'justify-center h-10 w-10 mx-auto rounded-full'
                        : 'w-full gap-2.5 px-3 py-2 text-left rounded-full text-[13px]'
                    } ${
                      active
                        ? isEmerald
                          ? 'bg-white text-[#1f7a5a] font-semibold shadow-sm'
                          : isDarkNavy
                          ? 'bg-orange-600 text-white font-semibold shadow-sm'
                          : isFleetOsLite
                          ? 'bg-[#1f7a5a] text-white font-semibold shadow-xs'
                          : 'bg-orange-600 text-white font-semibold shadow-xs'
                        : isBrandDark
                        ? 'text-white/80 font-medium hover:bg-white/12 hover:text-white'
                        : isFleetOsLite
                        ? 'text-zinc-600 font-medium hover:bg-teal-50/70 hover:text-[#1f7a5a]'
                        : 'text-zinc-600 font-medium hover:bg-orange-50/70 hover:text-orange-700'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        active
                          ? isEmerald
                            ? 'text-[#1f7a5a]'
                            : 'text-white'
                          : isBrandDark
                          ? 'text-white/70'
                          : 'text-zinc-400'
                      }`}
                    />
                    {!sidebarCollapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Compact Bottom Utility Dock (Theme, Notifications, Support) */}
        <div
          className={`shrink-0 border-t overflow-hidden ${
            sidebarCollapsed ? 'p-2.5 flex flex-col items-center gap-2' : 'p-3 space-y-2.5'
          } ${isBrandDark ? 'border-white/15' : 'border-zinc-200/80'}`}
        >
          {sidebarCollapsed ? (
            <>
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                title="Notifications Center"
                className={`relative h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isBrandDark
                    ? 'text-white/85 hover:bg-white/15 hover:text-white'
                    : isFleetOsLite
                    ? 'text-zinc-500 hover:bg-teal-50 hover:text-[#1f7a5a]'
                    : 'text-zinc-500 hover:bg-orange-50 hover:text-orange-600'
                }`}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTheme(isBrandDark ? 'light' : 'brand')}
                title={
                  isBrandDark
                    ? 'Switch to Light Sidebar'
                    : isFleetOsLite
                    ? 'Switch to Emerald Sidebar'
                    : 'Switch to Dark Sidebar'
                }
                className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isBrandDark
                    ? 'bg-white/15 text-white hover:bg-white/25'
                    : isFleetOsLite
                    ? 'bg-zinc-100 text-zinc-600 hover:bg-teal-50 hover:text-[#1f7a5a]'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-orange-50 hover:text-orange-600'
                }`}
              >
                {isBrandDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </>
          ) : (
            <>
              {/* Utility Row: Light/Brand Pill + Notifications Bell */}
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`inline-flex items-center gap-1 rounded-full p-1 border ${
                    isBrandDark
                      ? 'border-white/20 bg-black/15'
                      : 'border-zinc-200 bg-zinc-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    title="Light Sidebar"
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      !isBrandDark
                        ? isFleetOsLite
                          ? 'bg-[#1f7a5a] text-white shadow-xs'
                          : 'bg-orange-600 text-white shadow-xs'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    <Sun className="h-3 w-3" />
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('brand')}
                    title={isFleetOsLite ? 'Emerald Sidebar' : 'Dark Sidebar'}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      isBrandDark
                        ? isEmerald
                          ? 'bg-white text-[#1f7a5a] shadow-xs'
                          : 'bg-orange-600 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    <Moon className="h-3 w-3" />
                    {isFleetOsLite ? 'Emerald' : 'Dark'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  title="Notifications Center"
                  className={`relative h-8 w-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                    isBrandDark
                      ? 'border-white/20 text-white hover:bg-white/15'
                      : isFleetOsLite
                      ? 'border-zinc-200 text-zinc-600 hover:bg-teal-50 hover:text-[#1f7a5a]'
                      : 'border-zinc-200 text-zinc-600 hover:bg-orange-50 hover:text-orange-600'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
              </div>

              {/* 1-Click SSO Support Portal Link */}
              <button
                type="button"
                onClick={() => openSupportPortalSso(isFleetOsLite, 'index.php')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  isBrandDark
                    ? 'bg-white/12 text-white hover:bg-white/20 border border-white/15'
                    : isFleetOsLite
                    ? 'border border-zinc-200/80 bg-zinc-50/80 text-zinc-700 hover:bg-teal-50 hover:text-[#1f7a5a]'
                    : 'border border-zinc-200/80 bg-zinc-50/80 text-zinc-700 hover:bg-orange-50 hover:text-orange-700'
                }`}
              >
                <LifeBuoy className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Client Support</span>
                <ExternalLink className="h-3 w-3 ml-auto opacity-60 shrink-0" />
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden bg-zinc-50/60">
        {children}
      </div>

      {/* Global Geofence Exit Sound & Live Alert Watcher */}
      <GeofenceAlertWatcher />

      {/* Festive Christmas Snow Overlay (toggleable from PageHeader) */}
      <FestiveSnowOverlay />

      {/* Global Quick Search / Command Palette (Ctrl+K) */}
      <CommandPaletteModal />

      {/* Notifications Center Slide-Over Drawer */}
      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        items={notifItems}
        readIds={readIds}
        supportCategories={supportCategories}
        onRefresh={refreshNotifications}
        onMarkRead={markRead}
        onMarkAllRead={markAllRead}
        isLite={isFleetOsLite}
      />
    </div>
  );
};

export default DashboardLayout;
