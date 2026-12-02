import { describe, expect, it } from 'vitest';
import { customizeSignupTheme } from './signup-theme';
import { formatSignupThemeJson, parseSignupThemeJson } from './signup-theme-json';

describe('theme JSON', () => {
  it('round trips presets and custom designs', () => {
    for (const theme of ['classic' as const, customizeSignupTheme('boho-christmas')]) {
      expect(parseSignupThemeJson(formatSignupThemeJson(theme))).toEqual(theme);
    }
  });

  it('rejects malformed, oversized and invalid themes', () => {
    expect(parseSignupThemeJson('{')).toBeNull();
    expect(parseSignupThemeJson(' '.repeat(102401))).toBeNull();
    expect(parseSignupThemeJson('{"kind":"custom","background":"url(evil)"}')).toBeNull();
    expect(parseSignupThemeJson('"unknown"')).toBeNull();
  });
});
