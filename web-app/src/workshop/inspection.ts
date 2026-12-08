import {
  INSPECTION_TARGETS,
  getWorkshopPart,
  type WorkshopPartId,
} from './workshopData';
import type { TaskFeedback } from './oilChange';

export interface InspectionState {
  targetIndex: number;
  found: WorkshopPartId[];
  mistakes: number;
  completed: boolean;
  feedback: TaskFeedback | null;
  startedAt: number;
}

export function createInspectionState(now = Date.now()): InspectionState {
  return {
    targetIndex: 0,
    found: [],
    mistakes: 0,
    completed: false,
    feedback: {
      type: 'info',
      message: `Find the ${getWorkshopPart(INSPECTION_TARGETS[0].part)?.label ?? 'first component'} and click it in the 3D vehicle.`,
    },
    startedAt: now,
  };
}

export function inspectionScore(state: InspectionState): number {
  return Math.max(0, 100 - state.mistakes * 10);
}

export function inspectionProgress(state: InspectionState): number {
  if (INSPECTION_TARGETS.length === 0) return 0;
  return state.found.length / INSPECTION_TARGETS.length;
}

export function inspectionPassed(state: InspectionState): boolean {
  return state.completed && inspectionScore(state) >= 75;
}

export function inspectPart(
  state: InspectionState,
  partId: WorkshopPartId,
): InspectionState {
  if (state.completed) {
    return {
      ...state,
      feedback: { type: 'info', message: 'The identification task is already complete.' },
    };
  }

  const target = INSPECTION_TARGETS[state.targetIndex];
  if (!target) {
    return {
      ...state,
      completed: true,
      feedback: { type: 'success', message: 'All components identified.' },
    };
  }

  if (partId !== target.part) {
    return {
      ...state,
      mistakes: state.mistakes + 1,
      feedback: {
        type: 'error',
        message: `Not the current target. ${target.hint}`,
      },
    };
  }

  const nextIndex = state.targetIndex + 1;
  const completed = nextIndex >= INSPECTION_TARGETS.length;
  const nextTarget = INSPECTION_TARGETS[nextIndex];
  const foundLabel = getWorkshopPart(partId)?.label ?? 'Component';

  return {
    ...state,
    targetIndex: nextIndex,
    found: [...state.found, partId],
    completed,
    feedback: {
      type: 'success',
      message: completed
        ? `${foundLabel} found. All target components identified.`
        : `${foundLabel} found. Next: find the ${
            nextTarget ? getWorkshopPart(nextTarget.part)?.label ?? 'next component' : 'next component'
          }.`,
    },
  };
}
