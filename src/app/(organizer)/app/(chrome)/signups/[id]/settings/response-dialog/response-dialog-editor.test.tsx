// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ResponseDialog } from '@/lib/response-dialog';
import { ResponseDialogEditor, type ResponseDialogEditorText } from './response-dialog-editor';

const text: ResponseDialogEditorText = {
  title: 'Response dialog',
  description: 'Choose what people see.',
  instructions: 'Instructions',
  instructionsHelp: 'Shown above the form.',
  notesLabel: 'Response label',
  notesLabelHelp: 'Answers use the existing optional notes box.',
  notesPlaceholder: 'Example answer',
  notesPlaceholderHelp: 'An example, not a saved answer.',
  notesRequired: 'Require notes',
  preview: 'Preview',
  previewName: 'Your name',
  previewEmail: 'Email',
  defaultNotesLabel: 'Notes (optional)',
  requiredNotesLabel: 'Notes (required)',
  defaultNotesPlaceholder: 'Allergies, preferences, etc.',
  optional: 'optional',
  required: 'required',
  save: 'Save',
  saving: 'Saving',
  saved: 'Saved',
  saveFailed: 'Could not save',
  reset: 'Reset',
};

describe('<ResponseDialogEditor />', () => {
  it('previews and saves trimmed custom response wording', async () => {
    const save = vi.fn(async (_dialog: ResponseDialog) => null);
    render(<ResponseDialogEditor initial={{}} save={save} text={text} previewLang="sv" />);

    expect(screen.getByLabelText('Your name').closest('[lang]')).toHaveAttribute('lang', 'sv');
    expect(screen.getByRole('heading', { name: 'Preview' })).not.toHaveAttribute('lang');
    fireEvent.change(screen.getByLabelText('Instructions'), {
      target: { value: '  Tell us what you will bring.  ' },
    });
    fireEvent.change(screen.getByLabelText('Response label'), {
      target: { value: '  Dish name  ' },
    });
    fireEvent.change(screen.getByLabelText('Example answer'), {
      target: { value: '  Potato salad  ' },
    });

    expect(
      within(screen.getByRole('region', { name: 'Preview' })).getByText(
        'Tell us what you will bring.',
      ),
    ).toBeInTheDocument();
    const preview = screen.getByLabelText('Dish name (optional)');
    expect(preview).toHaveAttribute('placeholder', 'Potato salad');
    expect(preview).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        instructions: 'Tell us what you will bring.',
        notesLabel: 'Dish name',
        notesPlaceholder: 'Potato salad',
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');
  });

  it('resets unsaved edits and reports a failed request', async () => {
    const save = vi.fn(async () => {
      throw new Error('offline');
    });
    render(<ResponseDialogEditor initial={{ notesLabel: 'Guest name' }} save={save} text={text} />);

    fireEvent.change(screen.getByLabelText('Response label'), {
      target: { value: 'Changed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Response label')).toHaveValue('Guest name');
    expect(screen.getByLabelText('Guest name (optional)')).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
  });

  it('previews, saves and clears the required notes setting', async () => {
    const save = vi.fn(async (_dialog: ResponseDialog) => null);
    render(<ResponseDialogEditor initial={{}} save={save} text={text} />);
    const checkbox = screen.getByRole('checkbox', { name: 'Require notes' });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(screen.getByLabelText('Notes (required)')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Response label'), { target: { value: 'Dish name' } });
    expect(screen.getByLabelText('Dish name (required)')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('status');
    expect(save).toHaveBeenLastCalledWith({ notesLabel: 'Dish name', notesRequired: true });

    fireEvent.click(checkbox);
    expect(screen.getByLabelText('Dish name (optional)')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('status');
    expect(save).toHaveBeenLastCalledWith({ notesLabel: 'Dish name' });
  });

  it('restores defaults when cleared and resets to the latest saved wording', async () => {
    const save = vi.fn(async (_dialog: ResponseDialog) => null);
    render(
      <ResponseDialogEditor
        initial={{ instructions: 'Bring food.', notesLabel: 'Dish', notesPlaceholder: 'Salad' }}
        save={save}
        text={text}
      />,
    );
    for (const label of ['Instructions', 'Response label', 'Example answer']) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: '' } });
    }
    expect(screen.getByLabelText('Notes (optional)')).toHaveAttribute(
      'placeholder',
      'Allergies, preferences, etc.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('status');
    expect(save).toHaveBeenCalledWith({});
    fireEvent.change(screen.getByLabelText('Response label'), { target: { value: 'Unsaved' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Response label')).toHaveValue('');
  });
});
