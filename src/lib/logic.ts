import { allDays, exerciseKey, getProgram, isPerSideName, workoutTitle } from './programs';
import type {
  AppState, DayRef, Draft, DraftExercise, DraftSet, Program, ProgramId, SavedSet, Session, SessionExercise,
} from './types';

export const newDraftKey = (programId: ProgramId, dayKey: string) => `new:${programId}:${dayKey}`;
export const editDraftKey = (sessionId: string) => `edit:${sessionId}`;

export function sessionForDay(state: AppState, programId: ProgramId, dayKey: string): Session | undefined {
  return state.sessions.find((s) => s.programId === programId && s.dayKey === dayKey);
}

export function trainingDays(program: Program): DayRef[] {
  return allDays(program).filter((d) => d.day.type === 'training');
}

export function nextTrainingDay(state: AppState, program: Program): DayRef | undefined {
  return trainingDays(program).find((d) => !sessionForDay(state, program.id, d.day.key));
}

export function completedCount(state: AppState, program: Program): number {
  return trainingDays(program).filter((d) => sessionForDay(state, program.id, d.day.key)).length;
}

export interface WeekCompletion { week: number; phase?: string; done: number; total: number }

export function completionByWeek(state: AppState, program: Program): WeekCompletion[] {
  return program.weeks.map((w) => {
    const days = w.days.filter((d) => d.type === 'training');
    return {
      week: w.week,
      phase: program.phases?.find((p) => p.weeks.includes(w.week))?.name,
      done: days.filter((d) => sessionForDay(state, program.id, d.key)).length,
      total: days.length,
    };
  });
}

function draftSet(setNumber: number, targetReps: number | null): DraftSet {
  return { setNumber, targetReps, reps: '', weight: '' };
}

export function newExerciseDraft(name: string, rows: number): DraftExercise {
  return {
    name,
    key: exerciseKey(name),
    perSide: isPerSideName(name) || undefined,
    sets: Array.from({ length: rows }, (_, i) => draftSet(i + 1, null)),
  };
}

/** Exercises with prescribed set targets (MAXBUILT). */
export function prescribedExercises(ref: DayRef): DraftExercise[] {
  const workout = ref.program.workouts[ref.day.workout ?? ''];
  return (workout?.exercises ?? []).map((e) => ({
    name: e.name,
    key: exerciseKey(e.name),
    perSide: e.perSide,
    weightLabel: e.weightLabel,
    sets: e.sets.map((s) => draftSet(s.set, s.reps)),
  }));
}

export function newDraft(ref: DayRef, date: string): Draft {
  const prescribed = prescribedExercises(ref);
  const exercises = prescribed.length
    ? prescribed
    : (ref.day.exercises ?? []).map((name) => newExerciseDraft(name, ref.program.defaultSetRows ?? 3));
  return { date, exercises, updatedAt: new Date().toISOString() };
}

export function sessionToDraft(session: Session, ref?: DayRef): Draft {
  const prescribed = ref ? prescribedExercises(ref) : [];
  const fromSession: DraftExercise[] = session.exercises.map((e) => {
    const base = prescribed.find((p) => p.name === e.name);
    const rows = base ? base.sets.map((s) => ({ ...s })) : [];
    for (const s of e.sets) {
      const row = rows.find((r) => r.setNumber === s.setNumber);
      const values = { reps: String(s.reps), weight: s.weight == null ? '' : String(s.weight), targetReps: s.targetReps };
      if (row) Object.assign(row, values);
      else rows.push({ setNumber: s.setNumber, ...values });
    }
    rows.sort((a, b) => a.setNumber - b.setNumber);
    return { name: e.name, key: e.key, perSide: e.perSide, weightLabel: base?.weightLabel, sets: rows };
  });
  const unlogged = prescribed.filter((p) => !session.exercises.some((e) => e.name === p.name));
  const ordered = prescribed.length
    ? prescribed.map((p) => fromSession.find((e) => e.name === p.name) ?? unlogged.find((u) => u.name === p.name)!)
        .concat(fromSession.filter((e) => !prescribed.some((p) => p.name === e.name)))
    : fromSession;
  return { date: session.date, exercises: ordered, updatedAt: new Date().toISOString() };
}

/** Accepts a decimal comma (12,5 → 12.5) and keeps at most one decimal point. */
export function cleanWeight(v: string): string {
  const [whole, ...rest] = v.replace(/,/g, '.').replace(/[^0-9.]/g, '').split('.');
  return rest.length ? `${whole}.${rest.join('')}` : whole;
}

function parseNum(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** A set counts only when actual reps were entered. */
export function loggedSets(e: DraftExercise): SavedSet[] {
  return e.sets
    .map((s) => ({ setNumber: s.setNumber, targetReps: s.targetReps, reps: parseNum(s.reps), weight: parseNum(s.weight) }))
    .filter((s): s is SavedSet => s.reps !== null && s.reps > 0);
}

export function countLoggedSets(draft: Draft): number {
  return draft.exercises.reduce((n, e) => n + loggedSets(e).length, 0);
}

export function draftToSession(draft: Draft, ref: DayRef, existing?: Session, now = new Date()): Session {
  const exercises: SessionExercise[] = draft.exercises
    .map((e) => ({ name: e.name, key: e.key, perSide: e.perSide, sets: loggedSets(e) }))
    .filter((e) => e.sets.length > 0);
  const ts = now.toISOString();
  return {
    id: existing?.id ?? newId(),
    programId: ref.program.id,
    dayKey: ref.day.key,
    week: ref.week,
    dayLabel: ref.day.label,
    title: workoutTitle(ref.program, ref.day),
    date: draft.date,
    completedAt: existing?.completedAt ?? ts,
    updatedAt: ts,
    exercises,
  };
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function sortSessionsDesc(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.completedAt.localeCompare(a.completedAt));
}

export interface ExerciseEntry { session: Session; exercise: SessionExercise }

export function exerciseEntries(state: AppState, key: string, excludeSessionId?: string): ExerciseEntry[] {
  return sortSessionsDesc(state.sessions)
    .filter((s) => s.id !== excludeSessionId)
    .flatMap((session) => session.exercises.filter((e) => e.key === key).map((exercise) => ({ session, exercise })));
}

export function lastEntry(state: AppState, key: string, excludeSessionId?: string): ExerciseEntry | undefined {
  return exerciseEntries(state, key, excludeSessionId)[0];
}

/** Heaviest weight in the session; ties go to the set with the most reps. */
export function topSet(sets: SavedSet[]): SavedSet | undefined {
  return [...sets].sort((a, b) => (b.weight ?? -1) - (a.weight ?? -1) || b.reps - a.reps)[0];
}

export interface HeaviestPoint extends ExerciseEntry { top: SavedSet }

export function heaviestBySession(state: AppState, key: string): HeaviestPoint[] {
  return exerciseEntries(state, key)
    .reverse()
    .map((e) => ({ ...e, top: topSet(e.exercise.sets)! }))
    .filter((p) => p.top);
}

export function loggedExercises(state: AppState): { key: string; name: string }[] {
  const byKey = new Map<string, string>();
  for (const s of sortSessionsDesc(state.sessions)) {
    for (const e of s.exercises) if (!byKey.has(e.key)) byKey.set(e.key, e.name);
  }
  return [...byKey].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function programName(id: ProgramId): string {
  return getProgram(id).name;
}

export function formatSet(s: SavedSet, perSide?: boolean): string {
  const w = s.weight == null ? 'no wt' : `${s.weight} lb`;
  return `${w} × ${s.reps}${perSide ? '/side' : ''}`;
}
