import { expect, test } from '@playwright/test';
import { loginAsSeededOrganizer } from './helpers/auth';
import { createPublishedSignup } from './helpers/signups';

test('custom response wording survives reload without changing the answer field', async ({
  page,
  context,
  browser,
}) => {
  await loginAsSeededOrganizer(context);
  const signup = await createPublishedSignup(page.request, {
    title: 'Neighborhood potluck',
    slot: { values: { what: 'Main dish', date: '2030-06-19' }, capacity: 4 },
  });
  await page.goto(`/app/signups/${signup.id}/settings`);
  await page.getByRole('link', { name: 'Customize response dialog', exact: true }).click();
  await page.getByLabel('Instructions', { exact: true }).fill('Tell us what you are bringing.');
  await page.getByLabel('Note field label', { exact: true }).fill('Dish name');
  await page.getByLabel('Example answer', { exact: true }).fill('Potato salad');
  await expect(page.getByLabel('Dish name (optional)', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  await page.reload();
  await expect(page.getByLabel('Note field label', { exact: true })).toHaveValue('Dish name');

  const visitor = await browser.newPage();
  try {
    await visitor.goto(new URL(`/s/${signup.slug}`, page.url()).href);
    await visitor.getByRole('button', { name: /Sign up/ }).click();
    const dialog = visitor.getByRole('dialog');
    await expect(dialog.getByText('Tell us what you are bringing.', { exact: true })).toBeVisible();
    const note = dialog.getByLabel('Dish name (optional)', { exact: true });
    await expect(note).toHaveValue('');
    await expect(note).toHaveAttribute('placeholder', 'Potato salad');
    await dialog.getByLabel('Your name', { exact: true }).fill('Sam Example');
    await dialog.getByLabel('Email', { exact: true }).fill('sam@example.com');
    await note.fill('Vegetable lasagna');
    const submitted = visitor.waitForRequest(
      (request) => request.method() === 'POST' && request.url().includes('/commitments'),
    );
    await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
    expect((await submitted).postDataJSON().notes).toBe('Vegetable lasagna');
  } finally {
    await visitor.context().close();
  }
});
