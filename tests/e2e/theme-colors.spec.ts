import { readFile } from 'node:fs/promises';
import { createElement, type HTMLAttributes } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { expect, test } from '@playwright/test';
import { SignupThemeSchema } from '../../src/lib/signup-theme-schema';
import { customizeSignupTheme, themeContrast } from '../../src/lib/signup-theme';
import { themeScope } from '../../src/lib/signup-theme-style';

test('custom participant controls stay readable on extreme palettes', async ({ page }) => {
  const css = await readFile('src/app/globals.css', 'utf8');
  const styles = await postcss([tailwindcss('./tailwind.config.ts')]).process(css, {
    from: 'src/app/globals.css',
  });
  const editForm = await readFile('src/app/s/[slug]/c/[id]/edit-form.tsx', 'utf8');
  const fields = await readFile('src/app/s/[slug]/participant-fields.tsx', 'utf8');
  const fieldClass = fields.match(/const INPUT_CLASS\s*=\s*'([^']+)'/)?.[1];
  const dangerClass = editForm.match(/className="([^"]*\bbg-danger px-[^"]*text-white[^"]*)"/)?.[1];
  const brandClass = editForm.match(/className="([^"]*\bbg-brand px-[^"]*text-white[^"]*)"/)?.[1];
  expect(dangerClass).toBeTruthy();
  expect(brandClass).toBeTruthy();
  expect(fieldClass).toBeTruthy();

  for (const dark of [false, true]) {
    const theme = SignupThemeSchema.parse({
      ...customizeSignupTheme('classic'),
      background: dark ? '#000000' : '#ffffff',
      surface: dark ? '#000000' : '#ffffff',
      text: dark ? '#ffffff' : '#000000',
      accent: dark ? '#000000' : '#ffffff',
      pattern: 'dots',
    });
    const markup = renderToStaticMarkup(
      createElement(
        'div',
        themeScope(theme) as HTMLAttributes<HTMLDivElement>,
        createElement('div', { className: 'bg-white' }, [
          createElement('input', {
            key: 'field',
            'aria-label': 'Notes',
            className: fieldClass,
            placeholder: 'Optional',
          }),
          createElement('button', { key: 'danger', className: dangerClass }, 'Cancel spot'),
          createElement('button', { key: 'brand', className: brandClass }, 'Save'),
        ]),
      ),
    );
    await page.setContent(
      `<style>${styles.css}\n* { transition: none !important }</style>${markup}`,
    );

    const field = page.getByLabel('Notes');
    const colors = async (selector: string, pseudo?: string) =>
      page.locator(selector).evaluate((element, pseudoElement) => {
        const style = getComputedStyle(element, pseudoElement);
        return {
          color: style.color,
          background: style.backgroundColor,
          border: style.borderTopColor,
        };
      }, pseudo);
    const rgb = (color: string) => color.match(/\d+/g)!.slice(0, 3).map(Number);
    const contrast = (a: string, b: string) => themeContrast(rgb(a), rgb(b));
    const input = await colors('input');
    expect(contrast(input.color, input.background)).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast((await colors('input', '::placeholder')).color, input.background),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrast(input.border, input.background)).toBeGreaterThanOrEqual(3);
    await field.focus();
    expect(contrast((await colors('input')).border, input.background)).toBeGreaterThanOrEqual(3);
    await page.keyboard.press('Tab');
    const focusOutline = await page
      .getByRole('button', { name: 'Cancel spot' })
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return { color: style.outlineColor, style: style.outlineStyle, width: style.outlineWidth };
      });
    expect(focusOutline.style).toBe('solid');
    expect(parseFloat(focusOutline.width)).toBeGreaterThan(0);
    expect(contrast(focusOutline.color, input.background)).toBeGreaterThanOrEqual(3);
    const evidence: string[] = [];
    for (const name of ['Cancel spot', 'Save']) {
      const button = page.getByRole('button', { name });
      const selector = name === 'Save' ? 'button.bg-brand' : 'button.bg-danger';
      for (const state of ['normal', 'hover', 'focus'] as const) {
        if (state === 'hover') await button.hover();
        if (state === 'focus') {
          await page.mouse.move(0, 0);
          await button.focus();
        }
        const style = await colors(selector);
        expect(contrast(style.color, style.background), `${name} ${state}`).toBeGreaterThanOrEqual(
          4.5,
        );
        evidence.push(`${name} ${state}: ${style.color} on ${style.background}`);
      }
    }
    console.log(
      `${dark ? 'dark' : 'light'} input: ${input.color} on ${input.background}, border ${input.border}; ${evidence.join('; ')}`,
    );
  }
});

test('bundled fonts load and change the preview heading and body', async ({ page }) => {
  const css = await readFile('src/app/globals.css', 'utf8');
  const styles = await postcss([tailwindcss('./tailwind.config.ts')]).process(css, {
    from: 'src/app/globals.css',
  });
  await page.route('http://theme.test/fonts/theme/*', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    await route.fulfill({
      body: await readFile(`public/fonts/theme/${name}`),
      contentType: 'font/ttf',
    });
  });
  await page.route('http://theme.test/', (route) => route.fulfill({ body: '' }));
  await page.goto('http://theme.test/');
  const widths = new Set<number>();
  for (const font of ['humanist', 'geometric', 'oldstyle', 'slab'] as const) {
    const theme = { ...customizeSignupTheme('classic'), headingFont: font, bodyFont: font };
    const markup = renderToStaticMarkup(
      createElement(
        'div',
        themeScope(theme) as HTMLAttributes<HTMLDivElement>,
        createElement(
          'header',
          { className: 'signup-heading' },
          createElement('h3', null, 'Preview'),
        ),
        createElement('span', null, 'Swedish Åäö German ß and a sample of this font'),
      ),
    );
    await page.setContent(`<style>${styles.css}</style>${markup}`);
    const heading = page.locator('h3');
    const body = page.locator('span');
    const family = await heading.evaluate((element) => getComputedStyle(element).fontFamily);
    expect(await body.evaluate((element) => getComputedStyle(element).fontFamily)).toBe(family);
    await page.evaluate(async (fontFamily) => {
      await document.fonts.load(`400 16px ${fontFamily}`, 'Åäö ß');
      await document.fonts.ready;
    }, family);
    expect(
      await page.evaluate(
        (fontFamily) => document.fonts.check(`400 16px ${fontFamily}`, 'Åäö ß'),
        family,
      ),
    ).toBe(true);
    widths.add(
      await body.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect().width;
      }),
    );
  }
  expect(widths.size).toBe(4);
});
