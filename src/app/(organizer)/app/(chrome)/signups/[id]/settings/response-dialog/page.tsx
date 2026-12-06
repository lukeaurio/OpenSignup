import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireOrganizerSession, toActor } from '@/auth/session';
import { langWhereDifferent } from '@/i18n/config';
import { localeOfOrganizer, localeOfSignup } from '@/i18n/locale';
import { getServerTranslator } from '@/i18n/server';
import { workspaceRole } from '@/lib/policy';
import { responseDialog } from '@/lib/response-dialog-schema';
import { loadSignupForOrganizer } from '@/services/signups.cached';
import { saveResponseDialogAction } from './actions';
import { ResponseDialogEditor, type ResponseDialogEditorText } from './response-dialog-editor';

export default async function ResponseDialogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireOrganizerSession();
  const actor = toActor(session);
  const result = await loadSignupForOrganizer(actor, id);
  if (!result.ok || result.value.workspaceId === null) notFound();
  const signup = result.value;
  const role = workspaceRole(actor, result.value.workspaceId);
  if (role !== 'owner' && role !== 'admin') notFound();

  const organizerLocale = localeOfOrganizer(session);
  const signupLocale = localeOfSignup(signup.settings.locale);
  const t = getServerTranslator(organizerLocale, 'organizer.responseDialog');
  const tFields = getServerTranslator(signupLocale, 'participant.fields');
  const tDialog = getServerTranslator(signupLocale, 'participant.dialog');
  const text: ResponseDialogEditorText = {
    title: t('title'),
    description: t('description'),
    instructions: t('instructions.label'),
    instructionsHelp: t('instructions.help'),
    notesLabel: t('notesLabel.label'),
    notesLabelHelp: t('notesLabel.help'),
    notesPlaceholder: t('notesPlaceholder.label'),
    notesPlaceholderHelp: t('notesPlaceholder.help'),
    notesRequired: t('notesRequired'),
    preview: t('preview'),
    previewName: tFields('name'),
    previewEmail: tFields('email'),
    defaultNotesLabel: tFields('notes'),
    requiredNotesLabel: tFields('notesRequired'),
    defaultNotesPlaceholder: tDialog('notesPlaceholder'),
    optional: tFields('optional'),
    required: tFields('required'),
    save: t('save'),
    saving: t('saving'),
    saved: getServerTranslator(organizerLocale, 'organizer.saveNotice')('saved'),
    saveFailed: getServerTranslator(organizerLocale, 'organizer.errors')('code.internal'),
    reset: t('reset'),
  };

  return (
    <section className="space-y-3">
      <Link
        href={`/app/signups/${id}/settings`}
        className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline"
      >
        {t('back')}
      </Link>
      <ResponseDialogEditor
        initial={responseDialog(signup.settings.responseDialog)}
        save={saveResponseDialogAction.bind(null, id)}
        text={text}
        previewLang={langWhereDifferent(signupLocale, organizerLocale)}
      />
    </section>
  );
}
