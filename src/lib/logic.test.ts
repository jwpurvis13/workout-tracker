import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from './backup';
import {
  cleanWeight, completionByWeek, draftToSession, heaviestBySession, lastEntry, newDraft, nextTrainingDay, sessionToDraft,
} from './logic';
import { findDay, getProgram } from './programs';
import { emptyState } from './store';
import type { AppState } from './types';

const mb = getProgram('maxbuilt');
const liift = getProgram('liift-more');

function logBack3(state: AppState, date: string, reps: string[], weight: string): AppState {
  const ref = findDay(mb, 'w7d3')!;
  const draft = newDraft(ref, date);
  draft.exercises[0].sets.forEach((s, i) => { s.reps = reps[i] ?? ''; s.weight = weight; });
  return { ...state, sessions: [...state.sessions, draftToSession(draft, ref)] };
}

describe('logging', () => {
  it('prefills targets but never fills actual reps', () => {
    const draft = newDraft(findDay(mb, 'w7d3')!, '2026-12-01');
    expect(draft.exercises[0].sets.map((s) => [s.targetReps, s.reps])).toEqual([[18, ''], [18, ''], [8, ''], [8, '']]);
  });
  it('preserves fewer-than-target reps and only saves sets with reps', () => {
    const s = logBack3(emptyState(), '2026-12-01', ['18', '15', '8', ''], '20');
    const sets = s.sessions[0].exercises[0].sets;
    expect(sets.map((x) => [x.setNumber, x.targetReps, x.reps])).toEqual([[1, 18, 18], [2, 18, 15], [3, 8, 8]]);
    expect(s.sessions[0].exercises).toHaveLength(1);
  });
  it('checks off only the logged day', () => {
    const s = logBack3(emptyState(), '2026-12-01', ['18'], '20');
    expect(nextTrainingDay(s, mb)!.day.key).toBe('w1d1');
    expect(completionByWeek(s, mb)[6]).toMatchObject({ week: 7, done: 1, total: 5 });
    expect(nextTrainingDay(s, liift)!.day.key).toBe('w1d1');
  });
  it('round-trips a session back into an editable draft in source order', () => {
    const s = logBack3(emptyState(), '2026-12-01', ['18', '15'], '20');
    const draft = sessionToDraft(s.sessions[0], findDay(mb, 'w7d3')!);
    expect(draft.exercises.map((e) => e.name)[0]).toBe('Bent Over Fly');
    expect(draft.exercises[0].sets.map((x) => x.reps)).toEqual(['18', '15', '', '']);
    expect(draft.exercises).toHaveLength(7);
  });
  it('finds last sets and heaviest set per session', () => {
    let s = logBack3(emptyState(), '2026-12-01', ['18', '18'], '20');
    s = logBack3(s, '2026-12-08', ['18', '12'], '25');
    expect(lastEntry(s, 'bent over fly')!.session.date).toBe('2026-12-08');
    const pts = heaviestBySession(s, 'bent over fly');
    expect(pts.map((p) => [p.session.date, p.top.weight, p.top.reps])).toEqual([['2026-12-01', 20, 18], ['2026-12-08', 25, 18]]);
  });
});

describe('backup', () => {
  it('restores exactly what was exported', () => {
    const s = logBack3(emptyState(), '2026-12-01', ['18', '15', '8', '8'], '20');
    expect(parseBackup(serializeBackup(s))).toEqual(s);
  });
  it('rejects unrelated files', () => {
    expect(() => parseBackup('{"foo":1}')).toThrow(/not a workout tracker backup/);
    expect(() => parseBackup('nope')).toThrow(/not valid JSON/);
  });
});

describe('LIIFT MORE default exercises', () => {
  it('prefills the unshaded tracker exercises for that week with blank targets', () => {
    const d1 = newDraft(findDay(liift, 'w1d1')!, '2026-12-01');
    expect(d1.exercises.map((e) => e.name)).toEqual([
      'Flat Bench Press', 'Flat Bench Neutral Press', 'Incline Bench Press', 'Incline Bench Fly',
      'Supine Curl (seated or standing)', 'Hammer Curl (seated or standing)', 'Wide Curl (seated or standing)', 'Seated Iso Curl (R&L)',
    ]);
    expect(d1.exercises.every((e) => e.sets.length === 3 && e.sets.every((s) => s.targetReps === null))).toBe(true);
    expect(d1.exercises.find((e) => e.name === 'Seated Iso Curl (R&L)')!.perSide).toBe(true);
    const d2 = newDraft(findDay(liift, 'w2d1')!, '2026-12-08');
    expect(d2.exercises.map((e) => e.name)).toContain('Flat Bench Fly');
    expect(d2.exercises.map((e) => e.name)).not.toContain('Flat Bench Press');
  });

  it('editing a saved log does not add back defaults that were not logged', () => {
    const ref = findDay(liift, 'w1d1')!;
    const draft = newDraft(ref, '2026-12-01');
    Object.assign(draft.exercises[0].sets[0], { reps: '10', weight: '30' });
    const session = draftToSession(draft, ref);
    expect(session.exercises).toHaveLength(1);
    expect(sessionToDraft(session, ref).exercises.map((e) => e.name)).toEqual(['Flat Bench Press']);
  });
});

describe('review fixes', () => {
  it('editing a saved log keeps the targets it was saved with', () => {
    const ref = findDay(getProgram('maxbuilt'), 'w7d3')!;
    const session = draftToSession({
      date: '2026-12-02', updatedAt: '',
      exercises: [{ name: 'Pullovers', key: 'pullover', sets: [{ setNumber: 1, targetReps: null, reps: '10', weight: '40' }] }],
    }, ref);
    const pull = sessionToDraft(session, ref).exercises.find((e) => e.name === 'Pullovers')!;
    expect(pull.sets.find((s) => s.setNumber === 1)!.targetReps).toBeNull();
    expect(draftToSession(sessionToDraft(session, ref), ref, session).exercises[0].sets[0].targetReps).toBeNull();
  });

  it('accepts a decimal comma in weights', () => {
    expect(cleanWeight('12,5')).toBe('12.5');
    expect(cleanWeight('12.5.0')).toBe('12.50');
    expect(cleanWeight('35 lb')).toBe('35');
  });
});

describe('backup validation', () => {
  it('rejects a backup with a malformed workout instead of replacing history', () => {
    const text = serializeBackup({ ...emptyState(), sessions: [null as never] });
    expect(() => parseBackup(text)).toThrow(/invalid workout/);
    const bad = JSON.parse(serializeBackup(emptyState()));
    bad.state.sessions = [{ id: 'x', programId: 'maxbuilt', dayKey: 'w1d1', date: '2026-12-01', title: 'Chest 1', exercises: [{ name: 'Bench Press', key: 'bench press', sets: [{ setNumber: 1, reps: 'ten' }] }] }];
    expect(() => parseBackup(JSON.stringify(bad))).toThrow(/invalid workout/);
    const badDraft = JSON.parse(serializeBackup(emptyState()));
    badDraft.state.drafts = { 'maxbuilt:w1d1': { date: '2026-12-01', updatedAt: '', exercises: [{ name: 'Bench Press', key: 'bench press', sets: [{ setNumber: 1, targetReps: 'eight', reps: '', weight: '' }] }] } };
    expect(() => parseBackup(JSON.stringify(badDraft))).toThrow(/invalid draft/);
  });
});
