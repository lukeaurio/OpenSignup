import { existsSync, readFileSync } from 'node:fs';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { themeScope } from '../../lib/signup-theme-style';
import { themeContrast } from '../../lib/signup-theme';

const chromiumPath = process.env.CHROMIUM_PATH ?? chromium.executablePath();
const rail = readFileSync('src/components/build-wysiwyg/EditingRail.tsx', 'utf8').match(
  /<div className="([^"]+)"/,
)![1]!;
const exampleBadge = readFileSync('src/app/(site)/_components/HomeExampleCard.tsx', 'utf8').match(
  /<span className="([^"]+)">\s*\{t\('badge'\)\}\s*<\/span>/,
)![1]!;
const css = readFileSync('src/app/globals.css', 'utf8');
const rgb = (color: string) => color.match(/\d+/g)!.map(Number);

describe.skipIf(!existsSync(chromiumPath))('site and signup theme contrast', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    const output = await postcss([tailwindcss({ config: './tailwind.config.ts' })]).process(css, {
      from: 'src/app/globals.css',
    });
    browser = await chromium.launch({ executablePath: chromiumPath, headless: true });
    page = await browser.newPage();
    await page.setContent(`<style>${output.css}</style>`);
  }, 30000);

  afterAll(async () => {
    await browser?.close();
  });

  it('matches public Classic in dark-site preview and designer scopes', async () => {
    const sample = `<div class="text-ink bg-surface"><span class="text-ink-muted">Text</span>
      <button class="bg-brand text-white">Button</button><input class="bg-white text-ink"></div>`;
    const snapshot = async (mode: 'public' | 'preview' | 'designer') =>
      page.evaluate(
        ({ mode, sample }) => {
          document.documentElement.removeAttribute('data-signup-theme');
          document.documentElement.setAttribute('data-color-mode', 'dark');
          if (mode === 'public')
            document.documentElement.setAttribute('data-signup-theme', 'classic');
          document.body.innerHTML =
            mode === 'public'
              ? `<main class="bg-surface text-ink">${sample}</main>`
              : `<main class="signup-preview ${mode === 'designer' ? 'bg-surface text-ink' : ''}" data-signup-theme="classic">${sample}</main>`;
          return [
            ...document.querySelectorAll('main, main div, main span, main button, main input'),
          ].map((element) => {
            const style = getComputedStyle(element);
            return [style.color, style.backgroundColor, style.colorScheme];
          });
        },
        { mode, sample },
      );
    const publicClassic = await snapshot('public');
    expect(await snapshot('preview')).toEqual(publicClassic);
    expect(await snapshot('designer')).toEqual(publicClassic);
  });

  it('keeps other signup palettes and gives dark success controls readable text', async () => {
    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-signup-theme');
      document.documentElement.setAttribute('data-color-mode', 'dark');
      document.body.innerHTML = `
        <button id="success" class="bg-success text-white">Sent</button>
        <div id="boho" data-signup-theme="boho-christmas" class="text-ink bg-surface"></div>
        <div id="custom" data-signup-theme="custom" style="--signup-ink: 4 5 6; --signup-surface: 200 201 202" class="text-ink bg-surface"></div>`;
    });
    const styles = await page.evaluate(() =>
      ['success', 'boho', 'custom'].map((id) => {
        const style = getComputedStyle(document.getElementById(id)!);
        return [style.color, style.backgroundColor];
      }),
    );
    expect(styles).toEqual([
      ['rgb(13, 17, 23)', 'rgb(100, 210, 145)'],
      ['rgb(57, 55, 47)', 'rgb(255, 250, 240)'],
      ['rgb(4, 5, 6)', 'rgb(200, 201, 202)'],
    ]);
  });

  it('uses a translucent site surface for the editing rail in both modes', async () => {
    const background = async (mode: string) =>
      page.evaluate(
        ({ mode, rail }) => {
          document.documentElement.removeAttribute('data-signup-theme');
          document.documentElement.setAttribute('data-color-mode', mode);
          document.body.innerHTML = `<div class="${rail}"></div>`;
          return getComputedStyle(document.body.firstElementChild!).backgroundColor;
        },
        { mode, rail },
      );
    expect(await background('light')).toBe('rgba(255, 255, 255, 0.95)');
    expect(await background('dark')).toBe('rgba(13, 17, 23, 0.95)');
  });

  it('keeps the Example badge and burgundy accents readable in dark mode', async () => {
    await page.evaluate((badge) => {
      document.documentElement.removeAttribute('data-signup-theme');
      document.documentElement.setAttribute('data-color-mode', 'dark');
      document.body.innerHTML = `<main class="bg-surface-raised">
        <span class="${badge}">Example</span>
        <a class="text-brand hover:text-brand-hover" href="#home">Link</a>
        <button class="bg-brand text-white hover:bg-brand-hover">Continue</button>
      </main>`;
    }, exampleBadge);

    const colors = (selector: string) =>
      page.locator(selector).evaluate((element) => {
        const { color, backgroundColor } = getComputedStyle(element);
        const surface = getComputedStyle(element.parentElement!).backgroundColor;
        return { color, backgroundColor, surface };
      });
    const badge = await colors('main span');
    expect(badge.backgroundColor).toBe('rgb(166, 72, 103)');
    expect(themeContrast(rgb(badge.color), rgb(badge.backgroundColor))).toBeGreaterThanOrEqual(4.5);
    const link = await colors('main a');
    expect(themeContrast(rgb(link.color), rgb(link.surface))).toBeGreaterThanOrEqual(4.5);
    await page.getByRole('button', { name: 'Continue' }).hover();
    const button = await colors('main button');
    expect(button.backgroundColor).not.toBe(badge.backgroundColor);
    expect(themeContrast(rgb(button.color), rgb(button.backgroundColor))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('keeps the signup Dark preset independent of site mode', async () => {
    const scope = themeScope('dark');
    expect(scope['data-signup-theme']).toBe('custom');
    const colors = async (mode: string) =>
      page.evaluate(
        ({ mode, scope }) => {
          document.documentElement.removeAttribute('data-signup-theme');
          document.documentElement.setAttribute('data-color-mode', mode);
          document.body.innerHTML =
            '<div data-signup-theme="custom" class="text-ink bg-surface"></div>';
          const element = document.body.firstElementChild as HTMLElement;
          Object.entries(scope.style ?? {}).forEach(([name, value]) =>
            element.style.setProperty(name, String(value)),
          );
          const style = getComputedStyle(element);
          return [style.color, style.backgroundColor];
        },
        { mode, scope },
      );
    const light = await colors('light');
    expect(light[0]).not.toBe(light[1]);
    expect(scope.style).toMatchObject({ '--signup-brand': '166 72 103' });
    expect(await colors('dark')).toEqual(light);
  });
});
