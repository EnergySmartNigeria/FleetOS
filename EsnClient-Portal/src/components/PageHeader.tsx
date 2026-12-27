import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  Clock,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  LogOut,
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

interface WeatherSnapshot {
  tempC: number;
  label: string;
  code: number;
  city: string;
  fetchedAt: number;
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

const PageHeader: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const [now, setNow] = useState<Date>(() => new Date());
  const [snowOn, setSnowOn] = useState<boolean>(() => isFestiveSnowEnabled());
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950 truncate">
            Welcome, {displayName}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isFleetOsLiteMode(user)
              ? 'Real-time fleet telemetry, hardware fuel sensing & safety operations'
              : 'Real-time fleet telemetry, fuel governance & card operations'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Date, Time & Live Weather */}
          <div className="hidden md:inline-flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/90 px-3 h-8 text-[11px] font-medium text-zinc-700 tabular-nums">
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
                  <span className="hidden xl:inline text-zinc-500">
                    {weather.label}
                  </span>
                </span>
              </>
            )}
          </div>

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
