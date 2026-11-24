/**
 * Environment configuration utilities
 */

export const env = {
  APP_TITLE: import.meta.env['VITE_APP_TITLE'] || 'ESN Client Portal',
  APP_VERSION: import.meta.env['VITE_APP_VERSION'] || '1.0.0',
  APP_DESCRIPTION: import.meta.env['VITE_APP_DESCRIPTION'] || 'Production-ready React application',
  API_BASE_URL: import.meta.env['VITE_API_BASE_URL'] || 'http://localhost:3001',
  API_TIMEOUT: parseInt(import.meta.env['VITE_API_TIMEOUT'] || '10000', 10),
  ENABLE_ANALYTICS: import.meta.env['VITE_ENABLE_ANALYTICS'] === 'true',
  ENABLE_DEBUG: import.meta.env['VITE_ENABLE_DEBUG'] === 'true',
  IS_DEVELOPMENT: import.meta.env.DEV,
  IS_PRODUCTION: import.meta.env.PROD,
} as const;

export const isDevelopment = env.IS_DEVELOPMENT;
export const isProduction = env.IS_PRODUCTION;
