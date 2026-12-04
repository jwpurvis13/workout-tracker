import { devices, expect, test } from '@playwright/test';

test.use({ ...devices['Pixel 7'] });

test('a workout saved in another tab survives a change in an already-open tab', async ({ context }) => {
  const tabA = await context.newPage();
  await tabA.goto('/');
  await expect(tabA.getByTestId('program-card-liift-more')).toBeVisible();
  const tabB = await context.newPage();
  await tabB.goto('/');
  await tabB.evaluate(() => {
    const key = 'workout-tracker:v1';
    const s = JSON.parse(localStorage.getItem(key) ?? '{"schemaVersion":1,"activeProgram":"maxbuilt","sessions":[],"recoveryDone":{},"drafts":{}}');
    s.sessions.push({
      id: 'other-tab', programId: 'maxbuilt', dayKey: 'w1d1', week: 1, dayLabel: 'Monday', title: 'Chest 1',
      date: '2026-12-01', completedAt: '2026-12-01T12:00:00.000Z',
      exercises: [{ name: 'Bench Press', key: 'bench press', sets: [{ setNumber: 1, targetReps: 8, reps: 8, weight: 40 }] }],
    });
    localStorage.setItem(key, JSON.stringify(s));
  });
  await tabA.getByTestId('program-card-liift-more').click();
  await tabA.getByTestId('program-card-maxbuilt').click();
  const ids = await tabA.evaluate(() => JSON.parse(localStorage.getItem('workout-tracker:v1')!).sessions.map((s: { id: string }) => s.id));
  expect(ids).toContain('other-tab');
});
