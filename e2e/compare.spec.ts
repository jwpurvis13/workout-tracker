import { devices, expect, test, type Page } from '@playwright/test';
const shots = 'test-results/screens';
const mobile = { ...devices['Pixel 7'], baseURL: 'http://localhost:5173' };

type Row = [programId: 'liift-more' | 'maxbuilt', dayKey: string, date: string, name: string, sets: [number, number][]];
const seedRows: Row[] = [
  ['liift-more', 'w1d1', '2026-11-02', 'Flat Bench Press', [[45, 8], [45, 8], [45, 8], [45, 8]]],
  ['liift-more', 'w2d1', '2026-11-09', 'Flat Bench Press', [[50, 8], [50, 8], [50, 8], [50, 8]]],
  ['liift-more', 'w3d1', '2026-11-16', 'Flat Bench Press', [[55, 8], [50, 10], [45, 8], [55, 6], [50, 8]]],
  ['maxbuilt', 'w6d1', '2026-11-20', 'Flat Bench Fly', [[30, 12], [30, 12], [40, 12], [35, 12]]],
  ['maxbuilt', 'w7d1', '2026-11-27', 'Flat Bench Fly', [[25, 18], [30, 18], [50, 8], [35, 8]]],
];

/** Builds sessions with the app's own logging functions (loaded from the Vite dev server) and stores them. */
async function seed(p: Page) {
  await p.evaluate(async (rows) => {
    const logic = await import('/src/lib/logic.ts' as string);
    const programs = await import('/src/lib/programs.ts' as string);
    const store = await import('/src/lib/store.ts' as string);
    const sessions = rows.map(([programId, dayKey, date, name, sets]) => {
      const ref = programs.findDay(programs.getProgram(programId), dayKey);
      let draft = logic.newDraft(ref, date);
      if (programId === 'liift-more') draft = { ...draft, exercises: [logic.newExerciseDraft(name, sets.length)] };
      const ex = draft.exercises.find((e: { name: string }) => e.name === name);
      sets.forEach(([w, r], i) => Object.assign(ex.sets[i], { weight: String(w), reps: String(r) }));
      return logic.draftToSession(draft, ref, undefined, new Date(`${date}T18:00:00Z`));
    });
    localStorage.setItem(store.STORAGE_KEY, JSON.stringify({ ...store.emptyState(), sessions }));
  }, seedRows);
}

let page: Page;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext(mobile)).newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto('/');
  await seed(page);
  await page.reload();
});
test.afterAll(async () => { await page.context().close(); });

const row = (n: number) => page.getByTestId(`compare-set-${n}`);
async function expectRow(n: number, label: string, prev: string, cur: string, change?: string) {
  await expect(row(n).locator('.verdict')).toHaveText(label);
  await expect(row(n).getByTestId('previous')).toHaveText(prev);
  await expect(row(n).getByTestId('current')).toHaveText(cur);
  if (change) await expect(row(n).getByTestId('change')).toHaveText(change);
}

async function openExercise(name: string) {
  await page.goto('/#/progress');
  await page.getByLabel('Exercise', { exact: true }).selectOption({ label: name });
}

test('LIIFT MORE: latest vs previous workout, set by set', async () => {
  await openExercise('Flat Bench Press');
  await expect(page.getByLabel('Workout', { exact: true }).locator('option:checked')).toHaveText('Nov 16, 2026 · LIIFT MORE · LIFT: Chest & Biceps');
  await expect(page.getByLabel('Compare with').locator('option:checked')).toHaveText('Nov 9, 2026 · LIIFT MORE · LIFT/HIIT: Chest & Biceps (previous)');
  await expect(page.locator('.compare')).toContainText('Weight in lb per dumbbell');
  await expectRow(1, 'Heavier', '50 lb × 8', '55 lb × 8', '+5 lb · same reps');
  await expectRow(2, 'More reps', '50 lb × 8', '50 lb × 10', 'same weight · +2 reps');
  await expectRow(3, 'Lower this session', '50 lb × 8', '45 lb × 8', '−5 lb · same reps');
  await expectRow(4, 'Mixed', '50 lb × 8', '55 lb × 6', '+5 lb · −2 reps');
  await expectRow(5, 'No comparison', 'not logged', '50 lb × 8');
  await expect(row(5).getByTestId('change')).toHaveCount(0);
  await page.locator('.compare').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -60));
  await page.screenshot({ path: `${shots}/06-compare-liift.png` });
  await page.screenshot({ path: `${shots}/06-compare-liift-full.png`, fullPage: true });
});

