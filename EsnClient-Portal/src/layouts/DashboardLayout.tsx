import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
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
  Plug,
  ReceiptText,
  Route,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserCircle,
  Users,
  Video,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useAppSelector } from '@/store';
import { isFleetOsLiteMode } from '@/utils/platformMode';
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

  return (
    <div className="flex h-screen bg-zinc-50 text-zinc-950">
      {/* shadcn/ui Sidebar */}
      <aside className="w-[252px] shrink-0 bg-white border-r border-zinc-200/80 flex flex-col">
        {/* Brand / Company Header */}
        <div className="h-[65px] px-4 border-b border-zinc-200/80 flex items-center gap-3">
          <img
            src={clientLogoSrc}
            alt={user?.companyName || 'Company Logo'}
            className="h-9 w-auto max-w-[148px] object-contain rounded-lg border border-zinc-200/70 bg-white p-1"
          />
          <div className="min-w-0 ml-auto">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                isFleetOsLite
                  ? 'bg-teal-50 text-teal-700 ring-teal-200/80'
                  : 'bg-orange-50 text-orange-700 ring-orange-200/80'
              }`}
            >
              {isFleetOsLite ? 'FleetOS Lite' : 'FleetOS'}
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

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden bg-zinc-50/60">
        {children}
      </div>
    </div>
  );
};

export default DashboardLayout;
