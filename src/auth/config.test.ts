import type { NextAuthConfig } from 'next-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordActivityBestEffort } from '@/lib/activity';
import { NEW_SIGNUP_PATH } from '@/lib/organizer-paths';
import { consentPath } from '@/oauth/config';

// Auth.js is handed a function that builds the config; keep it to call here.
const nextAuth = vi.hoisted(() => ({ build: null as null | (() => NextAuthConfig) }));
vi.mock('next-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next-auth')>()),
  default: (build: () => NextAuthConfig) => {
    nextAuth.build = build;
    return { handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() };
  },
}));
// The provider as given, so its sendVerificationRequest is this file's own.
vi.mock('next-auth/providers/nodemailer', () => ({ default: (config: unknown) => config }));
vi.mock('./adapter', () => ({ SignupAdapter: () => ({}) }));
vi.mock('./oauth-providers', () => ({ buildOAuthProviders: () => [] }));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
const env = {
  AUTH_URL: 'http://localhost:3000',
  AUTH_MAGIC_LINK_MAX_AGE_MINUTES: 15,
  SINGLE_ADMIN_MODE: false,
  SINGLE_ADMIN_EMAIL: 'owner@example.com',
};
vi.mock('@/lib/env', () => ({ getEnv: () => env }));
vi.mock('./magic-link-rate-limit', () => ({ consumeMagicLinkRateLimits: vi.fn(async () => {}) }));
vi.mock('./request-context', () => ({ getCurrentRequestIp: async () => null }));
vi.mock('./sign-in-email-locale', () => ({ signInEmailLocale: async () => 'en' }));
vi.mock('./login-code', () => ({
  issueLoginCode: async () => ({ code: '000000', expiresAt: new Date(Date.now() + 600_000) }),
}));
vi.mock('@/email', () => ({ getEmailTransport: () => ({ send: vi.fn() }) }));
vi.mock('@/email/render', () => ({ renderEmail: async () => ({ html: '', text: '' }) }));
vi.mock('./magic-link-send', () => ({ sendMagicLinkEmail: vi.fn(async () => {}) }));
vi.mock('@/lib/activity', () => ({ recordActivityBestEffort: vi.fn(async () => {}) }));

type SendVerificationRequest = (params: {
  identifier: string;
  url: string;
  expires: Date;
}) => Promise<void>;

/** The magic-link provider's own `sendVerificationRequest`, from the real config. */
async function sendVerificationRequest(): Promise<SendVerificationRequest> {
  await import('./config');
  const config = nextAuth.build?.();
  const provider = config?.providers[0] as unknown as {
    sendVerificationRequest: SendVerificationRequest;
  };
  return provider.sendVerificationRequest;
}

/** A link shaped as Auth.js hands it over, its callback made absolute. */
function link(callbackPath: string): string {
  const params = new URLSearchParams({
    callbackUrl: `http://localhost:3000${callbackPath}`,
    token: 'not-a-real-token',
    email: 'pat@example.com',
  });
  return `http://localhost:3000/api/auth/callback/nodemailer?${params}`;
}

beforeEach(() => {
  env.SINGLE_ADMIN_MODE = false;
  vi.mocked(recordActivityBestEffort).mockClear();
});

describe('single-admin sign-in', () => {
  async function signInCallback() {
    await import('./config');
    return nextAuth.build!().callbacks!.signIn!;
  }

  it('keeps ordinary sign-in open unless enabled', async () => {
    expect(await (await signInCallback())({ user: { email: 'other@example.com' } })).toBe(true);
  });

  it.each([true, false])('checks email at request and callback (request=%s)', async (request) => {
    env.SINGLE_ADMIN_MODE = true;
    const signIn = await signInCallback();
    const account = { type: 'email', provider: 'nodemailer', providerAccountId: 'test' } as const;
    const email = request ? { verificationRequest: true } : undefined;
    expect(await signIn({ user: { email: 'OWNER@Example.com' }, account, email })).toBe(true);
    expect(await signIn({ user: { email: 'other@example.com' }, account, email })).toBe(false);
    expect(await signIn({ user: {}, account, email })).toBe(false);
  });

  it('requires the configured email in both the Google profile and the stored user', async () => {
    env.SINGLE_ADMIN_MODE = true;
    const signIn = await signInCallback();
    const account = { type: 'oidc', provider: 'google', providerAccountId: 'test' } as const;
    const owner = 'owner@example.com';
    const other = 'other@example.com';
    for (const [stored, email, verified, allowed] of [
      [owner, owner, true, true],
      [owner, owner, false, false],
      [owner, other, true, false],
      [other, owner, true, false],
    ] as const) {
      expect(
        await signIn({
          user: { email: stored },
          account,
          profile: { email, email_verified: verified },
        }),
      ).toBe(allowed);
    }
  });
});

describe('sendVerificationRequest', () => {
  it.each([
    [`${NEW_SIGNUP_PATH}?manual=1`, 'new_signup'],
    [consentPath('abc'), 'connect'],
    ['/app/settings', 'other'],
  ])('records where a link back to %s is headed as next: %s', async (callback, next) => {
    const send = await sendVerificationRequest();
    await send({
      identifier: 'pat@example.com',
      url: link(callback),
      expires: new Date(Date.now() + 15 * 60_000),
    });
    expect(recordActivityBestEffort).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({
        eventType: 'auth.magic_link_sent',
        payload: expect.objectContaining({ emailDomain: 'example.com', next }),
      }),
    );
  });
});
