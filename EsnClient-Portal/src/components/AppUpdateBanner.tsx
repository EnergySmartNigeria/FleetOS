import React, { useEffect, useState, useCallback, useRef } from 'react';
import { LATEST_RELEASE_NOTES } from '@/config/releaseNotes';
import type { ReleaseHighlight } from '@/config/releaseNotes';
import esnLogo from '@/assets/esn.jpeg';

declare const __APP_BUILD_ID__: string | undefined;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const POLL_INTERVAL_MS = 60 * 1000;
const FOCUS_THROTTLE_MS = 20 * 1000;
const SNOOZE_MS = 15 * 60 * 1000;
const SEEN_VERSION_PREFIX = 'fleetos_whats_new_seen_version';

const getUserStorageKey = (token: string): string => {
  try {
    const parts = token.split('.');
    if (parts.length >= 2 && parts[1]) {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(b64));
      const uid = payload?.sub || payload?.userId || payload?.id || payload?.email;
      if (uid) return `${SEEN_VERSION_PREFIX}:${String(uid)}`;
    }
  } catch {
    // Fallback to global key if token isn't a standard JWT
  }
  return SEEN_VERSION_PREFIX;
};

const isPublicOrVendorRoute = (pathname: string, hostname: string): boolean => {
  if (/^(staging-)?vendor\./i.test(hostname)) return true;
  const p = pathname.toLowerCase();
  return (
    p === '/' ||
    p === '/auth' ||
    p.startsWith('/auth/') ||
    p === '/login' ||
    p.startsWith('/vendor') ||
    p.startsWith('/forgot-password') ||
    p.startsWith('/reset-password') ||
    p.startsWith('/register') ||
    p.startsWith('/onboarding')
  );
};

