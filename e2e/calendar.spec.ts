import { devices, expect, test } from '@playwright/test';

const dir = process.env.SHOT_DIR ?? 'test-results/screens/visual';
test.use({ ...devices['Pixel 7'] });

async function shot(page: import('@playwright/test').Page, path: string) {
  await page.addStyleTag({ content: '.tabbar{display:none}' });
  await page.waitForTimeout(200);
  await page.screenshot({ path, fullPage: true });
  await page.addStyleTag({ content: '.tabbar{display:grid}' });
}

test('calendar view shows both programs in app styling and opens a day', async ({ page }) => {
  await page.goto('/#/programs');
  await page.getByRole('link', { name: 'Full calendar view' }).click();
  await page.getByRole('button', { name: 'LIIFT MORE', exact: true }).click();
  const liift = page.getByTestId('calendar-liift-more');
  await expect(liift.getByRole('rowheader')).toHaveCount(8);
  await expect(liift.getByRole('cell', { name: /Week 1 Day 1: LIFT Chest & Biceps/ })).toBeVisible();
  await expect(liift).toContainText('Take your BEFORE photos');
  await expect(liift).not.toContainText('BODi');
  await shot(page, `${dir}/calendar-liift.png`);

  await page.getByRole('button', { name: 'MAXBUILT', exact: true }).click();
  const max = page.getByTestId('calendar-maxbuilt');
  await expect(max.getByRole('rowheader')).toHaveCount(9);
  await expect(max).toContainText('Phase 3: Maximum Growth');
  await expect(max.getByRole('cell', { name: /Week 7 Monday: Chest 3/ })).toBeVisible();
  await shot(page, `${dir}/calendar-maxbuilt.png`);

  await max.getByRole('cell', { name: /Week 7 Monday: Chest 3/ }).click();
  await expect(page).toHaveURL(/#\/log\/maxbuilt\/w7d1$/);
  await expect(page.getByRole('heading', { name: 'Chest 3' })).toBeVisible();
  await page.getByRole('link', { name: 'Calendar' }).click();
  await expect(page.getByTestId('calendar-maxbuilt')).toBeVisible();
});
