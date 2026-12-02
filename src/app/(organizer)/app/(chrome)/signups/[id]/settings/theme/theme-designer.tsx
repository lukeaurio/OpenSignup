'use client';

import { useId, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  SIGNUP_THEME_CORNERS,
  SIGNUP_THEME_FONTS,
  SIGNUP_THEME_ORNAMENTS,
  SIGNUP_THEME_PATTERNS,
  customizeSignupTheme,
  themeTextHasContrast,
  type CustomSignupTheme,
  type SignupTheme,
} from '@/lib/signup-theme';
import { themeScope } from '@/lib/signup-theme-style';
import { ThemeHeadingArt } from '@/app/s/[slug]/theme-heading';
import { bannerImage, type BannerImageError } from './banner-image';

type Font = CustomSignupTheme['headingFont'];
type Pattern = CustomSignupTheme['pattern'];
type Corners = CustomSignupTheme['corners'];
type Ornament = CustomSignupTheme['ornament'];

export interface ThemeDesignerText {
  title: string;
  description: string;
  startingPoint: string;
  custom: string;
  classic: string;
  christmas: string;
  dark: string;
  importTheme: string;
  exportTheme: string;
  invalidTheme: string;
  colors: string;
  background: string;
  surface: string;
  text: string;
  accent: string;
  hex: Record<(typeof COLOR_FIELDS)[number], string>;
  fonts: string;
  fontNote: string;
  headingFont: string;
  bodyFont: string;
  pattern: string;
  corners: string;
  ornament: string;
  banner: string;
  uploadBanner: string;
  removeBanner: string;
  bannerNote: string;
  preview: string;
  previewGroup: string;
  previewStatus: string;
  previewCta: string;
  contrastWarning: string;
  save: string;
  saving: string;
  saved: string;
  saveFailed: string;
  reset: string;
  invalidImage: string;
  imageTooLarge: string;
  imageProcessingFailed: string;
  fontOptions: Record<Font, string>;
  patternOptions: Record<Pattern, string>;
  cornerOptions: Record<Corners, string>;
  ornamentOptions: Record<Ornament, string>;
}

interface Props {
  initial: SignupTheme;
  title: string;
  save: (theme: SignupTheme) => Promise<{ error: string } | null>;
  text: ThemeDesignerText;
}

const COLOR_FIELDS = ['background', 'surface', 'text', 'accent'] as const;

