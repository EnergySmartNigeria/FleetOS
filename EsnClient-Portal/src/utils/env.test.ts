import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock import.meta.env
const mockEnv = {
  VITE_APP_TITLE: 'Test App',
  VITE_APP_VERSION: '2.0.0',
  VITE_API_BASE_URL: 'https://test-api.com',
  VITE_API_TIMEOUT: '5000',
  VITE_ENABLE_DEBUG: 'true',
  DEV: true,
  PROD: false,
};

vi.stubGlobal('import', {
  meta: {
    env: mockEnv,
  },
});

describe('env utilities', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('should use environment variables when available', async () => {
    const { env } = await import('./env');
    
    expect(env.APP_TITLE).toBe('Test App');
    expect(env.APP_VERSION).toBe('2.0.0');
    expect(env.API_BASE_URL).toBe('https://test-api.com');
    expect(env.API_TIMEOUT).toBe(5000);
    expect(env.ENABLE_DEBUG).toBe(true);
    expect(env.IS_DEVELOPMENT).toBe(true);
    expect(env.IS_PRODUCTION).toBe(false);
  });

  it('should use default values when environment variables are not set', async () => {
    vi.stubGlobal('import', {
      meta: {
        env: {
          DEV: false,
          PROD: true,
        },
      },
    });

    const { env } = await import('./env');
    
    expect(env.APP_TITLE).toBe('ESN Client Portal');
    expect(env.APP_VERSION).toBe('1.0.0');
    expect(env.API_BASE_URL).toBe('http://localhost:3001');
    expect(env.API_TIMEOUT).toBe(10000);
    expect(env.ENABLE_DEBUG).toBe(false);
  });
});
