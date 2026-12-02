import type { CustomSignupTheme, SignupTheme } from './signup-theme-schema';

export const SIGNUP_THEMES = ['classic', 'boho-christmas', 'dark'] as const;
export const SIGNUP_THEME_FONTS = [
  'sans',
  'serif',
  'rounded',
  'mono',
  'humanist',
  'geometric',
  'oldstyle',
  'slab',
] as const;
export const SIGNUP_THEME_PATTERNS = ['none', 'dots', 'grid', 'stripes'] as const;
export const SIGNUP_THEME_CORNERS = ['soft', 'round', 'square'] as const;
export const SIGNUP_THEME_ORNAMENTS = ['none', 'sprig', 'stars', 'hearts'] as const;
export type { CustomSignupTheme, SignupTheme };

export function customizeSignupTheme(theme: SignupTheme): CustomSignupTheme {
  if (typeof theme !== 'string') return theme;
  const festive = theme === 'boho-christmas';
  const dark = theme === 'dark';
  return {
    kind: 'custom',
    background: dark ? '#0d1117' : festive ? '#fffaf0' : '#ffffff',
    surface: dark ? '#161b22' : festive ? '#f6eedf' : '#f7f8fa',
    text: dark ? '#e6edf3' : festive ? '#39372f' : '#0b1220',
    accent: dark ? '#a64867' : festive ? '#39624f' : '#1f6feb',
    headingFont: festive ? 'serif' : 'sans',
    bodyFont: 'sans',
    pattern: festive ? 'dots' : 'none',
    corners: festive ? 'round' : 'soft',
    ornament: festive ? 'sprig' : 'none',
    banner: null,
  };
}

export function themeRgb(hex: string): number[] {
  return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
}

export function themeContrast(a: number[], b: number[]): number {
  const luminance = (rgb: number[]) =>
    rgb.reduce((sum, value, i) => {
      const c = value / 255;
      const linear = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      return sum + linear * [0.2126, 0.7152, 0.0722][i]!;
    }, 0);
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function themeTextHasContrast(theme: {
  text: string;
  background: string;
  surface: string;
}): boolean {
  const text = themeRgb(theme.text);
  return [theme.background, theme.surface].every(
    (color) => themeContrast(text, themeRgb(color)) >= 4.5,
  );
}
