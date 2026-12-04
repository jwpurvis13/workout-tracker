import { useEffect, useState } from 'react';
import { navigate } from '../App';
import { formatDate, todayISO } from '../lib/dates';
import {
  countLoggedSets, draftToSession, editDraftKey, formatSet, lastEntry, newDraft, newDraftKey, newExerciseDraft,
  programName, sessionForDay, sessionToDraft,
} from '../lib/logic';
import { photoFor } from '../lib/photos';
import { exerciseInfo, exerciseLibrary, pickerGroups, suggestedGroups } from '../lib/programs';
import { getState, setState, useAppState } from '../lib/store';
import type { DayRef, Draft, DraftExercise, LibraryGroup, Session } from '../lib/types';
import { workoutTitle } from '../lib/programs';
import { dayHeading } from './ProgramsScreen';

interface Props { dayRef: DayRef; session?: Session }

export function LogScreen({ dayRef, session }: Props) {
  const state = useAppState();
  const { program, day } = dayRef;
  const completed = !session ? sessionForDay(state, program.id, day.key) : undefined;
  const draftKey = session ? editDraftKey(session.id) : newDraftKey(program.id, day.key);
  const draft = state.drafts[draftKey];
  const [error, setError] = useState('');
  const isLiift = program.id === 'liift-more';
  const library = exerciseLibrary(program);
  const fromLibrary = (name: string, rows: number): DraftExercise => ({ ...newExerciseDraft(name, rows), ...exerciseInfo(program, name) });

  useEffect(() => {
    if (completed) return;
    setState((s) =>
      s.drafts[draftKey]
        ? s
        : { ...s, drafts: { ...s.drafts, [draftKey]: session ? sessionToDraft(session, dayRef) : newDraft(dayRef, todayISO()) } },
    );
  }, [draftKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (completed) {
    return (
      <section>
        <DayHeader dayRef={dayRef} />
        <p className="notice">Completed on {formatDate(completed.date)}.</p>
        <button className="primary" onClick={() => navigate(`/edit/${completed.id}`)}>Edit this log</button>
      </section>
    );
  }
  if (!draft) return null;

  const update = (fn: (d: Draft) => Draft) =>
    setState((s) => {
      const d = s.drafts[draftKey];
      return d ? { ...s, drafts: { ...s.drafts, [draftKey]: { ...fn(d), updatedAt: new Date().toISOString() } } } : s;
    });
  const updateExercise = (i: number, fn: (e: DraftExercise) => DraftExercise) =>
    update((d) => ({ ...d, exercises: d.exercises.map((e, j) => (j === i ? fn(e) : e)) }));

  const dropDraft = (s: typeof state) => {
    const drafts = { ...s.drafts };
    delete drafts[draftKey];
    return drafts;
  };

  const finish = () => {
    const current = getState().drafts[draftKey];
    if (!current) return;
    if (countLoggedSets(current) === 0) {
      setError('Enter actual reps for at least one set before finishing.');
      return;
    }
    if (!current.date) {
      setError('Choose the date you trained.');
      return;
    }
    const saved = draftToSession(current, dayRef, session);
    setState((s) => ({
      ...s,
      sessions: session ? s.sessions.map((x) => (x.id === session.id ? saved : x)) : [...s.sessions, saved],
      drafts: dropDraft(s),
    }));
    navigate(session ? '/history' : '/programs');
  };

  const discard = () => {
    if (!window.confirm(session ? 'Discard your unsaved changes?' : 'Discard this draft?')) return;
    setState((s) => ({ ...s, drafts: dropDraft(s) }));
    navigate(session ? '/history' : '/programs');
  };

  const logged = countLoggedSets(draft);

  return (
    <section className="log">
      <DayHeader dayRef={dayRef} editing={!!session} />
      <label className="field">
        <span>Date trained</span>
        <input type="date" value={draft.date} onChange={(e) => update((d) => ({ ...d, date: e.target.value }))} aria-label="Date trained" />
      </label>
      <p className="small muted" role="status">Draft saved on this device · {logged} set{logged === 1 ? '' : 's'} logged</p>

      <ExercisePicker dayRef={dayRef} draft={draft} onAdd={(name) =>
        update((d) => ({ ...d, exercises: [...d.exercises, fromLibrary(name, program.defaultSetRows ?? 3)] }))} />

      {draft.exercises.map((ex, i) => (
        <ExerciseCard
          key={`${ex.name}-${i}`}
          exercise={ex}
          weightLabel={ex.weightLabel ?? program.weightLabel}
          editable={isLiift || ex.sets.every((s) => s.targetReps == null)}
          excludeSessionId={session?.id}
          library={library}
          taken={draft.exercises.map((e) => e.name)}
          onChange={(fn) => updateExercise(i, fn)}
          onReplace={(name) => updateExercise(i, (e) => ({
            ...fromLibrary(name, 0),
            sets: e.sets.map((s) => ({ ...s, reps: '', weight: '' })),
          }))}
          onRemove={() => update((d) => ({ ...d, exercises: d.exercises.filter((_, j) => j !== i) }))}
        />
      ))}

      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="primary" onClick={finish}>{session ? 'Save changes' : 'Finish workout'}</button>
        <button className="ghost" onClick={discard}>{session ? 'Cancel' : 'Discard draft'}</button>
      </div>
    </section>
  );
}

function DayHeader({ dayRef, editing }: { dayRef: DayRef; editing?: boolean }) {
  const title = workoutTitle(dayRef.program, dayRef.day);
  const groups = suggestedGroups(dayRef.program, dayRef.day).map((g) => g.group);
  return (
    <header className="log-header">
      <img className="thumb" src={photoFor(title).thumb} alt="" />
      <div>
        <span className="eyebrow">{editing ? 'Editing · ' : ''}{dayRef.program.name} · {dayHeading(dayRef)}</span>
        <h1>{title}</h1>
        {(dayRef.phase || groups.length > 0) && (
          <p className="small muted">{[dayRef.phase?.name, groups.join(' · ')].filter(Boolean).join(' · ')}</p>
        )}
        {dayRef.day.note && <p className="small muted">{dayRef.day.note}</p>}
      </div>
    </header>
  );
}

function ExercisePicker({ dayRef, draft, onAdd }: { dayRef: DayRef; draft: Draft; onAdd: (name: string) => void }) {
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState(draft.exercises.length === 0);
  const suggested = pickerGroups(dayRef.program, dayRef.day);
  const groups = full ? exerciseLibrary(dayRef.program) : suggested;
  const added = new Set(draft.exercises.map((e) => e.name));
  return (
    <div className="picker">
      <button className="secondary" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Hide exercises' : '+ Add exercise'}
      </button>
      {open && (
        <>
          <p className="small muted">
            {full ? `Full ${dayRef.program.name} library` : `Suggested from ${suggested.map((g) => g.group).join(', ')}`}
          </p>
          {groups.map((g) => (
            <div key={g.group} className="picker-group">
              <h4>{g.group}</h4>
              <div className="chips">
                {g.exercises.map((name) => (
                  <button key={name} className="chip" disabled={added.has(name)} onClick={() => onAdd(name)}>
                    {added.has(name) ? '✓ ' : '+ '}{name}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button className="link" onClick={() => setFull(!full)}>
            {full ? 'Show suggested groups only' : 'Browse full library'}
          </button>
        </>
      )}
    </div>
  );
}

interface CardProps {
  exercise: DraftExercise;
  weightLabel: string;
  editable: boolean;
  excludeSessionId?: string;
  library: LibraryGroup[];
  taken: string[];
  onChange: (fn: (e: DraftExercise) => DraftExercise) => void;
  onReplace: (name: string) => void;
  onRemove: () => void;
}

function ExerciseCard({ exercise, weightLabel, editable, excludeSessionId, library, taken, onChange, onReplace, onRemove }: CardProps) {
  const state = useAppState();
  const last = lastEntry(state, exercise.key, excludeSessionId);
  const setField = (i: number, field: 'reps' | 'weight', value: string) =>
    onChange((e) => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, [field]: value } : s)) }));
  const renumber = (sets: DraftExercise['sets']) => sets.map((s, i) => ({ ...s, setNumber: i + 1 }));

  return (
    <article className="exercise" aria-label={exercise.name}>
      <div className="exercise-head">
        <h3>{exercise.name}</h3>
        <div className="exercise-actions">
          <select
            className="swap"
            value=""
            onChange={(e) => e.target.value && onReplace(e.target.value)}
            aria-label={`Change ${exercise.name}`}
          >
            <option value="">Change</option>
            {library.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.exercises.filter((n) => !taken.includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}
              </optgroup>
            ))}
          </select>
          <button className="link danger" onClick={onRemove} aria-label={`Remove ${exercise.name}`}>Remove</button>
        </div>
      </div>
      <p className="small muted">
        Weight: {weightLabel}{exercise.perSide ? ' · Reps per side (R/L)' : ''}
      </p>
      {last ? (
        <p className="last small" data-testid="last-sets">
          <span className="eyebrow">Last session · {formatDate(last.session.date)} · {programName(last.session.programId)} {last.session.title}</span>
          <span className="last-sets">{last.exercise.sets.map((s) => formatSet(s, last.exercise.perSide)).join(', ')}</span>
        </p>
      ) : (
        <p className="last small muted">No previous sets logged.</p>
      )}
      <div className="set-grid">
        <span className="hdr">Set</span>
        <span className="hdr">Target reps</span>
        <span className="hdr">Actual reps{exercise.perSide ? '/side' : ''}</span>
        <span className="hdr">Weight (lb)</span>
        <span className="hdr">Last time</span>
        {exercise.sets.map((s, i) => {
          const prior = last?.exercise.sets.find((p) => p.setNumber === s.setNumber);
          const copyFrom = prior?.weight ?? last?.exercise.sets[last.exercise.sets.length - 1]?.weight ?? null;
          return (
            <div className="set-row" key={i} role="group" aria-label={`Set ${s.setNumber}`}>
              <span className="set-no">{s.setNumber}</span>
              <span className="target" aria-label={`Set ${s.setNumber} target`}>{s.targetReps ?? '—'}</span>
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="reps"
                value={s.reps}
                onChange={(e) => setField(i, 'reps', e.target.value.replace(/[^0-9]/g, ''))}
                aria-label={`Set ${s.setNumber} reps`}
              />
              <input
                inputMode="decimal"
                placeholder="lb"
                value={s.weight}
                onChange={(e) => setField(i, 'weight', e.target.value.replace(/[^0-9.]/g, ''))}
                aria-label={`Set ${s.setNumber} weight (${weightLabel})`}
              />
              <span className="prior">
                {prior && <span className="small">{formatSet(prior)}</span>}
                {copyFrom != null && (
                  <button className="copy" onClick={() => setField(i, 'weight', String(copyFrom))} aria-label={`Copy ${copyFrom} lb to set ${s.setNumber}`}>
                    Use {copyFrom}
                  </button>
                )}
                {editable && (
                  <button
                    className="link danger"
                    onClick={() => onChange((e) => ({ ...e, sets: renumber(e.sets.filter((_, j) => j !== i)) }))}
                    aria-label={`Remove set ${s.setNumber}`}
                  >
                    ✕
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {editable && (
        <button
          className="secondary small-btn"
          onClick={() => onChange((e) => ({ ...e, sets: renumber([...e.sets, { setNumber: 0, targetReps: null, reps: '', weight: '' }]) }))}
        >
          + Add set
        </button>
      )}
    </article>
  );
}
