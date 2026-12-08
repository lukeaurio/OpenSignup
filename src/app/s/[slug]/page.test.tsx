// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { OTHER_LANGUAGE, OTHER_LOCALE, TEST_LOCALES } from '@/i18n/testing/locales';
import { ship, shipOnlyEnglish } from '@/i18n/testing/ship';
import { serviceError } from '@/lib/errors';
import { err, ok } from '@/lib/result';
import { INSTANCE_NAME } from '@/lib/site-config';
import { openGraphLocale } from '@/i18n/config';
import { formatSlotDate } from '@/lib/slot-label';
import { findDraftForOrganizer } from '@/services/signups';

// The signup at the slug as stored, or null for none, the instance's
// DEFAULT_LOCALE (none unless a test sets one), and who is looking (a visitor
// unless a test signs an organizer in).
const request = vi.hoisted(() => ({
  row: null as Record<string, unknown> | null,
  instanceDefault: undefined as string | undefined,
  actor: { kind: 'anonymous' } as Record<string, unknown>,
  /** The language stored on the signed-in organizer's account. */
  organizerLocale: null as string | null,
  cookie: undefined as string | undefined,
  found: [] as { id: string; slotId: string }[],
  sharedNotes: [] as { slotId: string; note: string }[],
  listNotes: vi.fn(),
  listResponses: vi.fn(),
}));
// English from the catalog; any other language answers each key with where
// it was asked for ("participant.signupPage.title in sv"), so a test sees which
// text is asked for in it.
vi.mock('@/i18n/server', async () => ({
  instanceDefaultLocale: () => request.instanceDefault,
  getServerTranslator: (await import('@/i18n/testing/translator')).getTestServerTranslator,
}));

// The cached loaders, answering as `getSignupRowBySlug` and `getPublicSignup`
// do: a draft or an archived signup is `not_found` with `received`, and only
// an open one comes with its fields and slots.
const FIELDS = [{ id: 'fld_1', ref: 'date', label: 'Date', fieldType: 'date', sortOrder: 0 }];
const SLOTS = [
  {
    id: 'slot_1',
    ref: 'slot_1',
    values: { date: '2026-05-17' },
    slotAt: null,
    capacity: 2,
    status: 'open',
  },
];
vi.mock('@/services/signups.cached', () => ({
  loadSignupRowBySlug: async () => request.row,
  loadPublicSignup: async () => {
    const row = request.row;
    if (!row) return err(serviceError('not_found', 'signup not found'));
    if (row.status === 'draft' || row.status === 'archived') {
      return err(serviceError('not_found', 'not shown', { received: row.status }));
    }
    return ok({ fields: FIELDS, slots: SLOTS, committedBySlot: {}, ...row });
  },
}));

// No returning-participant cookie, no sign-ups.
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (request.cookie ? { value: request.cookie } : undefined) }),
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  permanentRedirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
  // The commit dialog's.
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/auth/session', () => ({
  getOrganizerSession: async () =>
    request.actor.kind === 'organizer' ? { locale: request.organizerLocale } : null,
  toActor: () => request.actor,
}));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/lib/links', () => ({ commitmentEditUrl: () => '/edit' }));
vi.mock('@/services/commitments', () => ({
  getOwnCommitmentsForSignup: async (_db: unknown, _id: string, candidates: unknown[]) =>
    candidates.length ? request.found : [],
  listSharedResponseNotes: (...args: unknown[]) => {
    request.listNotes(...args);
    return request.sharedNotes;
  },
  listPublicResponses: request.listResponses,
}));
vi.mock('@/services/signups', () => ({ findDraftForOrganizer: vi.fn() }));
vi.mock('@/lib/view-tracker', () => ({
  recordPublicView: vi.fn(),
  trackAfterResponse: async () => {},
}));

const { default: PublicSignupPage, generateMetadata } = await import('./page');

const params = {
  params: Promise.resolve({ slug: 'snack-duty' }),
  searchParams: Promise.resolve({}),
};

function storeSignup(over: Record<string, unknown>) {
  request.row = {
    id: 'sig_1',
    slug: 'snack-duty',
    workspaceId: 'ws_1',
    title: 'Snack duty',
    description: 'Fruit for the team',
    status: 'open',
    closesAt: null,
    deletedAt: null,
    settings: {},
    ...over,
  };
}

