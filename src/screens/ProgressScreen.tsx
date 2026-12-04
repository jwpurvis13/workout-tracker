import { useState } from 'react';
import { formatDate } from '../lib/dates';
import { completionByWeek, formatSet, heaviestBySession, loggedExercises, programName } from '../lib/logic';
import { PROGRAMS } from '../lib/programs';
import { useAppState } from '../lib/store';

export function ProgressScreen() {
  const state = useAppState();
  const exercises = loggedExercises(state);
  const [key, setKey] = useState('');
  const selected = exercises.find((e) => e.key === key) ?? exercises[0];
  const points = selected ? heaviestBySession(state, selected.key) : [];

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
      {exercises.length === 0 ? (
        <p className="empty">Log a workout to see exercise progress.</p>
      ) : (
        <>
          <label className="field">
            <span>Exercise</span>
            <select value={selected?.key} onChange={(e) => setKey(e.target.value)} aria-label="Exercise">
              {exercises.map((e) => <option key={e.key} value={e.key}>{e.name}</option>)}
            </select>
          </label>
          <Chart values={points.map((p) => p.top.weight ?? 0)} labels={points.map((p) => p.session.date)} />
          <table className="history-table">
            <thead>
              <tr><th>Date</th><th>Program</th><th>Heaviest set</th></tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.session.id + p.exercise.name}>
                  <td>{formatDate(p.session.date)}</td>
                  <td>
                    <span className={`badge ${p.session.programId}`}>{programName(p.session.programId)}</span>
                    <div className="small muted">{p.session.title} · {p.exercise.name}</div>
                  </td>
                  <td>
                    <strong>{formatSet(p.top, p.exercise.perSide)}</strong>
                    <div className="small muted">
                      All sets: {p.exercise.sets.map((s) => formatSet(s, p.exercise.perSide)).join(', ')}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function Chart({ values, labels }: { values: number[]; labels: string[] }) {
  if (values.length === 0) return null;
  const w = 320, h = 150, pad = 28;
  const max = Math.max(...values), min = Math.min(...values);
  const span = max - min || 1;
  const x = (i: number) => (values.length === 1 ? w / 2 : pad + (i * (w - pad * 2)) / (values.length - 1));
  const y = (v: number) => (min === max ? h / 2 : h - pad - ((v - min) / span) * (h - pad * 2));
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Heaviest weight per session">
      <text x={4} y={y(max) + 4} className="axis">{max}</text>
      {min !== max && <text x={4} y={y(min) + 4} className="axis">{min}</text>}
      <polyline fill="none" strokeWidth={2.5} points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={4} />)}
      <text x={pad} y={h - 6} className="axis">{formatDate(labels[0])}</text>
      {labels.length > 1 && <text x={w - pad} y={h - 6} textAnchor="end" className="axis">{formatDate(labels[labels.length - 1])}</text>}
    </svg>
  );
}
