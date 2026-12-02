import { describe, expect, it } from 'vitest';
import { SIGNUP_THEMES, SIGNUP_THEME_FONTS, customizeSignupTheme } from './signup-theme';
import { SignupThemeSchema, signupTheme } from './signup-theme-schema';

describe('signupTheme', () => {
  it.each(SIGNUP_THEMES)('resolves the %s preset', (theme) => {
    expect(signupTheme(theme)).toBe(theme);
    expect(SignupThemeSchema.parse(theme)).toBe(theme);
  });

  it.each([undefined, null, '', 'boho', 'CLASSIC', 7, {}, [], 'theme.css'])(
    'falls back to classic for stored %j without accepting it as input',
    (theme) => {
      expect(signupTheme(theme)).toBe('classic');
      expect(SignupThemeSchema.safeParse(theme).success).toBe(false);
    },
  );

  it.each(SIGNUP_THEMES)('starts an accessible custom design from %s', (preset) => {
    const design = customizeSignupTheme(preset);
    expect(SignupThemeSchema.parse(design)).toEqual(design);
    expect(signupTheme(design)).toEqual(design);
  });

  it.each(SIGNUP_THEME_FONTS)('accepts the %s font for headings and body text', (font) => {
    const design = {
      ...customizeSignupTheme('classic'),
      headingFont: font,
      bodyFont: font,
    };
    expect(SignupThemeSchema.parse(design)).toEqual(design);
  });

  it.each([
    { text: '#f7f8fa' },
    { surface: '#0b1220' },
    { accent: 'red' },
    { headingFont: 'https://example.com/font.woff2' },
    { banner: 'https://example.com/banner.jpg' },
    { css: 'body { display: none }' },
  ])('rejects invalid custom properties %j', (patch) => {
    const design = { ...customizeSignupTheme('classic'), ...patch };
    expect(SignupThemeSchema.safeParse(design).success).toBe(false);
    expect(signupTheme(design)).toBe('classic');
  });
});
