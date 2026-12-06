'use client';

import { useId, useState, type FormEvent } from 'react';
import { Field } from '@/app/s/[slug]/participant-fields';
import { RESPONSE_DIALOG_LIMITS, type ResponseDialog } from '@/lib/response-dialog';

export interface ResponseDialogEditorText {
  title: string;
  description: string;
  instructions: string;
  instructionsHelp: string;
  notesLabel: string;
  notesLabelHelp: string;
  notesPlaceholder: string;
  notesPlaceholderHelp: string;
  notesRequired: string;
  preview: string;
  previewName: string;
  previewEmail: string;
  defaultNotesLabel: string;
  requiredNotesLabel: string;
  defaultNotesPlaceholder: string;
  optional: string;
  required: string;
  save: string;
  saving: string;
  saved: string;
  saveFailed: string;
  reset: string;
}

interface Props {
  initial: ResponseDialog;
  save: (responseDialog: ResponseDialog) => Promise<{ error: string } | null>;
  text: ResponseDialogEditorText;
  previewLang?: string;
}

function cleaned(value: ResponseDialog): ResponseDialog {
  return Object.fromEntries(
    Object.entries(value)
      .map(([key, item]) => [key, typeof item === 'string' ? item.trim() : item])
      .filter(([, item]) => item),
  );
}

export function ResponseDialogEditor({ initial, save, text, previewLang }: Props) {
  const [dialog, setDialog] = useState(initial);
  const [savedDialog, setSavedDialog] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<'saved' | string | null>(null);
  const id = useId();

  function update<K extends keyof ResponseDialog>(field: K, value: ResponseDialog[K]) {
    setDialog((current) => ({ ...current, [field]: value }));
    setNotice(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setNotice(null);
    const next = cleaned(dialog);
    try {
      const result = await save(next);
      setNotice(result?.error ?? 'saved');
      if (!result) {
        setDialog(next);
        setSavedDialog(next);
      }
    } catch {
      setNotice(text.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  const customLabel = dialog.notesLabel?.trim();
  const defaultLabel = dialog.notesRequired ? text.requiredNotesLabel : text.defaultNotesLabel;
  const notesLabel = customLabel
    ? `${customLabel} (${dialog.notesRequired ? text.required : text.optional})`
    : defaultLabel;
  const notesPlaceholder = dialog.notesPlaceholder?.trim() || text.defaultNotesPlaceholder;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,1fr)]">
      <form onSubmit={submit} className="min-w-0 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">{text.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{text.description}</p>
        </div>

        <fieldset disabled={saving} className="space-y-5">
          <div>
            <label className="block text-sm font-medium" htmlFor={`${id}-instructions`}>
              {text.instructions}
            </label>
            <textarea
              id={`${id}-instructions`}
              aria-describedby={`${id}-instructions-help`}
              value={dialog.instructions ?? ''}
              maxLength={RESPONSE_DIALOG_LIMITS.instructions}
              onChange={(event) => update('instructions', event.target.value)}
              className="mt-1 min-h-28 w-full rounded-lg border border-surface-sunk px-4 py-3"
            />
            <p id={`${id}-instructions-help`} className="mt-1 text-xs text-ink-muted">
              {text.instructionsHelp}
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor={`${id}-notes-label`}>
              {text.notesLabel}
            </label>
            <input
              id={`${id}-notes-label`}
              aria-describedby={`${id}-notes-label-help`}
              value={dialog.notesLabel ?? ''}
              maxLength={RESPONSE_DIALOG_LIMITS.notesLabel}
              onChange={(event) => update('notesLabel', event.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-sunk px-4 py-3"
            />
            <p id={`${id}-notes-label-help`} className="mt-1 text-xs text-ink-muted">
              {text.notesLabelHelp}
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor={`${id}-notes-placeholder`}>
              {text.notesPlaceholder}
            </label>
            <input
              id={`${id}-notes-placeholder`}
              aria-describedby={`${id}-notes-placeholder-help`}
              value={dialog.notesPlaceholder ?? ''}
              maxLength={RESPONSE_DIALOG_LIMITS.notesPlaceholder}
              onChange={(event) => update('notesPlaceholder', event.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-sunk px-4 py-3"
            />
            <p id={`${id}-notes-placeholder-help`} className="mt-1 text-xs text-ink-muted">
              {text.notesPlaceholderHelp}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={dialog.notesRequired ?? false}
              onChange={(event) => update('notesRequired', event.target.checked)}
            />
            {text.notesRequired}
          </label>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? text.saving : text.save}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setDialog(savedDialog);
              setNotice(null);
            }}
            className="min-h-11 rounded-lg border border-surface-sunk px-4 py-2 text-sm font-medium"
          >
            {text.reset}
          </button>
          {notice ? (
            <p role={notice === 'saved' ? 'status' : 'alert'} className="text-sm">
              {notice === 'saved' ? text.saved : notice}
            </p>
          ) : null}
        </div>
      </form>

      <section aria-labelledby={`${id}-preview`} className="min-w-0 break-words">
        <h2 id={`${id}-preview`} className="mb-2 text-sm font-semibold">
          {text.preview}
        </h2>
        <div
          lang={previewLang}
          className="space-y-4 rounded-xl border border-surface-sunk bg-white p-6"
        >
          {dialog.instructions?.trim() ? (
            <p className="min-w-0 whitespace-pre-wrap break-words text-sm text-ink-muted">
              {dialog.instructions.trim()}
            </p>
          ) : null}
          <Field label={text.previewName} type="text" readOnly tabIndex={-1} />
          <Field label={text.previewEmail} type="email" readOnly tabIndex={-1} />
          <Field
            label={notesLabel}
            type="text"
            placeholder={notesPlaceholder}
            readOnly
            tabIndex={-1}
          />
        </div>
      </section>
    </div>
  );
}
