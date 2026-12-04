import liiftData from '../data/liift-more.json';
import maxbuiltData from '../data/maxbuilt.json';
import aliasData from '../data/exercise-aliases.json';
import type { DayRef, LibraryGroup, Program, ProgramDay, ProgramId } from './types';

export const PROGRAMS: Program[] = [liiftData as unknown as Program, maxbuiltData as unknown as Program];

const aliases: Record<string, string> = (aliasData as { aliases: Record<string, string> }).aliases;

export function getProgram(id: ProgramId): Program {
  const p = PROGRAMS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown program ${id}`);
  return p;
}

export function phaseForWeek(program: Program, week: number) {
  return program.phases?.find((p) => p.weeks.includes(week));
}

export function allDays(program: Program): DayRef[] {
  return program.weeks.flatMap((w) =>
    w.days.map((day) => ({ program, week: w.week, day, phase: phaseForWeek(program, w.week) })),
  );
}

export function findDay(program: Program, dayKey: string): DayRef | undefined {
  return allDays(program).find((d) => d.day.key === dayKey);
}

export function workoutTitle(program: Program, day: ProgramDay): string {
  if (day.type === 'recovery') return day.title ?? 'Recovery';
  const title = program.workouts[day.workout ?? '']?.title ?? day.workout ?? '';
  return day.format ? `${day.format}: ${title}` : title;
}

/** Names that differ only by case, plural -s, punctuation, or "(R&L)" share a key. */
export function exerciseKey(name: string): string {
  const source = aliases[name] ?? name;
  return source
    .toLowerCase()
    .replace(/\(r&l\)/g, ' ')
    .replace(/[^a-z0-9/]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .join(' ');
}

export function isPerSideName(name: string): boolean {
  return /\(r&l\)/i.test(name);
}

/** Exercise library to pick from: LIIFT MORE's tracker groups, or MAXBUILT exercises grouped by workout. */
export function exerciseLibrary(program: Program): LibraryGroup[] {
  if (program.exerciseLibrary) return program.exerciseLibrary;
  const groups: LibraryGroup[] = [];
  for (const w of Object.values(program.workouts)) {
    const group = w.title.replace(/\s*\d+$/, '');
    let g = groups.find((x) => x.group === group);
    if (!g) groups.push((g = { group, exercises: [] }));
    for (const e of w.exercises ?? []) if (!g.exercises.includes(e.name)) g.exercises.push(e.name);
  }
  return groups;
}

/** Library groups relevant to a day's workout. */
export function pickerGroups(program: Program, day: ProgramDay): LibraryGroup[] {
  if (program.exerciseLibrary) return suggestedGroups(program, day);
  const group = (program.workouts[day.workout ?? '']?.title ?? '').replace(/\s*\d+$/, '');
  return exerciseLibrary(program).filter((g) => g.group === group);
}

/** Per-side flag and weight label for an exercise name in a program. */
export function exerciseInfo(program: Program, name: string): { perSide?: boolean; weightLabel?: string } {
  for (const w of Object.values(program.workouts)) {
    const e = w.exercises?.find((x) => x.name === name);
    if (e) return { perSide: e.perSide, weightLabel: e.weightLabel };
  }
  return { perSide: isPerSideName(name) || undefined };
}

export function suggestedGroups(program: Program, day: ProgramDay): LibraryGroup[] {
  const groups = program.workouts[day.workout ?? '']?.muscleGroups ?? [];
  return (program.exerciseLibrary ?? []).filter((g) => groups.includes(g.group));
}
