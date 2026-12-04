import { exerciseEntries, sortSessionsDesc, type ExerciseEntry } from './logic';
import { getProgram } from './programs';
import type { AppState, ProgramId, SavedSet, Session } from './types';

export type CompareLabel =
  | 'Heavier'
  | 'More reps'
  | 'Lower this session'
  | 'Mixed'
  | 'Unchanged'
  | 'Different rep range'
  | 'No comparison';

export interface SetComparison {
  setNumber: number;
  previous?: SavedSet;
  current?: SavedSet;
  label: CompareLabel;
  weightChange: number | null;
  repsChange: number | null;
  /** Both sets had a prescribed target and it differs (MAXBUILT phase changes). */
  targetChange?: { from: number; to: number };
}

const round = (n: number) => Math.round(n * 100) / 100;

export function compareSet(setNumber: number, previous?: SavedSet, current?: SavedSet): SetComparison {
  const base = { setNumber, previous, current };
  if (!previous || !current || (previous.weight == null) !== (current.weight == null)) {
    return { ...base, label: 'No comparison', weightChange: null, repsChange: null };
  }
  const dw = round((current.weight ?? 0) - (previous.weight ?? 0));
  const dr = current.reps - previous.reps;
  const targetChange =
    previous.targetReps != null && current.targetReps != null && previous.targetReps !== current.targetReps
      ? { from: previous.targetReps, to: current.targetReps }
      : undefined;
  let label: CompareLabel;
  if (dw > 0 && dr >= 0) label = 'Heavier';
  else if (dw === 0 && dr > 0) label = 'More reps';
  else if (dw === 0 && dr === 0) label = 'Unchanged';
  else if ((dw < 0 && dr <= 0) || (dw === 0 && dr < 0)) label = targetChange ? 'Different rep range' : 'Lower this session';
  else label = 'Mixed';
  return { ...base, label, weightChange: dw, repsChange: dr, targetChange };
}

/** Pairs sets by set number (Set 1 with Set 1, ...). Only logged sets exist in saved sessions. */
export function compareEntries(previous: ExerciseEntry, current: ExerciseEntry): SetComparison[] {
  const numbers = [...new Set([...previous.exercise.sets, ...current.exercise.sets].map((s) => s.setNumber))].sort((a, b) => a - b);
  const find = (e: ExerciseEntry, n: number) => e.exercise.sets.find((s) => s.setNumber === n);
  return numbers.map((n) => compareSet(n, find(previous, n), find(current, n)));
}

/** One entry per session for this exercise, newest first. */
export function workoutsForExercise(state: AppState, key: string): ExerciseEntry[] {
  const seen = new Set<string>();
  return exerciseEntries(state, key).filter((e) => !seen.has(e.session.id) && !!seen.add(e.session.id));
}

/** Earlier completed workouts in the same program, most recent first. The first one is the default baseline. */
export function earlierWorkouts(entries: ExerciseEntry[], current: ExerciseEntry): ExerciseEntry[] {
  const i = entries.findIndex((e) => e.session.id === current.session.id);
  return entries.slice(i + 1).filter((e) => e.session.programId === current.session.programId);
}

export function setNumbersFor(entries: ExerciseEntry[]): number[] {
  return [...new Set(entries.flatMap((e) => e.exercise.sets.map((s) => s.setNumber)))].sort((a, b) => a - b);
}

export interface SetPoint extends ExerciseEntry { set: SavedSet }

/** Chronological values of one set position. */
export function setSeries(entries: ExerciseEntry[], setNumber: number): SetPoint[] {
  return [...entries]
    .reverse()
    .flatMap((e) => {
      const set = e.exercise.sets.find((s) => s.setNumber === setNumber);
      return set ? [{ ...e, set }] : [];
    });
}

export function weightLabelFor(entry: ExerciseEntry): string {
  const program = getProgram(entry.session.programId);
  const fromSource = Object.values(program.workouts)
    .flatMap((w) => w.exercises ?? [])
    .find((x) => x.name === entry.exercise.name)?.weightLabel;
  return fromSource ?? program.weightLabel;
}

export function formatChange(n: number | null, unit: 'lb' | 'reps'): string {
  if (n == null) return '';
  if (n === 0) return unit === 'lb' ? 'same weight' : 'same reps';
  return `${n > 0 ? '+' : '−'}${Math.abs(n)} ${unit === 'lb' ? 'lb' : Math.abs(n) === 1 ? 'rep' : 'reps'}`;
}

export const percentChange = (weight: number, baseline: number): number =>
  Math.round(((weight - baseline) / baseline) * 1000) / 10;

export interface PercentPoint { entry: ExerciseEntry; set?: SavedSet; pct: number | null }
export interface PercentSeries { baseline?: { entry: ExerciseEntry; set: SavedSet }; points: PercentPoint[] }

/**
 * Weight change (%) per session for one set position (or other per-session pick), oldest first.
 * The baseline is the first session whose picked set has a positive weight; it is computed
 * from all sessions so filtering the points by date never moves it. Missing or unweighted sets stay gaps (pct null).
 */
export function percentSeries(entries: ExerciseEntry[], pick: (e: ExerciseEntry) => SavedSet | undefined): PercentSeries {
  const chrono = [...entries].reverse();
  let baseline: PercentSeries['baseline'];
  for (const entry of chrono) {
    const set = pick(entry);
    if (set?.weight != null && set.weight > 0) { baseline = { entry, set }; break; }
  }
  const points = chrono.map((entry) => {
    const set = pick(entry);
    const pct = baseline && set?.weight != null && set.weight > 0 ? percentChange(set.weight, baseline.set.weight!) : null;
    return { entry, set, pct };
  });
  return { baseline, points };
}

export const bySetNumber = (n: number) => (e: ExerciseEntry) => e.exercise.sets.find((s) => s.setNumber === n);

export function formatPercent(pct: number): string {
  if (pct === 0) return '0%';
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`;
}

export interface OverviewPoint { session: Session; pct: number; sets: number }
export interface ExerciseGain { key: string; name: string; pct: number; date: string }

/**
 * Program-wide strength gain: every exercise + set number keeps its own fixed baseline (first positive
 * weight); each workout's point is the average % change across its weighted sets.
 */
export function strengthOverview(state: AppState, programId: ProgramId): { points: OverviewPoint[]; exercises: ExerciseGain[] } {
  const baselines = new Map<string, number>();
  const latest = new Map<string, ExerciseGain>();
  const points: OverviewPoint[] = [];
  const sessions = sortSessionsDesc(state.sessions).filter((s) => s.programId === programId).reverse();
  for (const session of sessions) {
    const all: number[] = [];
    for (const ex of session.exercises) {
      const pcts = ex.sets.flatMap((s) => {
        if (s.weight == null || s.weight <= 0) return [];
        const k = `${ex.key}#${s.setNumber}`;
        if (!baselines.has(k)) baselines.set(k, s.weight);
        return [percentChange(s.weight, baselines.get(k)!)];
      });
      if (pcts.length) latest.set(ex.key, { key: ex.key, name: ex.name, pct: average(pcts), date: session.date });
      all.push(...pcts);
    }
    if (all.length) points.push({ session, pct: average(all), sets: all.length });
  }
  const exercises = [...latest.values()].sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name));
  return { points, exercises };
}

const average = (xs: number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;
