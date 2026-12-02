'use server';

import { revalidatePath } from 'next/cache';
import { requireOrganizerSession, toActor } from '@/auth/session';
import { getDb } from '@/db/client';
import { localeOfOrganizer } from '@/i18n/locale';
import { getServerTranslator } from '@/i18n/server';
import { refusalAsResult } from '@/lib/errors';
import { refusalFromQuery } from '@/lib/organizer-errors';
import { updateSignup } from '@/services/signups';

export async function saveResponseDialogAction(signupId: string, responseDialog: unknown) {
  const session = await requireOrganizerSession();
  const result = await refusalAsResult(() =>
    updateSignup(getDb(), toActor(session), signupId, { settings: { responseDialog } }),
  );
  if (!result.ok) {
    const t = getServerTranslator(localeOfOrganizer(session), 'organizer.errors');
    return { error: refusalFromQuery(t, result.error.code) ?? t('code.internal') };
  }
  revalidatePath(`/app/signups/${signupId}`, 'layout');
  return null;
}
