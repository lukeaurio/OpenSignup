import { clearSignInRateLimits, seedE2E } from './helpers/seed';
import { configureTestDatabase } from '../config/test-database';

export default async function globalSetup(): Promise<void> {
  const originalUrl = process.env.DATABASE_URL;
  configureTestDatabase();
  try {
    await seedE2E();
    await clearSignInRateLimits();
  } finally {
    // Close the singleton postgres pool so the setup process can exit cleanly.
    await globalThis.__signup_pg__?.end({ timeout: 5 });
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  }
}
