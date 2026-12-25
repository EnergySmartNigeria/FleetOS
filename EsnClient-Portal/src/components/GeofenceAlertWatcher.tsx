import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Volume2, VolumeX, X } from 'lucide-react';
import { getSecurityOverview, type SecurityBreachItem } from '@/services/securityApi';
import {
  isGeofenceSoundEnabled,
  setGeofenceSoundEnabled,
  playGeofenceExitSound,
  unlockGeofenceAudio,
} from '@/utils/geofenceAlertSound';

const POLL_MS = 30_000;
const SESSION_SEEN_KEY = 'fleetos_seen_geofence_breach_ids';

const loadSeenIds = (): Set<string> => {
  try {
    const raw = sessionStorage.getItem(SESSION_SEEN_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
};

const saveSeenIds = (ids: Set<string>) => {
  try {
    sessionStorage.setItem(SESSION_SEEN_KEY, JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // ignore storage errors
  }
};

const GeofenceAlertWatcher: React.FC = () => {
  const navigate = useNavigate();
  const seenIdsRef = useRef<Set<string>>(loadSeenIds());
  const [activeBreaches, setActiveBreaches] = useState<SecurityBreachItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isGeofenceSoundEnabled());

  useEffect(() => {
    const onUnlock = () => unlockGeofenceAudio();
    const onPrefChange = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') setSoundEnabled(detail);
    };

    window.addEventListener('pointerdown', onUnlock, { once: true });
    window.addEventListener('keydown', onUnlock, { once: true });
    window.addEventListener('fleetos-geofence-sound-pref', onPrefChange);

    let cancelled = false;

    const pollBreaches = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token || token === 'undefined' || token === 'null') return;

        const overview = await getSecurityOverview();
        if (cancelled) return;

        const geoBreaches = (overview?.liveBreaches || []).filter(
          (b) => b.type === 'OPERATING_ZONE_EXIT' || b.type === 'RESTRICTED_ZONE_ENTRY'
        );

        const fresh = geoBreaches.filter((b) => !seenIdsRef.current.has(b.id));
        if (fresh.length > 0) {
          fresh.forEach((b) => seenIdsRef.current.add(b.id));
          saveSeenIds(seenIdsRef.current);
          playGeofenceExitSound();
          setActiveBreaches((prev) => {
            const merged = [...fresh, ...prev];
            const dedup = new Map<string, SecurityBreachItem>();
            merged.forEach((item) => dedup.set(item.id, item));
            return Array.from(dedup.values()).slice(0, 3);
          });
        }
      } catch {
        // non-blocking background poll
      }
    };

    const initialTimer = window.setTimeout(pollBreaches, 4_000);
    const interval = window.setInterval(pollBreaches, POLL_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('keydown', onUnlock);
      window.removeEventListener('fleetos-geofence-sound-pref', onPrefChange);
    };
  }, []);

  if (activeBreaches.length === 0) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed bottom-4 right-4 z-[9998] w-[calc(100%-2rem)] max-w-[380px] space-y-2.5"
    >
      {activeBreaches.map((b) => (
        <div
          key={b.id}
          className="rounded-xl bg-white border-l-4 border-l-red-600 border border-red-200 shadow-xl p-4 text-gray-900"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase tracking-wide text-red-700">
                  {b.type === 'OPERATING_ZONE_EXIT' ? 'Geofence Zone Exit' : 'Restricted Zone Entry'}
                </div>
                <div className="text-sm font-bold text-gray-900 mt-0.5">
                  {b.plateNumber} · {b.zoneName}
                </div>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">{b.message}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss geofence alert"
              onClick={() => setActiveBreaches((prev) => prev.filter((item) => item.id !== b.id))}
              className="text-gray-400 hover:text-gray-700 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveBreaches((prev) => prev.filter((item) => item.id !== b.id));
                navigate('/geofences-security');
              }}
              className="text-xs font-bold text-orange-600 hover:text-orange-700"
            >
              View on Security Map →
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setGeofenceSoundEnabled(next);
                setSoundEnabled(next);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-800"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {soundEnabled ? 'Sound On' : 'Muted'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default GeofenceAlertWatcher;
