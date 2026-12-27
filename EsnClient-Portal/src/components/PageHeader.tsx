import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  Clock,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  LogOut,
  Moon,
  Search,
  Snowflake,
  Sun,
  Wind,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store';
import { logoutUser } from '@/store/slices/authSlice';
import { isFleetOsLiteMode } from '@/utils/platformMode';
import { Button } from '@/components/ui/shadcn-button';
import { Badge } from '@/components/ui/badge';
import { isFestiveSnowEnabled, setFestiveSnowEnabled } from '@/components/FestiveSnowOverlay';
import { openCommandPalette } from '@/components/CommandPaletteModal';
import { getLiveVehiclePositions } from '@/services/vehicleService';
import {
  applyPlatformTheme,
  getPlatformTheme,
  subscribePlatformTheme,
  type PlatformTheme,
} from '@/utils/platformTheme';

interface WeatherSnapshot {
  tempC: number;
  label: string;
  code: number;
  city: string;
  fetchedAt: number;
}

interface FleetPulse {
  moving: number;
  idling: number;
  alerts: number;
  total: number;
}

const WEATHER_CACHE_KEY = 'fleetos_header_weather_v1';
const WEATHER_TTL_MS = 20 * 60 * 1000;

const describeWeatherCode = (code: number): string => {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly Cloudy';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return 'Haze';
  if (code >= 51 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Storm';
  return 'Fair';
};

const getWeatherAdvisory = (
  weather: WeatherSnapshot | null,
): { short: string; detail: string; tone: 'emerald' | 'amber' | 'rose' } | null => {
  if (!weather) return null;
  if (weather.code >= 95) {
    return {
      short: 'Storm Risk',
      detail: 'Thunderstorm conditions — advise reduced speed, headlights on, and longer braking distance.',
      tone: 'rose',
    };
  }
  if ((weather.code >= 51 && weather.code <= 67) || (weather.code >= 80 && weather.code <= 82)) {
    return {
      short: 'Wet Road',
      detail: 'Rainy road conditions — higher stopping distance and hydroplaning risk for fleet vehicles.',
      tone: 'amber',
    };
  }
  if (weather.code === 45 || weather.code === 48) {
    return {
      short: 'Low Visibility',
      detail: 'Harmattan haze / fog detected — advise cautious highway driving and fog lights.',
      tone: 'amber',
    };
  }
  if (weather.tempC >= 36) {
    return {
      short: 'High Heat',
      detail: `${weather.tempC}°C ambient heat — expect elevated AC fuel burn and monitor EV/coolant temps.`,
      tone: 'amber',
    };
  }
  return {
    short: 'Clear Roads',
    detail: `${weather.city}: ${weather.tempC}°C (${weather.label}) — normal driving conditions.`,
    tone: 'emerald',
  };
};

const getContextualGreeting = (date: Date): { text: string; tag?: string } => {
  const month = date.getMonth(); // 0 = Jan, 11 = Dec
  const day = date.getDate();
  if (month === 11 && day >= 20 && day <= 26) return { text: 'Merry Christmas', tag: 'Festive Season' };
  if (month === 11 && day >= 27) return { text: "Season's Greetings", tag: 'Festive Season' };
  if (month === 0 && day <= 7) return { text: 'Happy New Year', tag: `${date.getFullYear()}` };
  if (month === 4 && day === 1) return { text: "Happy Workers' Day", tag: 'Nigeria Public Holiday' };
  if (month === 5 && day === 12) return { text: 'Happy Democracy Day', tag: 'Nigeria Public Holiday' };
  if (month === 9 && day === 1) return { text: 'Happy Independence Day', tag: 'Nigeria' };
  return { text: 'Welcome' };
};

const renderWeatherIcon = (code: number) => {
  if (code === 0) return <Sun className="h-3.5 w-3.5 text-amber-500" />;
  if (code <= 2) return <CloudSun className="h-3.5 w-3.5 text-amber-500" />;
  if (code === 3) return <Cloud className="h-3.5 w-3.5 text-zinc-400" />;
  if (code === 45 || code === 48) return <Wind className="h-3.5 w-3.5 text-slate-400" />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className="h-3.5 w-3.5 text-sky-500" />;
  }
  if (code >= 95) return <CloudLightning className="h-3.5 w-3.5 text-indigo-500" />;
  return <CloudSun className="h-3.5 w-3.5 text-amber-500" />;
};

