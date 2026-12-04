import { devices, expect, test, type Page } from '@playwright/test';
const shots = 'test-results/screens';
const mobile = { ...devices['Pixel 7'], baseURL: 'http://localhost:5173' };

type Row = [programId: 'liift-more' | 'maxbuilt', dayKey: string, date: string, name: string, sets: [number | null, number][]];
const seedRows: Row[] = [
  ['liift-more', 'w1d1', '2026-11-02', 'Flat Bench Press', [[45, 8], [45, 8], [45, 8], [45, 8]]],
  ['liift-more', 'w2d1', '2026-11-09', 'Flat Bench Press', [[50, 8], [50, 8], [50, 8], [50, 8]]],
  ['liift-more', 'w3d1', '2026-11-16', 'Flat Bench Press', [[55, 8], [50, 10], [45, 8], [55, 6], [50, 8]]],
  ['liift-more', 'w1d3', '2026-11-04', 'Hammer Curl', [[50, 10], [30, 10]]],
  ['liift-more', 'w2d3', '2026-11-11', 'Hammer Curl', [[55, 8], [35, 10]]],
  ['liift-more', 'w3d3', '2026-11-18', 'Hammer Curl', [[45, 12]]],
  ['liift-more', 'w4d3', '2026-11-25', 'Hammer Curl', [[50, 10], [30, 12]]],
  ['liift-more', 'w4d1', '2026-11-23', 'Bench Dip', [[null, 15], [null, 12]]],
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
      sets.forEach(([w, r], i) => Object.assign(ex.sets[i], { weight: w == null ? '' : String(w), reps: String(r) }));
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

async function openExercise(name: string, program = 'LIIFT MORE') {
  await page.goto('/#/progress');
  await page.getByLabel('Program', { exact: true }).selectOption({ label: program });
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

const chart = () => page.getByRole('img', { name: 'Weight change (%) per session' });

test('weight change (%) chart: 50 → 55 → 45 lb plots 0%, +10%, −10%; Set 2 uses its own baseline', async () => {
  await openExercise('Hammer Curl');
  await expect(page.getByLabel('Chart set').locator('option:checked')).toHaveText('Set 1');
  await expect(chart().locator('.axis-title')).toHaveText('Weight change (%)');
  await expect(page.getByTestId('baseline')).toHaveText('Baseline (0%): Set 1 50 lb per dumbbell on Nov 4, 2026');
  await expect(chart().locator('.point-label')).toHaveText(['0%', '+10%', '−10%', '0%']);
  const y = async (name: string) => Number(await chart().getByRole('button', { name }).locator('circle').first().getAttribute('cy'));
  const zero = Number(await chart().locator('line.zero').getAttribute('y1'));
  expect(await y('Nov 4, 2026: 0%, 50 lb × 10')).toBe(zero);
  expect(await y('Nov 11, 2026: +10%, 55 lb × 8')).toBeLessThan(zero);
  expect(await y('Nov 18, 2026: −10%, 45 lb × 12')).toBeGreaterThan(zero);

  await chart().getByRole('button', { name: /Nov 11, 2026/ }).click();
  const detail = page.getByTestId('point-detail');
  await expect(detail).toContainText('Nov 11, 2026');
  await expect(detail).toContainText('Baseline50 lb per dumbbell (Nov 4, 2026)');
  await expect(detail).toContainText('Actual55 lb per dumbbell × 8 reps');
  await expect(detail).toContainText('Change+10%');
  await chart().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 120));
  await page.screenshot({ path: `${shots}/09-percent-set1.png` });

  await page.getByLabel('Chart set').selectOption({ label: 'Set 2' });
  await expect(page.getByTestId('baseline')).toHaveText('Baseline (0%): Set 2 30 lb per dumbbell on Nov 4, 2026');
  await expect(chart().locator('.point-label')).toHaveText(['0%', '+16.7%', '0%']);
  // Nov 18 has no Set 2: the line is split into two segments around the gap.
  await expect(chart().locator('polyline')).toHaveCount(1);
  await expect(chart().getByRole('button', { name: /Nov 18/ })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/10-percent-set2.png` });
});

test('date range hides points but keeps the baseline fixed', async () => {
  await openExercise('Hammer Curl');
  await page.getByLabel('From date').fill('2026-11-10');
  await expect(chart().locator('.point-label')).toHaveText(['+10%', '−10%', '0%']);
  await expect(page.getByTestId('baseline')).toContainText('50 lb per dumbbell on Nov 4, 2026');
  await page.getByLabel('To date').fill('2026-11-12');
  await expect(chart().locator('.point-label')).toHaveText(['+10%']);
  await page.getByRole('button', { name: 'All dates' }).click();
  await expect(chart().locator('.point-label')).toHaveCount(4);
});

test('no positive baseline yet shows the start-tracking message; heaviest view kept', async () => {
  await openExercise('Bench Dip');
  await expect(page.getByTestId('no-baseline')).toHaveText('Log a weighted set to start tracking.');
  await openExercise('Flat Bench Press');
  await page.getByLabel('Chart set').selectOption({ label: 'Heaviest set per session' });
  await expect(chart().locator('.point-label')).toHaveText(['0%', '+11.1%', '+22.2%']);
  await expect(page.locator('.history-table tbody tr').first()).toContainText('55 lb × 8');
});

test('MAXBUILT point detail shows the prescribed-rep change', async () => {
  await openExercise('Flat Bench Fly', 'MAXBUILT');
  await page.getByLabel('Chart set').selectOption({ label: 'Set 3' });
  await chart().getByRole('button', { name: /Nov 27, 2026/ }).click();
  await expect(page.getByTestId('point-detail')).toContainText('Change+25%');
  await expect(page.getByTestId('point-detail')).toContainText('Prescribed12 → 8 reps (changed since baseline)');
  await page.screenshot({ path: `${shots}/11-percent-maxbuilt.png`, fullPage: true });
});

test('strength gain overview: one line per program, average % per workout, latest change by exercise', async () => {
  await page.goto('/#/progress');
  const overview = page.getByRole('img', { name: 'Strength gain (%) per workout' });
  await expect(overview.locator('.axis-title')).toHaveText('Strength gain (%)');
  await expect(overview.locator('.series.liift-more .point')).toHaveCount(7);
  await expect(overview.locator('.series.maxbuilt .point')).toHaveCount(2);
  await expect(page.getByTestId('overview-latest-liift-more')).toContainText('LIIFT MORE 0%');
  await expect(page.getByTestId('overview-latest-maxbuilt')).toContainText('MAXBUILT +2.1%');
  await overview.getByRole('button', { name: 'Nov 16, 2026 · LIIFT MORE: +11.1%' }).click();
  await expect(page.getByTestId('overview-detail')).toContainText('average +11.1% across 5 weighted sets');
  await expect(page.getByTestId('gain-liift-more')).toHaveText([/Flat Bench Press.*\+11\.1%/, /Hammer Curl.*0%/]);
  await expect(page.getByTestId('gain-maxbuilt')).toHaveText([/Flat Bench Fly.*\+2\.1%/]);
  await page.locator('.overview').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -50));
  await page.screenshot({ path: `${shots}/12-overview.png` });
});

test('MAXBUILT rep-target change is labelled as a different rep range, not a decline', async () => {
  await openExercise('Flat Bench Fly', 'MAXBUILT');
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
  await expect(chart().locator('.point-label')).toHaveText(['0%', '+22.2%', '+22.2%']);
  await page.getByLabel('Chart set').selectOption({ label: 'Set 3' });
  await expect(page.locator('.history-table tbody tr').first()).toContainText('45 lb × 9');

  // Correcting the baseline session recalculates every point.
  await page.goto('/#/history');
  await page.getByRole('article', { name: /LIIFT MORE .* 2026-11-04/ }).getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('article', { name: 'Hammer Curl', exact: true }).getByLabel(/^Set 1 weight/).fill('40');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await openExercise('Hammer Curl');
  await expect(page.getByTestId('baseline')).toContainText('40 lb per dumbbell');
  await expect(chart().locator('.point-label')).toHaveText(['0%', '+37.5%', '+12.5%', '+25%']);
  await page.goto('/#/progress');
  await expect(page.getByTestId('gain-liift-more')).toHaveText([/Hammer Curl.*\+12\.5%/, /Flat Bench Press.*\+11\.1%/]);
});
