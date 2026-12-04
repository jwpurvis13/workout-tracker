export type ProgramId = 'liift-more' | 'maxbuilt';

export interface SetTarget { set: number; reps: number }
export interface ProgramExercise { name: string; sets: SetTarget[]; perSide?: boolean; weightLabel?: string }
export interface Workout { title: string; muscleGroups?: string[]; exercises?: ProgramExercise[] }
export interface ProgramDay {
  key: string;
  label: string;
  type: 'training' | 'recovery';
  format?: string;
  workout?: string;
  title?: string;
  note?: string;
  /** Default exercises for this day (LIIFT MORE tracker, unshaded cells for the week). */
  exercises?: string[];
}
export interface ProgramWeek { week: number; days: ProgramDay[] }
export interface Phase { id: string; name: string; weeks: number[] }
export interface LibraryGroup { group: string; exercises: string[] }
export interface Program {
  id: ProgramId;
  name: string;
  sources: string[];
  weightLabel: string;
  defaultSetRows?: number;
  phases?: Phase[];
  workouts: Record<string, Workout>;
  exerciseLibrary?: LibraryGroup[];
  weeks: ProgramWeek[];
}
export interface DayRef { program: Program; week: number; day: ProgramDay; phase?: Phase }

export interface SavedSet { setNumber: number; targetReps: number | null; reps: number; weight: number | null }
export interface SessionExercise { name: string; key: string; perSide?: boolean; sets: SavedSet[] }
export interface Session {
  id: string;
  programId: ProgramId;
  dayKey: string;
  week: number;
  dayLabel: string;
  title: string;
  date: string;
  completedAt: string;
  updatedAt: string;
  exercises: SessionExercise[];
}

export interface DraftSet { setNumber: number; targetReps: number | null; reps: string; weight: string }
export interface DraftExercise { name: string; key: string; perSide?: boolean; weightLabel?: string; sets: DraftSet[] }
export interface Draft { date: string; exercises: DraftExercise[]; updatedAt: string }

export interface AppState {
  schemaVersion: 1;
  activeProgram: ProgramId;
  sessions: Session[];
  recoveryDone: Partial<Record<ProgramId, Record<string, string>>>;
  drafts: Record<string, Draft>;
}
