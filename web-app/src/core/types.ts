export type Role = 'student' | 'instructor' | 'admin';
export type Language = 'en' | 'am';

export interface Bilingual {
  en: string;
  am: string;
}

export interface CampusClass {
  id: string;
  name: string;
  code: string;
  unit: string;
  inviteCode: string;
  createdAt: string;
}

export interface MaterialPage {
  page: number;
  text: string;
}

export interface Material {
  id: string;
  classId: string;
  title: string;
  unit: string;
  language: Language;
  pages: MaterialPage[];
  createdAt: string;
  source: 'upload' | 'manual' | 'seed';
  taskIds: string[];
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation?: string;
}

export interface Quiz {
  id: string;
  classId: string;
  materialId?: string;
  title: string;
  status: 'draft' | 'published';
  questions: QuizQuestion[];
  createdAt: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  classId: string;
  studentId: string;
  answers: number[];
  scorePct: number;
  submittedAt: string;
}

export interface TaskStepDef {
  id: string;
  title: Bilingual;
  instruction: Bilingual;
  requiredTool: string;
  targetPart: string;
  /** Step ids that must already be completed before this step is valid. */
  preconditions: string[];
  isSafetyStep: boolean;
  points: number;
  penalty: number;
  errorEn: string;
  errorAm: string;
  hintEn: string;
  hintAm: string;
  successEn: string;
  successAm: string;
}

export interface TaskDef {
  id: string;
  title: Bilingual;
  unit: string;
  safety: Bilingual;
  timeMinutes: number;
  steps: TaskStepDef[];
}

export type LogAction =
  | 'step'
  | 'wrong_tool'
  | 'wrong_part'
  | 'safety_blocked'
  | 'hint'
  | 'complete'
  | 'submit';

export interface AttemptLog {
  at: string;
  stepIndex: number;
  action: LogAction;
  toolId?: string;
  partId?: string;
  pointsDelta: number;
  messageEn: string;
  messageAm: string;
}

export interface Attempt {
  id: string;
  taskId: string;
  classId: string;
  studentId: string;
  studentName: string;
  startedAt: string;
  submittedAt?: string;
  status: 'in_progress' | 'submitted' | 'approved' | 'returned';
  earned: number;
  mistakes: number;
  safetyViolations: number;
  stepIndex: number;
  completed: boolean;
  log: AttemptLog[];
  instructorComment?: string;
}

export interface LessonRead {
  materialId: string;
  studentId: string;
  readAt: string;
}

export interface TaskAssignment {
  classId: string;
  taskId: string;
  assignedAt: string;
}

export interface PartDef {
  id: string;
  name: Bilingual;
  system: string;
  fn: Bilingual;
  safety: Bilingual;
  linkedUnit: string;
  linkedPage: number;
}

export interface ToolDef {
  id: string;
  name: Bilingual;
  implemented: boolean;
  hintEn?: string;
}
