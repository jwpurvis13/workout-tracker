import { useState } from 'react';
import {
  compareEntries, earlierWorkouts, formatChange, setNumbersFor, setSeries, weightLabelFor, workoutsForExercise,
  type CompareLabel,
} from '../lib/compare';
import { formatDate } from '../lib/dates';
import { completionByWeek, formatSet, loggedExercises, programName, topSet, type ExerciseEntry } from '../lib/logic';
import { PROGRAMS } from '../lib/programs';
import { useAppState } from '../lib/store';
import type { SavedSet } from '../lib/types';

const HEAVIEST = 'heaviest';
const labelClass: Record<CompareLabel, string> = {
  Heavier: 'up',
  'More reps': 'up',
  'Lower this session': 'down',
  Mixed: 'mixed',
  Unchanged: 'same',
  'Different rep range': 'mixed',
  'No comparison': 'none',
};

const workoutLabel = (e: ExerciseEntry) => `${formatDate(e.session.date)} · ${programName(e.session.programId)} · ${e.session.title}`;

export function ProgressScreen() {
  const state = useAppState();
  const exercises = loggedExercises(state);
  const [key, setKey] = useState('');
  const selected = exercises.find((e) => e.key === key) ?? exercises[0];
  const entries = selected ? workoutsForExercise(state, selected.key) : [];

  return (
    <section>
      <h1>Progress</h1>
      <h2>Completion by week</h2>
      {PROGRAMS.map((p) => {
        const weeks = completionByWeek(state, p);
        const done = weeks.reduce((n, w) => n + w.done, 0);
        const total = weeks.reduce((n, w) => n + w.total, 0);
        return (
          <div key={p.id} className="completion" aria-label={`${p.name} completion`}>
            <h3>{p.name} <span className="muted small">{done}/{total} ({Math.round((done / total) * 100)}%)</span></h3>
            {weeks.map((w) => (
              <div className="bar-row" key={w.week} title={w.phase}>
                <span className="bar-label">Wk {w.week}</span>
                <span className="bar"><span style={{ width: `${(w.done / w.total) * 100}%` }} /></span>
                <span className="bar-value" data-testid={`completion-${p.id}-w${w.week}`}>{w.done}/{w.total}</span>
              </div>
            ))}
          </div>
        );
      })}

      <h2>Exercise history</h2>
      {!selected ? (
        <p className="empty">Log a workout to see exercise progress.</p>
      ) : (
        <>
          <label className="field">
            <span>Exercise</span>
            <select value={selected.key} onChange={(e) => setKey(e.target.value)} aria-label="Exercise">
              {exercises.map((e) => <option key={e.key} value={e.key}>{e.name}</option>)}
            </select>
          </label>
          <SetComparisonView key={`cmp-${selected.key}`} entries={entries} />
          <ExerciseChart key={`chart-${selected.key}`} entries={entries} />
        </>
      )}
    </section>
  );
}

