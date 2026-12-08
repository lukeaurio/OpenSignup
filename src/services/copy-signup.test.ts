import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/client';
import type { Actor, WorkspaceRole } from '@/lib/policy';
import { copySignup } from './copy-signup';
import { readLiveSignup } from './locks';
import { createSignup } from './signups';

vi.mock('./locks', () => ({ readLiveSignup: vi.fn() }));
vi.mock('./signups', () => ({ createSignup: vi.fn(async () => ({ ok: true, value: {} })) }));
vi.mock('./slot-fields', () => ({ listFieldsForSignup: vi.fn(async () => []) }));
vi.mock('./slots', () => ({ listSlotsForSignup: vi.fn(async () => []) }));
vi.mock('@/lib/rate-limit', () => ({
  consumeRateLimit: vi.fn(),
  RateLimits: { signupCreatePerOrganizer: {} },
}));
vi.mock('@/i18n/locale', () => ({ copiedSignupLocale: () => null }));

const db = {} as Db;
const actor = (role: WorkspaceRole): Actor => ({
  kind: 'organizer',
  id: 'org_1',
  email: 'organizer@example.test',
  workspaceIds: ['ws_1'],
  workspaceRoles: { ws_1: role },
});

describe('copySignup protected settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([true, false])(
    'omits protected settings for an editor when flags are %s',
    async (flag) => {
      const settings = {
        theme: 'boho-christmas',
        responseDialog: { notesRequired: true },
        shareResponseNotes: flag,
        showResponseTable: flag,
        requireEmail: false,
        sendReminders: false,
        maxSpotsPerParticipant: 2,
      };
      vi.mocked(readLiveSignup).mockResolvedValue({
        id: 'sig_1',
        workspaceId: 'ws_1',
        title: 'Original',
        description: '',
        tags: [],
        settings,
      } as never);

      expect((await copySignup(db, actor('editor'), 'sig_1', {})).ok).toBe(true);
      expect(vi.mocked(createSignup).mock.calls[0]?.[3]).toMatchObject({
        settings: { requireEmail: false, sendReminders: false, maxSpotsPerParticipant: 2 },
      });
      const copied = (vi.mocked(createSignup).mock.calls[0]?.[3] as { settings: object }).settings;
      for (const key of ['theme', 'responseDialog', 'shareResponseNotes', 'showResponseTable']) {
        expect(copied).not.toHaveProperty(key);
      }
      expect(settings).toHaveProperty('shareResponseNotes', flag);
    },
  );

  it.each([
    ['owner', true],
    ['owner', false],
    ['admin', true],
    ['admin', false],
  ] as const)('preserves protected settings for %s when flags are %s', async (role, flag) => {
    const settings = {
      theme: 'boho-christmas',
      responseDialog: { notesRequired: true },
      shareResponseNotes: flag,
      showResponseTable: flag,
      requireEmail: false,
    };
    vi.mocked(readLiveSignup).mockResolvedValue({
      id: 'sig_1',
      workspaceId: 'ws_1',
      title: 'Original',
      description: '',
      tags: [],
      settings: {
        ...settings,
        responseTableMenuMode: true,
        responseTableEarlierBefore: 1796750000000,
      },
    } as never);

    expect((await copySignup(db, actor(role), 'sig_1', {})).ok).toBe(true);
    expect(vi.mocked(createSignup).mock.calls[0]?.[3]).toMatchObject({ settings });
    const copied = (vi.mocked(createSignup).mock.calls[0]?.[3] as { settings: object }).settings;
    expect(copied).not.toHaveProperty('responseTableMenuMode');
    expect(copied).not.toHaveProperty('responseTableEarlierBefore');
  });

  it('copies sparse settings for an editor without adding protected keys', async () => {
    vi.mocked(readLiveSignup).mockResolvedValue({
      id: 'sig_1',
      workspaceId: 'ws_1',
      title: 'Original',
      description: '',
      tags: [],
      settings: {},
    } as never);
    expect((await copySignup(db, actor('editor'), 'sig_1', {})).ok).toBe(true);
    expect(vi.mocked(createSignup).mock.calls[0]?.[3]).toMatchObject({ settings: {} });
    const copied = (vi.mocked(createSignup).mock.calls[0]?.[3] as { settings: object }).settings;
    for (const key of ['theme', 'responseDialog', 'shareResponseNotes', 'showResponseTable']) {
      expect(copied).not.toHaveProperty(key);
    }
  });

  it('refuses a viewer before creating a copy', async () => {
    vi.mocked(readLiveSignup).mockResolvedValue({ id: 'sig_1', workspaceId: 'ws_1' } as never);
    await expect(copySignup(db, actor('viewer'), 'sig_1', {})).rejects.toThrow();
    expect(createSignup).not.toHaveBeenCalled();
  });
});
