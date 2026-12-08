import { describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/client';
import type { Signup } from '@/db/schema/signups';
import type { Actor, WorkspaceRole } from '@/lib/policy';
import { SIGNUP_THEMES, customizeSignupTheme } from '@/lib/signup-theme';
import type { SignupTemplate } from '@/lib/signup-templates';
import { createSignup, updateSignup } from './signups';

vi.mock('@/lib/activity', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/activity')>()),
  recordActivity: vi.fn(),
}));
vi.mock('./slot-fields', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./slot-fields')>()),
  listFieldsForSignup: vi.fn(async () => []),
}));
vi.mock('./slots', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./slots')>()),
  insertSlots: vi.fn(),
}));

const template: SignupTemplate = {
  id: 'blank',
  fields: [],
  slots: [],
};

function organizer(role: WorkspaceRole | null): Actor {
  return {
    kind: 'organizer',
    id: 'org_theme',
    email: 'theme@example.test',
    workspaceIds: role ? ['ws_theme'] : [],
    workspaceRoles: role ? { ws_theme: role } : {},
  };
}

function fixture(settings: Record<string, unknown> = {}) {
  let row: Signup = {
    id: 'sig_theme',
    workspaceId: 'ws_theme',
    organizerId: 'org_theme',
    slug: 'theme-test',
    title: 'Theme test',
    description: '',
    status: 'open',
    visibility: 'unlisted',
    opensAt: null,
    closesAt: null,
    tags: [],
    settings,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };
  const returning = async () => [row];
  const set = vi.fn((patch: Partial<Signup>) => {
    row = { ...row, ...patch };
    return { where: () => ({ returning }) };
  });
  const values = vi.fn((patch: Partial<Signup>) => {
    row = { ...row, ...patch };
    return { returning };
  });
  const db = {
    // A column selection is the new signup's slug collision check.
    select: (columns?: unknown) => {
      const query = {
        from: () => query,
        where: () => query,
        for: () => query,
        limit: async () => (columns ? [] : [row]),
      };
      return query;
    },
    update: () => ({ set }),
    insert: () => ({ values }),
    transaction: async (work: (tx: unknown) => unknown) => work(db),
  } as unknown as Db;
  return { db, set, values, stored: () => row };
}

