import Link from 'next/link';
import { requireOrganizerSession, toActor } from '@/auth/session';
import { AsyncSubmitButton } from '@/components/ui/async-submit-button';
import { SavedNotice } from '@/components/ui/save-notice';
import { LanguageRadios } from '@/components/ui/language-radios';
import type { CatalogLocale } from '@/i18n/config';
import { getServerTranslator } from '@/i18n/server';
import type { Translator } from '@/i18n/translator';
import { localeOfOrganizer, localeOfSignup, offersLanguageChoice } from '@/i18n/locale';
import { refusalFromQuery } from '@/lib/organizer-errors';
import { workspaceRole } from '@/lib/policy';
import { findReminderFields } from '@/lib/reminder-fields';
import { REMINDER_LEAD_HOURS } from '@/lib/reminder-lead';
import { SIGNUP_THEMES } from '@/lib/signup-theme';
import { themeScope } from '@/lib/signup-theme-style';
import { signupTheme } from '@/lib/signup-theme-schema';
import { requiresEmail, sendsReminders } from '@/schemas/signups';
import { loadSignupForOrganizer } from '@/services/signups.cached';
import { trackOrganizerView } from '@/lib/view-tracker';
import { FormError } from '@/components/ui/form-error';
import { saveSignupSettingsAction } from '../actions';
import { DeleteSignupForm } from './delete-signup-form';

type PageParams = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
};