async function renderPage() {
  render(await PublicSignupPage(params));
}

const OTHER_DATE = formatSlotDate('2026-05-17', OTHER_LOCALE)!;
const ENGLISH_DATE = formatSlotDate('2026-05-17', 'en')!;

/** Signs in an organizer of the signup's workspace. */
function signInItsOrganizer() {
  request.actor = {
    kind: 'organizer',
    id: 'org_1',
    email: 'pat@example.com',
    workspaceIds: ['ws_1'],
    workspaceRoles: { ws_1: 'owner' },
  };
}

/** Where the mocked translator says text in the other language was asked for. */
const inOther = (key: string) => `participant.signupPage.${key} in ${OTHER_LOCALE}`;

afterEach(() => {
  cleanup();
  request.row = null;
  request.instanceDefault = undefined;
  request.actor = { kind: 'anonymous' };
  request.organizerLocale = null;
  request.cookie = undefined;
  request.found = [];
  request.sharedNotes = [];
  request.listNotes.mockReset();
  request.listResponses.mockReset();
  vi.mocked(findDraftForOrganizer).mockReset();
});

describe('shared response notes', () => {
  it('requires a verified returning commitment, even for the organizer', async () => {
    signInItsOrganizer();
    request.cookie = 'com_1.bad.sig_1';
    storeSignup({ settings: { shareResponseNotes: true } });
    await renderPage();
    expect(request.listNotes).not.toHaveBeenCalled();
  });

  it('does not query notes when the setting is off', async () => {
    request.cookie = 'com_1.token.sig_1';
    request.found = [{ id: 'com_1', slotId: 'slot_1' }];
    storeSignup({});
    await renderPage();
    expect(request.listNotes).not.toHaveBeenCalled();
  });

  it('loads notes with verified IDs and renders only literal nonempty text in its slot', async () => {
    request.cookie = 'com_1.token.sig_1,com_2.token.sig_other';
    request.found = [{ id: 'com_1', slotId: 'slot_1' }];
    request.sharedNotes = [
      { slotId: 'slot_1', note: '<b>Soup</b>' },
      { slotId: 'slot_1', note: '   ' },
      { slotId: 'other', note: 'not this slot' },
    ];
    storeSignup({ settings: { shareResponseNotes: true } });
    await renderPage();
    expect(request.listNotes).toHaveBeenCalledWith({}, 'sig_1', ['com_1']);
    expect(screen.getByText('<b>Soup</b>').tagName).toBe('LI');
    expect(document.querySelector('li b')).toBeNull();
    expect(screen.queryByText('not this slot')).not.toBeInTheDocument();
  });
});

