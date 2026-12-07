import { getEnv } from '@/lib/env';
import { normalizeEmail } from '@/schemas/common';

export function organizerEmailAllowed(email: string | null | undefined): boolean {
  const env = getEnv();
  return (
    !env.SINGLE_ADMIN_MODE ||
    (typeof email === 'string' && normalizeEmail(email) === env.SINGLE_ADMIN_EMAIL)
  );
}
