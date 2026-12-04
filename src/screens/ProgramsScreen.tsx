import { navigate } from '../App';
import { formatDate, todayISO } from '../lib/dates';
import { completedCount, newDraftKey, nextTrainingDay, sessionForDay, trainingDays } from '../lib/logic';
import { photoFor } from '../lib/photos';
import { getProgram, PROGRAMS, workoutTitle } from '../lib/programs';
import { setState, useAppState } from '../lib/store';
import type { DayRef, ProgramId } from '../lib/types';

export function dayHeading(ref: DayRef): string {
  return `Week ${ref.week} · ${ref.day.label}`;
}

export function ProgramsScreen() {
  const state = useAppState();
  const program = getProgram(state.activeProgram);
  const next = nextTrainingDay(state, program);

  const select = (id: ProgramId) => setState((s) => ({ ...s, activeProgram: id }));
  const toggleRecovery = (dayKey: string) =>
    setState((s) => {
      const done = { ...(s.recoveryDone[program.id] ?? {}) };
      if (done[dayKey]) delete done[dayKey];
      else done[dayKey] = todayISO();
      return { ...s, recoveryDone: { ...s.recoveryDone, [program.id]: done } };
    });

  return (
    <section>
      <h1>Programs</h1>
      <div className="program-cards">
        {PROGRAMS.map((p) => {
          const n = nextTrainingDay(state, p);
          const total = trainingDays(p).length;
          return (
            <button
              key={p.id}
              className={`program-card ${p.id === program.id ? 'selected' : ''}`}
              onClick={() => select(p.id)}
              aria-pressed={p.id === program.id}
              data-testid={`program-card-${p.id}`}
            >
              <strong>{p.name}</strong>
              {p.id === program.id && <span className="sel">✓ Selected</span>}
              <span className="muted">
                {completedCount(state, p)}/{total} workouts done
              </span>
              <span className="small">{n ? `Next: Wk ${n.week} ${n.day.label} — ${workoutTitle(p, n.day)}` : 'Program complete'}</span>
            </button>
          );
        })}
      </div>

      {next && (
        <div className="next-card" data-testid="next-day">
          <img className="hero-img" src={photoFor(workoutTitle(program, next.day)).src} alt="" />
          <span className="hero-program">Up next · {program.name}</span>
          <h2>{workoutTitle(program, next.day)}</h2>
          <p className="hero-meta">
            {dayHeading(next)}
            {next.phase ? ` · ${next.phase.name}` : ''}
          </p>
          <button className="primary" onClick={() => navigate(`/log/${program.id}/${next.day.key}`)}>
            {state.drafts[newDraftKey(program.id, next.day.key)] ? 'Continue draft' : 'Log this workout'}
          </button>
        </div>
      )}

      <div className="calendar-head">
        <h2>Schedule</h2>
        <a className="link-btn" href={`#/calendar/${program.id}`}>Full calendar view</a>
      </div>

      <div className="calendar">
        {program.weeks.map((w) => {
          const phase = program.phases?.find((p) => p.weeks[0] === w.week);
          return (
            <div key={w.week}>
              {phase && <h3 className="phase">{phase.name}</h3>}
              <div className="week" aria-label={`Week ${w.week}`}>
                <div className="week-label">Week {w.week}</div>
                {w.days.map((day) => {
                  const session = sessionForDay(state, program.id, day.key);
                  const hasDraft = !!state.drafts[newDraftKey(program.id, day.key)];
                  const isNext = next?.day.key === day.key;
                  if (day.type === 'recovery') {
                    const done = state.recoveryDone[program.id]?.[day.key];
                    return (
                      <button key={day.key} className={`day recovery ${done ? 'done' : ''}`} onClick={() => toggleRecovery(day.key)}>
                        <span className="day-label">{day.label}</span>
                        <span className="day-title">{workoutTitle(program, day)}</span>
                        <span className="day-status">{done ? '✓ Done' : 'Recovery'}</span>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={day.key}
                      className={`day ${session ? 'done' : ''} ${isNext ? 'next' : ''}`}
                      onClick={() => navigate(session ? `/edit/${session.id}` : `/log/${program.id}/${day.key}`)}
                      data-testid={`day-${program.id}-${day.key}`}
                    >
                      <span className="day-label">{day.label}</span>
                      <span className="day-title">{workoutTitle(program, day)}</span>
                      {day.note && <span className="small muted">{day.note}</span>}
                      <span className="day-status">
                        {session ? `✓ ${formatDate(session.date)}` : hasDraft ? 'Draft' : isNext ? 'Next' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
