import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateSignup: vi.fn(),
  revalidatePath: vi.fn(),
  actor: { kind: 'organizer', id: 'org_1' },
  db: {},
}));

vi.mock('@/auth/session', () => ({
  requireOrganizerSession: async () => ({ locale: 'en' }),
  toActor: () => mocks.actor,
}));
vi.mock('@/db/client', () => ({ getDb: () => mocks.db }));
vi.mock('@/services/signups', () => ({ updateSignup: mocks.updateSignup }));
vi.mock('@/i18n/server', async () => ({
  getServerTranslator: (await import('@/i18n/testing/translator')).getTestServerTranslator,
  instanceDefaultLocale: () => 'en',
}));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

const { saveResponseDialogAction } = await import('./actions');

describe('saveResponseDialogAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateSignup.mockResolvedValue({ ok: true, value: {} });
  });

  it('saves through the shared signup service and revalidates participant pages', async () => {
    const responseDialog = { notesLabel: 'Dish name' };

    await expect(saveResponseDialogAction('sig_1', responseDialog)).resolves.toBeNull();
    expect(mocks.updateSignup).toHaveBeenCalledExactlyOnceWith(mocks.db, mocks.actor, 'sig_1', {
      settings: { responseDialog },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledExactlyOnceWith('/app/signups/sig_1', 'layout');
  });

  it('returns a localized refusal and does not revalidate', async () => {
    mocks.updateSignup.mockResolvedValue({ ok: false, error: { code: 'forbidden' } });

    await expect(saveResponseDialogAction('sig_1', {})).resolves.toEqual({
      error: "You don't have edit access.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
