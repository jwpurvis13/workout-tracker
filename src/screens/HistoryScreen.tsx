import { useRef, useState } from 'react';
import { navigate } from '../App';
import { parseBackup, serializeBackup } from '../lib/backup';
import { formatDate, todayISO } from '../lib/dates';
import { formatSet, programName, sortSessionsDesc } from '../lib/logic';
import { getState, setState, useAppState } from '../lib/store';
import type { ProgramId } from '../lib/types';

export function HistoryScreen() {
  const state = useAppState();
  const [filter, setFilter] = useState<'all' | ProgramId>('all');
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const sessions = sortSessionsDesc(state.sessions).filter((s) => filter === 'all' || s.programId === filter);

  const remove = (id: string) => {
    if (!window.confirm('Delete this workout log? The program day will be unchecked.')) return;
    setState((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }));
  };

  const exportBackup = () => {
    const blob = new Blob([serializeBackup(getState())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workout-tracker-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Backup downloaded.');
  };

  const restore = async (file: File) => {
    try {
      const restored = parseBackup(await file.text());
      if (!window.confirm(`Replace all data on this device with the backup (${restored.sessions.length} workouts)?`)) return;
      setState(() => restored);
      setMessage(`Restored ${restored.sessions.length} workouts.`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section>
      <h1>History</h1>
      <div className="segmented" role="tablist">
        {(['all', 'liift-more', 'maxbuilt'] as const).map((id) => (
          <button key={id} role="tab" aria-selected={filter === id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>
            {id === 'all' ? 'All' : programName(id)}
          </button>
        ))}
      </div>
      {sessions.length === 0 && <p className="empty">No workouts logged yet.</p>}
      {sessions.map((s) => (
        <article key={s.id} className="history-item" aria-label={`${programName(s.programId)} ${s.title} ${s.date}`}>
          <div className="history-head">
            <div className="history-date" aria-hidden>
              <span className="mon">{new Date(`${s.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short' })}</span>
              <span className="dd">{Number(s.date.slice(8, 10))}</span>
            </div>
            <div>
              <span className={`badge ${s.programId}`}>{programName(s.programId)}</span>
              <h3>{s.title}</h3>
              <p className="small muted">{formatDate(s.date)} · Week {s.week} · {s.dayLabel}</p>
            </div>
            <div className="history-actions">
              <button className="secondary" onClick={() => navigate(`/edit/${s.id}`)}>Edit</button>
              <button className="link danger" onClick={() => remove(s.id)}>Delete</button>
            </div>
          </div>
          <details>
            <summary>{plural(s.exercises.reduce((n, e) => n + e.sets.length, 0), 'set')} · {plural(s.exercises.length, 'exercise')}</summary>
            <ul className="set-list">
              {s.exercises.map((e) => (
                <li key={e.name}>
                  <strong>{e.name}</strong>
                  <ul className="set-rows">
                    {e.sets.map((x) => (
                      <li key={x.setNumber}>
                        <span className="sn">S{x.setNumber}</span>{' '}
                        <span>{formatSet(x, e.perSide)}</span>{' '}
                        <span className="tg">{x.targetReps ? `(target ${x.targetReps})` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </details>
        </article>
      ))}

      <div className="backup">
        <h2>Backup</h2>
        <p className="small muted">Your workouts are stored only in this browser. Export a backup regularly.</p>
        <div className="actions">
          <button className="secondary" onClick={exportBackup}>Export backup</button>
          <label className="secondary file-btn">
            Restore backup
            <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Restore backup file"
              onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
          </label>
        </div>
        {message && <p className="notice" role="status">{message}</p>}
      </div>
    </section>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
