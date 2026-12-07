import { describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/client';
import { loadOrganizerSessionById, toActor } from './organizer-session';

vi.mock('@/lib/env', () => ({
  getEnv: () => ({ SINGLE_ADMIN_MODE: true, SINGLE_ADMIN_EMAIL: 'owner@example.com' }),
}));

function dbForOrganizer(email: string): Db {
  const query = {
    select: () => query,
    from: () => query,
    leftJoin: () => query,
    where: async () => [
      { orgId: 'org_1', orgEmail: email, orgName: null, orgDefaultWs: null, orgLocale: null },
    ],
  };
  return query as unknown as Db;
}

describe('single-admin organizer access', () => {
  it('does not grant organizer access through an existing session or bearer token', async () => {
    const session = await loadOrganizerSessionById(dbForOrganizer('other@example.com'), 'org_1');
    expect(toActor(session)).toEqual({ kind: 'anonymous' });
  });

  it('still resolves the configured organizer', async () => {
    const session = await loadOrganizerSessionById(dbForOrganizer('Owner@Example.com'), 'org_1');
    expect(toActor(session)).toMatchObject({ kind: 'organizer', id: 'org_1' });
  });
});
