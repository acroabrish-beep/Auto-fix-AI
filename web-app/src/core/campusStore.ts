import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type {
  Attempt,
  AttemptLog,
  CampusClass,
  Language,
  LessonRead,
  Material,
  MaterialPage,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  Role,
  TaskAssignment,
  TaskDef,
} from './types';
import { applyTaskAction, addHintLog, submitAttempt as submitAttemptPure, type TaskActionResult } from './stateMachine';
import { scoreQuiz } from './scoring';
import { getTask } from '../modules/automotive/tasks';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

/** Keeps non-browser environments (tests, SSR) quiet; nothing is persisted there. */
const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function campusStorage(): StateStorage {
  return typeof localStorage === 'undefined' ? noopStorage : localStorage;
}

function isStaff(role: Role): boolean {
  return role === 'instructor' || role === 'admin';
}

function requireStaff(role: Role, action: string): void {
  if (!isStaff(role)) throw new Error(`Only instructors or admins can ${action}.`);
}

export interface MaterialInput {
  classId: string;
  title: string;
  unit: string;
  language: Language;
  pages: MaterialPage[];
  source: Material['source'];
}

interface LastMistake {
  en: string;
  am: string;
  at: string;
}

interface CampusState {
  role: Role;
  language: Language;
  currentUserId: string;
  currentUserName: string;
  enrolledClassIds: string[];
  classes: CampusClass[];
  materials: Material[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
  attempts: Attempt[];
  lessonReads: LessonRead[];
  taskAssignments: TaskAssignment[];
  lastMistake: LastMistake | null;

  setRole: (role: Role) => void;
  setLanguage: (language: Language) => void;
  joinClass: (inviteCode: string) => CampusClass | null;
  createClass: (name: string, unit: string, inviteCode: string) => CampusClass;
  regenerateInviteCode: (classId: string) => string | null;
  addMaterial: (input: MaterialInput) => Material;
  toggleTaskMaterial: (materialId: string, taskId: string) => void;
  createQuiz: (classId: string, title: string, questions: QuizQuestion[], materialId?: string) => Quiz;
  approveQuiz: (quizId: string) => void;
  recordQuizAttempt: (quizId: string, answers: number[]) => QuizAttempt | null;
  startAttempt: (taskId: string, classId: string) => Attempt;
  performStep: (attemptId: string, taskId: string, toolId: string, partId: string) => TaskActionResult | null;
  addHint: (attemptId: string, taskId: string) => void;
  submitAttemptToInstructor: (attemptId: string) => void;
  gradeAttempt: (attemptId: string, status: 'approved' | 'returned', comment: string) => void;
  toggleTaskAssignment: (classId: string, taskId: string) => void;
  markLessonRead: (materialId: string) => void;
  clearLastMistake: () => void;
}

const SEED_CLASSES: CampusClass[] = [
  {
    id: 'class-auto-201',
    name: 'Automotive Service Fundamentals',
    code: 'AUTO-201',
    unit: 'Automotive Technology',
    inviteCode: 'AUTO-201',
    createdAt: '2026-09-01T08:00:00.000Z',
  },
  {
    id: 'class-auto-202',
    name: 'Advanced Diagnostics & High-Voltage Safety',
    code: 'AUTO-202',
    unit: 'Advanced Diagnostics',
    inviteCode: 'AUTO-202',
    createdAt: '2026-09-05T08:00:00.000Z',
  },
];

const SEED_MATERIALS: Material[] = [
  {
    id: 'mat-oil-201',
    classId: 'class-auto-201',
    title: 'Oil & Filter Service — Unit 1',
    unit: 'Lubrication',
    language: 'en',
    source: 'seed',
    createdAt: '2026-09-02T08:00:00.000Z',
    taskIds: ['oil_filter_change'],
    pages: [
      {
        page: 1,
        text: 'Engine oil reduces friction and carries heat away from bearings. For the Toyota Vitz 1NR-FE engine use 0W-20 oil. The oil drain plug crush washer must be replaced at every oil change and the drain plug torqued to 30 Nm. Over-tightening the drain plug can strip the aluminium oil pan threads.',
      },
      {
        page: 2,
        text: 'Safety: park on level ground and switch the engine off. Never work under a vehicle supported only by a jack; lift at the reinforced frame rail jack points and lower the car onto rated jack stands. Collect used oil in a sealed drain pan because used oil is hazardous waste.',
      },
      {
        page: 3,
        text: 'To replace the oil filter, remove the old filter with an oil filter wrench. Smear a thin film of clean engine oil on the new gasket, install the new oil filter by hand until the gasket contacts the housing, then snug it. Refill the engine with 0W-20 oil, refit the filler cap and check the dipstick between MIN and MAX after running the engine for one minute.',
      },
    ],
  },
  {
    id: 'mat-battery-201',
    classId: 'class-auto-201',
    title: '12V Battery & Starting System — Unit 2',
    unit: 'Electrical & OBD-II',
    language: 'en',
    source: 'seed',
    createdAt: '2026-09-03T08:00:00.000Z',
    taskIds: ['battery_service', 'electrical_multimeter'],
    pages: [
      {
        page: 1,
        text: 'A healthy 12V battery at rest with the ignition OFF should measure about 12.6 volts. Disconnect the battery negative terminal first before any battery removal, and reconnect the negative terminal last. Remove rings and watches to prevent a short circuit across the battery terminals.',
      },
      {
        page: 2,
        text: 'With the engine running the alternator must deliver 13.8 to 14.2 volts charging voltage. A loose or corroded ground strap causes excessive voltage drop and a no-crank condition; ground voltage drop under load must stay below 0.1 volt. Low charging voltage with a warning lamp sets DTC P0562.',
      },
      {
        page: 3,
        text: 'The main fuse protects the ignition and electrical feed circuit. Replace a blown 40A main fuse only with an identical 40A rating after switching the ignition OFF. An open fuse causes no power to the affected circuits even when the battery voltage is normal.',
      },
    ],
  },
  {
    id: 'mat-brakes-201',
    classId: 'class-auto-201',
    title: 'Brake Pad Replacement — Unit 3',
    unit: 'Brakes',
    language: 'en',
    source: 'seed',
    createdAt: '2026-09-04T08:00:00.000Z',
    taskIds: ['brake_pad_replace'],
    pages: [
      {
        page: 1,
        text: 'Support the front of the vehicle on rated jack stands under the frame rails before removing a wheel. Chock the rear wheels. Consult the owner manual for the wheel nut torque; on this training vehicle the wheel nuts are torqued to 103 Nm.',
      },
      {
        page: 2,
        text: 'Remove the brake caliper bolts and hang the caliper with a support so the brake hose is never stretched or loaded. Compress the caliper piston slowly, install new brake pads and clips, refit the caliper and torque the bolts to specification. Always replace brake pads in axle sets.',
      },
      {
        page: 3,
        text: 'After the wheel is refitted, pump the brake pedal several times until it feels firm before moving the vehicle. A soft or long pedal means air in the hydraulic system or an improperly seated pad and the vehicle must not be driven.',
      },
    ],
  },
  {
    id: 'mat-obd-201',
    classId: 'class-auto-201',
    title: 'OBD-II & Engine Management — Unit 4',
    unit: 'Electrical & OBD-II',
    language: 'en',
    source: 'seed',
    createdAt: '2026-09-06T08:00:00.000Z',
    taskIds: ['spark_plug_replace', 'obd2_diagnosis'],
    pages: [
      {
        page: 1,
        text: 'Diagnostic trouble code P0301 indicates a misfire detected in cylinder 1, and P0302 indicates cylinder 2. P0171 means the fuel system is too lean on bank 1. Always read freeze-frame data and inspect the engine before replacing parts. Spark plug torque for the 1NR-FE engine is 18 Nm.',
      },
      {
        page: 2,
        text: 'Test an ignition coil by measuring primary resistance with a digital multimeter, typically 0.4 to 0.7 ohm. A faulty coil can cause a misfire and a flashing or steady check engine lamp. Confirm the ignition is OFF before disconnecting any coil connector.',
      },
      {
        page: 3,
        text: 'A lean code P0171 may be caused by a cracked air intake boot or vacuum leak behind the mass air flow sensor. Inspect the air filter box, intake boot clamps and MAF sensor. Clear diagnostic codes with a scan tool only after the physical fault has been repaired and verified.',
      },
    ],
  },
  {
    id: 'mat-hv-202',
    classId: 'class-auto-202',
    title: 'Advanced Diagnostics Lab — Relative Compression',
    unit: 'Advanced Diagnostics',
    language: 'en',
    source: 'seed',
    createdAt: '2026-09-07T08:00:00.000Z',
    taskIds: [],
    pages: [
      {
        page: 1,
        text: 'Relative compression testing compares cranking current peaks on a high-current clamp. In the AUTO-202 advanced lab the relative compression profile is recorded with the fuel injectors disabled and the throttle wide open. A low peak on one cylinder indicates a mechanical compression loss.',
      },
      {
        page: 2,
        text: 'Oscilloscope analysis of a 60-2 crankshaft position sensor produces a missing-tooth sync gap every revolution. Compare the camshaft position signal edge with the crankshaft gap to verify timing chain correlation.',
      },
    ],
  },
];

const SEED_QUIZZES: Quiz[] = [
  {
    id: 'quiz-oil-201',
    classId: 'class-auto-201',
    materialId: 'mat-oil-201',
    title: 'Oil & Filter Service Check',
    status: 'published',
    createdAt: '2026-09-08T08:00:00.000Z',
    questions: [
      {
        id: 'q-oil-1',
        prompt: 'What torque is specified for the 1NR-FE oil drain plug?',
        options: ['10 Nm', '18 Nm', '30 Nm', '103 Nm'],
        answerIndex: 2,
        explanation: 'The drain plug is torqued to 30 Nm with a new crush washer.',
      },
      {
        id: 'q-oil-2',
        prompt: 'Which oil viscosity is specified for the Vitz 1NR-FE?',
        options: ['0W-20', '15W-40', '20W-50', '85W-90'],
        answerIndex: 0,
        explanation: 'The training material specifies 0W-20.',
      },
      {
        id: 'q-oil-3',
        prompt: 'You are working under a car. What support is required?',
        options: ['The jack only', 'Rated jack stands under the frame rails', 'A stack of bricks', 'No support if the parking brake is on'],
        answerIndex: 1,
        explanation: 'Never work under a vehicle supported only by a jack.',
      },
    ],
  },
  {
    id: 'quiz-adv-202',
    classId: 'class-auto-202',
    materialId: 'mat-hv-202',
    title: 'Relative Compression Lab Check',
    status: 'published',
    createdAt: '2026-09-09T08:00:00.000Z',
    questions: [
      {
        id: 'q-adv-1',
        prompt: 'A relative compression test compares what during cranking?',
        options: ['Cranking current peaks', 'Wheel speed', 'Brake fluid level', 'Coolant colour'],
        answerIndex: 0,
        explanation: 'The lab uses cranking current peaks on a high-current clamp.',
      },
    ],
  },
];

const SEED_LOGS: AttemptLog[] = [
  { at: '2026-10-10T09:00:00.000Z', stepIndex: 0, action: 'step', toolId: 'jack_stands', partId: 'jack_points', pointsDelta: 10, messageEn: 'Vehicle supported safely on jack stands.', messageAm: 'መኪናው በጃክ ስታንዶች በአስተማማኝ ሁኔታ ተደግፏል።' },
  { at: '2026-10-10T09:01:00.000Z', stepIndex: 1, action: 'wrong_part', toolId: 'socket_set', partId: 'oil_filter', pointsDelta: -5, messageEn: 'Wrong part for this step. Use the drain pan on the oil drain plug before loosening it.', messageAm: 'ለዚህ ደረጃ የተሳሳተ ክፍል።' },
  { at: '2026-10-10T09:02:00.000Z', stepIndex: 1, action: 'step', toolId: 'drain_pan', partId: 'oil_drain_plug', pointsDelta: 10, messageEn: 'Drain pan positioned under the drain plug.', messageAm: 'የመቀበያ ሳጥኑ ከመውጫ መዝጊያው ስር ተቀምጧል።' },
  { at: '2026-10-10T09:03:00.000Z', stepIndex: 2, action: 'step', toolId: 'socket_set', partId: 'oil_drain_plug', pointsDelta: 10, messageEn: 'Drain plug removed; oil is draining.', messageAm: 'መዝጊያው ተወግዷል፤ ዘይቱ እየፈሰሰ ነው።' },
  { at: '2026-10-10T09:05:00.000Z', stepIndex: 3, action: 'submit', pointsDelta: 0, messageEn: 'Submitted to instructor for review.', messageAm: 'ለግምገት ለአስተማሪ ተልኳል።' },
];

const SEED_ATTEMPTS: Attempt[] = [
  {
    id: 'attempt-seed-oil',
    taskId: 'oil_filter_change',
    classId: 'class-auto-201',
    studentId: 'student-1',
    studentName: 'Abebe Kebede',
    startedAt: '2026-10-10T09:00:00.000Z',
    submittedAt: '2026-10-10T09:05:00.000Z',
    status: 'submitted',
    earned: 25,
    mistakes: 1,
    safetyViolations: 0,
    stepIndex: 3,
    completed: false,
    log: SEED_LOGS,
  },
  {
    id: 'attempt-seed-brake',
    taskId: 'brake_pad_replace',
    classId: 'class-auto-201',
    studentId: 'student-3',
    studentName: 'Hana Girma',
    startedAt: '2026-10-11T10:00:00.000Z',
    status: 'in_progress',
    earned: 10,
    mistakes: 0,
    safetyViolations: 0,
    stepIndex: 1,
    completed: false,
    log: [
      { at: '2026-10-11T10:00:00.000Z', stepIndex: 0, action: 'step', toolId: 'jack_stands', partId: 'jack_points', pointsDelta: 10, messageEn: 'Front end safely supported on jack stands.', messageAm: 'የፊት ክፍሉ በጃክ ስታንዶች በአስተማማኝ ሁኔታ ተደግፏል።' },
    ],
  },
];

const SEED_TASK_ASSIGNMENTS: TaskAssignment[] = [
  { classId: 'class-auto-201', taskId: 'oil_filter_change', assignedAt: '2026-09-01T08:10:00.000Z' },
  { classId: 'class-auto-201', taskId: 'battery_service', assignedAt: '2026-09-01T08:11:00.000Z' },
  { classId: 'class-auto-201', taskId: 'brake_pad_replace', assignedAt: '2026-09-01T08:12:00.000Z' },
  { classId: 'class-auto-201', taskId: 'obd2_diagnosis', assignedAt: '2026-09-01T08:13:00.000Z' },
  { classId: 'class-auto-202', taskId: 'electrical_multimeter', assignedAt: '2026-09-05T08:10:00.000Z' },
  { classId: 'class-auto-202', taskId: 'obd2_diagnosis', assignedAt: '2026-09-05T08:11:00.000Z' },
];

export const useCampusStore = create<CampusState>()(
  persist(
    (set, get) => ({
      role: 'student',
      language: 'en',
      currentUserId: 'student-1',
      currentUserName: 'Abebe Kebede',
      enrolledClassIds: ['class-auto-201'],
      classes: SEED_CLASSES,
      materials: SEED_MATERIALS,
      quizzes: SEED_QUIZZES,
      quizAttempts: [],
      attempts: SEED_ATTEMPTS,
      lessonReads: [],
      taskAssignments: SEED_TASK_ASSIGNMENTS,
      lastMistake: null,

      setRole: (role) => set({ role }),
      setLanguage: (language) => set({ language }),

      joinClass: (inviteCode) => {
        const code = inviteCode.trim().toUpperCase();
        if (!code) return null;
        const found = get().classes.find((item) => item.inviteCode.toUpperCase() === code);
        if (!found) return null;
        if (!get().enrolledClassIds.includes(found.id)) {
          set({ enrolledClassIds: [...get().enrolledClassIds, found.id] });
        }
        return found;
      },

      createClass: (name, unit, inviteCode) => {
        requireStaff(get().role, 'create classes');
        const base = (inviteCode.trim() || name.trim()).toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
        const existingCodes = new Set(get().classes.map((item) => item.inviteCode.toUpperCase()));
        let code = base || `AUTO-${Math.floor(100 + Math.random() * 900)}`;
        while (existingCodes.has(code)) {
          code = `${base || 'AUTO'}-${Math.floor(10 + Math.random() * 90)}`;
        }
        const created: CampusClass = {
          id: uid('class'),
          name: name.trim() || 'Untitled Class',
          code,
          unit: unit.trim() || 'Automotive Technology',
          inviteCode: code,
          createdAt: nowIso(),
        };
        set({ classes: [...get().classes, created] });
        return created;
      },

      regenerateInviteCode: (classId) => {
        if (!isStaff(get().role)) return null;
        const target = get().classes.find((item) => item.id === classId);
        if (!target) return null;
        const existing = new Set(get().classes.map((item) => item.inviteCode.toUpperCase()));
        let next = '';
        do {
          next = `${target.code.split('-')[0] || 'AUTO'}-${Math.floor(1000 + Math.random() * 9000)}`;
        } while (existing.has(next));
        set({ classes: get().classes.map((item) => (item.id === classId ? { ...item, inviteCode: next } : item)) });
        return next;
      },

      addMaterial: (input) => {
        requireStaff(get().role, 'add materials');
        const pages = input.pages
          .filter((page) => page.text.trim().length > 0)
          .map((page, index) => ({
            page: Number.isInteger(page.page) && page.page > 0 ? page.page : index + 1,
            text: page.text.trim(),
          }));
        if (pages.length === 0) throw new Error('Material has no page text to save.');
        const material: Material = {
          id: uid('mat'),
          classId: input.classId,
          title: input.title.trim() || 'Untitled Material',
          unit: input.unit.trim() || 'General',
          language: input.language,
          pages,
          createdAt: nowIso(),
          source: input.source,
          taskIds: [],
        };
        set({ materials: [...get().materials, material] });
        return material;
      },

      toggleTaskMaterial: (materialId, taskId) => {
        if (!isStaff(get().role)) return;
        set({
          materials: get().materials.map((material) => {
            if (material.id !== materialId) return material;
            const has = material.taskIds.includes(taskId);
            return { ...material, taskIds: has ? material.taskIds.filter((id) => id !== taskId) : [...material.taskIds, taskId] };
          }),
        });
      },

      createQuiz: (classId, title, questions, materialId) => {
        requireStaff(get().role, 'create quizzes');
        const quizQuestions = questions.map((question) => ({
          ...question,
          id: question.id || uid('q'),
          options: question.options.map((option) => option.trim()).filter(Boolean),
        })).filter((question) => question.prompt.trim() && question.options.length >= 2 && question.answerIndex >= 0 && question.answerIndex < question.options.length);
        if (quizQuestions.length === 0) throw new Error('Quiz needs at least one valid question.');
        const quiz: Quiz = {
          id: uid('quiz'),
          classId,
          materialId,
          title: title.trim() || 'Untitled Quiz',
          status: 'draft',
          questions: quizQuestions,
          createdAt: nowIso(),
        };
        set({ quizzes: [...get().quizzes, quiz] });
        return quiz;
      },

      approveQuiz: (quizId) => {
        if (!isStaff(get().role)) return;
        set({
          quizzes: get().quizzes.map((quiz) =>
            quiz.id === quizId && quiz.questions.length > 0 ? { ...quiz, status: 'published' } : quiz,
          ),
        });
      },

      recordQuizAttempt: (quizId, answers) => {
        const quiz = get().quizzes.find((item) => item.id === quizId);
        if (!quiz || quiz.status !== 'published') return null;
        const { role, enrolledClassIds } = get();
        if (role === 'student' && !enrolledClassIds.includes(quiz.classId)) return null;
        const scorePct = scoreQuiz(answers, quiz.questions.map((question) => question.answerIndex));
        const attempt: QuizAttempt = {
          id: uid('qattempt'),
          quizId,
          classId: quiz.classId,
          studentId: get().currentUserId,
          answers: [...answers],
          scorePct,
          submittedAt: nowIso(),
        };
        set({ quizAttempts: [...get().quizAttempts, attempt] });
        return attempt;
      },

      startAttempt: (taskId, classId) => {
        const task = getTask(taskId);
        if (!task) throw new Error(`Unknown task: ${taskId}`);
        const { role, enrolledClassIds, classes } = get();
        if (!classes.some((item) => item.id === classId)) throw new Error(`Unknown class: ${classId}`);
        if (role === 'student' && !enrolledClassIds.includes(classId)) {
          throw new Error('You are not enrolled in this class.');
        }
        const existing = get().attempts.find(
          (attempt) =>
            attempt.taskId === taskId &&
            attempt.studentId === get().currentUserId &&
            attempt.classId === classId &&
            attempt.status === 'in_progress',
        );
        if (existing) return existing;
        const attempt: Attempt = {
          id: uid('attempt'),
          taskId,
          classId,
          studentId: get().currentUserId,
          studentName: get().currentUserName,
          startedAt: nowIso(),
          status: 'in_progress',
          earned: 0,
          mistakes: 0,
          safetyViolations: 0,
          stepIndex: 0,
          completed: false,
          log: [],
        };
        set({ attempts: [attempt, ...get().attempts] });
        return attempt;
      },

      performStep: (attemptId, taskId, toolId, partId) => {
        const task = getTask(taskId);
        const attempt = get().attempts.find((item) => item.id === attemptId);
        if (!task || !attempt) return null;
        if (get().role === 'student' && attempt.studentId !== get().currentUserId) return null;
        const result = applyTaskAction(task, attempt, toolId, partId);
        if (result.outcome === 'ignored') return result;
        set({
          attempts: get().attempts.map((item) => (item.id === attemptId ? result.attempt : item)),
          lastMistake: result.log && result.log.pointsDelta < 0 ? { en: result.log.messageEn, am: result.log.messageAm, at: result.log.at } : get().lastMistake,
        });
        return result;
      },

      addHint: (attemptId, taskId) => {
        const task = getTask(taskId);
        const attempt = get().attempts.find((item) => item.id === attemptId);
        if (!task || !attempt) return;
        if (get().role === 'student' && attempt.studentId !== get().currentUserId) return;
        const updated = addHintLog(task, attempt);
        set({ attempts: get().attempts.map((item) => (item.id === attemptId ? updated : item)) });
      },

      submitAttemptToInstructor: (attemptId) => {
        const target = get().attempts.find((attempt) => attempt.id === attemptId);
        if (!target || !target.completed || target.status !== 'in_progress') return;
        if (get().role === 'student' && target.studentId !== get().currentUserId) return;
        set({
          attempts: get().attempts.map((attempt) => (attempt.id === attemptId ? submitAttemptPure(attempt) : attempt)),
        });
      },

      gradeAttempt: (attemptId, status, comment) => {
        if (!isStaff(get().role)) return;
        const target = get().attempts.find((attempt) => attempt.id === attemptId);
        if (!target || (target.status !== 'submitted' && target.status !== 'returned')) return;
        set({
          attempts: get().attempts.map((attempt) =>
            attempt.id === attemptId
              ? { ...attempt, status, instructorComment: comment.trim() || undefined }
              : attempt,
          ),
        });
      },

      toggleTaskAssignment: (classId, taskId) => {
        if (!isStaff(get().role)) return;
        const existing = get().taskAssignments.some((item) => item.classId === classId && item.taskId === taskId);
        set({
          taskAssignments: existing
            ? get().taskAssignments.filter((item) => !(item.classId === classId && item.taskId === taskId))
            : [...get().taskAssignments, { classId, taskId, assignedAt: nowIso() }],
        });
      },

      markLessonRead: (materialId) => {
        const { lessonReads, currentUserId, role, enrolledClassIds, materials } = get();
        const material = materials.find((item) => item.id === materialId);
        if (!material) return;
        if (role === 'student' && !enrolledClassIds.includes(material.classId)) return;
        if (lessonReads.some((read) => read.materialId === materialId && read.studentId === currentUserId)) return;
        set({ lessonReads: [...lessonReads, { materialId, studentId: currentUserId, readAt: nowIso() }] });
      },

      clearLastMistake: () => set({ lastMistake: null }),
    }),
    {
      name: 'autofix.campus.v1',
      version: 1,
      storage: createJSONStorage(campusStorage),
    },
  ),
);

// Selectors (pure helpers over store state)
export function visibleClasses(state: Pick<CampusState, 'role' | 'classes' | 'enrolledClassIds'>): CampusClass[] {
  if (state.role === 'student') {
    return state.classes.filter((item) => state.enrolledClassIds.includes(item.id));
  }
  return state.classes;
}

export function visibleMaterials(
  state: Pick<CampusState, 'role' | 'materials' | 'enrolledClassIds'>,
  classId?: string,
): Material[] {
  return state.materials.filter((material) => {
    if (classId && material.classId !== classId) return false;
    return state.role !== 'student' || state.enrolledClassIds.includes(material.classId);
  });
}

export function visibleQuizzes(
  state: Pick<CampusState, 'role' | 'quizzes' | 'enrolledClassIds'>,
): Quiz[] {
  return state.quizzes.filter((quiz) => {
    if (state.role === 'student') {
      return quiz.status === 'published' && state.enrolledClassIds.includes(quiz.classId);
    }
    return true;
  });
}

export function visibleAttempts(
  state: Pick<CampusState, 'role' | 'attempts' | 'enrolledClassIds' | 'currentUserId'>,
): Attempt[] {
  return state.attempts.filter((attempt) =>
    state.role === 'student'
      ? attempt.studentId === state.currentUserId && state.enrolledClassIds.includes(attempt.classId)
      : true,
  );
}

export function className(state: Pick<CampusState, 'classes'>, classId: string): string {
  return state.classes.find((item) => item.id === classId)?.name ?? classId;
}

/** Task ids assigned to one class; students only see these practical tasks. */
export function taskIdsForClass(state: Pick<CampusState, 'taskAssignments'>, classId: string): string[] {
  return state.taskAssignments.filter((item) => item.classId === classId).map((item) => item.taskId);
}

export type { CampusState, TaskDef };
