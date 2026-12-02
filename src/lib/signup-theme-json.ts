import { SignupThemeSchema } from './signup-theme-schema';
import type { SignupTheme } from './signup-theme';

// A banner is at most 64 KiB before base64 encoding; leave room for theme fields.
const MAX_THEME_FILE_BYTES = 100 * 1024;

export function parseSignupThemeJson(source: string): SignupTheme | null {
  if (new TextEncoder().encode(source).length > MAX_THEME_FILE_BYTES) return null;
  try {
    const result = SignupThemeSchema.safeParse(JSON.parse(source));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function formatSignupThemeJson(theme: SignupTheme): string {
  return `${JSON.stringify(theme, null, 2)}\n`;
}
