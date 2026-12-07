import { describe, expect, it } from 'vitest';
import { consentAfterEdit } from './public-display-consent';

describe('public display consent after an edit', () => {
  const previous = { publicDisplayConsent: true, name: 'Pat', notes: 'Soup' };

  it('keeps consent only for unchanged content or fresh consent', () => {
    expect(consentAfterEdit(true, previous, {})).toBe(true);
    expect(consentAfterEdit(true, previous, { name: 'Sam' })).toBe(false);
    expect(consentAfterEdit(true, previous, { notes: 'Salad' })).toBe(false);
    expect(consentAfterEdit(true, previous, { notes: 'Salad', publicDisplayConsent: true })).toBe(
      true,
    );
    expect(consentAfterEdit(true, previous, { publicDisplayConsent: false })).toBe(false);
    expect(consentAfterEdit(true, { ...previous, publicDisplayConsent: false }, {})).toBe(false);
    expect(consentAfterEdit(false, previous, { publicDisplayConsent: true })).toBe(false);
  });
});