export function ThemeDesigner({ initial, title, save, text }: Props) {
  const [theme, setTheme] = useState(initial);
  const [savedTheme, setSavedTheme] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<'saved' | string | null>(null);
  const id = useId();
  const custom = typeof theme === 'object' ? theme : null;
  const readable = !custom || themeTextHasContrast(custom);

  function update(patch: Partial<CustomSignupTheme>) {
    setTheme((current) => ({ ...customizeSignupTheme(current), ...patch }));
    setNotice(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!readable || saving || uploading) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await save(theme);
      setNotice(result?.error ?? 'saved');
      if (!result) setSavedTheme(theme);
    } catch {
      setNotice(text.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setNotice(null);
    try {
      update({ banner: await bannerImage(file) });
    } catch (error) {
      const key =
        error instanceof Error ? (error.message as BannerImageError) : 'imageProcessingFailed';
      setNotice(text[key] ?? text.imageProcessingFailed);
    } finally {
      setUploading(false);
    }
  }

  async function importTheme(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const imported =
        file.size <= 100 * 1024
          ? (await import('@/lib/signup-theme-json')).parseSignupThemeJson(await file.text())
          : null;
      if (!imported) {
        setNotice(text.invalidTheme);
        return;
      }
      setTheme(imported);
      setNotice(null);
    } catch {
      setNotice(text.invalidTheme);
    } finally {
      setUploading(false);
    }
  }

  function exportTheme() {
    const url = URL.createObjectURL(
      new Blob([`${JSON.stringify(theme, null, 2)}\n`], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'signup-theme.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,1fr)]">
      <form onSubmit={submit} className="min-w-0 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">{text.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{text.description}</p>
        </div>

        <fieldset disabled={saving || uploading} className="min-w-0 space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{text.startingPoint}</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['classic', text.classic],
                  ['boho-christmas', text.christmas],
                  ['dark', text.dark],
                  ['custom', text.custom],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="cursor-pointer rounded-lg border border-surface-sunk px-3 py-2 text-sm"
                >
                  <input
                    className="mr-2"
                    type="radio"
                    name="theme-preset"
                    checked={value === (typeof theme === 'string' ? theme : 'custom')}
                    onChange={() => {
                      setTheme(value === 'custom' ? customizeSignupTheme(theme) : value);
                      setNotice(null);
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="font-medium">
              {text.importTheme}
              <input
                type="file"
                accept=".json,application/json"
                onChange={importTheme}
                className="block"
              />
            </label>
            <button
              type="button"
              onClick={exportTheme}
              disabled={!readable}
              aria-describedby={!readable ? `${id}-contrast-warning` : undefined}
              className="min-h-11 rounded-lg border border-surface-sunk px-4 disabled:opacity-60"
            >
              {text.exportTheme}
            </button>
          </div>

          {custom && (
            <>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{text.colors}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {COLOR_FIELDS.map((field) => (
                    <div key={field} className="min-w-0 text-sm font-medium">
                      <label htmlFor={`${id}-${field}`}>{text[field]}</label>
                      <span className="mt-1 flex gap-2">
                        <input
                          id={`${id}-${field}`}
                          type="color"
                          value={custom[field]}
                          onChange={(event) => update({ [field]: event.target.value })}
                          className="h-11 w-12 shrink-0 rounded border border-surface-sunk"
                        />
                        <input
                          key={custom[field]}
                          aria-label={text.hex[field]}
                          defaultValue={custom[field]}
                          required
                          pattern="#[0-9A-Fa-f]{6}"
                          onChange={(event) => {
                            if (
                              event.target.validity.valid &&
                              /^#[a-f0-9]{6}$/i.test(event.target.value)
                            )
                              update({ [field]: event.target.value });
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-surface-sunk px-3"
                        />
                      </span>
                    </div>
                  ))}
                </div>
                {!readable && (
                  <p
                    id={`${id}-contrast-warning`}
                    role="alert"
                    className="mt-3 text-sm font-medium text-danger"
                  >
                    {text.contrastWarning}
                  </p>
                )}
              </fieldset>

              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{text.fonts}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    label={text.headingFont}
                    value={custom.headingFont}
                    options={SIGNUP_THEME_FONTS}
                    labels={text.fontOptions}
                    onChange={(headingFont) => update({ headingFont })}
                  />
                  <Select
                    label={text.bodyFont}
                    value={custom.bodyFont}
                    options={SIGNUP_THEME_FONTS}
                    labels={text.fontOptions}
                    onChange={(bodyFont) => update({ bodyFont })}
                  />
                </div>
                <p className="mt-2 text-xs text-ink-muted">{text.fontNote}</p>
              </fieldset>

              <div className="grid gap-3 sm:grid-cols-3">
                <Select
                  label={text.pattern}
                  value={custom.pattern}
                  options={SIGNUP_THEME_PATTERNS}
                  labels={text.patternOptions}
                  onChange={(pattern) => update({ pattern })}
                />
                <Select
                  label={text.corners}
                  value={custom.corners}
                  options={SIGNUP_THEME_CORNERS}
                  labels={text.cornerOptions}
                  onChange={(corners) => update({ corners })}
                />
                <Select
                  label={text.ornament}
                  value={custom.ornament}
                  options={SIGNUP_THEME_ORNAMENTS}
                  labels={text.ornamentOptions}
                  onChange={(ornament) => update({ ornament })}
                />
              </div>

              <div>
                <h2 className="mb-2 text-sm font-semibold">{text.banner}</h2>
                <label className="block text-sm font-semibold">
                  {text.uploadBanner}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={upload}
                    className="mt-2 block w-full text-sm"
                  />
                </label>
                <p className="mt-1 text-xs text-ink-muted">{text.bannerNote}</p>
                {custom.banner && (
                  <button
                    type="button"
                    onClick={() => update({ banner: null })}
                    className="mt-2 text-sm font-medium text-danger underline"
                  >
                    {text.removeBanner}
                  </button>
                )}
              </div>
            </>
          )}
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving || uploading || !readable}
            className="min-h-11 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? text.saving : text.save}
          </button>
          <button
            type="button"
            disabled={saving || uploading}
            onClick={() => {
              setTheme(savedTheme);
              setNotice(null);
            }}
            className="min-h-11 rounded-lg border border-surface-sunk px-4 py-2 text-sm font-medium"
          >
            {text.reset}
          </button>
          {notice && (
            <p role={notice === 'saved' ? 'status' : 'alert'} className="text-sm">
              {notice === 'saved' ? text.saved : notice}
            </p>
          )}
        </div>
      </form>

      <section
        aria-labelledby={`${id}-preview`}
        className="min-w-0 lg:sticky lg:top-6 lg:self-start"
      >
        <h2 id={`${id}-preview`} className="mb-2 text-sm font-semibold">
          {text.preview}
        </h2>
        <div
          {...themeScope(theme)}
          className="signup-preview signup-sheet space-y-5 overflow-hidden rounded-xl border border-surface-sunk bg-surface p-5 text-ink shadow-sm sm:p-7"
        >
          <header className="signup-heading">
            <ThemeHeadingArt theme={theme} />
            <h3 className="text-2xl font-semibold [overflow-wrap:anywhere]">{title}</h3>
          </header>
          <div className="signup-slot-group">
            <h3 className="signup-sample-group mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {text.previewGroup}
            </h3>
            <ul className="overflow-hidden rounded-2xl border border-surface-sunk bg-white">
              <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
                <span className="text-sm">{text.previewStatus}</span>
                <span className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">
                  {text.previewCta}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

function Select<T extends string>({
  label,
  value,
  options,
  labels,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
}) {
  return (
    <label className="text-sm font-medium">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="mt-1 block w-full rounded-lg border border-surface-sunk bg-white px-3 py-2"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </label>
  );
}
