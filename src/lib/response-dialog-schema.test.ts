import { describe, expect, it } from 'vitest';
import { responseDialog, ResponseDialogSchema } from './response-dialog-schema';

describe('ResponseDialogSchema', () => {
  it('accepts optional strings and trims them', () => {
    expect(
      ResponseDialogSchema.parse({
        instructions: '  Pick every suitable slot.  ',
        notesLabel: '  Notes  ',
        notesPlaceholder: '  Optional  ',
      }),
    ).toEqual({
      instructions: 'Pick every suitable slot.',
      notesLabel: 'Notes',
      notesPlaceholder: 'Optional',
    });
    expect(ResponseDialogSchema.parse({})).toEqual({});
    expect(ResponseDialogSchema.parse({ notesRequired: true })).toEqual({ notesRequired: true });
    expect(ResponseDialogSchema.parse({ notesRequired: false })).toEqual({ notesRequired: false });
  });

  it.each([
    { instructions: 'x'.repeat(501) },
    { notesLabel: 'x'.repeat(81) },
    { notesPlaceholder: 'x'.repeat(201) },
    { instructions: 7 },
    { notesRequired: 'true' },
    { extra: 'no' },
    null,
    'instructions',
  ])('strictly rejects malformed input %j', (value) => {
    expect(ResponseDialogSchema.safeParse(value).success).toBe(false);
  });
});

describe('responseDialog', () => {
  it('returns valid trimmed configuration', () => {
    expect(responseDialog({ instructions: '  Pick one.  ' })).toEqual({
      instructions: 'Pick one.',
    });
  });

  it.each([
    undefined,
    null,
    { instructions: 'x'.repeat(501) },
    { notesLabel: 7 },
    { unknown: 'value' },
  ])('reads malformed stored value %j as empty configuration', (value) => {
    expect(responseDialog(value)).toEqual({});
  });
});