const HighlightIcon: React.FC<{ icon: ReleaseHighlight['icon'] }> = ({ icon }) => {
  switch (icon) {
    case 'fuel':
      return (
        <svg className="w-5 h-5 text-orange-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 22V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
          <path d="M15 11h2a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2v0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 4" />
          <path d="M3 22h12" />
          <path d="M7 9h4" />
        </svg>
      );
    case 'speed':
      return (
        <svg className="w-5 h-5 text-orange-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 14l4-4" />
          <path d="M3.34 19a10 10 0 1 1 17.32 0" />
          <circle cx="12" cy="14" r="1.5" />
        </svg>
      );
    case 'maintenance':
      return (
        <svg className="w-5 h-5 text-orange-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
        </svg>
      );
    case 'compliance':
    default:
      return (
        <svg className="w-5 h-5 text-orange-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
  }
};

const AppUpdateBanner: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState<number>(0);
  const [reloading, setReloading] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const lastCheckedRef = useRef<number>(0);

  const checkWhatsNewEligibility = useCallback(() => {
    try {
      const path = window.location.pathname || '/';
      const host = window.location.hostname || '';
      if (isPublicOrVendorRoute(path, host)) return;
      // Only show to signed-in client users
      const token = localStorage.getItem('token');
      const hasClientSession = Boolean(token && token !== 'undefined' && token !== 'null');
      if (!hasClientSession || !token) return;

      const userKey = getUserStorageKey(token);
      const seenUserVersion = localStorage.getItem(userKey);
      const seenGlobalVersion = localStorage.getItem(SEEN_VERSION_PREFIX);

      // Show strictly once per user per release version — never re-open on refresh or minor hotfixes
      if (
        seenUserVersion !== LATEST_RELEASE_NOTES.version &&
        seenGlobalVersion !== LATEST_RELEASE_NOTES.version
      ) {
        // Mark seen immediately when displayed so even a manual page refresh won't re-trigger it
        localStorage.setItem(userKey, LATEST_RELEASE_NOTES.version);
        localStorage.setItem(SEEN_VERSION_PREFIX, LATEST_RELEASE_NOTES.version);
        setShowWhatsNew(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    // Check once on mount and briefly after login navigation
    const t = window.setTimeout(checkWhatsNewEligibility, 1200);
    const navCheck = window.setInterval(() => {
      if (!showWhatsNew) {
        checkWhatsNewEligibility();
      }
    }, 3000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(navCheck);
    };
  }, [checkWhatsNewEligibility, showWhatsNew]);

  const dismissWhatsNew = () => {
    try {
      const token = localStorage.getItem('token');
      if (token && token !== 'undefined' && token !== 'null') {
        localStorage.setItem(getUserStorageKey(token), LATEST_RELEASE_NOTES.version);
      }
      localStorage.setItem(SEEN_VERSION_PREFIX, LATEST_RELEASE_NOTES.version);
    } catch {
      // Ignore storage errors
    }
    setShowWhatsNew(false);
  };

  const checkForUpdate = useCallback(async (force = false) => {
    if (CURRENT_BUILD_ID === 'dev') return;
    const now = Date.now();
    if (!force && now - lastCheckedRef.current < FOCUS_THROTTLE_MS) return;
    lastCheckedRef.current = now;

    try {
      const res = await fetch(`/version.json?t=${now}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data?.buildId && data.buildId !== CURRENT_BUILD_ID) {
        setUpdateAvailable(true);
      }
    } catch {
      // Ignore transient offline/network errors
    }
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => checkForUpdate(true), 15_000);
    const intervalId = window.setInterval(() => checkForUpdate(false), POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate(false);
      }
    };
    const handleFocus = () => checkForUpdate(false);
    const handlePreloadError = () => setUpdateAvailable(true);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('vite:preloadError', handlePreloadError);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('vite:preloadError', handlePreloadError);
    };
  }, [checkForUpdate]);

  const handleRefresh = async () => {
    if (reloading) return;
    setReloading(true);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cache API errors
    }
    window.location.reload();
  };

  const showBanner = updateAvailable && Date.now() >= snoozedUntil;

  return (
    <>
      {/* FleetOS-themed "What's new on FleetOS" modal after update/refresh */}
      {showWhatsNew && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fleetos-whats-new-title"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-gray-900/55 backdrop-blur-[2px] p-4"
        >
          <div className="relative w-full max-w-[520px] rounded-[28px] bg-white border border-orange-100 text-gray-900 shadow-2xl overflow-hidden">
            {/* Subtle warm orange top bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-orange-500 via-orange-400 to-amber-500" />

            <div className="px-7 sm:px-9 py-8">
              <button
                type="button"
                aria-label="Close what's new dialog"
                onClick={dismissWhatsNew}
                className="absolute top-5 right-5 w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-orange-50 transition-colors cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>

              {/* ESN Brand Logo & Heading */}
              <div className="flex flex-col items-center text-center">
                <div className="p-2.5 rounded-2xl bg-orange-50/70 border border-orange-100 mb-4 shadow-sm">
                  <img
                    src={esnLogo}
                    alt="Energy Smart Nigeria"
                    className="h-12 w-auto object-contain rounded-lg"
                  />
                </div>
                <h2 id="fleetos-whats-new-title" className="text-[22px] font-bold tracking-tight text-gray-900">
                  {LATEST_RELEASE_NOTES.title}
                </h2>
                <span className="mt-1.5 inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-orange-50 text-orange-600 border border-orange-200">
                  Release {LATEST_RELEASE_NOTES.version}
                </span>
              </div>

              {/* Feature Highlights */}
              <ul className="mt-7 space-y-4">
                {LATEST_RELEASE_NOTES.highlights.map((item) => (
                  <li key={item.id} className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center shrink-0 mt-0.5">
                      <HighlightIcon icon={item.icon} />
                    </div>
                    <p className="text-[14px] leading-relaxed text-gray-700 pt-0.5">{item.text}</p>
                  </li>
                ))}
              </ul>

              {/* Continue CTA */}
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={dismissWhatsNew}
                  className="px-10 py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-[14px] font-semibold shadow-md shadow-orange-500/25 transition-colors cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-left FleetOS-themed "Refresh to update" banner */}
      {showBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-[9999] w-[calc(100%-2rem)] max-w-[344px]"
        >
          <div
            onClick={handleRefresh}
            className="relative cursor-pointer rounded-2xl bg-white hover:bg-orange-50/50 border border-orange-200 text-gray-900 shadow-xl shadow-orange-950/10 px-4 py-3.5 pr-9 flex items-center gap-3.5 transition-colors"
          >
            <div className="shrink-0 w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center shadow-sm shadow-orange-500/25">
              <svg
                className={`w-5 h-5 ${reloading ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </div>

            <div className="min-w-0">
              <div className="text-[14px] font-bold leading-snug text-gray-900">
                Refresh to update
              </div>
              <div className="text-[12.5px] leading-snug text-gray-600 mt-0.5">
                A new version of FleetOS is available.{' '}
                <span className="font-semibold text-orange-600 hover:underline">
                  {reloading ? 'Refreshing...' : 'Refresh'}
                </span>
              </div>
            </div>

            <button
              type="button"
              aria-label="Dismiss update notification"
              onClick={(e) => {
                e.stopPropagation();
                setSnoozedUntil(Date.now() + SNOOZE_MS);
              }}
              className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-orange-100/70 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default AppUpdateBanner;
