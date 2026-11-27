import React, { useEffect, useState, useCallback, useRef } from 'react';

declare const __APP_BUILD_ID__: string | undefined;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const POLL_INTERVAL_MS = 60 * 1000;
const FOCUS_THROTTLE_MS = 20 * 1000;
const SNOOZE_MS = 15 * 60 * 1000;

const AppUpdateBanner: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState<number>(0);
  const [reloading, setReloading] = useState(false);
  const lastCheckedRef = useRef<number>(0);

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

  if (!updateAvailable || Date.now() < snoozedUntil) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[9999] w-[calc(100%-2rem)] max-w-[336px]"
    >
      <div
        onClick={handleRefresh}
        className="relative cursor-pointer rounded-2xl bg-[#103629] hover:bg-[#134232] border border-[#1d5a45] text-white shadow-xl px-4 py-3.5 pr-9 flex items-center gap-3.5 transition-colors"
      >
        <div className="shrink-0 text-[#25d366]">
          <svg
            className={`w-6 h-6 ${reloading ? 'animate-spin' : ''}`}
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
          <div className="text-[14px] font-semibold leading-snug text-white">
            Refresh to update
          </div>
          <div className="text-[12.5px] leading-snug text-emerald-100/90 mt-0.5">
            A new version of FleetOS is available.{' '}
            <span className="font-semibold text-[#25d366] hover:underline">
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
          className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-emerald-200/70 hover:text-white hover:bg-white/10 transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default AppUpdateBanner;
