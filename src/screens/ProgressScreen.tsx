import { useState } from 'react';
import {
  bySetNumber, compareEntries, earlierWorkouts, formatChange, formatPercent, percentSeries, setNumbersFor, weightLabelFor,
  strengthOverview, workoutsForExercise, type CompareLabel, type PercentPoint, type PercentSeries,
} from '../lib/compare';
import { formatDate } from '../lib/dates';
import { completionByWeek, formatSet, loggedExercises, programName, topSet, type ExerciseEntry } from '../lib/logic';
import { PROGRAMS } from '../lib/programs';
import { useAppState } from '../lib/store';
import type { AppState, ProgramId } from '../lib/types';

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
  const logged = PROGRAMS.filter((p) => state.sessions.some((s) => s.programId === p.id && s.exercises.length));
  const [programId, setProgramId] = useState<ProgramId | ''>('');
  const program = logged.find((p) => p.id === programId) ?? logged[0];
  const exercises = program ? loggedExercises({ ...state, sessions: state.sessions.filter((s) => s.programId === program.id) }) : [];
  const [key, setKey] = useState('');
  const selected = exercises.find((e) => e.key === key) ?? exercises[0];
  const entries = selected ? workoutsForExercise(state, selected.key).filter((e) => e.session.programId === program!.id) : [];
  const viewKey = `${program?.id}-${selected?.key}`;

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

      <h2>Strength gain overview</h2>
      <StrengthOverview state={state} />

      <h2>Exercise history</h2>
      {!selected ? (
        <p className="empty">Log a workout to see exercise progress.</p>
      ) : (
        <>
          <label className="field">
            <span>Program</span>
            <select value={program!.id} onChange={(e) => { setProgramId(e.target.value as ProgramId); setKey(''); }} aria-label="Program">
              {logged.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Exercise</span>
            <select value={selected.key} onChange={(e) => setKey(e.target.value)} aria-label="Exercise">
              {exercises.map((e) => <option key={e.key} value={e.key}>{e.name}</option>)}
            </select>
          </label>
          <SetComparisonView key={`cmp-${viewKey}`} entries={entries} />
          <ExerciseChart key={`chart-${viewKey}`} entries={entries} />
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

function ExerciseChart({ entries }: { entries: ExerciseEntry[] }) {
  const setNumbers = setNumbersFor(entries);
  const [view, setView] = useState(String(setNumbers[0] ?? HEAVIEST));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tapped, setTapped] = useState<string | null>(null);
  const setNumber = view === HEAVIEST ? null : Number(view);
  const series = percentSeries(entries, setNumber == null ? (e) => topSet(e.exercise.sets) : bySetNumber(setNumber));
  const inRange = series.points.filter((p) => (!from || p.entry.session.date >= from) && (!to || p.entry.session.date <= to));
  const detail = inRange.find((p) => p.entry.session.id === tapped && p.pct != null);
  const setName = setNumber == null ? 'Heaviest set' : `Set ${setNumber}`;
  const unit = entries[0] ? weightLabelFor(entries[0]) : 'lb';

  return (
    <div className="chart-block">
      <h3>Weight change over time</h3>
      <label className="field">
        <span>Set</span>
        <select value={view} onChange={(e) => { setView(e.target.value); setTapped(null); }} aria-label="Chart set">
          {setNumbers.map((n) => <option key={n} value={n}>Set {n}</option>)}
          <option value={HEAVIEST}>Heaviest set per session</option>
        </select>
      </label>
      <div className="range">
        <label className="field"><span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" /></label>
        <label className="field"><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" /></label>
        {(from || to) && <button type="button" className="link" onClick={() => { setFrom(''); setTo(''); }}>All dates</button>}
      </div>
      {!series.baseline ? (
        <p className="empty small" data-testid="no-baseline">Log a weighted set to start tracking.</p>
      ) : (
        <>
          <p className="small muted" data-testid="baseline">
            Baseline (0%): {setName} {series.baseline.set.weight} {unit} on {formatDate(series.baseline.entry.session.date)}
          </p>
          <PercentChart points={inRange} onTap={setTapped} selected={tapped} />
          {detail && <PointDetail point={detail} baseline={series.baseline} setName={setName} unit={unit} />}
        </>
      )}
      <table className="history-table">
        <thead>
          <tr><th>Date</th><th>Program</th><th>{setName}</th></tr>
        </thead>
        <tbody>
          {[...inRange].reverse().filter((p) => p.set).map((p) => (
            <tr key={p.entry.session.id}>
              <td>{formatDate(p.entry.session.date)}</td>
              <td>
                <span className={`badge ${p.entry.session.programId}`}>{programName(p.entry.session.programId)}</span>
                <div className="small muted">{p.entry.session.title} · {p.entry.exercise.name}</div>
              </td>
              <td>
                <strong>{formatSet(p.set!, p.entry.exercise.perSide)}</strong>
                {p.set!.targetReps ? <span className="small muted"> (target {p.set!.targetReps})</span> : null}
                {p.pct != null && <span className="small muted"> · {formatPercent(p.pct)}</span>}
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

function PointDetail({ point, baseline, setName, unit }:
  { point: PercentPoint; baseline: NonNullable<PercentSeries['baseline']>; setName: string; unit: string }) {
  const { entry, set } = point;
  const from = baseline.set.targetReps, now = set!.targetReps;
  const prescribed = now == null ? null
    : from == null ? `${now} reps`
      : from === now ? `${now} reps (same as baseline)` : `${from} → ${now} reps (changed since baseline)`;
  return (
    <dl className="notice small point-detail" data-testid="point-detail">
      <dt>Date</dt><dd>{formatDate(entry.session.date)} · {programName(entry.session.programId)} {entry.session.title} · {setName}</dd>
      <dt>Baseline</dt><dd>{baseline.set.weight} {unit} ({formatDate(baseline.entry.session.date)})</dd>
      <dt>Actual</dt><dd>{set!.weight} {unit} × {set!.reps} reps{entry.exercise.perSide ? ' per side' : ''}</dd>
      <dt>Change</dt><dd>{formatPercent(point.pct!)}</dd>
      {prescribed && <><dt>Prescribed</dt><dd>{prescribed}</dd></>}
    </dl>
  );
}

function PercentChart({ points, onTap, selected }: { points: PercentPoint[]; onTap: (id: string) => void; selected: string | null }) {
  const values = points.flatMap((p) => (p.pct == null ? [] : [p.pct]));
  if (values.length === 0) return <p className="empty small">No weighted sets in this date range.</p>;
  const w = 320, h = 200, left = 52, right = 28, top = 22, bottom = 26;
  let max = Math.max(0, ...values), min = Math.min(0, ...values);
  if (max === min) { max = 10; min = -10; }
  const x = (i: number) => (points.length === 1 ? (left + w - right) / 2 : left + (i * (w - left - right)) / (points.length - 1));
  const y = (v: number) => top + ((max - v) / (max - min)) * (h - top - bottom);
  const segments: string[][] = [[]];
  points.forEach((p, i) => {
    if (p.pct == null) segments.push([]);
    else segments[segments.length - 1].push(`${x(i)},${y(p.pct)}`);
  });
  const ticks = [...new Set([max, 0, min])];
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Weight change (%) per session">
      <text className="axis axis-title" transform={`translate(12 ${(top + h - bottom) / 2}) rotate(-90)`} textAnchor="middle">
        Weight change (%)
      </text>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} className={t === 0 ? 'zero' : 'grid'} />
          <text x={left - 4} y={y(t) + 3} textAnchor="end" className="axis" data-testid={t === 0 ? 'zero-tick' : undefined}>
            {formatPercent(t)}
          </text>
        </g>
      ))}
      {segments.filter((s) => s.length > 1).map((s, i) => <polyline key={i} fill="none" strokeWidth={2.5} points={s.join(' ')} />)}
      {points.map((p, i) => p.pct == null ? null : (
        <g key={p.entry.session.id} className={`point ${selected === p.entry.session.id ? 'selected' : ''}`} role="button"
          onClick={() => onTap(p.entry.session.id)}
          aria-label={`${formatDate(p.entry.session.date)}: ${formatPercent(p.pct)}, ${formatSet(p.set!)}`}>
          <circle cx={x(i)} cy={y(p.pct)} r={selected === p.entry.session.id ? 6 : 4} />
          <circle cx={x(i)} cy={y(p.pct)} r={14} className="hit" />
          <text x={x(i)} y={y(p.pct) - 9} textAnchor="middle" className={`point-label ${p.pct > 0 ? 'up' : p.pct < 0 ? 'down' : ''}`}>{formatPercent(p.pct)}</text>
        </g>
      ))}
      <text x={left} y={h - 8} className="axis">{formatDate(points[0].entry.session.date)}</text>
      {points.length > 1 && (
        <text x={w - right} y={h - 8} textAnchor="end" className="axis">{formatDate(points[points.length - 1].entry.session.date)}</text>
      )}
    </svg>
  );
}

function StrengthOverview({ state }: { state: AppState }) {
  const [tapped, setTapped] = useState<string | null>(null);
  const data = PROGRAMS.map((program) => ({ program, ...strengthOverview(state, program.id) })).filter((d) => d.points.length);
  if (data.length === 0) return <p className="empty small" data-testid="overview-empty">Log a weighted set to start tracking.</p>;

  const all = data.flatMap((d) => d.points);
  const times = all.map((p) => Date.parse(p.session.date));
  const t0 = Math.min(...times), t1 = Math.max(...times);
  let max = Math.max(0, ...all.map((p) => p.pct)), min = Math.min(0, ...all.map((p) => p.pct));
  if (max === min) { max = 10; min = -10; }
  const w = 320, h = 200, left = 52, right = 28, top = 22, bottom = 26;
  const x = (date: string) => (t0 === t1 ? (left + w - right) / 2 : left + ((Date.parse(date) - t0) / (t1 - t0)) * (w - left - right));
  const y = (v: number) => top + ((max - v) / (max - min)) * (h - top - bottom);
  // Spread workouts logged on the same date so each point can be tapped.
  const sameDay = new Map<string, string[]>();
  for (const p of all) sameDay.set(p.session.date, [...(sameDay.get(p.session.date) ?? []), p.session.id]);
  const px = (p: (typeof all)[number]) => {
    const ids = sameDay.get(p.session.date)!;
    return x(p.session.date) + (ids.indexOf(p.session.id) - (ids.length - 1) / 2) * 14;
  };
  // Shrink each tap target to half the distance to its nearest point so overlapping targets can't hide a workout.
  const hitR = (p: (typeof all)[number]) => {
    const near = Math.min(...all.filter((q) => q !== p).map((q) => Math.hypot(px(q) - px(p), y(q.pct) - y(p.pct))));
    return Math.max(4, Math.min(12, near / 2));
  };
  const detail = all.find((p) => p.session.id === tapped);

  return (
    <div className="chart-block overview">
      <p className="small muted">
        Average weight change per workout. Each exercise and set number is measured against its own first weighted set (0%).
      </p>
      <ul className="legend">
        {data.map((d) => (
          <li key={d.program.id} data-testid={`overview-latest-${d.program.id}`}>
            <span className={`swatch ${d.program.id}`} aria-hidden /> {d.program.name}{' '}
            <strong>{formatPercent(d.points[d.points.length - 1].pct)}</strong>
          </li>
        ))}
      </ul>
      <svg className="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Strength gain (%) per workout">
        <text className="axis axis-title" transform={`translate(12 ${(top + h - bottom) / 2}) rotate(-90)`} textAnchor="middle">
          Strength gain (%)
        </text>
        {[...new Set([max, 0, min])].map((t) => (
          <g key={t}>
            <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} className={t === 0 ? 'zero' : 'grid'} />
            <text x={left - 4} y={y(t) + 3} textAnchor="end" className="axis">{formatPercent(t)}</text>
          </g>
        ))}
        {data.map((d) => (
          <g key={d.program.id} className={`series ${d.program.id}`}>
            {d.points.length > 1 && (
              <polyline fill="none" strokeWidth={2.5} points={d.points.map((p) => `${px(p)},${y(p.pct)}`).join(' ')} />
            )}
            {d.points.map((p) => (
              <g key={p.session.id} className={`point ${tapped === p.session.id ? 'selected' : ''}`} role="button"
                onClick={() => setTapped(p.session.id)}
                aria-label={`${formatDate(p.session.date)} · ${d.program.name}: ${formatPercent(p.pct)}`}>
                <circle cx={px(p)} cy={y(p.pct)} r={tapped === p.session.id ? 6 : 4} />
                <circle cx={px(p)} cy={y(p.pct)} r={hitR(p)} className="hit" />
              </g>
            ))}
          </g>
        ))}
        <text x={left} y={h - 8} className="axis">{formatDate(all.reduce((a, b) => (a.session.date < b.session.date ? a : b)).session.date)}</text>
        {t0 !== t1 && (
          <text x={w - right} y={h - 8} textAnchor="end" className="axis">
            {formatDate(all.reduce((a, b) => (a.session.date > b.session.date ? a : b)).session.date)}
          </text>
        )}
      </svg>
      {detail && (
        <p className="notice small" data-testid="overview-detail">
          {formatDate(detail.session.date)} · {programName(detail.session.programId)} {detail.session.title}: average{' '}
          {formatPercent(detail.pct)} across {detail.sets} weighted {detail.sets === 1 ? 'set' : 'sets'}
        </p>
      )}
      {data.map((d) => (
        <div key={d.program.id}>
          <h4>{d.program.name}: latest change by exercise</h4>
          <ul className="gain-list">
            {d.exercises.map((e) => (
              <li key={e.key} data-testid={`gain-${d.program.id}`}>
                <span>{e.name} <span className="small muted">· {formatDate(e.date)}</span></span>
                <strong className={e.pct > 0 ? 'up' : e.pct < 0 ? 'down' : 'same'}>{formatPercent(e.pct)}</strong>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
