import type { CSSProperties } from 'react';
import {
  customizeSignupTheme,
  themeContrast,
  themeRgb,
  type CustomSignupTheme,
  type SignupTheme,
} from './signup-theme';

const fonts = {
  sans: 'var(--font-inter), system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  rounded: 'ui-rounded, "Trebuchet MS", system-ui, sans-serif',
  mono: 'ui-monospace, Consolas, monospace',
  humanist: '"Signup Cabin", sans-serif',
  geometric: '"Signup Outfit", sans-serif',
  oldstyle: '"Signup Libre Baskerville", serif',
  slab: '"Signup Roboto Slab", serif',
} satisfies Record<CustomSignupTheme['headingFont'], string>;

export function themeScope(theme: SignupTheme) {
  if (theme === 'dark') theme = customizeSignupTheme(theme);
  if (typeof theme === 'string') return { 'data-signup-theme': theme };
  const { background, surface, accent, text } = theme;
  const ink = themeRgb(text);
  const page = themeRgb(background);
  const card = themeRgb(surface);
  const brand = themeRgb(accent);
  const black = [0, 0, 0];
  const white = [255, 255, 255];
  const onBrand = themeContrast(brand, white) >= themeContrast(brand, black) ? white : black;
  const mix = (a: number[], b: number[], amount: number) =>
    a.map((value, i) => Math.round(value + (b[i]! - value) * amount));
  const readable = (candidate: number[]) =>
    [page, card].every((base) => themeContrast(candidate, base) >= 4.5) ? candidate : ink;
  // If the organizer picks an accent that works for buttons but not links,
  // keep that button color and use the readable text color for links.
  const link = readable(brand);
  const danger = readable([190, 18, 60]);
  const vars = {
    '--signup-ink': ink.join(' '),
    '--signup-ink-muted': readable(mix(ink, card, 0.18)).join(' '),
    '--signup-ink-soft': readable(mix(ink, card, 0.24)).join(' '),
    '--signup-surface': page.join(' '),
    '--signup-surface-raised': card.join(' '),
    '--signup-surface-sunk': mix(card, ink, 0.18).join(' '),
    '--signup-brand': brand.join(' '),
    '--signup-brand-hover': mix(brand, onBrand === white ? black : white, 0.14).join(' '),
    '--signup-brand-soft': mix(card, brand, 0.12).join(' '),
    '--signup-on-brand': onBrand.join(' '),
    '--signup-link': link.join(' '),
    '--signup-success': readable([24, 117, 68]).join(' '),
    '--signup-warn': readable([166, 76, 8]).join(' '),
    '--signup-danger': danger.join(' '),
    '--signup-on-danger': (themeContrast(danger, white) >= themeContrast(danger, black)
      ? white
      : black
    ).join(' '),
    '--signup-heading-font': fonts[theme.headingFont],
    '--signup-body-font': fonts[theme.bodyFont],
  };
  return {
    'data-signup-theme': theme.kind,
    'data-theme-pattern': theme.pattern,
    'data-theme-corners': theme.corners,
    style: vars as CSSProperties,
  };
}
