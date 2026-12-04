import { describe, expect, it } from 'vitest';
import { bySetNumber, compareEntries, compareSet, earlierWorkouts, formatChange, formatPercent, percentChange, strengthOverview, percentSeries, setSeries, workoutsForExercise } from './compare';
import { draftToSession, newDraft, newExerciseDraft, type ExerciseEntry } from './logic';
import { findDay, getProgram } from './programs';
import { emptyState } from './store';
import type { AppState, SavedSet } from './types';

const set = (setNumber: number, weight: number | null, reps: number, targetReps: number | null = null): SavedSet =>
  ({ setNumber, weight, reps, targetReps });

describe('compareSet labels', () => {
  it.each([
    [set(1, 50, 8), set(1, 55, 8), 'Heavier'],
    [set(1, 50, 8), set(1, 55, 10), 'Heavier'],
    [set(1, 50, 8), set(1, 50, 10), 'More reps'],
    [set(1, 50, 8), set(1, 45, 8), 'Lower this session'],
    [set(1, 50, 8), set(1, 45, 6), 'Lower this session'],
    [set(1, 50, 8), set(1, 50, 6), 'Lower this session'],
    [set(1, 50, 8), set(1, 55, 6), 'Mixed'],
    [set(1, 50, 8), set(1, 45, 10), 'Mixed'],
    [set(1, 50, 8), set(1, 50, 8), 'Unchanged'],
    [undefined, set(5, 50, 8), 'No comparison'],
    [set(5, 50, 8), undefined, 'No comparison'],
    [set(1, null, 8), set(1, 50, 8), 'No comparison'],
    [set(1, null, 8), set(1, null, 10), 'More reps'],
  ] as const)('%o → %o is %s', (prev, cur, label) => {
    expect(compareSet(1, prev, cur).label).toBe(label);
  });

  it('reports changes and MAXBUILT target changes without calling them declines', () => {
    const r = compareSet(1, set(1, 30, 18, 18), set(1, 40, 8, 8));
    expect(r).toMatchObject({ label: 'Mixed', weightChange: 10, repsChange: -10, targetChange: { from: 18, to: 8 } });
    expect(compareSet(4, set(4, 35, 12, 12), set(4, 35, 8, 8)).label).toBe('Different rep range');
    expect(compareSet(4, set(4, 40, 12, 12), set(4, 35, 8, 8)).label).toBe('Different rep range');
    expect(compareSet(1, set(1, 30, 18, 18), set(1, 30, 16, 18)).label).toBe('Lower this session');
    expect(compareSet(1, set(1, 30, 12, 12), set(1, 30, 18, 18))).toMatchObject({ label: 'More reps', targetChange: { from: 12, to: 18 } });
  });

  it('formats changes in plain language', () => {
    expect(formatChange(5, 'lb')).toBe('+5 lb');
    expect(formatChange(-2.5, 'lb')).toBe('−2.5 lb');
    expect(formatChange(0, 'reps')).toBe('same reps');
    expect(formatChange(-1, 'reps')).toBe('−1 rep');
  });
});

function logLiift(state: AppState, dayKey: string, date: string, name: string, rows: [string, string][]): AppState {
  const ref = findDay(getProgram('liift-more'), dayKey)!;
  const draft = { ...newDraft(ref, date), exercises: [newExerciseDraft(name, rows.length)] };
  rows.forEach(([w, r], i) => Object.assign(draft.exercises[0].sets[i], { weight: w, reps: r }));
  return { ...state, sessions: [...state.sessions, draftToSession(draft, ref)] };
}