test('longer-term comparison against an older workout', async () => {
  await page.getByLabel('Compare with').selectOption({ label: 'Nov 2, 2026 · LIIFT MORE · LIFT: Chest & Biceps' });
  await expectRow(1, 'Heavier', '45 lb × 8', '55 lb × 8', '+10 lb · same reps');
  await expectRow(3, 'Unchanged', '45 lb × 8', '45 lb × 8', 'same weight · same reps');
  await expectRow(4, 'Mixed', '45 lb × 8', '55 lb × 6');
  await page.getByLabel('Workout', { exact: true }).selectOption({ label: 'Nov 9, 2026 · LIIFT MORE · LIFT/HIIT: Chest & Biceps' });
  await expect(page.getByLabel('Compare with').locator('option')).toHaveCount(1);
  await expectRow(1, 'Heavier', '45 lb × 8', '50 lb × 8');
});

test('set selector charts one set position with actual reps; heaviest view kept', async () => {
  await openExercise('Flat Bench Press');
  const chart = page.getByRole('img', { name: 'Logged weight per session' });
  await expect(page.getByLabel('Chart set').locator('option:checked')).toHaveText('Heaviest set per session');
  await expect(chart.locator('.point-label')).toHaveText(['×8', '×8', '×8']);
  await page.getByLabel('Chart set').selectOption({ label: 'Set 2' });
  await expect(chart.locator('.point-label')).toHaveText(['×8', '×8', '×10']);
  await expect(page.locator('.history-table thead')).toContainText('Set 2');
  await expect(page.locator('.history-table tbody tr').first()).toContainText('50 lb × 10');
  await page.getByLabel('Chart set').selectOption({ label: 'Set 5' });
  await expect(chart.locator('.point-label')).toHaveText(['×8']);
  await page.getByLabel('Chart set').selectOption({ label: 'Set 1' });
  await chart.getByRole('button', { name: 'Nov 16, 2026: 55 lb × 8' }).click();
  await expect(page.getByTestId('point-detail')).toContainText('Set 1: 55 lb × 8');
  await chart.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/07-set-chart.png` });
});

test('MAXBUILT rep-target change is labelled as a different rep range, not a decline', async () => {
  await openExercise('Flat Bench Fly');
  await expect(page.getByLabel('Compare with').locator('option:checked')).toHaveText('Nov 20, 2026 · MAXBUILT · Chest 2 (previous)');
  await expectRow(1, 'Mixed', '30 lb × 12', '25 lb × 18');
  await expect(row(1).getByTestId('target-change')).toContainText('Rep target changed 12 → 18');
  await expectRow(2, 'More reps', '30 lb × 12', '30 lb × 18');
  await expectRow(3, 'Mixed', '40 lb × 12', '50 lb × 8', '+10 lb · −4 reps');
  await expect(row(3).getByTestId('target-change')).toContainText('12 → 8');
  await expectRow(4, 'Different rep range', '35 lb × 12', '35 lb × 8');
  await expect(page.locator('.compare .verdict', { hasText: 'Lower this session' })).toHaveCount(0);
  await page.locator('.compare').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/08-compare-maxbuilt.png`, fullPage: true });
});

test('editing past sets updates the comparison and the chart', async () => {
  await page.goto('/#/history');
  await page.getByRole('article', { name: /LIIFT MORE .* 2026-11-09/ }).getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('article', { name: 'Flat Bench Press', exact: true }).getByLabel(/^Set 1 weight/).fill('55');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('article', { name: /LIIFT MORE .* 2026-11-16/ }).getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('article', { name: 'Flat Bench Press', exact: true }).getByLabel('Set 3 reps').fill('9');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await openExercise('Flat Bench Press');
  await expectRow(1, 'Unchanged', '55 lb × 8', '55 lb × 8');
  await expectRow(3, 'Mixed', '50 lb × 8', '45 lb × 9', '−5 lb · +1 rep');
  const chart = page.getByRole('img', { name: 'Logged weight per session' });
  await page.getByLabel('Chart set').selectOption({ label: 'Set 1' });
  await expect(chart.getByRole('button', { name: 'Nov 9, 2026: 55 lb × 8' })).toBeVisible();
  await page.getByLabel('Chart set').selectOption({ label: 'Set 3' });
  await expect(chart.locator('.point-label')).toHaveText(['×8', '×8', '×9']);
  await expect(page.locator('.history-table tbody tr').first()).toContainText('45 lb × 9');
});
