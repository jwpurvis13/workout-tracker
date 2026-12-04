import { useSyncExternalStore } from 'react';
import type { AppState } from './types';

export const STORAGE_KEY = 'workout-tracker:v1';

export function emptyState(): AppState {
  return { schemaVersion: 1, activeProgram: 'maxbuilt', sessions: [], recoveryDone: {}, drafts: {} };
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isValidSession(v: unknown): boolean {
  return isObject(v)
    && typeof v.id === 'string'
    && (v.programId === 'liift-more' || v.programId === 'maxbuilt')
    && typeof v.dayKey === 'string'
    && typeof v.date === 'string'
    && typeof v.title === 'string'
    && Array.isArray(v.exercises)
    && v.exercises.every((e) => isObject(e)
      && typeof e.name === 'string'
      && typeof e.key === 'string'
      && Array.isArray(e.sets)
      && e.sets.every((s) => isObject(s)
        && isNum(s.setNumber)
        && isNum(s.reps)
        && (s.weight == null || isNum(s.weight))
        && (s.targetReps == null || isNum(s.targetReps))));
}

function isValidDraft(v: unknown): boolean {
  return isObject(v)
    && typeof v.date === 'string'
    && Array.isArray(v.exercises)
    && v.exercises.every((e) => isObject(e)
      && typeof e.name === 'string'
      && typeof e.key === 'string'
      && Array.isArray(e.sets)
      && e.sets.every((s) => isObject(s)
        && isNum(s.setNumber)
        && (s.targetReps == null || isNum(s.targetReps))
        && typeof s.reps === 'string'
        && typeof s.weight === 'string'));
}

/** `strict` (backup restore) rejects any malformed workout or draft; saved data on this device is loaded leniently. */
export function normalizeState(raw: unknown, strict = true): AppState {
  const s = raw as Partial<AppState> | null;
  if (!isObject(s) || !Array.isArray(s.sessions)) throw new Error('Not a workout tracker state');
  if (strict) {
    if (!s.sessions.every(isValidSession)) throw new Error('Backup contains an invalid workout entry.');
    if ((s.recoveryDone != null && !isObject(s.recoveryDone)) || (s.drafts != null && !isObject(s.drafts))) {
      throw new Error('Not a workout tracker state');
    }
    if (!Object.values(s.drafts ?? {}).every(isValidDraft)) throw new Error('Backup contains an invalid draft.');
  }
  return {
    schemaVersion: 1,
    activeProgram: s.activeProgram === 'liift-more' ? 'liift-more' : 'maxbuilt',
    sessions: s.sessions,
    recoveryDone: s.recoveryDone ?? {},
    drafts: s.drafts ?? {},
  };
}

/** Reads saved state; if storage is missing or unreadable, keeps `fallback` so a write never replaces history with nothing. */
function load(fallback: AppState): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw), false) : fallback;
  } catch {
    return fallback;
  }
}

let state: AppState = load(emptyState());
const listeners = new Set<() => void>();

export function getState(): AppState {
  return state;
}

export function setState(update: (s: AppState) => AppState): void {
  // Another tab may have saved since this tab last read storage; apply the update to the latest copy.
  state = load(state);
  state = update(state);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return;
    state = load(state);
    listeners.forEach((l) => l());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState);
}
