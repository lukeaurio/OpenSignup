import { existsSync, readFileSync } from 'node:fs';
import { config, parse } from 'dotenv';

const envFiles = ['.env.test.local', '.env.local', '.env.test', '.env'];
const comparisonFiles = [
  ...envFiles,
  '.env.production.local',
  '.env.production',
  '.env.development.local',
  '.env.development',
];

export const testEnvironment = {
  AUTH_SECRET: 'opensignup-disposable-tests-only-secret',
  EMAIL_TRANSPORT: 'console',
  EMAIL_FROM: 'tests@example.invalid',
  SINGLE_ADMIN_MODE: 'false',
  SINGLE_ADMIN_EMAIL: '',
};

function databaseName(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Database URL must be a valid PostgreSQL URL');
  }
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    !/^\/[a-zA-Z0-9_-]+$/.test(url.pathname) ||
    url.search ||
    url.hash
  ) {
    throw new Error('Database URL must specify a host and database without URL parameters');
  }
  return url.pathname.slice(1).toLowerCase();
}

export function validateTestDatabase(
  testUrl: string | undefined,
  appUrls: (string | undefined)[],
): string {
  if (!testUrl) throw new Error('Set TEST_DATABASE_URL explicitly to a disposable test database');
  const name = databaseName(testUrl);
  if (!name.endsWith('_test')) throw new Error('TEST_DATABASE_URL database name must end in _test');
  for (const appUrl of appUrls) {
    if (appUrl && databaseName(appUrl) === name) {
      throw new Error('TEST_DATABASE_URL must use a different database name from DATABASE_URL');
    }
  }
  return testUrl;
}

export function configureTestDatabase(apply = true): string {
  // Read all app settings for comparison, including settings shadowed by the shell.
  const files = comparisonFiles.map((file) => (existsSync(file) ? parse(readFileSync(file)) : {}));
  const url = validateTestDatabase(process.env.TEST_DATABASE_URL, [
    process.env.DATABASE_URL,
    ...files.map((file) => file.DATABASE_URL),
  ]);
  for (const file of envFiles) config({ path: file });
  // Connection overrides can redirect postgres clients despite an explicit URL.
  if (
    [process.env, ...files].some((env) =>
      Object.keys(env).some((key) =>
        /^PG(HOST|HOSTADDR|PORT|DATABASE|SERVICE|SERVICEFILE)$/i.test(key),
      ),
    )
  ) {
    throw new Error('Unset PostgreSQL connection override environment variables before testing');
  }
  Object.assign(process.env, testEnvironment);
  if (apply) process.env.DATABASE_URL = url;
  return url;
}
