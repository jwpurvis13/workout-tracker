import { devices, expect, test, type Browser, type Page } from '@playwright/test';
import fs from 'node:fs';

const shots = 'test-results/screens';
fs.mkdirSync(shots, { recursive: true });

function acceptDialogs(page: Page) {
  page.on('dialog', (d) => d.accept());
}

async function setRow(page: Page, exercise: string, set: number, reps: string, weight: string) {
  const card = page.getByRole('article', { name: exercise, exact: true });
  await card.getByLabel(`Set ${set} reps`).fill(reps);
  await card.getByLabel(new RegExp(`^Set ${set} weight`)).fill(weight);
}

test.describe.configure({ mode: 'serial' });

const mobile = { ...devices['Pixel 7'], baseURL: 'http://localhost:5173' };
let page: Page;
let browser: Browser;
test.beforeAll(async ({ browser: b }) => {
  browser = b;
  page = await (await b.newContext(mobile)).newPage();
  acceptDialogs(page);
});
test.afterAll(async () => { await page.context().close(); });

test('LIIFT MORE: choose exercises, add/remove rows, draft survives refresh, finish checks off only that day', async () => {
  await page.goto('/');
  await page.getByTestId('program-card-liift-more').click();
  await expect(page.getByTestId('next-day')).toContainText('LIFT: Chest & Biceps');
  await page.getByTestId('next-day').getByRole('button', { name: 'Log this workout' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('LIFT: Chest & Biceps');
  await page.getByLabel('Date trained').fill('2026-12-01');
  await expect(page.locator('article.exercise h3')).toHaveText([
    'Flat Bench Press', 'Flat Bench Neutral Press', 'Incline Bench Press', 'Incline Bench Fly',
    'Supine Curl (seated or standing)', 'Hammer Curl (seated or standing)', 'Wide Curl (seated or standing)', 'Seated Iso Curl (R&L)',
  ]);
  await page.getByRole('button', { name: '+ Add exercise' }).click();
  await expect(page.getByText('Suggested from Chest, Biceps')).toBeVisible();
  await expect(page.getByRole('button', { name: '✓ Flat Bench Press' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '+ Seated Lateral Raise' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Browse full library' }).click();
  await page.getByRole('button', { name: '+ Seated Lateral Raise' }).click();
  await page.getByRole('button', { name: 'Hide exercises' }).click();
  await page.getByLabel('Change Incline Bench Fly').selectOption('Flat Bench Fly');
  await expect(page.getByRole('article', { name: 'Flat Bench Fly', exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Incline Bench Fly', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove Wide Curl (seated or standing)' }).click();

  const press = page.getByRole('article', { name: 'Flat Bench Press', exact: true });
  await expect(press.locator('.set-row')).toHaveCount(3);
  await expect(press.getByLabel('Set 1 target')).toHaveText('—');
  await expect(press.getByText('Weight: lb per dumbbell')).toBeVisible();
  await press.getByRole('button', { name: '+ Add set' }).click();
  await expect(press.locator('.set-row')).toHaveCount(4);
  await setRow(page, 'Flat Bench Press', 1, '12', '30');
  await setRow(page, 'Flat Bench Press', 2, '10', '35');
  await setRow(page, 'Flat Bench Press', 3, '8', '35');
  await press.getByRole('button', { name: 'Remove set 4' }).click();
  await expect(press.locator('.set-row')).toHaveCount(3);
  await setRow(page, 'Hammer Curl (seated or standing)', 1, '12', '20');
  await page.getByRole('button', { name: 'Remove Seated Lateral Raise' }).click();
  await page.screenshot({ path: `${shots}/01-liift-log.png`, fullPage: true });

  await page.reload();
  await expect(page.getByLabel('Date trained')).toHaveValue('2026-12-01');
  await expect(page.getByRole('article', { name: 'Flat Bench Press', exact: true }).getByLabel('Set 2 reps')).toHaveValue('10');
  await expect(page.getByRole('article', { name: 'Seated Lateral Raise' })).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Flat Bench Fly', exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Wide Curl (seated or standing)' })).toHaveCount(0);
  await expect(page.getByText('4 sets logged')).toBeVisible();

  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByTestId('program-card-liift-more')).toContainText('1/40 workouts done');
  await expect(page.getByTestId('day-liift-more-w1d1')).toContainText('✓ Dec 1, 2026');
  await expect(page.getByTestId('next-day')).toContainText('LIFT/HIIT: Quads & Calves');
  await expect(page.getByTestId('program-card-maxbuilt')).toContainText('0/45 workouts done');
});

test('MAXBUILT Phase 3: 18/18/8/8 targets, fewer reps preserved, last sets + copy, edit from History', async () => {
  await page.goto('/');
  await page.getByTestId('program-card-maxbuilt').click();
  await page.getByTestId('day-maxbuilt-w7d1').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chest 3');
  await expect(page.getByText('Phase 3: Maximum Growth')).toBeVisible();
  const names = await page.getByRole('article').locator('h3').allTextContents();
  expect(names).toEqual(['Pullover', 'Incline Press', 'Flat Bench Fly', 'Rotating Press', 'Crush Press']);
  const pullover = page.getByRole('article', { name: 'Pullover', exact: true });
  for (const [set, target] of [[1, '18'], [2, '18'], [3, '8'], [4, '8']]) {
    await expect(pullover.getByLabel(`Set ${set} target`)).toHaveText(target as string);
    await expect(pullover.getByLabel(`Set ${set} reps`)).toHaveValue('');
  }
  await page.getByLabel('Date trained').fill('2026-12-03');
  await setRow(page, 'Pullover', 1, '18', '25');
  await setRow(page, 'Pullover', 2, '18', '25');
  await setRow(page, 'Pullover', 3, '6', '35');
  await setRow(page, 'Pullover', 4, '8', '30');
  await setRow(page, 'Incline Press', 1, '18', '30');
  await page.screenshot({ path: `${shots}/02-maxbuilt-log.png`, fullPage: true });
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByTestId('day-maxbuilt-w7d1')).toContainText('✓ Dec 3, 2026');
  await expect(page.getByTestId('program-card-maxbuilt')).toContainText('1/45 workouts done');
  await expect(page.getByTestId('next-day')).toContainText('Chest 1');

  await page.getByRole('link', { name: 'History' }).click();
  const item = page.getByRole('article', { name: /MAXBUILT Chest 3/ });
  await item.locator('summary').click();
  await expect(item).toContainText('S3 35 lb × 6 (target 8)');
  await expect(item).toContainText('5 sets · 2 exercises');

  // Week 8 Chest 3 shows last sets and copies a prior weight
  await page.goto('/#/log/maxbuilt/w8d1');
  const next = page.getByRole('article', { name: 'Pullover', exact: true });
  await expect(next.getByTestId('last-sets')).toContainText('25 lb × 18, 25 lb × 18, 35 lb × 6, 30 lb × 8');
  await next.getByRole('button', { name: 'Copy 35 lb to set 3' }).click();
  await expect(next.getByLabel(/^Set 3 weight/)).toHaveValue('35');
  await expect(next.getByLabel('Set 3 reps')).toHaveValue('');
  await page.screenshot({ path: `${shots}/03-maxbuilt-last-sets.png`, fullPage: true });
  await page.getByRole('button', { name: 'Discard draft' }).click();

  // Correct the completed log from History
  await page.getByRole('link', { name: 'History' }).click();
  await page.getByRole('article', { name: /MAXBUILT Chest 3/ }).getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('article', { name: 'Pullover', exact: true });
  await expect(edit.getByLabel('Set 3 reps')).toHaveValue('6');
  await edit.getByLabel('Set 4 reps').fill('7');
  await page.getByRole('button', { name: 'Save changes' }).click();
  const fixed = page.getByRole('article', { name: /MAXBUILT Chest 3/ });
  await fixed.locator('summary').click();
  await expect(fixed).toContainText('S3 35 lb × 6 (target 8)');
  await expect(fixed).toContainText('S4 30 lb × 7 (target 8)');
});

test('switching programs keeps both histories; Progress shows heaviest set per session', async () => {
  await page.goto('/');
  await page.getByTestId('program-card-liift-more').click();
  await expect(page.getByTestId('day-liift-more-w1d1')).toContainText('✓');
  await page.getByTestId('program-card-maxbuilt').click();
  await expect(page.getByTestId('day-maxbuilt-w7d1')).toContainText('✓');
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.locator('.history-item')).toHaveCount(2);
  await expect(page.getByRole('article', { name: /LIIFT MORE LIFT: Chest & Biceps 2026-12-01/ })).toBeVisible();
  await page.screenshot({ path: `${shots}/04-history.png`, fullPage: true });

  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByTestId('completion-maxbuilt-w7')).toHaveText('1/5');
  await expect(page.getByTestId('completion-liift-more-w1')).toHaveText('1/5');
  await page.getByLabel('Program', { exact: true }).selectOption({ label: 'MAXBUILT' });
  await page.getByLabel('Exercise').selectOption({ label: 'Pullover' });
  await page.getByLabel('Chart set').selectOption({ label: 'Heaviest set per session' });
  await expect(page.locator('.history-table tbody tr')).toHaveCount(1);
  await expect(page.locator('.history-table')).toContainText('35 lb × 6');
  await expect(page.locator('.history-table')).toContainText('MAXBUILT');
  await page.getByLabel('Program', { exact: true }).selectOption({ label: 'LIIFT MORE' });
  await page.getByLabel('Exercise').selectOption({ label: 'Flat Bench Press' });
  await page.getByLabel('Chart set').selectOption({ label: 'Heaviest set per session' });
  await expect(page.locator('.history-table')).toContainText('LIIFT MORE');
  await expect(page.locator('.history-table')).toContainText('35 lb × 10');
  await page.screenshot({ path: `${shots}/05-progress.png`, fullPage: true });
});

test('backup exported here restores in a fresh browser', async () => {
  await page.goto('/#/history');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const file = `${shots}/backup.json`;
  await (await download).saveAs(file);

  const fresh = await browser.newContext(mobile);
  const p2 = await fresh.newPage();
  acceptDialogs(p2);
  await p2.goto('/#/history');
  await expect(p2.getByText('No workouts logged yet.')).toBeVisible();
  await p2.getByLabel('Restore backup file').setInputFiles(file);
  await expect(p2.getByText('Restored 2 workouts.')).toBeVisible();
  await expect(p2.locator('.history-item')).toHaveCount(2);
  const restored = p2.getByRole('article', { name: /MAXBUILT Chest 3/ });
  await restored.locator('summary').click();
  await expect(restored).toContainText('S3 35 lb × 6 (target 8)');
  await p2.getByRole('link', { name: 'Programs' }).click();
  await expect(p2.getByTestId('program-card-liift-more')).toContainText('1/40 workouts done');
  await expect(p2.getByTestId('program-card-maxbuilt')).toContainText('1/45 workouts done');
  await fresh.close();
});
