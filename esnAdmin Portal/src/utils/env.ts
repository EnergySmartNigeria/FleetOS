// Environment configuration utilities

/**
 * Get environment variable with fallback
 */
export const getEnvVar = (key: string, fallback: string = ''): string => {
  return import.meta.env[key] || fallback;
};

/**
 * Check if we're in development mode
 */
export const isDevelopment = (): boolean => {
  return import.meta.env.DEV;
};

/**
 * Check if we're in production mode
 */
export const isProduction = (): boolean => {
  return import.meta.env.PROD;
};

/**
 * Get API base URL
 */
export const getApiBaseUrl = (): string => {
  return getEnvVar('VITE_API_BASE_URL', 'http://localhost:3001/api');
};

/**
 * Get API timeout
 */
export const getApiTimeout = (): number => {
  return parseInt(getEnvVar('VITE_API_TIMEOUT', '5000'), 10);
};

/**
 * Check if analytics is enabled
 */
export const isAnalyticsEnabled = (): boolean => {
  return getEnvVar('VITE_ENABLE_ANALYTICS', 'false') === 'true';
};

/**
 * Check if debug mode is enabled
 */
export const isDebugEnabled = (): boolean => {
  return getEnvVar('VITE_ENABLE_DEBUG', 'false') === 'true' || isDevelopment();
};

/**
 * Get app version
 */
export const getAppVersion = (): string => {
  return getEnvVar('VITE_APP_VERSION', '1.0.0');
};

/**
 * Get app title
 */
export const getAppTitle = (): string => {
  return getEnvVar('VITE_APP_TITLE', 'ESN Admin Portal');
};

/**
 * Environment configuration object
 */
export const env = {
  isDevelopment: isDevelopment(),
  isProduction: isProduction(),
  apiBaseUrl: getApiBaseUrl(),
  apiTimeout: getApiTimeout(),
  analyticsEnabled: isAnalyticsEnabled(),
  debugEnabled: isDebugEnabled(),
  appVersion: getAppVersion(),
  appTitle: getAppTitle(),
} as const;
