// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  role: 'admin',
  editor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('not found');
  }),
}));

vi.mock('@/auth/session', () => ({
  requireOrganizerSession: async () => ({ locale: 'en' }),
  toActor: () => ({ kind: 'organizer', id: 'org_1' }),
}));
vi.mock('@/services/signups.cached', () => ({
  loadSignupForOrganizer: async () => ({
    ok: true,
    value: {
      id: 'sig_1',
      workspaceId: 'ws_1',
      settings: { locale: 'sv', responseDialog: { notesLabel: 'Maträtt' } },
    },
  }),
}));
vi.mock('@/lib/policy', () => ({ workspaceRole: () => mocks.role }));
vi.mock('@/i18n/locale', () => ({
  localeOfOrganizer: () => 'en',
  localeOfSignup: () => 'sv',
}));
vi.mock('@/i18n/config', () => ({
  langWhereDifferent: (content: string, chrome: string) =>
    content === chrome ? undefined : content,
}));
vi.mock('@/i18n/server', () => ({
  getServerTranslator: (_locale: string, namespace: string) => (key: string) =>
    `${namespace}.${key}`,
}));
vi.mock('@/lib/response-dialog-schema', () => ({
  responseDialog: (value: unknown) => value,
}));
vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('./actions', () => ({ saveResponseDialogAction: vi.fn() }));
vi.mock('./response-dialog-editor', () => ({
  ResponseDialogEditor: (props: unknown) => {
    mocks.editor(props);
    return <div>editor</div>;
  },
}));

const { default: ResponseDialogPage } = await import('./page');

describe('Response dialog settings page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = 'admin';
  });

  it('shows admins a preview marked with the signup language', async () => {
    render(await ResponseDialogPage({ params: Promise.resolve({ id: 'sig_1' }) }));

    expect(screen.getByRole('link')).toHaveAttribute('href', '/app/signups/sig_1/settings');
    expect(mocks.editor).toHaveBeenCalledWith(
      expect.objectContaining({
        initial: { notesLabel: 'Maträtt' },
        previewLang: 'sv',
      }),
    );
  });

  it('hides the page from workspace viewers', async () => {
    mocks.role = 'viewer';

    await expect(ResponseDialogPage({ params: Promise.resolve({ id: 'sig_1' }) })).rejects.toThrow(
      'not found',
    );
    expect(mocks.notFound).toHaveBeenCalledOnce();
    expect(mocks.editor).not.toHaveBeenCalled();
  });
});
