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
      // Ignore transient network errors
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
      style={{
        position: 'fixed',
        top: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 99999,
        width: 'calc(100% - 32px)',
        maxWidth: '580px',
      }}
    >
      <div
        style={{
          background: '#0f172a',
          color: '#ffffff',
          border: '1px solid rgba(71, 85, 105, 0.8)',
          borderRadius: '12px',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.35)',
          padding: '14px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              background: 'rgba(249, 115, 22, 0.18)',
              color: '#fb923c',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff' }}>
              FleetOS Admin has been updated
            </div>
            <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }}>
              Please refresh your browser to apply the latest changes.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setSnoozedUntil(Date.now() + SNOOZE_MS)}
            style={{
              padding: '6px 12px',
              borderRadius: '8px',
              border: 'none',
              background: 'transparent',
              color: '#cbd5e1',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Later
          </button>
          <button
            type="button"
            disabled={reloading}
            onClick={handleRefresh}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: 'none',
              background: '#f97316',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 600,
              cursor: reloading ? 'wait' : 'pointer',
              opacity: reloading ? 0.7 : 1,
            }}
          >
            {reloading ? 'Refreshing...' : 'Refresh Now'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AppUpdateBanner;