function SetComparisonView({ entries }: { entries: ExerciseEntry[] }) {
  const [currentId, setCurrentId] = useState('');
  const [baselineId, setBaselineId] = useState('');
  const current = entries.find((e) => e.session.id === currentId) ?? entries[0];
  const earlier = current ? earlierWorkouts(entries, current) : [];
  const baseline = earlier.find((e) => e.session.id === baselineId) ?? earlier[0];
  const rows = current && baseline ? compareEntries(baseline, current) : [];
  const perSide = current?.exercise.perSide;
  const tally = rows.reduce<Record<string, number>>((t, r) => ({ ...t, [r.label]: (t[r.label] ?? 0) + 1 }), {});

  return (
    <div className="compare">
      <h3>Set-by-set comparison</h3>
      <label className="field">
        <span>Workout</span>
        <select value={current?.session.id} onChange={(e) => { setCurrentId(e.target.value); setBaselineId(''); }} aria-label="Workout">
          {entries.map((e) => <option key={e.session.id} value={e.session.id}>{workoutLabel(e)}</option>)}
        </select>
      </label>
      {earlier.length === 0 ? (
        <p className="empty small">No earlier {current && programName(current.session.programId)} workout with this exercise to compare.</p>
      ) : (
        <>
          <label className="field">
            <span>Compare with</span>
            <select value={baseline?.session.id} onChange={(e) => setBaselineId(e.target.value)} aria-label="Compare with">
              {earlier.map((e, i) => (
                <option key={e.session.id} value={e.session.id}>{workoutLabel(e)}{i === 0 ? ' (previous)' : ''}</option>
              ))}
            </select>
          </label>
          <p className="small muted">
            Weight in {weightLabelFor(current!)} · actual reps{perSide ? ' per side' : ''} ·{' '}
            {Object.entries(tally).map(([l, n]) => `${n} ${l}`).join(', ')}
          </p>
          <ol className="compare-list">
            {rows.map((r) => (
              <li key={r.setNumber} className="compare-row" data-testid={`compare-set-${r.setNumber}`}>
                <div className="compare-head">
                  <strong>Set {r.setNumber}</strong>
                  <span className={`verdict ${labelClass[r.label]}`}>{r.label}</span>
                </div>
                <div className="compare-values">
                  <div>
                    <span className="eyebrow">{formatDate(baseline!.session.date)}</span>
                    <span data-testid="previous">{r.previous ? formatSet(r.previous, perSide) : 'not logged'}</span>
                  </div>
                  <span className="arrow" aria-hidden>→</span>
                  <div>
                    <span className="eyebrow">{formatDate(current!.session.date)}</span>
                    <span data-testid="current">{r.current ? formatSet(r.current, perSide) : 'not logged'}</span>
                  </div>
                </div>
                {r.weightChange != null && (
                  <p className="small change" data-testid="change">
                    {formatChange(r.weightChange, 'lb')} · {formatChange(r.repsChange, 'reps')}
                  </p>
                )}
                {r.targetChange && (
                  <p className="small target-note" data-testid="target-change">
                    Rep target changed {r.targetChange.from} → {r.targetChange.to}: different rep range, not a decline.
                  </p>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

interface ChartPoint { id: string; entry: ExerciseEntry; set: SavedSet }

function ExerciseChart({ entries }: { entries: ExerciseEntry[] }) {
  const [view, setView] = useState(HEAVIEST);
  const setNumbers = setNumbersFor(entries);
  const setNumber = view === HEAVIEST ? null : Number(view);
  const points: ChartPoint[] = setNumber == null
    ? [...entries].reverse().flatMap((e) => {
        const set = topSet(e.exercise.sets);
        return set ? [{ id: e.session.id, entry: e, set }] : [];
      })
    : setSeries(entries, setNumber).map((p) => ({ id: p.session.id, entry: p, set: p.set }));
  const [tapped, setTapped] = useState<string | null>(null);
  const detail = points.find((p) => p.id === tapped);

  return (
    <div className="chart-block">
      <h3>Over time</h3>
      <label className="field">
        <span>Chart</span>
        <select value={view} onChange={(e) => { setView(e.target.value); setTapped(null); }} aria-label="Chart set">
          <option value={HEAVIEST}>Heaviest set per session</option>
          {setNumbers.map((n) => <option key={n} value={n}>Set {n}</option>)}
        </select>
      </label>
      <Chart points={points} onTap={setTapped} selected={tapped} />
      {detail && (
        <p className="notice small" data-testid="point-detail">
          {formatDate(detail.entry.session.date)} · {programName(detail.entry.session.programId)} {detail.entry.session.title} · Set{' '}
          {detail.set.setNumber}: {formatSet(detail.set, detail.entry.exercise.perSide)}
          {detail.set.targetReps ? ` (target ${detail.set.targetReps})` : ''}
        </p>
      )}
      <table className="history-table">
        <thead>
          <tr><th>Date</th><th>Program</th><th>{setNumber == null ? 'Heaviest set' : `Set ${setNumber}`}</th></tr>
        </thead>
        <tbody>
          {[...points].reverse().map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.entry.session.date)}</td>
              <td>
                <span className={`badge ${p.entry.session.programId}`}>{programName(p.entry.session.programId)}</span>
                <div className="small muted">{p.entry.session.title} · {p.entry.exercise.name}</div>
              </td>
              <td>
                <strong>{formatSet(p.set, p.entry.exercise.perSide)}</strong>
                {p.set.targetReps ? <span className="small muted"> (target {p.set.targetReps})</span> : null}
                <div className="small muted">
                  All sets: {p.entry.exercise.sets.map((s) => formatSet(s, p.entry.exercise.perSide)).join(', ')}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Chart({ points, onTap, selected }: { points: ChartPoint[]; onTap: (id: string) => void; selected: string | null }) {
  const plotted = points.filter((p) => p.set.weight != null);
  if (plotted.length === 0) return <p className="empty small">No weights logged for this view.</p>;
  const values = plotted.map((p) => p.set.weight!);
  const w = 320, h = 160, pad = 30;
  const max = Math.max(...values), min = Math.min(...values);
  const span = max - min || 1;
  const x = (i: number) => (values.length === 1 ? w / 2 : pad + (i * (w - pad * 2)) / (values.length - 1));
  const y = (v: number) => (min === max ? h / 2 : h - pad - ((v - min) / span) * (h - pad * 2 - 14));
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Logged weight per session">
      <text x={4} y={y(max) + 4} className="axis">{max} lb</text>
      {min !== max && <text x={4} y={y(min) + 4} className="axis">{min} lb</text>}
      <polyline fill="none" strokeWidth={2.5} points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      {plotted.map((p, i) => (
        <g key={p.id} className={`point ${selected === p.id ? 'selected' : ''}`} onClick={() => onTap(p.id)} role="button"
          aria-label={`${formatDate(p.entry.session.date)}: ${formatSet(p.set)}`}>
          <circle cx={x(i)} cy={y(values[i])} r={selected === p.id ? 6 : 4} />
          <circle cx={x(i)} cy={y(values[i])} r={14} className="hit" />
          <text x={x(i)} y={y(values[i]) - 9} textAnchor="middle" className="point-label">×{p.set.reps}</text>
        </g>
      ))}
      <text x={pad} y={h - 6} className="axis">{formatDate(plotted[0].entry.session.date)}</text>
      {plotted.length > 1 && (
        <text x={w - pad} y={h - 6} textAnchor="end" className="axis">{formatDate(plotted[plotted.length - 1].entry.session.date)}</text>
      )}
    </svg>
  );
}
