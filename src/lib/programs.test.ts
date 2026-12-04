import { describe, expect, it } from 'vitest';
import { allDays, exerciseKey, getProgram, workoutTitle } from './programs';

const liift = getProgram('liift-more');
const mb = getProgram('maxbuilt');
const titles = (p: typeof mb, week: number) => p.weeks[week - 1].days.map((d) => workoutTitle(p, d));

describe('LIIFT MORE calendar (LFM-BOD-Workout-Calendar PDF)', () => {
  it('has 8 weeks of Day 1-5 plus Days 6/7 recovery', () => {
    expect(liift.weeks).toHaveLength(8);
    for (const w of liift.weeks) {
      expect(w.days.map((d) => d.label)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Days 6/7']);
      expect(w.days[5].type).toBe('recovery');
    }
    expect(allDays(liift).filter((d) => d.day.type === 'training')).toHaveLength(40);
  });
  it('alternates LIFT and LIFT/HIIT and switches splits at week 5', () => {
    expect(titles(liift, 1)).toEqual(['LIFT: Chest & Biceps', 'LIFT/HIIT: Quads & Calves', 'LIFT: Back & Triceps',
      'LIFT/HIIT: Hamstrings & Glutes', 'LIFT: Shoulders', 'Rest/Recovery or Check Out BODi']);
    expect(titles(liift, 4)).toEqual(['LIFT/HIIT: Chest & Biceps', 'LIFT: Quads & Calves', 'LIFT/HIIT: Back & Triceps',
      'LIFT: Hamstrings & Glutes', 'LIFT/HIIT: Shoulders', 'Rest/Recovery or Check Out BODi']);
    expect(titles(liift, 7)).toEqual(['LIFT: Legs', 'LIFT/HIIT: Chest & Back', 'LIFT: Shoulders', 'LIFT/HIIT: More Legs',
      'LIFT: Arms', 'Rest/Recovery or Check Out BODi']);
    expect(titles(liift, 8)).toEqual(['LIFT/HIIT: Legs', 'LIFT: Chest & Back', 'LIFT/HIIT: Shoulders', 'LIFT: More Legs',
      'LIFT/HIIT: Arms', 'Rest/Recovery or Check Out BODi']);
  });
  it('maps every workout to tracker muscle groups', () => {
    const groups = liift.exerciseLibrary!.map((g) => g.group);
    for (const w of Object.values(liift.workouts)) {
      expect(w.muscleGroups!.length).toBeGreaterThan(0);
      for (const g of w.muscleGroups!) expect(groups).toContain(g);
    }
  });
});

describe('MAXBUILT calendar and tracker', () => {
  it('has 9 weeks Monday-Sunday in three phases', () => {
    expect(mb.weeks).toHaveLength(9);
    expect(mb.phases!.map((p) => p.weeks)).toEqual([[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
    expect(titles(mb, 7)).toEqual(['Chest 3', 'Arms 3', 'Back 3', 'Rest or Abs', 'Shoulders 3', 'Legs & Glutes 3', 'Rest or Abs']);
    expect(allDays(mb).filter((d) => d.day.type === 'training')).toHaveLength(45);
  });
  it('prescribes 8 / 12 / 18-18-8-8 reps by phase', () => {
    expect(mb.workouts['chest-1'].exercises![0].sets.map((s) => s.reps)).toEqual([8, 8, 8, 8]);
    expect(mb.workouts['chest-2'].exercises![0].sets.map((s) => s.reps)).toEqual([12, 12, 12, 12]);
    expect(mb.workouts['chest-3'].exercises![0].sets.map((s) => s.reps)).toEqual([18, 18, 8, 8]);
  });
  it('keeps Back 3 in source order with grayed-out sets removed', () => {
    const back3 = mb.workouts['back-3'].exercises!;
    expect(back3.map((e) => e.name)).toEqual(['Bent Over Fly', 'Chest Supported Rows', 'Dual Bent Over Row',
      'Single Arm Dead Stop Row', 'Pullovers', 'J Rows', 'Hip Fly']);
    expect(back3[2].sets.map((s) => s.set)).toEqual([1, 2]);
    expect(back3[3].sets.map((s) => s.set)).toEqual([3, 4]);
    expect(back3[3].perSide).toBe(true);
  });
});

describe('exerciseKey', () => {
  it('merges case, plural and (R&L) differences only', () => {
    expect(exerciseKey('Pullovers')).toBe(exerciseKey('PULLOVER'));
    expect(exerciseKey('Skull Crushers')).toBe(exerciseKey('Skull Crusher'));
    expect(exerciseKey('Bulgarian Split Squat (R&L)')).toBe(exerciseKey('Bulgarian Split Squat'));
    expect(exerciseKey('Seated Lateral Raise')).not.toBe(exerciseKey('Lateral Raise'));
    expect(exerciseKey('Dual Arnold Press')).not.toBe(exerciseKey('Arnold Press'));
    expect(exerciseKey('Shoulder Press')).toBe('shoulder press');
  });
});
