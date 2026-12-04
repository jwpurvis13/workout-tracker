import { navigate } from '../App';
import { newDraftKey, nextTrainingDay, sessionForDay, trainingDays } from '../lib/logic';
import { getProgram, PROGRAMS } from '../lib/programs';
import { setState, useAppState } from '../lib/store';
import type { Program, ProgramDay, ProgramId } from '../lib/types';

function columnLabel(label: string): string {
  if (/^days? /i.test(label)) return label.replace(/^days? /i, '');
  return label.slice(0, 3);
}

function recoveryText(day: ProgramDay): string {
  const title = day.title ?? 'Recovery';
  return /rest\/recovery/i.test(title) ? 'Recovery' : title;
}

const SOFT_BREAKS: Record<string, string> = { Hamstrings: 'Ham\u00adstrings', Shoulders: 'Shoul\u00adders' };

function breakable(text: string): string {
  return text.replace(/[A-Za-z]{9,}/g, (w) => SOFT_BREAKS[w] ?? w);
}

function summary(program: Program): string {
  const perWeek = program.weeks[0].days.filter((d) => d.type === 'training').length;
  const parts = [`${program.weeks.length} weeks`];
  if (program.phases?.length) parts.push(`${program.phases.length} phases`);
  parts.push(`${perWeek} training days a week`, `${trainingDays(program).length} workouts`);
  return parts.join(' · ');
}

export function CalendarScreen({ programId }: { programId?: ProgramId }) {
  const state = useAppState();
  const program = getProgram(programId ?? state.activeProgram);
  const next = nextTrainingDay(state, program);
  const columns = program.weeks[0].days.map((d) => columnLabel(d.label));
  const notes: { mark: number; week: number; day: ProgramDay }[] = [];

  const select = (id: ProgramId) => {
    setState((s) => ({ ...s, activeProgram: id }));
    navigate(`/calendar/${id}`);
  };

  return (
    <section>
      <h1>Calendars</h1>
      <div className="segmented" role="group" aria-label="Program">
        {PROGRAMS.map((p) => (
          <button key={p.id} className={p.id === program.id ? 'active' : ''} aria-pressed={p.id === program.id} onClick={() => select(p.id)}>
            {p.name}
          </button>
        ))}
      </div>

      <div className="cal-sheet" data-testid={`calendar-${program.id}`}>
        <header className="cal-head">
          <span className="hero-program">Workout calendar</span>
          <h2>{program.name}</h2>
          <p className="hero-meta">{summary(program)}</p>
        </header>

        <div className="cal-grid" style={{ gridTemplateColumns: `24px repeat(${columns.length}, minmax(0, 1fr))` }} role="table" aria-label={`${program.name} calendar`}>
          <div className="cal-col" role="columnheader">Wk</div>
          {columns.map((c) => (
            <div key={c} className="cal-col" role="columnheader">{c}</div>
          ))}
          {program.weeks.map((w) => {
            const phase = program.phases?.find((p) => p.weeks[0] === w.week);
            return [
              phase && (
                <div key={`phase-${phase.id}`} className="cal-phase">{phase.name}</div>
              ),
              <div key={`wk-${w.week}`} className="cal-week" role="rowheader">{w.week}</div>,
              ...w.days.map((day) => {
                if (day.type === 'recovery') {
                  const done = state.recoveryDone[program.id]?.[day.key];
                  return (
                    <div key={day.key} className="cal-cell rest" role="cell">
                      <span className="cal-title">{recoveryText(day)}</span>
                      {done && <span className="cal-status">✓</span>}
                    </div>
                  );
                }
                const session = sessionForDay(state, program.id, day.key);
                const isNext = next?.day.key === day.key;
                const hasDraft = !!state.drafts[newDraftKey(program.id, day.key)];
                let mark: number | undefined;
                if (day.note) {
                  mark = notes.length + 1;
                  notes.push({ mark, week: w.week, day });
                }
                const title = program.workouts[day.workout ?? '']?.title ?? day.workout ?? '';
                return (
                  <button
                    key={day.key}
                    role="cell"
                    className={`cal-cell ${session ? 'done' : ''} ${isNext ? 'next' : ''}`}
                    onClick={() => navigate(session ? `/edit/${session.id}` : `/log/${program.id}/${day.key}`)}
                    aria-label={`Week ${w.week} ${day.label}: ${day.format ? `${day.format} ` : ''}${title}${session ? ', done' : isNext ? ', next' : ''}`}
                  >
                    {day.format && <span className="cal-format">{day.format}</span>}
                    <span className="cal-title">
                      {breakable(title)}
                      {mark && <sup>{mark}</sup>}
                    </span>
                    {(session || isNext || hasDraft) && (
                      <span className="cal-status">{session ? '✓' : isNext ? 'Next' : 'Draft'}</span>
                    )}
                  </button>
                );
              }),
            ];
          })}
        </div>

        <ul className="cal-legend small muted">
          <li><span className="cal-key done">✓</span> Done</li>
          <li><span className="cal-key next">Next</span> Up next</li>
          <li><span className="cal-key rest" /> Recovery</li>
        </ul>
        {notes.length > 0 && (
          <ol className="cal-notes small muted">
            {notes.map((n) => (
              <li key={n.mark} value={n.mark}>Week {n.week} {n.day.label}: {n.day.note}</li>
            ))}
          </ol>
        )}
      </div>
      <p className="small muted">Tap a workout to log it or open its saved log.</p>
    </section>
  );
}