const WavingSantaIcon: React.FC = () => (
  <svg
    viewBox="0 0 36 36"
    className="h-6 w-6 shrink-0 inline-block select-none"
    aria-hidden="true"
  >
    {/* Santa Hat */}
    <path d="M9 15 C11 6, 25 6, 27 15 Z" fill="#dc2626" />
    <circle cx="27.5" cy="9.5" r="2.6" fill="#ffffff" />
    <rect x="8" y="13.5" width="20" height="3.6" rx="1.8" fill="#ffffff" />
    {/* Face */}
    <circle cx="18" cy="21" r="7.2" fill="#fed7aa" />
    {/* Eyes */}
    <circle cx="15.5" cy="19.5" r="1" fill="#1e293b" />
    <circle cx="20.5" cy="19.5" r="1" fill="#1e293b" />
    {/* Rosy Cheeks */}
    <circle cx="13.5" cy="21.5" r="1.2" fill="#fb7185" opacity="0.65" />
    <circle cx="22.5" cy="21.5" r="1.2" fill="#fb7185" opacity="0.65" />
    {/* Beard */}
    <path d="M11 22 C11 29.5, 25 29.5, 25 22 C23 24, 13 24, 11 22 Z" fill="#ffffff" />
    {/* Mustache & Nose */}
    <path d="M14.2 22.8 Q18 21.2 21.8 22.8" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    <circle cx="18" cy="21.3" r="1.2" fill="#ef4444" />
    {/* Animated Waving Hand */}
    <g className="santa-wave-hand">
      <path d="M27.5 23.5 L31.5 18.5" stroke="#dc2626" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="32" cy="17.8" r="2.2" fill="#ffffff" />
    </g>
  </svg>
);