describe('workout comparison', () => {
  let s = emptyState();
  s = logLiift(s, 'w1d1', '2026-11-02', 'Flat Bench Fly', [['45', '8'], ['45', '8'], ['45', '8']]);
  s = logLiift(s, 'w2d1', '2026-11-09', 'Flat Bench Fly', [['50', '8'], ['50', '8'], ['50', '8'], ['50', '8']]);
  s = logLiift(s, 'w3d1', '2026-11-16', 'Flat Bench Fly', [['55', '8'], ['50', '10'], ['', ''], ['55', '6'], ['50', '8']]);
  const mbRef = findDay(getProgram('maxbuilt'), 'w7d1')!;
  const mb = newDraft(mbRef, '2026-11-12');
  mb.exercises[2].sets[0].reps = '18';
  mb.exercises[2].sets[0].weight = '20';
  s = { ...s, sessions: [...s.sessions, draftToSession(mb, mbRef)] };

  const entries = workoutsForExercise(s, 'flat bench fly');

  it('defaults to the most recent earlier workout in the same program', () => {
    expect(entries.map((e) => e.session.date)).toEqual(['2026-11-16', '2026-11-12', '2026-11-09', '2026-11-02']);
    const earlier = earlierWorkouts(entries, entries[0]);
    expect(earlier.map((e) => e.session.date)).toEqual(['2026-11-09', '2026-11-02']);
    expect(earlierWorkouts(entries, entries[1])).toEqual([]);
  });

  it('pairs sets by number, skips blank rows and flags unmatched sets', () => {
    const rows = compareEntries(entries[2], entries[0]);
    expect(rows.map((r) => [r.setNumber, r.label])).toEqual([
      [1, 'Heavier'], [2, 'More reps'], [3, 'No comparison'], [4, 'Mixed'], [5, 'No comparison'],
    ]);
    expect(rows[2].current).toBeUndefined();
  });

  it('supports a longer-term baseline', () => {
    const rows = compareEntries(entries[3], entries[0]);
    expect(rows.map((r) => r.label)).toEqual(['Heavier', 'Heavier', 'No comparison', 'No comparison', 'No comparison']);
  });

  it('builds a chronological series for one set position', () => {
    expect(setSeries(entries, 2).map((p) => `${p.set.weight}x${p.set.reps}`)).toEqual(['45x8', '50x8', '50x10']);
  });
});

describe('weight change (%)', () => {
  const entry = (date: string, sets: SavedSet[]) =>
    ({ session: { id: date, date, completedAt: date, programId: 'liift-more' }, exercise: { name: 'X', key: 'x', sets } }) as unknown as ExerciseEntry;
  // newest first, like workoutsForExercise
  const series = [
    entry('2026-11-23', [set(1, 45, 8), set(2, 30, 10)]),
    entry('2026-11-16', [set(2, 33, 9)]),
    entry('2026-11-09', [set(1, 55, 8), set(2, 30, 8)]),
    entry('2026-11-02', [set(1, 50, 8), set(2, null, 8)]),
    entry('2026-10-26', [set(1, 0, 8)]),
  ];

  it('uses the first positive weight as a fixed 0% baseline per set number', () => {
    const s1 = percentSeries(series, bySetNumber(1));
    expect(s1.baseline?.entry.session.date).toBe('2026-11-02');
    expect(s1.points.map((p) => p.pct)).toEqual([null, 0, 10, null, -10]);
    const s2 = percentSeries(series, bySetNumber(2));
    expect(s2.baseline?.entry.session.date).toBe('2026-11-09');
    expect(s2.points.map((p) => p.pct)).toEqual([null, null, 0, 10, 0]);
  });

  it('has no baseline until a weighted set is logged', () => {
    expect(percentSeries([entry('2026-11-02', [set(1, null, 12)])], bySetNumber(1)).baseline).toBeUndefined();
  });

  it('formats percentages', () => {
    expect([percentChange(55, 50), percentChange(45, 50), percentChange(31, 30)]).toEqual([10, -10, 3.3]);
    expect([formatPercent(10), formatPercent(-10), formatPercent(0)]).toEqual(['+10%', '−10%', '0%']);
  });
});

describe('strength gain overview', () => {
  const sess = (id: string, programId: string, date: string, exercises: [string, SavedSet[]][]) =>
    ({ id, programId, date, completedAt: date, dayKey: id, title: id, exercises: exercises.map(([key, sets]) => ({ name: key, key, sets })) });
  const state = {
    ...emptyState(),
    sessions: [
      sess('a', 'liift-more', '2026-11-02', [['curl', [set(1, 50, 8), set(2, 30, 8)]], ['dip', [set(1, null, 12)]]]),
      sess('b', 'liift-more', '2026-11-09', [['curl', [set(1, 55, 8), set(2, 33, 8)]], ['dip', [set(1, 20, 12)]]]),
      sess('m', 'maxbuilt', '2026-11-05', [['curl', [set(1, 10, 8)]]]),
    ],
  } as unknown as AppState;

  it('averages each set against its own baseline, per program', () => {
    const liift = strengthOverview(state, 'liift-more');
    expect(liift.points.map((p) => [p.session.id, p.pct, p.sets])).toEqual([['a', 0, 2], ['b', 6.7, 3]]);
    expect(liift.exercises.map((e) => [e.key, e.pct])).toEqual([['curl', 10], ['dip', 0]]);
    expect(strengthOverview(state, 'maxbuilt').points.map((p) => p.pct)).toEqual([0]);
  });

  it('is empty without weighted sets', () => {
    expect(strengthOverview({ ...emptyState(), sessions: [] }, 'liift-more').points).toEqual([]);
  });
});
