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

export function suggestedGroups(program: Program, day: ProgramDay): LibraryGroup[] {
  const groups = program.workouts[day.workout ?? '']?.muscleGroups ?? [];
  return (program.exerciseLibrary ?? []).filter((g) => groups.includes(g.group));
}
