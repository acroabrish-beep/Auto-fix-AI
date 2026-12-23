import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { addHintLog, applyTaskAction, type TaskActionResult } from '../core/stateMachine';
import type { Attempt } from '../core/types';
import { WORKSHOP_TRAINING_TASKS, getTrainingTask } from './trainingTasks';

export const TRAINING_STORAGE_KEY = 'autofix.workshop-training.v1';

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function trainingStorage(): StateStorage {
  return typeof localStorage === 'undefined' ? noopStorage : localStorage;
}

export function createTrainingAttempt(taskId: string, now = Date.now()): Attempt {
  return {
    id: `train-${taskId}-${now.toString(36)}`,
    taskId,
    classId: 'workshop-local',
    studentId: 'local-trainee',
    studentName: 'Workshop trainee',
    startedAt: new Date(now).toISOString(),
    status: 'in_progress',
    earned: 0,
    mistakes: 0,
    safetyViolations: 0,
    stepIndex: 0,
    completed: false,
    log: [],
  };
}

interface TrainingState {
  activeTaskId: string;
  attempts: Record<string, Attempt>;
  selectTask: (taskId: string) => void;
  ensureAttempt: (taskId: string) => Attempt;
  act: (taskId: string, toolId: string, partId: string) => TaskActionResult | null;
  hint: (taskId: string) => void;
  restart: (taskId: string) => Attempt;
}

export const useTrainingStore = create<TrainingState>()(
  persist(
    (set, get) => ({
      activeTaskId: WORKSHOP_TRAINING_TASKS[0]?.id ?? '',
      attempts: {},

      selectTask: (taskId) => {
        if (!getTrainingTask(taskId)) return;
        set({ activeTaskId: taskId });
        get().ensureAttempt(taskId);
      },

      ensureAttempt: (taskId) => {
        const existing = get().attempts[taskId];
        if (existing) return existing;
        const attempt = createTrainingAttempt(taskId);
        set((state) => ({ attempts: { ...state.attempts, [taskId]: attempt } }));
        return attempt;
      },

      act: (taskId, toolId, partId) => {
        const task = getTrainingTask(taskId);
        const attempt = get().attempts[taskId];
        if (!task || !attempt) return null;
        const result = applyTaskAction(task, attempt, toolId, partId);
        if (result.outcome !== 'ignored') {
          set((state) => ({ attempts: { ...state.attempts, [taskId]: result.attempt } }));
        }
        return result;
      },

      hint: (taskId) => {
        const task = getTrainingTask(taskId);
        const attempt = get().attempts[taskId];
        if (!task || !attempt || attempt.completed) return;
        const updated = addHintLog(task, attempt);
        set((state) => ({ attempts: { ...state.attempts, [taskId]: updated } }));
      },

      restart: (taskId) => {
        const attempt = createTrainingAttempt(taskId);
        set((state) => ({ attempts: { ...state.attempts, [taskId]: attempt } }));
        return attempt;
      },
    }),
    {
      name: TRAINING_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(trainingStorage),
    },
  ),
);