export default async function SettingsTab({ params, searchParams }: PageParams) {
  const { id } = await params;
  const { error, saved } = await searchParams;
  const session = await requireOrganizerSession();
  const actor = toActor(session);
  const result = await loadSignupForOrganizer(actor, id);
  if (!result.ok) return null;
  const sig = result.value;
  const role = sig.workspaceId === null ? null : workspaceRole(actor, sig.workspaceId);
  const theme = signupTheme(sig.settings.theme);
  const preset = typeof theme === 'string' ? theme : null;
  const requireEmail = requiresEmail(sig.settings);
  const shareResponseNotes = sig.settings.shareResponseNotes === true;
  const showResponseTable = sig.settings.showResponseTable === true;
  // The field reminders count from, or null when the slots have no date.
  const { dateField } = findReminderFields(sig.settings, sig.fields);
  const reminders = dateField ? { on: sendsReminders(sig.settings), label: dateField.label } : null;
  await trackOrganizerView({
    actor: toActor(session),
    signupId: sig.id,
    workspaceId: sig.workspaceId,
    eventType: 'signup.editor_opened',
    payload: { section: 'settings' },
  });

  // The tab is in the organizer's language. A refused save or delete comes
  // back as its code, worded here.
  const locale = localeOfOrganizer(session);
  const t = getServerTranslator(locale, 'organizer.signupSettings');
  const savedText = getServerTranslator(locale, 'organizer.saveNotice')('saved');
  const refusal = refusalFromQuery(getServerTranslator(locale, 'organizer.errors'), error);

  // Reminders are configured on the date field itself, in the Build tab's
  // field editor, so there's one switch (#200). This tab only says whether
  // they're on and where to change them (#592), since it's where organizers
  // look. Email, language and theme share one Save: separate Save buttons
  // silently dropped unsaved changes to other settings (#899).
  const current = signupLanguage(sig.settings.locale);
  return (
    <section className="max-w-2xl space-y-6">
      {refusal ? <FormError>{refusal}</FormError> : null}
      {/* A plain form, so this tab adds no script of its own. Keyed on the
          stored values, so after a save the choices shown are the saved ones.
          Gap, not space-y: the server's render starts the form with React's
          hidden action inputs and a client render doesn't, so sibling margins
          moved the first section 4px after a save. Each choice also sends the
          value it was shown with, so Save sends only what changed
          (`saveSignupSettingsAction`). */}
      <form
        key={`${requireEmail}-${current ?? ''}-${preset ?? 'custom'}-${shareResponseNotes}-${showResponseTable}`}
        action={saveSignupSettingsAction.bind(null, id)}
        className="flex flex-col gap-4 rounded-xl border border-surface-sunk bg-white p-6"
      >
        <section aria-labelledby="signup-form-heading" className="space-y-3">
          <h2 id="signup-form-heading" className="text-sm font-semibold">
            {t('signupForm.title')}
          </h2>
          {/* Each choice has its own line, and CSS shows the one picked, so it
              follows the radio before a save with no script. A screen reader
              hears each line with its own radio. */}
          <fieldset className="group">
            <legend className="text-sm font-medium">{t('signupForm.askForEmail')}</legend>
            <input
              type="hidden"
              name="requireEmailShown"
              value={requireEmail ? 'required' : 'optional'}
            />
            <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="requireEmail"
                  value="required"
                  defaultChecked={requireEmail}
                  aria-describedby="require-email-required-help"
                  className="h-4 w-4 accent-brand"
                />
                {t('signupForm.required')}
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  id="require-email-optional"
                  type="radio"
                  name="requireEmail"
                  value="optional"
                  defaultChecked={!requireEmail}
                  aria-describedby="require-email-optional-help"
                  className="h-4 w-4 accent-brand"
                />
                {t('signupForm.optional')}
              </label>
            </div>
            <p
              id="require-email-required-help"
              className="mt-2 text-sm text-ink-muted group-has-[#require-email-optional:checked]:hidden"
            >
              {reminders?.on
                ? t('signupForm.requiredHelpReminders', { hours: REMINDER_LEAD_HOURS })
                : t('signupForm.requiredHelp')}
            </p>
            <p
              id="require-email-optional-help"
              className="mt-2 hidden text-sm text-ink-muted group-has-[#require-email-optional:checked]:block"
            >
              {t('signupForm.optionalHelp')}
            </p>
          </fieldset>
        </section>
        {current ? <SignupLanguageSection current={current} t={t} /> : null}
        {role === 'owner' || role === 'admin' ? (
          <section className="space-y-2 border-t border-surface-sunk pt-4">
            <input
              type="hidden"
              name="shareResponseNotesShown"
              value={String(shareResponseNotes)}
            />
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                name="shareResponseNotes"
                defaultChecked={shareResponseNotes}
                aria-describedby="share-response-notes-help"
                className="h-4 w-4 accent-brand"
              />
              {t('shareResponseNotes.label')}
            </label>
            <p id="share-response-notes-help" className="text-sm text-ink-muted">
              {t('shareResponseNotes.help')}
            </p>
          </section>
        ) : null}
        {role === 'owner' || role === 'admin' ? (
          <section className="space-y-2 border-t border-surface-sunk pt-4">
            <input type="hidden" name="showResponseTableShown" value={String(showResponseTable)} />
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                name="showResponseTable"
                defaultChecked={showResponseTable}
                aria-describedby="show-response-table-help"
                className="h-4 w-4 accent-brand"
              />
              {t('showResponseTable.label')}
            </label>
            <p id="show-response-table-help" className="text-sm text-ink-muted">
              {t('showResponseTable.help')}
            </p>
          </section>
        ) : null}
        {role === 'owner' || role === 'admin' ? (
          <div className="border-t border-surface-sunk pt-4">
            <fieldset aria-describedby="signup-theme-help">
              <legend className="text-sm font-semibold">{t('theme.legend')}</legend>
              {preset ? (
                <>
                  <input type="hidden" name="themeShown" value={preset} />
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {SIGNUP_THEMES.map((choice) => (
                      <label
                        key={choice}
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-surface-sunk p-4 has-[:checked]:border-brand has-[:checked]:bg-brand/5"
                      >
                        <input
                          type="radio"
                          name="theme"
                          value={choice}
                          defaultChecked={preset === choice}
                          aria-describedby="signup-theme-help"
                          className="mt-0.5 h-4 w-4 accent-brand"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{t(`theme.${choice}`)}</span>
                          <span
                            aria-hidden="true"
                            {...themeScope(choice)}
                            className="mt-3 flex h-8 overflow-hidden rounded"
                          >
                            <span className="flex-1 bg-surface-raised" />
                            <span className="flex-1 bg-brand" />
                            <span
                              className={`flex-1 ${choice === 'classic' ? 'bg-ink' : 'bg-danger'}`}
                            />
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm">{t('theme.custom')}</p>
              )}
              <p id="signup-theme-help" className="mt-2 text-sm text-ink-muted">
                {t('theme.help')}
              </p>
            </fieldset>
            <Link
              href={`/app/signups/${id}/settings/theme`}
              className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand underline"
            >
              {t('theme.design')}
            </Link>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <AsyncSubmitButton
            loadingLabel={t('saving')}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:brightness-90"
          >
            {t('save')}
          </AsyncSubmitButton>
          {saved === '1' ? <SavedNotice role="status">{savedText}</SavedNotice> : null}
        </div>
      </form>
      {role === 'owner' || role === 'admin' ? (
        <section
          aria-labelledby="response-dialog-heading"
          className="space-y-2 rounded-xl border border-surface-sunk bg-white p-6"
        >
          <h2 id="response-dialog-heading" className="text-sm font-semibold">
            {t('responseDialog.title')}
          </h2>
          <p className="text-sm text-ink-muted">{t('responseDialog.help')}</p>
          <Link
            href={`/app/signups/${id}/settings/response-dialog`}
            className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline"
          >
            {t('responseDialog.edit')}
          </Link>
        </section>
      ) : null}
      <section
        aria-labelledby="reminders-heading"
        className="space-y-1 rounded-xl border border-surface-sunk bg-white p-6"
      >
        <h2 id="reminders-heading" className="text-sm font-semibold">
          {t('reminders.title')}
        </h2>
        <p className="text-sm text-ink-muted">
          {reminders === null
            ? t('reminders.none')
            : reminders.on
              ? t('reminders.on', { hours: REMINDER_LEAD_HOURS, label: reminders.label })
              : t('reminders.off', { label: reminders.label })}
        </p>
      </section>
      <section
        aria-labelledby="delete-signup-heading"
        className="space-y-3 rounded-xl border border-danger/30 bg-danger/5 p-6"
      >
        <div>
          <h2 id="delete-signup-heading" className="text-sm font-semibold text-danger">
            {t('delete.title')}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">{t('delete.body')}</p>
        </div>
        {/* A client component, so it takes its words as props and the page
            sends no messages to the browser. */}
        <DeleteSignupForm
          signupId={id}
          text={{
            start: t('delete.start'),
            label: t('delete.label'),
            question: t('delete.question'),
            confirm: t('delete.confirm'),
            deleting: t('delete.deleting'),
            cancel: t('delete.cancel'),
          }}
        />
      </section>
    </section>
  );
}

/**
 * The language the Settings tab shows as the signup's: the one its pages use
 * (`localeOfSignup`), so a signup with no language of its own, or one that has
 * since left the list, shows the instance's, and the choice shown is always
 * one that saves. None while one language has shipped to participants:
 * there's nothing to choose, so the tab has no "Signup language".
 */
function signupLanguage(stored: unknown): CatalogLocale | null {
  return offersLanguageChoice() ? localeOfSignup(stored) : null;
}

/**
 * The Settings tab's "Signup language": the language the signup's page and
 * emails use, a section of the tab's one form, saved by its Save. Each
 * language is named in itself (English, Svenska), so the organizer finds
 * theirs whatever language the rest of the tab is in; its own words are in
 * the organizer's (`t`).
 */
function SignupLanguageSection({
  current,
  t,
}: {
  /** The language shown as chosen (`signupLanguage`). */
  current: CatalogLocale;
  t: Translator<'organizer.signupSettings'>;
}) {
  return (
    <section
      aria-labelledby="signup-language-heading"
      className="space-y-3 border-t border-surface-sunk pt-4"
    >
      <h2 id="signup-language-heading" className="text-sm font-semibold">
        {t('language.title')}
      </h2>
      <fieldset>
        <legend className="text-sm font-medium">{t('language.legend')}</legend>
        <input type="hidden" name="localeShown" value={current} />
        <LanguageRadios current={current} describedBy="signup-language-help" />
        <p id="signup-language-help" className="mt-2 text-sm text-ink-muted">
          {t('language.help')}
        </p>
      </fieldset>
    </section>
  );
}
