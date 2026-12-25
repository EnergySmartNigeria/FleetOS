const SOUND_PREF_KEY = 'fleetos_geofence_sound_enabled';

let sharedAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
};

export const isGeofenceSoundEnabled = (): boolean => {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
};

export const setGeofenceSoundEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('fleetos-geofence-sound-pref', { detail: enabled }));
  } catch {
    // ignore storage errors
  }
};

export const unlockGeofenceAudio = (): void => {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
};

/**
 * Plays a crisp 3-tone dispatch alert chime when a vehicle exits its geofenced operating zone
 * or enters a restricted zone. Uses Web Audio API (zero external audio files required).
 */
export const playGeofenceExitSound = (force = false): boolean => {
  if (!force && !isGeofenceSoundEnabled()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    // 3-tone urgent dispatch pattern: A5 -> D6 -> A5 (clear, non-harsh, impossible to miss)
    const notes = [
      { freq: 880, start: 0, duration: 0.16 },
      { freq: 1174.66, start: 0.19, duration: 0.18 },
      { freq: 880, start: 0.41, duration: 0.24 },
    ];

    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.24, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });

    return true;
  } catch {
    return false;
  }
};
