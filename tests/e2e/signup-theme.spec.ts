import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loginAsSeededOrganizer } from './helpers/auth';
import { createPublishedSignup } from './helpers/signups';

for (const width of [390, 1280]) {
  test(`a saved theme follows preview, groups and participant dialogs at ${width}px`, async ({
    page,
    context,
    browser,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await loginAsSeededOrganizer(context);
    const signup = await createPublishedSignup(page.request, {
      title: 'A very merry gathering',
      slot: { values: { what: 'Gingerbread cookies', date: '2030-12-21' }, capacity: 4 },
    });

    await page.goto(`/app/signups/${signup.id}/settings`);
    await expect(page.getByRole('radio', { name: 'Classic', exact: true })).toBeChecked();
    await page.getByRole('radio', { name: 'Boho Christmas', exact: true }).check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Saved');
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Boho Christmas', exact: true })).toBeChecked();
    const grouped = await page.request.patch(`/api/signups/${signup.id}`, {
      data: { settings: { groupByFieldRefs: ['date'] } },
    });
    expect(grouped.ok(), await grouped.text()).toBe(true);

    await page.goto(`/app/signups/${signup.id}/preview`);
    await expect(page.locator('.signup-sheet')).toHaveAttribute(
      'data-signup-theme',
      'boho-christmas',
    );
    await expect(page.locator('.christmas-sprig')).toBeVisible();

    const visitor = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      const publicPage = await visitor.newPage();
      await publicPage.goto(new URL(`/s/${signup.slug}`, page.url()).href);
      await expect(publicPage.locator('html')).toHaveAttribute(
        'data-signup-theme',
        'boho-christmas',
      );
      await expect(publicPage.locator('.signup-slot-group > h2').first()).toBeVisible();
      expect(
        await publicPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
      await testInfo.attach(`boho-christmas-${width}`, {
        body: await publicPage.screenshot({ fullPage: true }),
        contentType: 'image/png',
      });
      await publicPage
        .locator('li')
        .filter({ hasText: 'Gingerbread cookies' })
        .getByRole('button', { name: /Sign up/ })
        .click();
      await expect(publicPage.getByRole('dialog')).toBeVisible();
      await expect(
        publicPage.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }),
      ).toHaveCSS('background-color', 'rgb(57, 98, 79)');
      const results = await new AxeBuilder({ page: publicPage })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);

      await publicPage.goto(new URL(`/s/${signup.slug}/unsubscribe`, page.url()).href);
      await expect(publicPage.locator('html')).toHaveAttribute(
        'data-signup-theme',
        'boho-christmas',
      );
    } finally {
      await visitor.close();
    }

    await page.goto(`/app/signups/${signup.id}/settings`);
    await page.getByRole('radio', { name: 'Classic', exact: true }).check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Saved');
    await page.goto(`/s/${signup.slug}`);
    await expect(page.locator('html')).toHaveAttribute('data-signup-theme', 'classic');
    await expect(page.locator('.christmas-sprig')).toHaveCount(0);
  });
}

test('a custom design and banner survive reload and appear on the shared link', async ({
  page,
  context,
  browser,
}) => {
  await loginAsSeededOrganizer(context);
  const signup = await createPublishedSignup(page.request, {
    title: 'Community garden party',
    slot: { values: { what: 'Plant flowers', date: '2030-06-19' }, capacity: 4 },
  });
  await page.goto(`/app/signups/${signup.id}/settings`);
  await page.getByRole('link', { name: 'Theme designer', exact: true }).click();
  await page.getByRole('radio', { name: 'Custom theme', exact: true }).check();
  await page.getByRole('textbox', { name: 'Text color (hex code)', exact: true }).fill('#ffffff');
  await expect(page.getByRole('alert')).toContainText('more contrast');
  await expect(page.getByRole('button', { name: 'Save theme' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Text color (hex code)', exact: true }).fill('#18261f');
  await page.getByRole('textbox', { name: 'Accent color (hex code)', exact: true }).fill('#39624f');
  await page.getByLabel('Heading font').selectOption('serif');
  await page.getByLabel('Background pattern').selectOption('grid');
  await page.getByLabel('Decoration').selectOption('hearts');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 40;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#dec592';
    ctx.fillRect(0, 0, 120, 40);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByLabel('Choose a picture').setInputFiles({
    name: 'garden.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await expect(page.locator('.signup-heading-banner')).toBeVisible();
  await page.getByRole('button', { name: 'Save theme' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Custom theme', exact: true })).toBeChecked();
  await expect(page.getByLabel('Heading font')).toHaveValue('serif');

  const publicPage = await browser.newPage();
  try {
    const publicUrl = new URL(`/s/${signup.slug}`, page.url()).href;
    await publicPage.goto(publicUrl);
    await expect(publicPage.locator('html')).toHaveAttribute('data-theme-pattern', 'grid');
    await expect(publicPage.locator('.signup-heading-banner')).toHaveJSProperty(
      'naturalWidth',
      120,
    );
    await expect(publicPage.locator('.signup-heading-ornament')).toContainText('♥');
    await publicPage.getByRole('button', { name: /Sign up/ }).click();
    await expect(publicPage.getByRole('button', { name: 'Confirm' })).toHaveCSS(
      'background-color',
      'rgb(57, 98, 79)',
    );

    await page.getByRole('button', { name: 'Remove picture' }).click();
    await page.getByRole('button', { name: 'Save theme' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await publicPage.goto(publicUrl);
    await expect(publicPage.locator('.signup-heading-banner')).toHaveCount(0);
    await expect(publicPage.locator('html')).toHaveAttribute('data-signup-theme', 'custom');
  } finally {
    await publicPage.context().close();
  }
});
