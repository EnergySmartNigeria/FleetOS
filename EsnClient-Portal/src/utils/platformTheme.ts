const PLATFORM_THEME_KEY = 'fleetos_platform_theme_v2';
const THEME_EVENT = 'fleetos:platform-theme-change';

export type PlatformTheme = 'light' | 'dark';

export const getPlatformTheme = (): PlatformTheme => {
  try {
    const saved = localStorage.getItem(PLATFORM_THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  // Default to dark theme during festive snowfall season so snowflakes shine clearly
  return 'dark';
};

export const applyPlatformTheme = (theme: PlatformTheme) => {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('fleetos-dark', 'dark');
    } else {
      root.classList.remove('fleetos-dark', 'dark');
    }
  }
  try {
    localStorage.setItem(PLATFORM_THEME_KEY, theme);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
  }
};

export const subscribePlatformTheme = (cb: (theme: PlatformTheme) => void): (() => void) => {
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<PlatformTheme>).detail;
    if (detail === 'dark' || detail === 'light') cb(detail);
  };
  window.addEventListener(THEME_EVENT, handler);
  return () => window.removeEventListener(THEME_EVENT, handler);
};
