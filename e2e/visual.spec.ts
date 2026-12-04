import { devices, expect, test } from '@playwright/test';

const dir = process.env.SHOT_DIR ?? 'test-results/screens/visual';
test.use({ ...devices['Pixel 7'] });

const rows: [string, string, string, string, [number, number][]][] = [
  ['liift-more', 'w1d1', '2026-11-02', 'Flat Bench Press', [[45, 8], [45, 8], [45, 8]]],
  ['liift-more', 'w1d2', '2026-11-03', 'Goblet Squat', [[40, 12], [40, 12], [40, 10]]],
  ['liift-more', 'w1d3', '2026-11-04', 'Hammer Curl', [[25, 10], [25, 10], [25, 8]]],
  ['liift-more', 'w2d1', '2026-11-09', 'Flat Bench Press', [[50, 8], [50, 8], [45, 8]]],
  ['liift-more', 'w3d1', '2026-11-16', 'Flat Bench Press', [[55, 8], [50, 10], [45, 8]]],
  ['maxbuilt', 'w6d1', '2026-11-20', 'Flat Bench Fly', [[30, 12], [30, 12], [35, 12], [35, 10]]],
];

test('visual tour: Programs, Log Workout, Progress', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async (rows) => {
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
  }, rows);
  await page.reload();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/programs.png` });

  await page.goto('/#/log/maxbuilt/w7d1');
  await expect(page.getByText('Flat Bench Fly').first()).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/log.png` });
  await page.getByText('Flat Bench Fly').first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -80));
  await page.screenshot({ path: `${dir}/log-last-session.png` });

  await page.goto('/#/progress');
  await page.getByLabel('Program', { exact: true }).selectOption({ label: 'LIIFT MORE' });
  await page.getByLabel('Exercise', { exact: true }).selectOption({ label: 'Flat Bench Press' });
  await page.getByLabel('Chart set').selectOption({ label: 'Set 1' });
  await page.getByRole('img', { name: 'Weight change (%) per session' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/progress.png` });
  await page.getByRole('img', { name: 'Strength gain (%) per workout' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -140));
  await page.screenshot({ path: `${dir}/progress-overview.png` });
  await page.getByLabel('Chart set').selectOption({ label: 'Set 2' });
  await expect(page.getByTestId('baseline')).toContainText('Set 2');

  await page.goto('/#/history');
  await page.screenshot({ path: `${dir}/history.png` });
  const item = page.getByRole('article').first();
  await item.locator('summary').click();
  await expect(item).toContainText('S1 30 lb × 12 (target 12)');
  await item.screenshot({ path: `${dir}/history-expanded.png` });
});