describe('signup theme service boundary', () => {
  it.each(['owner', 'admin'] as const)('%s can create, change and clear a theme', async (role) => {
    const fx = fixture();
    const actor = organizer(role);
    for (const theme of [...SIGNUP_THEMES, customizeSignupTheme('boho-christmas')]) {
      const created = await createSignup(
        fx.db,
        actor,
        'ws_theme',
        { title: 'Theme test', settings: { theme } },
        { template },
      );
      expect(created).toMatchObject({ ok: true, value: { settings: { theme } } });
      const updated = await updateSignup(fx.db, actor, 'sig_theme', { settings: { theme } });
      expect(updated).toMatchObject({ ok: true, value: { settings: { theme } } });
    }
    const cleared = await updateSignup(fx.db, actor, 'sig_theme', { settings: { theme: null } });
    expect(cleared.ok).toBe(true);
    expect(fx.stored().settings).not.toHaveProperty('theme');
  });

  it.each(['editor', 'viewer', null] as const)(
    '%s cannot set or clear a theme, including creation',
    async (role) => {
      const fx = fixture({ theme: 'boho-christmas' });
      for (const theme of [...SIGNUP_THEMES, customizeSignupTheme('boho-christmas'), null]) {
        const input = { title: 'Theme test', settings: { theme } };
        await expect(
          createSignup(fx.db, organizer(role), 'ws_theme', input, { template }),
        ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
        await expect(
          updateSignup(fx.db, organizer(role), 'sig_theme', input),
        ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
      }
      expect(fx.set).not.toHaveBeenCalled();
      expect(fx.values).not.toHaveBeenCalled();
    },
  );

  it('does not let an editor clear the theme with an explicit undefined', async () => {
    const fx = fixture({ theme: 'boho-christmas' });
    await expect(
      updateSignup(fx.db, organizer('editor'), 'sig_theme', { settings: { theme: undefined } }),
    ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
    expect(fx.set).not.toHaveBeenCalled();
  });

  it.each(['unknown', 7, 'theme.css', { name: 'theme.css' }, new File(['body {}'], 'theme.css')])(
    'rejects caller theme %j on both mutations without writing',
    async (theme) => {
      const fx = fixture({ theme: 'boho-christmas' });
      const input = { title: 'Theme test', settings: { theme, sendReminders: false } };
      const expected = {
        ok: false,
        error: { code: 'invalid_input', field: 'settings.theme' },
      };
      expect(
        await createSignup(fx.db, organizer('owner'), 'ws_theme', input, { template }),
      ).toMatchObject(expected);
      expect(await updateSignup(fx.db, organizer('owner'), 'sig_theme', input)).toMatchObject(
        expected,
      );
      expect(fx.set).not.toHaveBeenCalled();
      expect(fx.values).not.toHaveBeenCalled();
      expect(fx.stored().settings).toEqual({ theme: 'boho-christmas' });
    },
  );

  it('rejects null on creation rather than treating it as a missing theme', async () => {
    const fx = fixture();
    expect(
      await createSignup(
        fx.db,
        organizer('owner'),
        'ws_theme',
        { title: 'Theme test', settings: { theme: null } },
        { template },
      ),
    ).toMatchObject({ ok: false, error: { code: 'invalid_input', field: 'settings.theme' } });
    expect(fx.values).not.toHaveBeenCalled();
  });

  it('lets an editor create without a theme', async () => {
    const fx = fixture();
    const result = await createSignup(
      fx.db,
      organizer('editor'),
      'ws_theme',
      { title: 'Theme test' },
      { template },
    );
    expect(result.ok).toBe(true);
    expect(fx.stored().settings).not.toHaveProperty('theme');
  });

  it('keeps a theme when an editor edits the title or another setting', async () => {
    const fx = fixture({ theme: 'boho-christmas', requireEmail: false });
    for (const input of [{ title: 'Changed title' }, { settings: { sendReminders: false } }]) {
      const updated = await updateSignup(fx.db, organizer('editor'), 'sig_theme', input);
      expect(updated.ok).toBe(true);
      expect(fx.stored().settings).toMatchObject({
        theme: 'boho-christmas',
        requireEmail: false,
      });
    }
    expect(fx.stored().settings.sendReminders).toBe(false);
  });

  it.each(['retired', 7])('does not block unrelated editor saves with stored %j', async (theme) => {
    const fx = fixture({ theme, requireEmail: false });
    const updated = await updateSignup(fx.db, organizer('editor'), 'sig_theme', {
      settings: { sendReminders: false },
    });
    expect(updated.ok).toBe(true);
    expect(fx.stored().settings).toMatchObject({ requireEmail: false, sendReminders: false });
  });

  it.each(['viewer', null] as const)('%s still cannot edit other settings', async (role) => {
    const fx = fixture({ theme: 'boho-christmas' });
    await expect(
      updateSignup(fx.db, organizer(role), 'sig_theme', { settings: { sendReminders: false } }),
    ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
    expect(fx.set).not.toHaveBeenCalled();
  });
});

describe('signup response dialog service boundary', () => {
  const responseDialog = {
    instructions: 'Choose every slot you can cover.',
    notesLabel: 'Anything we should know?',
    notesPlaceholder: 'Optional details',
  };

  it.each(['owner', 'admin'] as const)(
    '%s can create, change and clear response dialog configuration',
    async (role) => {
      const fx = fixture();
      const actor = organizer(role);
      const created = await createSignup(
        fx.db,
        actor,
        'ws_theme',
        { title: 'Theme test', settings: { responseDialog } },
        { template },
      );
      expect(created).toMatchObject({ ok: true, value: { settings: { responseDialog } } });

      const changed = { instructions: 'Pick your slots.' };
      const updated = await updateSignup(fx.db, actor, 'sig_theme', {
        settings: { responseDialog: changed },
      });
      expect(updated).toMatchObject({
        ok: true,
        value: { settings: { responseDialog: changed } },
      });

      const cleared = await updateSignup(fx.db, actor, 'sig_theme', {
        settings: { responseDialog: null },
      });
      expect(cleared.ok).toBe(true);
      expect(fx.stored().settings).not.toHaveProperty('responseDialog');
    },
  );

  it.each(['editor', 'viewer', null] as const)(
    '%s cannot set or clear response dialog configuration',
    async (role) => {
      const fx = fixture({ responseDialog });
      for (const value of [responseDialog, null]) {
        const input = { title: 'Theme test', settings: { responseDialog: value } };
        await expect(
          createSignup(fx.db, organizer(role), 'ws_theme', input, { template }),
        ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
        await expect(
          updateSignup(fx.db, organizer(role), 'sig_theme', input),
        ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
      }
      expect(fx.set).not.toHaveBeenCalled();
      expect(fx.values).not.toHaveBeenCalled();
    },
  );

  it('does not let an editor clear response dialog configuration with explicit undefined', async () => {
    const fx = fixture({ responseDialog });
    await expect(
      updateSignup(fx.db, organizer('editor'), 'sig_theme', {
        settings: { responseDialog: undefined },
      }),
    ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
    expect(fx.set).not.toHaveBeenCalled();
  });

  it.each([
    { instructions: 'x'.repeat(501) },
    { notesLabel: 'x'.repeat(81) },
    { notesPlaceholder: 'x'.repeat(201) },
    { instructions: 7 },
    { unknown: 'value' },
    'instructions',
    7,
  ])('rejects caller response dialog %j on both mutations without writing', async (value) => {
    const fx = fixture({ responseDialog, requireEmail: false });
    const input = {
      title: 'Theme test',
      settings: { responseDialog: value, sendReminders: false },
    };
    const expected = {
      ok: false,
      error: { code: 'invalid_input', field: 'settings.responseDialog' },
    };
    expect(
      await createSignup(fx.db, organizer('owner'), 'ws_theme', input, { template }),
    ).toMatchObject(expected);
    expect(await updateSignup(fx.db, organizer('owner'), 'sig_theme', input)).toMatchObject(
      expected,
    );
    expect(fx.set).not.toHaveBeenCalled();
    expect(fx.values).not.toHaveBeenCalled();
    expect(fx.stored().settings).toEqual({ responseDialog, requireEmail: false });
  });

  it('rejects null on creation rather than treating it as missing configuration', async () => {
    const fx = fixture();
    expect(
      await createSignup(
        fx.db,
        organizer('owner'),
        'ws_theme',
        { title: 'Theme test', settings: { responseDialog: null } },
        { template },
      ),
    ).toMatchObject({
      ok: false,
      error: { code: 'invalid_input', field: 'settings.responseDialog' },
    });
    expect(fx.values).not.toHaveBeenCalled();
  });

  it('keeps theme and response dialog when an editor changes normal fields', async () => {
    const fx = fixture({ theme: 'boho-christmas', responseDialog, requireEmail: false });
    for (const input of [{ title: 'Changed title' }, { settings: { sendReminders: false } }]) {
      const updated = await updateSignup(fx.db, organizer('editor'), 'sig_theme', input);
      expect(updated.ok).toBe(true);
      expect(fx.stored().settings).toMatchObject({
        theme: 'boho-christmas',
        responseDialog,
        requireEmail: false,
      });
    }
  });

  it('does not block unrelated editor saves when stored response dialog is malformed', async () => {
    const fx = fixture({ responseDialog: { instructions: 7 }, requireEmail: false });
    const updated = await updateSignup(fx.db, organizer('editor'), 'sig_theme', {
      settings: { sendReminders: false },
    });
    expect(updated.ok).toBe(true);
    expect(fx.stored().settings).toMatchObject({ requireEmail: false, sendReminders: false });
  });
});

describe('signup response sharing service boundary', () => {
  it('defaults to private, then lets an admin enable sharing and an owner turn it off', async () => {
    const fx = fixture();
    const created = await createSignup(
      fx.db,
      organizer('editor'),
      'ws_theme',
      { title: 'Potluck' },
      { template },
    );
    expect(created).toMatchObject({ ok: true, value: { settings: { shareResponseNotes: false } } });
    expect(
      await updateSignup(fx.db, organizer('admin'), 'sig_theme', {
        settings: { shareResponseNotes: true },
      }),
    ).toMatchObject({ ok: true, value: { settings: { shareResponseNotes: true } } });
    expect(
      await updateSignup(fx.db, organizer('editor'), 'sig_theme', {
        settings: { sendReminders: false },
      }),
    ).toMatchObject({ ok: true, value: { settings: { shareResponseNotes: true } } });
    expect(
      await updateSignup(fx.db, organizer('owner'), 'sig_theme', {
        settings: { shareResponseNotes: null },
      }),
    ).toMatchObject({ ok: true, value: { settings: { shareResponseNotes: false } } });
  });

  it.each([true, false, null, undefined])('refuses an editor setting %s', async (value) => {
    const fx = fixture();
    const input = { title: 'Potluck', settings: { shareResponseNotes: value } };
    await expect(
      createSignup(fx.db, organizer('editor'), 'ws_theme', input, { template }),
    ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
    await expect(
      updateSignup(fx.db, organizer('editor'), 'sig_theme', input),
    ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
    expect(fx.values).not.toHaveBeenCalled();
    expect(fx.set).not.toHaveBeenCalled();
  });

  it('does not treat a string as consent to enable sharing', async () => {
    const fx = fixture();
    const input = { title: 'Potluck', settings: { shareResponseNotes: 'true' } };
    expect(
      await createSignup(fx.db, organizer('owner'), 'ws_theme', input, { template }),
    ).toMatchObject({
      ok: false,
      error: { code: 'invalid_input', field: 'settings.shareResponseNotes' },
    });
    expect(await updateSignup(fx.db, organizer('admin'), 'sig_theme', input)).toMatchObject({
      ok: false,
      error: { code: 'invalid_input', field: 'settings.shareResponseNotes' },
    });
    expect(fx.values).not.toHaveBeenCalled();
    expect(fx.set).not.toHaveBeenCalled();
  });

  it.each(['showResponseTable', 'responseTableMenuMode'])(
    'requires an admin to set %s',
    async (key) => {
      const fx = fixture();
      const input = { title: 'Potluck', settings: { [key]: true } };
      await expect(
        createSignup(fx.db, organizer('editor'), 'ws_theme', input, { template }),
      ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
      await expect(
        updateSignup(fx.db, organizer('editor'), 'sig_theme', input),
      ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
      expect(fx.values).not.toHaveBeenCalled();
      expect(fx.set).not.toHaveBeenCalled();
      expect(await updateSignup(fx.db, organizer('admin'), 'sig_theme', input)).toMatchObject({
        ok: true,
        value: { settings: { [key]: true } },
      });
    },
  );

  it('guards the earlier-response override and refuses a caller-supplied cutoff', async () => {
    const fx = fixture({ showResponseTable: true });
    const update = (settings: object) =>
      updateSignup(fx.db, organizer('owner'), 'sig_theme', { settings });
    await expect(
      updateSignup(fx.db, organizer('editor'), 'sig_theme', {
        settings: { responseTableIncludeEarlier: true },
      }),
    ).rejects.toMatchObject({ serviceError: { code: 'forbidden' } });
    for (const settings of [
      { responseTableIncludeEarlier: true },
      { responseTableIncludeEarlier: 'true' },
      { responseTableEarlierBefore: 9999999999999 },
    ]) {
      expect(await update(settings)).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
    }
    expect(fx.set).not.toHaveBeenCalled();
  });

  it('removes the earlier-response cutoff when menu mode or the table is turned off', async () => {
    for (const key of ['responseTableMenuMode', 'showResponseTable']) {
      const fx = fixture({
        showResponseTable: true,
        responseTableMenuMode: true,
        responseTableEarlierBefore: 1796750000000,
      });
      const result = await updateSignup(fx.db, organizer('owner'), 'sig_theme', {
        settings: { [key]: false },
      });
      expect(result.ok).toBe(true);
      expect(fx.stored().settings).not.toHaveProperty('responseTableEarlierBefore');
    }
  });
});
