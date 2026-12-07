import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignupAdapter } from './adapter';

const { select, transaction, getSessionAndUser } = vi.hoisted(() => ({
  select: vi.fn(),
  transaction: vi.fn(),
  getSessionAndUser: vi.fn(),
}));
vi.mock('@/lib/env', () => ({
  getEnv: () => ({ SINGLE_ADMIN_MODE: true, SINGLE_ADMIN_EMAIL: 'owner@example.com' }),
}));
vi.mock('@/db/client', () => ({ getDb: () => ({ select, transaction }) }));
vi.mock('@auth/drizzle-adapter', () => ({ DrizzleAdapter: () => ({ getSessionAndUser }) }));

const otherUser = { id: 'org_other', email: 'other@example.com', emailVerified: null };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('single-admin Auth.js adapter', () => {
  it('blocks other accounts before looking them up or creating them', async () => {
    const adapter = SignupAdapter();
    await expect(adapter.getUserByEmail(otherUser.email)).resolves.toBeNull();
    await expect(adapter.createUser(otherUser)).rejects.toThrow('Organizer sign-in is restricted');
    expect(select).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('ignores existing sessions for other accounts without changing them', async () => {
    const adapter = SignupAdapter();
    const other = { user: otherUser, session: { sessionToken: 'old-token' } };
    const owner = { ...other, user: { ...otherUser, email: 'owner@example.com' } };
    getSessionAndUser.mockResolvedValueOnce(other).mockResolvedValueOnce(owner);
    await expect(adapter.getSessionAndUser('old-token')).resolves.toBeNull();
    await expect(adapter.getSessionAndUser('owner-token')).resolves.toBe(owner);
  });
});
