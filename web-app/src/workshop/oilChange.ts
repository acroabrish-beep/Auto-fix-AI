import {
  OIL_CHANGE_STEPS,
  OIL_MISTAKE_PENALTY,
  OIL_PASS_SCORE,
  OIL_STEP_POINTS,
  getTool,
  type WorkshopPartId,
  type WorkshopToolId,
} from './workshopData';

export interface TaskFeedback {
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface OilChangeState {
  stepIndex: number;
  earned: number;
  mistakes: number;
  completed: boolean;
  feedback: TaskFeedback | null;
  startedAt: number;
}

export function createOilChangeState(now = Date.now()): OilChangeState {
  return {
    stepIndex: 0,
    earned: 0,
    mistakes: 0,
    completed: false,
    feedback: {
      type: 'info',
      message: 'Select a tool, then click the matching component in the 3D vehicle.',
    },
    startedAt: now,
  };
}

export function oilChangeScore(state: OilChangeState): number {
  return Math.max(0, state.earned - state.mistakes * OIL_MISTAKE_PENALTY);
}

export function oilChangeProgress(state: OilChangeState): number {
  if (OIL_CHANGE_STEPS.length === 0) return 0;
  return state.stepIndex / OIL_CHANGE_STEPS.length;
}

export function oilChangePassed(state: OilChangeState): boolean {
  return state.completed && oilChangeScore(state) >= OIL_PASS_SCORE;
}

export function attemptOilChangeAction(
  state: OilChangeState,
  toolId: WorkshopToolId,
  partId: WorkshopPartId,
): OilChangeState {
  if (state.completed) {
    return {
      ...state,
      feedback: { type: 'info', message: 'This oil change is already complete.' },
    };
  }

  const step = OIL_CHANGE_STEPS[state.stepIndex];
  if (!step) {
    return {
      ...state,
      completed: true,
      feedback: { type: 'success', message: 'Oil change complete.' },
    };
  }

  if (toolId !== step.tool) {
    const expectedTool = getTool(step.tool)?.label ?? step.tool;
    return {
      ...state,
      mistakes: state.mistakes + 1,
      feedback: {
        type: 'error',
        message: `Wrong tool. For this step use: ${expectedTool}.`,
      },
    };
  }

  if (partId !== step.part) {
    return {
      ...state,
      mistakes: state.mistakes + 1,
      feedback: {
        type: 'error',
        message: 'That is not the correct component for this step. Check the hint and try again.',
      },
    };
  }

  const nextStepIndex = state.stepIndex + 1;
  const completed = nextStepIndex >= OIL_CHANGE_STEPS.length;

  return {
    ...state,
    stepIndex: nextStepIndex,
    earned: state.earned + OIL_STEP_POINTS,
    completed,
    feedback: {
      type: 'success',
      message: completed
        ? `${step.success} Oil change complete.`
        : step.success,
    },
  };
}
