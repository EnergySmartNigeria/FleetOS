import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BatteryCharging,
  Bell,
  Car,
  CreditCard,
  FlaskConical,
  Fuel,
  Gauge,
  LayoutGrid,
  LifeBuoy,
  Map as MapIcon,
  MapPin,
  Moon,
  ReceiptText,
  Route,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Snowflake,
  Sun,
  TrendingUp,
  Users,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import { useAppSelector } from '@/store';
import { isFleetOsLiteMode } from '@/utils/platformMode';
import { isFestiveSnowEnabled, setFestiveSnowEnabled } from '@/components/FestiveSnowOverlay';
import { openSupportPortalSso } from '@/utils/supportSso';
import { getLiveVehiclePositions } from '@/services/vehicleService';
import { applyPlatformTheme, getPlatformTheme } from '@/utils/platformTheme';

const OPEN_EVENT = 'fleetos:open-command-palette';

export const openCommandPalette = () => {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
};

interface PaletteItem {
  id: string;
  group: 'Pages' | 'Vehicles & Drivers' | 'Quick Actions';
  label: string;
  subtitle?: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const CommandPaletteModal: React.FC = () => {
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const reduxVehicles = useAppSelector((state) => state.fuelStatus?.vehicles || []);
  const isLite = isFleetOsLiteMode(user);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [fallbackVehicles, setFallbackVehicles] = useState<
    Array<{ id: string; plateNumber: string; make?: string; model?: string; assignedDriver?: string }>
  >([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Global Ctrl+K / Cmd+K and custom open event
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_EVENT, onCustomOpen);
    };
  }, []);

  // Focus input & lazy-load vehicles if Redux doesn't have them yet
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);

    if (reduxVehicles.length === 0 && fallbackVehicles.length === 0) {
      getLiveVehiclePositions()
        .then((posList: any) => {
          const arr = Array.isArray(posList) ? posList : Object.values(posList || {});
          setFallbackVehicles(
            arr
              .filter((v: any) => v && (v.plateNumber || v.vehicleId || v.id))
              .map((v: any) => ({
                id: String(v.vehicleId || v.id || ''),
                plateNumber: String(v.plateNumber || 'Unknown'),
                make: v.make || '',
                model: v.model || '',
                assignedDriver: v.assignedDriver || '',
              })),
          );
        })
        .catch(() => {
          // silent fallback
        });
    }
  }, [open, reduxVehicles.length, fallbackVehicles.length]);

  const items = useMemo<PaletteItem[]>(() => {
    const go = (path: string) => {
      setOpen(false);
      navigate(path);
    };

    const pages: PaletteItem[] = [
      { id: 'pg-overview', group: 'Pages', label: 'Overview Dashboard', subtitle: 'KPIs, spend & fleet summary', icon: LayoutGrid, onSelect: () => go('/dashboard') },
      { id: 'pg-cc', group: 'Pages', label: 'Command Center', subtitle: 'Live map, GPS tracking & alerts', icon: MapIcon, onSelect: () => go('/command-center') },
      { id: 'pg-vehicles', group: 'Pages', label: 'Vehicles', subtitle: 'Fleet registry & telemetry', icon: Car, onSelect: () => go('/vehicles') },
      { id: 'pg-energy', group: 'Pages', label: 'Energy & Transition', subtitle: 'EV/CNG audit, OCPP depot, Simulator & Carbon MRV', icon: FlaskConical, onSelect: () => go('/research-lab') },
      { id: 'pg-ev-stations', group: 'Pages', label: 'EV Charging Stations', subtitle: 'Nigeria EV charger directory', icon: BatteryCharging, onSelect: () => go('/ev-charging-stations') },
      { id: 'pg-trips', group: 'Pages', label: 'Trip Management', subtitle: 'Routes, schedules & mileage', icon: Route, onSelect: () => go('/trip-mgt') },
      { id: 'pg-drivers', group: 'Pages', label: 'Driver Profiles', subtitle: 'Driver roster & assignments', icon: Users, onSelect: () => go('/drivers') },
      { id: 'pg-driver-intel', group: 'Pages', label: 'Driver Intelligence', subtitle: 'Efficiency, harsh braking & cornering', icon: Gauge, onSelect: () => go('/driver-intelligence') },
      { id: 'pg-camera', group: 'Pages', label: 'Driver Camera', subtitle: 'Live dashcam & DMS feeds', icon: Video, onSelect: () => go('/driver-camera') },
      { id: 'pg-geofences', group: 'Pages', label: 'Geofences & Security', subtitle: 'Operating zones, breaches & alert sound', icon: Shield, onSelect: () => go('/geofences-security') },
      { id: 'pg-fraud', group: 'Pages', label: 'Fraud Center', subtitle: 'Anomaly detection & audit logs', icon: ShieldAlert, onSelect: () => go('/fraud-center') },
      { id: 'pg-maint', group: 'Pages', label: 'Maintenance', subtitle: 'Service schedules & work orders', icon: Wrench, onSelect: () => go('/vehicle-maintenance') },
      { id: 'pg-reports', group: 'Pages', label: 'Reports', subtitle: 'Exports & executive summaries', icon: BarChart3, onSelect: () => go('/reports') },
      { id: 'pg-settings', group: 'Pages', label: 'Settings', subtitle: 'Account & platform preferences', icon: Settings, onSelect: () => go('/settings') },
    ];

    if (!isLite) {
      pages.push(
        { id: 'pg-cards', group: 'Pages', label: 'Fuel Cards', subtitle: 'Card balances, limits & controls', icon: CreditCard, onSelect: () => go('/cards') },
        { id: 'pg-tx', group: 'Pages', label: 'Transactions', subtitle: 'Fuel purchases & card ledger', icon: ReceiptText, onSelect: () => go('/transactions') },
        { id: 'pg-fuel-act', group: 'Pages', label: 'Fuel Activity', subtitle: 'Consumption & refill history', icon: Fuel, onSelect: () => go('/fuel-activity') },
        { id: 'pg-forecast', group: 'Pages', label: 'Fuel Forecast', subtitle: 'ML spend & burn projections', icon: TrendingUp, onSelect: () => go('/fuel-forecast-ml') },
        { id: 'pg-stations', group: 'Pages', label: 'Filling Stations', subtitle: 'Approved station directory & prices', icon: MapPin, onSelect: () => go('/fuel-stations') },
      );
    } else {
      pages.push(
        { id: 'pg-sensor', group: 'Pages', label: 'Fuel Sensor Monitor', subtitle: 'Tank telemetry & calibration', icon: Activity, onSelect: () => go('/fuel-sensor-monitor') },
      );
    }

    const sourceVehicles =
      reduxVehicles.length > 0
        ? reduxVehicles.map((v) => ({
            id: String(v.vehicleId || v.id || ''),
            plateNumber: v.plateNumber,
            make: v.make,
            model: v.model,
            assignedDriver: v.assignedDriver,
          }))
        : fallbackVehicles;

    const vehicleItems: PaletteItem[] = sourceVehicles.slice(0, 60).map((v) => ({
      id: `veh-${v.id || v.plateNumber}`,
      group: 'Vehicles & Drivers',
      label: v.plateNumber,
      subtitle: [
        [v.make, v.model].filter(Boolean).join(' '),
        v.assignedDriver ? `Driver: ${v.assignedDriver}` : 'Unassigned',
      ]
        .filter(Boolean)
        .join(' · '),
      keywords: `${v.plateNumber} ${v.make || ''} ${v.model || ''} ${v.assignedDriver || ''}`,
      icon: Car,
      onSelect: () => go(v.id ? `/command-center?vehicleId=${encodeURIComponent(v.id)}` : '/command-center'),
    }));

    const isDark = getPlatformTheme() === 'dark';
    const actions: PaletteItem[] = [
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        subtitle: isDark ? 'Return to bright daylight workspace' : 'Night-ops dark mode (snowflakes shine clearly)',
        icon: isDark ? Sun : Moon,
        onSelect: () => {
          applyPlatformTheme(isDark ? 'light' : 'dark');
          setOpen(false);
        },
      },
      {
        id: 'act-snow',
        group: 'Quick Actions',
        label: isFestiveSnowEnabled() ? 'Pause Christmas Snowfall' : 'Enable Christmas Snowfall',
        subtitle: 'Toggle festive snow overlay',
        icon: Snowflake,
        onSelect: () => {
          setFestiveSnowEnabled(!isFestiveSnowEnabled());
          setOpen(false);
        },
      },
      {
        id: 'act-notifs',
        group: 'Quick Actions',
        label: 'Open Notifications Center',
        subtitle: 'View recent alerts & announcements',
        icon: Bell,
        onSelect: () => {
          setOpen(false);
          window.dispatchEvent(new CustomEvent('fleetos:open-notifications'));
        },
      },
      {
        id: 'act-support',
        group: 'Quick Actions',
        label: 'Open ESN Client Support Portal',
        subtitle: '1-click SSO support desk',
        icon: LifeBuoy,
        onSelect: () => {
          setOpen(false);
          openSupportPortalSso(isLite, 'index.php');
        },
      },
    ];

    return [...pages, ...vehicleItems, ...actions];
  }, [isLite, navigate, reduxVehicles, fallbackVehicles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter((item) => {
        const hay = `${item.label} ${item.subtitle || ''} ${item.keywords || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 16);
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/45 backdrop-blur-[2px] pt-[12vh] px-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-zinc-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-zinc-200 px-4 py-3">
          <Search className="h-4 w-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, vehicle plate, driver, or action..."
            className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
            aria-label="Close search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[54vh] overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-zinc-500">
              No matching pages, vehicles, or drivers for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              const showGroupHeader = idx === 0 || filtered[idx - 1].group !== item.group;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? isLite
                          ? 'bg-teal-50 text-teal-900'
                          : 'bg-orange-50 text-orange-950'
                        : 'text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isSelected
                          ? isLite
                            ? 'text-teal-600'
                            : 'text-orange-600'
                          : 'text-zinc-400'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      {item.subtitle && (
                        <div className="text-[11px] text-zinc-500 truncate">{item.subtitle}</div>
                      )}
                    </div>
                    {isSelected && (
                      <span className="text-[10px] font-medium text-zinc-400 shrink-0">Enter ↵</span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/70 px-4 py-2 text-[11px] text-zinc-400">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span>FleetOS Quick Command</span>
        </div>
      </div>
    </div>
  );
};

export default CommandPaletteModal;
