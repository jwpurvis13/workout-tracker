import { devices, expect, test } from '@playwright/test';

test.use({ ...devices['Pixel 7'] });

test('MAXBUILT: exercises prefilled in source order; add, change and remove', async ({ page }) => {
  await page.goto('/#/log/maxbuilt/w7d3');
  const titles = page.locator('article.exercise h3');
  await expect(titles).toHaveCount(7);
  await expect(titles.first()).toHaveText('Bent Over Fly');

  await page.getByLabel('Change Pullovers').selectOption('Bench Press');
  const bench = page.getByRole('article', { name: 'Bench Press', exact: true });
  await expect(bench.getByLabel('Set 1 target')).toHaveText('18');
  await expect(bench.getByLabel('Set 3 target')).toHaveText('8');
  await expect(titles.nth(4)).toHaveText('Bench Press');

  await page.getByRole('button', { name: 'Remove Hip Fly' }).click();
  await page.getByRole('button', { name: '+ Add exercise' }).click();
  await expect(page.getByText('Suggested from Back')).toBeVisible();
  await page.getByRole('button', { name: 'Browse full library' }).click();
  await page.getByRole('button', { name: '+ Incline Press' }).click();
  const added = page.getByRole('article', { name: 'Incline Press', exact: true });
  await expect(added.locator('.set-row')).toHaveCount(4);
  await expect(added.getByLabel('Set 1 target')).toHaveText('—');
  await expect(added.getByRole('button', { name: '+ Add set' })).toBeVisible();
  await expect(titles).toHaveCount(7);

  await page.reload();
  await expect(page.getByRole('article', { name: 'Hip Fly' })).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Incline Press', exact: true })).toBeVisible();
});

test('LIIFT MORE: defaults follow the tracker week', async ({ page }) => {
  await page.goto('/#/log/liift-more/w2d1');
  const titles = page.locator('article.exercise h3');
  await expect(titles).toHaveText([
    'Flat Bench Fly', 'Flat Bench Rotating Press', 'Incline Bench Rotating Press', 'Incline Bench Neutral Press',
    'Supine Curl (seated or standing)', 'Hammer Curl (seated or standing)', 'Wide Curl (seated or standing)', 'Standing Rotating Curl',
  ]);
  await expect(page.getByRole('article', { name: 'Flat Bench Fly', exact: true }).locator('.set-row')).toHaveCount(3);
});
