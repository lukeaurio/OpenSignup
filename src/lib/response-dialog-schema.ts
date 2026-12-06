import { z } from 'zod';
import { RESPONSE_DIALOG_LIMITS, type ResponseDialog } from './response-dialog';

export const ResponseDialogSchema = z
  .object({
    instructions: z.string().max(RESPONSE_DIALOG_LIMITS.instructions).trim().optional(),
    notesLabel: z.string().max(RESPONSE_DIALOG_LIMITS.notesLabel).trim().optional(),
    notesPlaceholder: z.string().max(RESPONSE_DIALOG_LIMITS.notesPlaceholder).trim().optional(),
    notesRequired: z.boolean().optional(),
  })
  .strict();

/** Old or malformed settings must not stop someone taking a spot. */
export function responseDialog(value: unknown): ResponseDialog {
  const parsed = ResponseDialogSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}
