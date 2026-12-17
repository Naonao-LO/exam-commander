export type Importance = '高' | '中' | '低';

export type ItemStatus = 'unseen' | 'mastered' | 'fuzzy';

export type TopicPhaseStatus = 'todo' | 'done';

export type DayMode = 'standard' | 'light' | 'rest';

export type CoursePriorityMode = 'primary' | 'secondary' | 'paused';

export interface PrincipleCard {
  id: string;
  title: string;
  coreQuestion: string;
  logicChain: string;
  formulaAndCondition: string;
  pitfallComparison: string;
  status: ItemStatus;
}

export interface PracticeProblem {
  id: string;
  typeLabel: string;
  stem: string;
  hint1: string;
  hint2: string;
  solution: string;
  mistakeSummary?: string;
  status: ItemStatus;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Topic {
  id: string;
  order: number;
  moduleName?: string;
  title: string;
  importance: Importance;
  summary?: string;
  notesMarkdown?: string;
  checklist?: ChecklistItem[];
  cards: PrincipleCard[];
  problems: PracticeProblem[];
  round1Status: TopicPhaseStatus;
  round2Status: TopicPhaseStatus;
  round1Date?: string; // YYYY-MM-DD
  round2Date?: string; // YYYY-MM-DD
  pinnedRound1?: boolean;
  pinnedRound2?: boolean;
}

export interface Course {
  id: string;
  name: string;
  examDate: string; // YYYY-MM-DD
  color: string;
  priorityMode: CoursePriorityMode;
  round2Days: number; // Number of active study days before exam reserved for Round 2
  topics: Topic[];
}

export interface SyncConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  syncKey: string;
  autoSync: boolean;
  lastSyncedAt?: string;
}

export interface AppState {
  courses: Course[];
  daySettings: Record<string, DayMode>;
  defaultDailyHours: number;
  syncConfig: SyncConfig;
  updatedAt: string;
}

export interface ScheduledTask {
  courseId: string;
  courseName: string;
  courseColor: string;
  examDate: string;
  topicId: string;
  topic: Topic;
  phase: 1 | 2;
  date: string;
  loadWeight: number;
}
