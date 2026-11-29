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
      style={{
        position: 'fixed',
        bottom: '16px',
        left: '16px',
        zIndex: 99999,
        width: 'calc(100% - 32px)',
        maxWidth: '336px',
      }}
    >
      <div
        onClick={handleRefresh}
        style={{
          position: 'relative',
          cursor: 'pointer',
          borderRadius: '16px',
          background: '#ffffff',
          border: '1px solid #fed7aa',
          color: '#111827',
          boxShadow: '0 16px 36px rgba(154, 52, 18, 0.14)',
          padding: '14px 36px 14px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
        }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '12px',
            background: '#f97316',
            color: '#ffffff',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 10px rgba(249, 115, 22, 0.28)',
          }}
        >
          <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
        </div>

        <div>
          <div style={{ fontSize: '14px', fontWeight: 700, lineHeight: 1.3, color: '#111827' }}>
            Refresh to update
          </div>
          <div style={{ fontSize: '12.5px', lineHeight: 1.35, color: '#4b5563', marginTop: '2px' }}>
            A new version of FleetOS is available.{' '}
            <span style={{ fontWeight: 600, color: '#ea580c' }}>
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
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            width: '24px',
            height: '24px',
            borderRadius: '999px',
            border: 'none',
            background: 'transparent',
            color: '#9ca3af',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default AppUpdateBanner;
