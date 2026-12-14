export const PLATFORM_STORAGE_KEY = 'fleetos_selected_platform';

export const isStagingHost = (): boolean => {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname.toLowerCase();
  return h.startsWith('staging-') || h === 'localhost' || h === '127.0.0.1';
};

export const isFleetOsLiteMode = (): boolean => {
  try {
    return isStagingHost() && localStorage.getItem(PLATFORM_STORAGE_KEY) === 'fleetos_lite';
  } catch {
    return false;
  }
};