describe('invitation response table', () => {
  it('shows names and literal comments only under their own category before signing up', async () => {
    storeSignup({
      settings: { showResponseTable: true },
      fields: [{ id: 'fld_1', ref: 'what', label: 'What', fieldType: 'text', sortOrder: 0 }],
      slots: ['Appetizers', 'Veggie', 'Dessert'].map((what, i) => ({
        ...SLOTS[0],
        id: `slot_${i + 1}`,
        ref: `slot_${i + 1}`,
        values: { what },
      })),
    });
    request.listResponses.mockResolvedValue([
      { slotId: 'slot_2', name: 'Pat Example', comment: '<b>Soup</b>' },
      { slotId: 'slot_1', name: 'Sam Example', comment: '' },
    ]);
    await renderPage();
    expect(request.listResponses).toHaveBeenCalledWith({}, 'sig_1');
    const button = screen.getByRole('button', { name: 'Sign up for Veggie' });
    const table = within(button.closest('li')!).getByRole('table', {
      name: 'Current responses: Veggie',
    });
    expect(button.compareDocumentPosition(table)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Name', 'Comments']);
    expect(
      within(table)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['Pat Example', '<b>Soup</b>']);
    expect(table.querySelector('b')).toBeNull();
    const appetizers = screen.getByRole('table', { name: 'Current responses: Appetizers' });
    const appetizerButton = screen.getByRole('button', { name: 'Sign up for Appetizers' });
    expect(appetizerButton.closest('li')).toContainElement(appetizers);
    expect(within(appetizers).getByRole('cell', { name: 'Sam Example' })).toBeVisible();
    expect(within(appetizers).getByRole('cell', { name: '—' })).toBeVisible();
    const dessert = screen.getByRole('button', { name: 'Sign up for Dessert' });
    expect(within(dessert.closest('li')!).queryByRole('table')).not.toBeInTheDocument();
  });

  it.each([
    [' Name of dish / Allergens ', 'Name of dish / Allergens'],
    ['   ', 'Comments'],
  ])(
    'uses the saved response label %j as the column heading when nonblank',
    async (label, heading) => {
      storeSignup({
        settings: {
          showResponseTable: true,
          responseDialog: { notesLabel: label, notesRequired: true },
        },
      });
      request.listResponses.mockResolvedValue([
        { slotId: 'slot_1', name: 'Pat Example', comment: 'Soup' },
      ]);
      await renderPage();
      const table = screen.getByRole('table', { name: /^Current responses:/ });
      expect(within(table).getByRole('columnheader', { name: heading })).toBeVisible();
    },
  );

  it('shows an empty state without adding tables under empty categories', async () => {
    storeSignup({ settings: { showResponseTable: true } });
    request.listResponses.mockResolvedValue([]);
    await renderPage();
    expect(screen.getByText('No responses yet.')).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('passes the saved menu mode from the invitation to the sign-up dialog', async () => {
    storeSignup({ settings: { showResponseTable: true, responseTableMenuMode: true } });
    request.listResponses.mockResolvedValue([]);
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: /^Sign up for / }));
    const confirm = await screen.findByRole('button', { name: 'Confirm' });
    expect(confirm).toHaveAccessibleDescription(/you share your name and comment/);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('shows the same table to returning participants instead of the member-only notes', async () => {
    storeSignup({ settings: { showResponseTable: true, shareResponseNotes: true } });
    request.cookie = 'com_1.token.sig_1';
    request.found = [{ id: 'com_1', slotId: 'slot_1' }];
    request.listResponses.mockResolvedValue([
      { slotId: 'slot_1', name: 'Pat Example', comment: 'Soup' },
    ]);
    await renderPage();
    const table = screen.getByRole('table', { name: /^Current responses:/ });
    expect(within(table).getByRole('cell', { name: 'Pat Example' })).toBeVisible();
    expect(within(table).getByRole('cell', { name: 'Soup' })).toBeVisible();
    expect(request.listNotes).not.toHaveBeenCalled();
  });

  it.each([{}, { showResponseTable: false }, { shareResponseNotes: true }])(
    'does not load the table without explicit opt-in (%j)',
    async (settings) => {
      storeSignup({ settings });
      await renderPage();
      expect(request.listResponses).not.toHaveBeenCalled();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    },
  );
});

describe('the public signup page, in its signup’s language', () => {
  it(`reads a ${OTHER_LANGUAGE} signup’s dates in ${OTHER_LANGUAGE}, and marks the page so`, async () => {
    ship('participant', ['en', OTHER_LOCALE]);
    storeSignup({ settings: { locale: OTHER_LOCALE } });
    await renderPage();
    expect(screen.getByRole('main')).toHaveAttribute('lang', OTHER_LOCALE);
    expect(screen.getByText(OTHER_DATE)).toBeInTheDocument();
    expect(screen.queryByText(ENGLISH_DATE)).toBeNull();
  });

  it('leaves an English signup as it was', async () => {
    storeSignup({ settings: { locale: 'en' } });
    await renderPage();
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'en');
    expect(screen.getByText(ENGLISH_DATE)).toBeInTheDocument();
  });

  // As the Settings tab shows it: the choice there is the language here.
  it('reads a stored language that hasn’t shipped as the instance’s', async () => {
    shipOnlyEnglish();
    storeSignup({ settings: { locale: OTHER_LOCALE } });
    await renderPage();
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'en');
    expect(screen.getByText(ENGLISH_DATE)).toBeInTheDocument();

    cleanup();
    ship('participant', ['en', OTHER_LOCALE]);
    request.instanceDefault = OTHER_LOCALE;
    storeSignup({ settings: { locale: 'de' } });
    await renderPage();
    expect(screen.getByRole('main')).toHaveAttribute('lang', OTHER_LOCALE);
    expect(screen.getByText(OTHER_DATE)).toBeInTheDocument();
  });

  it.each([
    ['a draft', 'draft'],
    ['an archived signup', 'archived'],
  ])('tells a visitor about %s in its language, and nothing else of it', async (_, status) => {
    ship('participant', ['en', OTHER_LOCALE]);
    storeSignup({
      status,
      title: 'Secret plans',
      description: 'Not for visitors',
      settings: { locale: OTHER_LOCALE },
    });
    await renderPage();
    expect(screen.getByRole('main')).toHaveAttribute('lang', OTHER_LOCALE);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(inOther(`${status}.title`));
    expect(screen.getByText(inOther(`${status}.body`))).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/Secret plans|Not for visitors/);
  });

  it.each([
    [
      'draft',
      "This signup isn't ready yet",
      "The organizer hasn't published it yet. This link will work once they do, so check back later.",
    ],
    [
      'archived',
      'This signup is no longer available',
      'The organizer has archived this signup. If you need to reach them, ask for a new link.',
    ],
  ])('words an English %s signup’s message as before', async (status, heading, body) => {
    storeSignup({ status });
    await renderPage();
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'en');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(heading);
    expect(screen.getByText(body)).toBeInTheDocument();
  });
});

