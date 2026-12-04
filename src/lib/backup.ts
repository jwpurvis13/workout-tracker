import { normalizeState } from './store';
import type { AppState } from './types';

export const BACKUP_APP_ID = 'workout-tracker';

export function serializeBackup(state: AppState, now = new Date()): string {
  return JSON.stringify({ app: BACKUP_APP_ID, schemaVersion: 1, exportedAt: now.toISOString(), state }, null, 2);
}

export function parseBackup(text: string): AppState {
  let data: { app?: string; state?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  if (data.app !== BACKUP_APP_ID) throw new Error('This file is not a workout tracker backup.');
  return normalizeState(data.state);
}
