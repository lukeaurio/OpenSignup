import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateSignup: vi.fn(),
  revalidatePath: vi.fn(),
  actor: { kind: 'organizer', id: 'org_1' },
  db: {},
}));
vi.mock('@/auth/session', () => ({
  requireOrganizerSession: async () => ({}),
  toActor: () => mocks.actor,
}));
vi.mock('@/db/client', () => ({ getDb: () => mocks.db }));
vi.mock('@/services/signups', () => ({ updateSignup: mocks.updateSignup }));
vi.mock('@/i18n/server', async () => ({
  getServerTranslator: (await import('@/i18n/testing/translator')).getTestServerTranslator,
}));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
}));

const { saveSignupSettingsAction } = await import('./actions');
const settingsPath = '/app/signups/sig_1/settings';

function formWith(values: Record<string, string | undefined>) {
  const form = new FormData();
  form.set('requireEmail', 'optional');
  form.set('requireEmailShown', 'required');
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) form.set(name, value);
  }
  return form;
}

describe('Settings Save: sparse theme patch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateSignup.mockResolvedValue({ ok: true, value: {} });
  });

  it('sends changed theme, email and language through one update', async () => {
    const form = formWith({
      theme: 'boho-christmas',
      themeShown: 'classic',
      locale: 'sv',
      localeShown: 'en',
    });
    await expect(saveSignupSettingsAction('sig_1', form)).rejects.toThrow(
      `redirect to ${settingsPath}?saved=1`,
    );
    expect(mocks.updateSignup).toHaveBeenCalledExactlyOnceWith(mocks.db, mocks.actor, 'sig_1', {
      settings: { requireEmail: false, locale: 'sv', theme: 'boho-christmas' },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledExactlyOnceWith('/app/signups/sig_1', 'layout');
  });

  it.each([
    {},
    { theme: 'classic', themeShown: 'classic' },
    { theme: 'boho-christmas', themeShown: 'boho-christmas' },
  ])('omits unchanged or unshown themes, preserving concurrent edits: %j', async (values) => {
    await expect(saveSignupSettingsAction('sig_1', formWith(values))).rejects.toThrow(
      `redirect to ${settingsPath}?saved=1`,
    );
    expect(mocks.updateSignup).toHaveBeenCalledWith(mocks.db, mocks.actor, 'sig_1', {
      settings: { requireEmail: false },
    });
  });

  it.each([
    { values: { themeShown: 'classic' }, sent: '' },
    { values: { theme: '', themeShown: 'classic' }, sent: '' },
    { values: { theme: 'unknown', themeShown: 'classic' }, sent: 'unknown' },
    { values: { theme: 'unknown', themeShown: 'unknown' }, sent: 'unknown' },
  ])(
    'passes invalid theme to service validation instead of defaulting: %j',
    async ({ values, sent }) => {
      mocks.updateSignup.mockResolvedValue({ ok: false, error: { code: 'invalid_input' } });
      await expect(saveSignupSettingsAction('sig_1', formWith(values))).rejects.toThrow(
        `redirect to ${settingsPath}?error=invalid_input`,
      );
      expect(mocks.updateSignup).toHaveBeenCalledWith(mocks.db, mocks.actor, 'sig_1', {
        settings: { requireEmail: false, theme: sent },
      });
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    },
  );

  it('reports a service refusal without claiming a save', async () => {
    mocks.updateSignup.mockResolvedValue({ ok: false, error: { code: 'forbidden' } });
    await expect(
      saveSignupSettingsAction(
        'sig_1',
        formWith({ theme: 'boho-christmas', themeShown: 'classic' }),
      ),
    ).rejects.toThrow(`redirect to ${settingsPath}?error=forbidden`);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    [{ shareResponseNotesShown: 'false', shareResponseNotes: 'on' }, true],
    [{ shareResponseNotesShown: 'true' }, false],
  ] as const)('sends changed sharing choice %j', async (values, expected) => {
    await expect(saveSignupSettingsAction('sig_1', formWith(values))).rejects.toThrow(
      `redirect to ${settingsPath}?saved=1`,
    );
    expect(mocks.updateSignup).toHaveBeenCalledWith(mocks.db, mocks.actor, 'sig_1', {
      settings: { requireEmail: false, shareResponseNotes: expected },
    });
  });

  it.each([
    {},
    { shareResponseNotesShown: 'false' },
    { shareResponseNotesShown: 'true', shareResponseNotes: 'on' },
  ])('omits unchanged or unshown sharing choice %j', async (values) => {
    await expect(saveSignupSettingsAction('sig_1', formWith(values))).rejects.toThrow(
      `redirect to ${settingsPath}?saved=1`,
    );
    expect(mocks.updateSignup).toHaveBeenCalledWith(mocks.db, mocks.actor, 'sig_1', {
      settings: { requireEmail: false },
    });
  });

  it('saves the menu settings without changing participant-only sharing', async () => {
    const form = formWith({
      showResponseTableShown: 'false',
      showResponseTable: 'on',
      responseTableMenuModeShown: 'false',
      responseTableMenuMode: 'on',
      responseTableIncludeEarlierShown: 'false',
      responseTableIncludeEarlier: 'on',
    });
    await expect(saveSignupSettingsAction('sig_1', form)).rejects.toThrow(
      `redirect to ${settingsPath}?saved=1`,
    );
    expect(mocks.updateSignup).toHaveBeenCalledWith(mocks.db, mocks.actor, 'sig_1', {
      settings: {
        requireEmail: false,
        showResponseTable: true,
        responseTableMenuMode: true,
        responseTableIncludeEarlier: true,
      },
    });
  });
});