describe('the organizer’s own text on the public signup page', () => {
  it('tells a draft’s own organizer about it in English, quoting what visitors see', async () => {
    ship('participant', ['en', OTHER_LOCALE]);
    signInItsOrganizer();
    vi.mocked(findDraftForOrganizer).mockResolvedValue(ok({ id: 'sig_1' }) as never);
    storeSignup({ status: 'draft', settings: { locale: OTHER_LOCALE } });
    await renderPage();
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'en');
    // The organizer's other pages say it with the same words: Your signups
    // and the signup's header (src/components/signup/header-text.test.ts).
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Only you can see this draft',
    );
    expect(
      screen.getByText(
        `People who open this link see “${inOther('draft.title')}” until you publish it. Renaming the draft gives it a new link, so share it after you publish.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open your draft' })).toHaveAttribute(
      'href',
      '/app/signups/sig_1/build',
    );
  });

  it('words the own draft’s note as before on an English signup', async () => {
    signInItsOrganizer();
    vi.mocked(findDraftForOrganizer).mockResolvedValue(ok({ id: 'sig_1' }) as never);
    storeSignup({ status: 'draft' });
    await renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Only you can see this draft',
    );
    expect(
      screen.getByText(
        "People who open this link see “This signup isn't ready yet” until you publish it. Renaming the draft gives it a new link, so share it after you publish.",
      ),
    ).toBeInTheDocument();
  });

  // The stand-in translator answers in any language but English with where
  // the text was asked for, so these see which text is in the organizer's.
  it.each(TEST_LOCALES)(
    'tells a draft’s own organizer about it in theirs, %s, marked so',
    async (other) => {
      ship('organizer', ['en', other]);
      signInItsOrganizer();
      request.organizerLocale = other;
      vi.mocked(findDraftForOrganizer).mockResolvedValue(ok({ id: 'sig_1' }) as never);
      storeSignup({ status: 'draft' });
      await renderPage();
      const own = (key: string) => `organizer.publicPage.ownDraft.${key} in ${other}`;
      expect(screen.getByRole('main')).toHaveAttribute('lang', other);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(own('title'));
      expect(screen.getByText(own('body'))).toBeInTheDocument();
      expect(screen.getByRole('link', { name: own('open') })).toHaveAttribute(
        'href',
        '/app/signups/sig_1/build',
      );
    },
  );

  it.each(TEST_LOCALES)(
    'puts the strip in its organizer’s language, %s, over an English signup',
    async (other) => {
      ship('organizer', ['en', other]);
      signInItsOrganizer();
      request.organizerLocale = other;
      storeSignup({});
      await renderPage();
      const strip = screen.getByRole('navigation', {
        name: `organizer.publicPage.strip.label in ${other}`,
      });
      expect(strip).toHaveAttribute('lang', other);
      expect(screen.getByRole('main')).toHaveAttribute('lang', 'en');
    },
  );

  it(`keeps the organizer strip in English over a ${OTHER_LANGUAGE} signup, marked so`, async () => {
    ship('participant', ['en', OTHER_LOCALE]);
    signInItsOrganizer();
    storeSignup({ settings: { locale: OTHER_LOCALE } });
    await renderPage();
    const strip = screen.getByRole('navigation', { name: 'Organizer' });
    expect(strip).toHaveAttribute('lang', 'en');
    expect(strip).toHaveTextContent('Your signup. Only organizers see this bar.');
    expect(screen.getByRole('main')).toHaveAttribute('lang', OTHER_LOCALE);
  });
});

describe('the public signup page’s metadata', () => {
  const robots = { index: false, follow: false };
  // The page writes the site name into its tab title itself, since it shares
  // its segment with its root layout and so misses the layout's template.
  const tabTitle = (title: string) => ({ absolute: `${title} · ${INSTANCE_NAME}` });

  it('names an English signup’s language for link previews, and nothing else changes', async () => {
    storeSignup({});
    expect(await generateMetadata(params)).toEqual({
      title: tabTitle('Snack duty'),
      description: 'Fruit for the team',
      robots,
      openGraph: {
        title: 'Snack duty',
        description: 'Fruit for the team',
        type: 'website',
        locale: 'en_US',
      },
      twitter: { card: 'summary', title: 'Snack duty', description: 'Fruit for the team' },
    });
  });

  it(`names a ${OTHER_LANGUAGE} signup’s language as link previews write it`, async () => {
    ship('participant', ['en', OTHER_LOCALE]);
    storeSignup({ settings: { locale: OTHER_LOCALE } });
    const meta = await generateMetadata(params);
    expect(meta.openGraph).toMatchObject({ locale: openGraphLocale(OTHER_LOCALE) });
  });

  it('gives a draft only the plain title, as before', async () => {
    storeSignup({ status: 'draft' });
    expect(await generateMetadata(params)).toEqual({ title: tabTitle('Sign up'), robots });
  });

  it(`gives a ${OTHER_LANGUAGE} draft the plain title in ${OTHER_LANGUAGE}`, async () => {
    ship('participant', ['en', OTHER_LOCALE]);
    storeSignup({ status: 'draft', settings: { locale: OTHER_LOCALE } });
    expect(await generateMetadata(params)).toEqual({ title: tabTitle(inOther('title')), robots });
  });

  it('describes a signup with no description of its own in its language', async () => {
    storeSignup({ description: '' });
    expect((await generateMetadata(params)).description).toBe(`Sign up via ${INSTANCE_NAME}`);
    ship('participant', ['en', OTHER_LOCALE]);
    storeSignup({ description: '', settings: { locale: OTHER_LOCALE } });
    expect((await generateMetadata(params)).description).toBe(inOther('description'));
  });
});

describe('a signup link with punctuation after it', () => {
  const at = (slug: string) => ({
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve({}),
  });

  it.each(['snack-duty.', 'snack-duty,', 'snack-duty)', 'snack-duty%E2%80%A6', 'snack-duty…'])(
    'sends %s to the signup’s own address, page and metadata alike',
    async (slug) => {
      storeSignup({});
      await expect(PublicSignupPage(at(slug))).rejects.toThrow('NEXT_REDIRECT /s/snack-duty');
      await expect(generateMetadata(at(slug))).rejects.toThrow('NEXT_REDIRECT /s/snack-duty');
    },
  );

  it('still says an unknown slug is gone, punctuation and all', async () => {
    await expect(PublicSignupPage(at('...'))).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(PublicSignupPage(at('no-such-signup'))).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('a signup link naming a slot, as an embedded signup’s Sign up sends', () => {
  it('opens that slot’s sign-up form as the page loads', async () => {
    storeSignup({});
    render(
      await PublicSignupPage({
        params: Promise.resolve({ slug: 'snack-duty' }),
        searchParams: Promise.resolve({ slot: 'slot_1' }),
      }),
    );
    expect(await screen.findByRole('dialog', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('opens nothing when the parameter is repeated, rather than guess which', async () => {
    storeSignup({});
    render(
      await PublicSignupPage({
        params: Promise.resolve({ slug: 'snack-duty' }),
        searchParams: Promise.resolve({ slot: ['slot_1', 'slot_1'] }),
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
