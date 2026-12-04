import { useEffect, useState } from 'react';
import { findDay, getProgram } from './lib/programs';
import { nextTrainingDay } from './lib/logic';
import { useAppState } from './lib/store';
import type { ProgramId } from './lib/types';
import { ProgramsScreen } from './screens/ProgramsScreen';
import { LogScreen } from './screens/LogScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { CalendarScreen } from './screens/CalendarScreen';

export function navigate(path: string) {
  window.location.hash = path;
}

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#/, '') || '/programs';
}

export function App() {
  const state = useAppState();
  const path = useHash();
  const parts = path.split('/').filter(Boolean);
  const tab = parts[0] === 'edit' ? 'history' : parts[0];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  let screen: JSX.Element;
  if (parts[0] === 'log' && parts[1] && parts[2]) {
    const ref = findDay(getProgram(parts[1] as ProgramId), parts[2]);
    screen = ref ? <LogScreen key={path} dayRef={ref} /> : <NotFound />;
  } else if (parts[0] === 'log') {
    const next = nextTrainingDay(state, getProgram(state.activeProgram));
    screen = next ? <LogScreen key={next.day.key} dayRef={next} /> : <p className="empty">Every training day is complete.</p>;
  } else if (parts[0] === 'edit' && parts[1]) {
    const session = state.sessions.find((s) => s.id === parts[1]);
    const ref = session && findDay(getProgram(session.programId), session.dayKey);
    screen = session && ref ? <LogScreen key={path} dayRef={ref} session={session} /> : <NotFound />;
  } else if (parts[0] === 'history') {
    screen = <HistoryScreen />;
  } else if (parts[0] === 'calendar') {
    const id = parts[1] === 'liift-more' || parts[1] === 'maxbuilt' ? (parts[1] as ProgramId) : undefined;
    screen = <CalendarScreen key={path} programId={id} />;
  } else if (parts[0] === 'progress') {
    screen = <ProgressScreen />;
  } else {
    screen = <ProgramsScreen />;
  }

  return (
    <div className="app">
      <main>{screen}</main>
      <nav className="tabbar" aria-label="Main">
        {[
          ['programs', 'Programs'],
          ['calendar', 'Calendar'],
          ['log', 'Log Workout'],
          ['progress', 'Progress'],
          ['history', 'History'],
        ].map(([id, label]) => (
          <a key={id} href={`#/${id}`} className={tab === id || (!tab && id === 'programs') ? 'active' : ''}>
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}

function NotFound() {
  return <p className="empty">That workout could not be found.</p>;
}
