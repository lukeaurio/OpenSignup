import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const testUrl = 'postgres://tester@localhost/disposable_test';
const appUrl = 'postgres://tester@localhost/application';
const loaded = vi.hoisted(() => ({ baseUrl: '' }));

vi.mock('../tests/config/test-database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../tests/config/test-database')>();
  return {
    ...actual,
    configureTestDatabase: () => {
      Object.assign(process.env, actual.testEnvironment);
      if (loaded.baseUrl) process.env.E2E_BASE_URL = loaded.baseUrl;
      return testUrl;
    },
  };
});

beforeEach(() => {
  vi.resetModules();
  for (const key of [
    'DATABASE_URL',
    'TEST_WORKER_INDEX',
    'E2E_BASE_URL',
    'AUTH_SECRET',
    'AUTH_URL',
    'NEXT_PUBLIC_APP_URL',
    'EMAIL_TRANSPORT',
    'EMAIL_FROM',
    'SINGLE_ADMIN_MODE',
    'SINGLE_ADMIN_EMAIL',
  ]) {
    vi.stubEnv(key, undefined);
  }
  vi.stubEnv('DATABASE_URL', appUrl);
  vi.stubEnv('AUTH_SECRET', 'real-application-secret-not-for-tests');
  vi.stubEnv('EMAIL_TRANSPORT', 'smtp');
  vi.stubEnv('SINGLE_ADMIN_MODE', 'true');
  vi.stubEnv('SINGLE_ADMIN_EMAIL', 'admin@example.com');
  loaded.baseUrl = '';
});

afterEach(() => vi.unstubAllEnvs());

describe('Playwright isolation', () => {
  it('starts a loopback-only server with safe settings and the seeded secret', async () => {
    const { default: config } = await import('../playwright.config');
    const server = config.webServer;
    if (!server || Array.isArray(server)) throw new Error('Expected one server');
    expect(server.command).toContain('--hostname localhost --port 3100');
    expect(server.reuseExistingServer).toBe(false);
    expect(server.env).toMatchObject({
      DATABASE_URL: testUrl,
      AUTH_SECRET: process.env.AUTH_SECRET,
      EMAIL_TRANSPORT: 'console',
      SINGLE_ADMIN_MODE: 'false',
      SINGLE_ADMIN_EMAIL: '',
      AUTH_URL: 'http://localhost:3100',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3100',
    });
    expect(server.env?.AUTH_SECRET).not.toBe('real-application-secret-not-for-tests');
    expect(server.env?.OAUTH_STATIC_CLIENTS).toContain('http://localhost:3100/e2e/oauth-callback');
    expect(process.env.DATABASE_URL).toBe(appUrl);
  });

  it('points worker database calls at the disposable database', async () => {
    vi.stubEnv('TEST_WORKER_INDEX', '0');
    await import('../playwright.config');
    expect(process.env.DATABASE_URL).toBe(testUrl);
  });

  it('rejects a base URL override', async () => {
    loaded.baseUrl = 'http://localhost:3000';
    await expect(import('../playwright.config')).rejects.toThrow(/isolated server/);
  });
});