const PageHeader: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const reduxVehicles = useAppSelector((state) => state.fuelStatus?.vehicles || []);
  const [now, setNow] = useState<Date>(() => new Date());
  const [snowOn, setSnowOn] = useState<boolean>(() => isFestiveSnowEnabled());
  const [platformTheme, setPlatformTheme] = useState<PlatformTheme>(() => getPlatformTheme());
  const [fetchedPulse, setFetchedPulse] = useState<FleetPulse | null>(null);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(() => {
    try {
      const raw = sessionStorage.getItem(WEATHER_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WeatherSnapshot;
        if (Date.now() - parsed.fetchedAt < WEATHER_TTL_MS) return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  });

  // Live clock tick every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Sync snow & platform theme buttons if toggled via Command Palette
  useEffect(() => {
    const onSnowChange = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') setSnowOn(detail);
    };
    window.addEventListener('fleetos:festive-snow-toggle', onSnowChange);
    const unsubTheme = subscribePlatformTheme((next) => setPlatformTheme(next));
    return () => {
      window.removeEventListener('fleetos:festive-snow-toggle', onSnowChange);
      unsubTheme();
    };
  }, []);

  // Lightweight fleet pulse when Redux vehicles aren't hydrated yet
  useEffect(() => {
    if (reduxVehicles.length > 0) return;
    let cancelled = false;
    const loadPulse = async () => {
      try {
        const res: any = await getLiveVehiclePositions();
        if (cancelled) return;
        const arr = Array.isArray(res) ? res : Object.values(res || {});
        let moving = 0;
        let idling = 0;
        let alerts = 0;
        for (const v of arr as any[]) {
          const speed = Number(v?.speed ?? v?.currentSpeed ?? 0);
          const status = String(v?.status || '').toUpperCase();
          if (status === 'ALERT' || v?.hasActiveAlert) alerts++;
          else if (speed > 3) moving++;
          else if (v?.ignitionStatus || v?.isOnline || status === 'IDLING') idling++;
        }
        if (arr.length > 0) {
          setFetchedPulse({ moving, idling, alerts, total: arr.length });
        }
      } catch {
        // silent
      }
    };
    loadPulse();
    const id = window.setInterval(loadPulse, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [reduxVehicles.length]);

  const fleetPulse = useMemo<FleetPulse | null>(() => {
    if (reduxVehicles.length > 0) {
      let moving = 0;
      let idling = 0;
      let alerts = 0;
      for (const v of reduxVehicles) {
        const speed = Number(v.currentSpeed ?? 0);
        const status = String(v.status || '').toUpperCase();
        if (status === 'ALERT') alerts++;
        else if (speed > 3) moving++;
        else if (v.ignitionStatus || v.isOnline) idling++;
      }
      return { moving, idling, alerts, total: reduxVehicles.length };
    }
    return fetchedPulse;
  }, [reduxVehicles, fetchedPulse]);

  // Fetch live local weather (Open-Meteo, no API key required; defaults to Lagos, NG)
  useEffect(() => {
    if (weather && Date.now() - weather.fetchedAt < WEATHER_TTL_MS) return;
    let cancelled = false;

    const fetchForCoords = async (lat: number, lon: number, fallbackCity: string) => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,weather_code&timezone=auto`,
        );
        if (!res.ok) return;
        const data = await res.json();
        const tempC = Math.round(Number(data?.current?.temperature_2m));
        const code = Number(data?.current?.weather_code ?? 0);
        if (!Number.isFinite(tempC) || cancelled) return;
        const snap: WeatherSnapshot = {
          tempC,
          code,
          label: describeWeatherCode(code),
          city: fallbackCity,
          fetchedAt: Date.now(),
        };
        setWeather(snap);
        try {
          sessionStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snap));
        } catch {
          // ignore
        }
      } catch {
        // silent fallback if offline
      }
    };

    if (navigator.geolocation) {
      let settled = false;
      const fallbackTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          fetchForCoords(6.5244, 3.3792, 'Lagos');
        }
      }, 2500);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(fallbackTimer);
          fetchForCoords(pos.coords.latitude, pos.coords.longitude, 'Local');
        },
        () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(fallbackTimer);
          fetchForCoords(6.5244, 3.3792, 'Lagos');
        },
        { timeout: 2400, maximumAge: 600000 },
      );
    } else {
      fetchForCoords(6.5244, 3.3792, 'Lagos');
    }

    return () => {
      cancelled = true;
    };
  }, [weather]);

  const toggleSnow = () => {
    const next = !snowOn;
    setSnowOn(next);
    setFestiveSnowEnabled(next);
  };

  const togglePlatformTheme = () => {
    const next: PlatformTheme = platformTheme === 'dark' ? 'light' : 'dark';
    setPlatformTheme(next);
    applyPlatformTheme(next);
  };

  const handleLogout = async () => {
    try {
      await dispatch(logoutUser()).unwrap();
      navigate('/auth');
    } catch (error) {
      console.error('Logout failed:', error);
      navigate('/auth');
    }
  };

  const displayName = (() => {
    const raw = (user?.fullName || '').trim();
    if (raw && raw.toLowerCase() !== 'company admin' && raw.toLowerCase() !== 'user') {
      return raw;
    }
    const email = (user?.email || '').trim();
    if (email && email.includes('@')) {
      const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
      if (local) {
        return local
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }
    }
    return user?.companyName || 'User';
  })();

  const greeting = getContextualGreeting(now);
  const advisory = getWeatherAdvisory(weather);

  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-zinc-200/80 px-6 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-950 truncate">
              {greeting.text}, {displayName}
            </h1>
            {greeting.tag === 'Festive Season' && <WavingSantaIcon />}
            {greeting.tag && (
              <span className="text-[11px] font-semibold text-amber-500">
                &bull; {greeting.tag}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isFleetOsLiteMode(user)
              ? 'Real-time fleet telemetry, hardware fuel sensing & safety operations'
              : 'Real-time fleet telemetry, fuel governance & card operations'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Quick Search / Command Palette Trigger */}
          <button
            type="button"
            onClick={openCommandPalette}
            title="Quick Search (Ctrl+K)"
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200/90 bg-white px-2.5 h-8 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 hover:border-zinc-300 transition-colors cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 text-zinc-400" />
            <span>Search</span>
            <kbd className="hidden sm:inline rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-[10px] font-semibold text-zinc-400">
              Ctrl K
            </kbd>
          </button>

          {/* Live Fleet Pulse */}
          {fleetPulse && fleetPulse.total > 0 && (
            <button
              type="button"
              onClick={() => navigate('/command-center')}
              title="Live Fleet Pulse — click to open Command Center"
              className="hidden sm:inline-flex items-center gap-2.5 rounded-lg border border-zinc-200/80 bg-white px-2.5 h-8 text-[11px] font-medium text-zinc-700 hover:border-zinc-300 transition-colors cursor-pointer tabular-nums"
            >
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {fleetPulse.moving} Moving
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                {fleetPulse.idling} Idling
              </span>
              {fleetPulse.alerts > 0 && (
                <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                  {fleetPulse.alerts} Alert
                </span>
              )}
            </button>
          )}

          {/* Date, Time, Live Weather & Driving Advisory */}
          <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/90 px-3 h-8 text-[11px] font-medium text-zinc-700 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <span>
              {formattedDate} &bull; {formattedTime}
            </span>
            {weather && (
              <>
                <span className="h-3.5 w-px bg-zinc-200" aria-hidden="true" />
                <span
                  className="inline-flex items-center gap-1 text-zinc-700"
                  title={`${weather.city}: ${weather.tempC}°C, ${weather.label}`}
                >
                  {renderWeatherIcon(weather.code)}
                  <span className="font-semibold text-zinc-900">{weather.tempC}°C</span>
                  <span className="hidden lg:inline text-zinc-500">{weather.label}</span>
                </span>
              </>
            )}
            {advisory && (
              <>
                <span className="h-3.5 w-px bg-zinc-200" aria-hidden="true" />
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    advisory.tone === 'rose'
                      ? 'text-rose-500'
                      : advisory.tone === 'amber'
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  }`}
                  title={advisory.detail}
                >
                  {advisory.tone !== 'emerald' && <AlertTriangle className="h-3 w-3 shrink-0" />}
                  <span>{advisory.short}</span>
                </span>
              </>
            )}
          </div>

          {/* Platform Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={togglePlatformTheme}
            title={platformTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme (best for snowfall)'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              platformTheme === 'dark'
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            {platformTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Christmas Snow Toggle */}
          <button
            type="button"
            onClick={toggleSnow}
            title={snowOn ? 'Christmas Snow: On (click to pause)' : 'Christmas Snow: Off (click to enable)'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              snowOn
                ? 'border-sky-200 bg-sky-50 text-sky-600 hover:bg-sky-100'
                : 'border-zinc-200 bg-white text-zinc-400 hover:bg-zinc-50 hover:text-zinc-600'
            }`}
          >
            <Snowflake className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('fleetos:open-notifications'))}
            title="Notifications Center"
            className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors cursor-pointer ${
              isFleetOsLiteMode(user)
                ? 'hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200'
                : 'hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200'
            }`}
          >
            <Bell className="h-4 w-4" />
          </button>

          {user?.companyName && (
            <Badge variant="outline" className="hidden sm:inline-flex h-8 rounded-lg px-2.5 text-xs font-medium text-zinc-700 border-zinc-200 bg-white">
              <Building2 className="h-3.5 w-3.5 text-orange-500 mr-1" />
              {user.companyName}
            </Badge>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="text-zinc-700 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </Button>
        </div>
      </div>
    </header>
  );
};

export default PageHeader;
