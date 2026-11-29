import React, { useEffect, useState, useCallback, useRef } from 'react';
import { LATEST_RELEASE_NOTES } from '@/config/releaseNotes';
import type { ReleaseHighlight } from '@/config/releaseNotes';

declare const __APP_BUILD_ID__: string | undefined;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const POLL_INTERVAL_MS = 60 * 1000;
const FOCUS_THROTTLE_MS = 20 * 1000;
const SNOOZE_MS = 15 * 60 * 1000;
const SEEN_VERSION_KEY = 'fleetos_whats_new_seen_version';
const JUST_UPDATED_KEY = 'fleetos_just_updated_flag';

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
        <svg className="w-6 h-6 text-white/90 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 22V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
          <path d="M15 11h2a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2v0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 4" />
          <path d="M3 22h12" />
          <path d="M7 9h4" />
        </svg>
      );
    case 'speed':
      return (
        <svg className="w-6 h-6 text-white/90 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 14l4-4" />
          <path d="M3.34 19a10 10 0 1 1 17.32 0" />
          <circle cx="12" cy="14" r="1.5" />
        </svg>
      );
    case 'maintenance':
      return (
        <svg className="w-6 h-6 text-white/90 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
        </svg>
      );
    case 'compliance':
    default:
      return (
        <svg className="w-6 h-6 text-white/90 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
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
      if (!hasClientSession) return;

      const justUpdated = sessionStorage.getItem(JUST_UPDATED_KEY) === '1';
      const seenVersion = localStorage.getItem(SEEN_VERSION_KEY);
      if (justUpdated || seenVersion !== LATEST_RELEASE_NOTES.version) {
        setShowWhatsNew(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    // Check immediately and also periodically for SPA route transitions (e.g. right after login)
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
      localStorage.setItem(SEEN_VERSION_KEY, LATEST_RELEASE_NOTES.version);
      sessionStorage.removeItem(JUST_UPDATED_KEY);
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
      sessionStorage.setItem(JUST_UPDATED_KEY, '1');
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
      {/* WhatsApp Web–style "What's new on FleetOS" modal after update/refresh */}
      {showWhatsNew && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fleetos-whats-new-title"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
        >
          <div className="relative w-full max-w-[500px] rounded-[28px] bg-[#111b21] border border-white/10 text-white shadow-2xl px-7 sm:px-9 py-8">
            <button
              type="button"
              aria-label="Close what's new dialog"
              onClick={dismissWhatsNew}
              className="absolute top-5 right-5 w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {/* Brand Emblem */}
            <div className="flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-[#25d366]/15 border border-[#25d366]/40 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-[#25d366]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                </svg>
              </div>
              <h2 id="fleetos-whats-new-title" className="text-[22px] font-semibold tracking-tight text-white">
                {LATEST_RELEASE_NOTES.title}
              </h2>
              <span className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-[#25d366]/15 text-[#25d366] border border-[#25d366]/25">
                Release {LATEST_RELEASE_NOTES.version}
              </span>
            </div>

            {/* Feature Highlights */}
            <ul className="mt-7 space-y-5">
              {LATEST_RELEASE_NOTES.highlights.map((item) => (
                <li key={item.id} className="flex items-start gap-4">
                  <div className="mt-0.5">
                    <HighlightIcon icon={item.icon} />
                  </div>
                  <p className="text-[14px] leading-relaxed text-gray-200">{item.text}</p>
                </li>
              ))}
            </ul>

            {/* Continue CTA */}
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={dismissWhatsNew}
                className="px-9 py-2.5 rounded-full bg-[#25d366] hover:bg-[#22c55e] text-[#0b141a] text-[14px] font-semibold shadow-md transition-colors cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-left WhatsApp Web–style "Refresh to update" banner */}
      {showBanner && (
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
      )}
    </>
  );
};

export default AppUpdateBanner;
