export const RESPONSE_DIALOG_LIMITS = {
  instructions: 500,
  notesLabel: 80,
  notesPlaceholder: 200,
} as const;

export interface ResponseDialog {
  instructions?: string;
  notesLabel?: string;
  notesPlaceholder?: string;
  notesRequired?: boolean;
}
