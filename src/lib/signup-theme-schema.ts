import { z } from 'zod';
import {
  SIGNUP_THEMES,
  SIGNUP_THEME_CORNERS,
  SIGNUP_THEME_FONTS,
  SIGNUP_THEME_ORNAMENTS,
  SIGNUP_THEME_PATTERNS,
  themeTextHasContrast,
} from './signup-theme';
import { validThemeBanner } from './theme-banner';

export const SignupThemePresetSchema = z.enum(SIGNUP_THEMES);
const color = z
  .string()
  .length(7)
  .regex(/^#[a-f\d]{6}$/i);
const customSchema = z
  .object({
    kind: z.literal('custom'),
    background: color,
    surface: color,
    text: color,
    accent: color,
    headingFont: z.enum(SIGNUP_THEME_FONTS),
    bodyFont: z.enum(SIGNUP_THEME_FONTS),
    pattern: z.enum(SIGNUP_THEME_PATTERNS),
    corners: z.enum(SIGNUP_THEME_CORNERS),
    ornament: z.enum(SIGNUP_THEME_ORNAMENTS),
    banner: z.string().refine(validThemeBanner).nullable(),
  })
  .strict()
  .refine(themeTextHasContrast, { path: ['text'] });

export const SignupThemeSchema = z.union([SignupThemePresetSchema, customSchema]);
export type CustomSignupTheme = z.infer<typeof customSchema>;
export type SignupTheme = z.infer<typeof SignupThemeSchema>;

export function signupTheme(stored: unknown): SignupTheme {
  const parsed = SignupThemeSchema.safeParse(stored);
  return parsed.success ? parsed.data : 'classic';
}
