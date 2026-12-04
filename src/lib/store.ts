import { useSyncExternalStore } from 'react';
import type { AppState } from './types';

export const STORAGE_KEY = 'workout-tracker:v1';

export function emptyState(): AppState {
  return { schemaVersion: 1, activeProgram: 'maxbuilt', sessions: [], recoveryDone: {}, drafts: {} };
}

export function normalizeState(raw: unknown): AppState {
  const s = raw as Partial<AppState> | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.sessions)) throw new Error('Not a workout tracker state');
  return {
    schemaVersion: 1,
    activeProgram: s.activeProgram === 'liift-more' ? 'liift-more' : 'maxbuilt',
    sessions: s.sessions,
    recoveryDone: s.recoveryDone ?? {},
    drafts: s.drafts ?? {},
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : emptyState();
  } catch {
    return emptyState();
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();

export function getState(): AppState {
  return state;
}

export function setState(update: (s: AppState) => AppState): void {
  state = update(state);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState);
}
