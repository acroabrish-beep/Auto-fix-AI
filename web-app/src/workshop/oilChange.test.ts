import { describe, expect, it, vi } from 'vitest';
import {
  OIL_CHANGE_STEPS,
  OIL_SAFETY_PENALTY,
  OIL_MISTAKE_PENALTY,
} from './workshopData';
import {
  OIL_CHANGE_STORAGE_KEY,
  attemptOilChangeAction,
  clearOilChangeState,
  createOilChangeState,
  loadOilChangeState,
  oilChangePassed,
  oilChangeProgress,
  oilChangeScore,
  parseOilChangeState,
  saveOilChangeState,
  serializeOilChangeState,
  type OilChangeState,
  type StorageLike,
} from './oilChange';

function completeCurrentStep(state: OilChangeState, now = 1_000): OilChangeState {
  const step = OIL_CHANGE_STEPS[state.stepIndex];
  if (!step) return state;
  return attemptOilChangeAction(state, step.tool, step.part, now);
}

function advanceToStep(targetIndex: number, now = 1_000): OilChangeState {
  let state = createOilChangeState(now);
  while (state.stepIndex < targetIndex) {
    state = completeCurrentStep(state, now);
  }
  return state;
}

function completeAll(state: OilChangeState, now = 2_000): OilChangeState {
  let next = state;
  while (!next.completed) {
    next = completeCurrentStep(next, now);
  }
  return next;
}

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  values: Map<string, string>;
} {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe('oil-change practical state machine', () => {
  it('defines bilingual steps with every required field and a 100-point total', () => {
    expect(OIL_CHANGE_STEPS.length).toBeGreaterThanOrEqual(10);
    let total = 0;
    for (const step of OIL_CHANGE_STEPS) {
      expect(step.title.trim().length).toBeGreaterThan(0);
      expect(step.titleAm.trim().length).toBeGreaterThan(0);
      expect(step.instruction.trim().length).toBeGreaterThan(0);
      expect(step.instructionAm.trim().length).toBeGreaterThan(0);
      expect(step.hintAm.trim().length).toBeGreaterThan(0);
      expect(step.successAm.trim().length).toBeGreaterThan(0);
      expect(step.safety.trim().length).toBeGreaterThan(0);
      expect(step.safetyAm.trim().length).toBeGreaterThan(0);
      expect(step.preconditions.length).toBeGreaterThan(0);
      expect(step.preconditionsAm.length).toBeGreaterThan(0);
      expect(step.points).toBeGreaterThan(0);
      total += step.points;
    }
    expect(total).toBe(100);
  });

  it('advances on the correct tool and part, logging each attempt and completing at 100%', () => {
    let state = createOilChangeState(500);
    expect(state.stepIndex).toBe(0);
    expect(oilChangeProgress(state)).toBe(0);

    for (const step of OIL_CHANGE_STEPS) {
      const before = state;
      state = attemptOilChangeAction(state, step.tool, step.part, 1_000 + step.points);
      expect(state.stepIndex).toBe(before.stepIndex + 1);
      expect(state.feedback?.type).toBe('success');
      expect(state.feedback?.messageAm).toBeTruthy();
      expect(state.attempts.at(-1)?.outcome).toBe('advanced');
      expect(state.attempts.at(-1)?.tool).toBe(step.tool);
      expect(state.attempts.at(-1)?.part).toBe(step.part);
    }

    expect(state.completed).toBe(true);
    expect(state.earned).toBe(100);
    expect(state.mistakes).toBe(0);
    expect(state.safetyViolations).toBe(0);
    expect(oilChangeScore(state)).toBe(100);
    expect(oilChangeProgress(state)).toBe(1);
    expect(oilChangePassed(state)).toBe(true);
    expect(state.attempts).toHaveLength(OIL_CHANGE_STEPS.length);
    expect(state.feedback?.message).toMatch(/complete/i);
  });

  it('penalises a wrong tool without advancing and records the attempt', () => {
    const start = createOilChangeState(500);
    const next = attemptOilChangeAction(start, 'obdScanner', 'hood', 800);

    expect(next.stepIndex).toBe(0);
    expect(next.completed).toBe(false);
    expect(next.mistakes).toBe(1);
    expect(next.safetyViolations).toBe(0);
    expect(next.earned).toBe(0);
    expect(oilChangeScore(next)).toBe(0);
    expect(next.feedback?.type).toBe('error');
    expect(next.feedback?.message).toMatch(/Wrong tool/i);
    expect(next.feedback?.messageAm).toBeTruthy();
    expect(next.attempts).toHaveLength(1);
    expect(next.attempts[0]).toMatchObject({
      stepIndex: 0,
      stepId: 'inspect',
      tool: 'obdScanner',
      part: 'hood',
      outcome: 'wrong-tool',
      penalty: OIL_MISTAKE_PENALTY,
      at: 800,
    });
  });

  it('penalises a wrong component without advancing', () => {
    const start = createOilChangeState(500);
    const next = attemptOilChangeAction(start, 'hand', 'battery', 900);

    expect(next.stepIndex).toBe(0);
    expect(next.mistakes).toBe(1);
    expect(next.feedback?.type).toBe('error');
    expect(next.feedback?.message).toMatch(/Wrong component/i);
    expect(next.attempts[0]?.outcome).toBe('wrong-part');
  });

  it('blocks going underneath before axle stands and logs a safety violation', () => {
    const lifted = advanceToStep(2); // inspect and lift complete, stands outstanding
    const attempted = attemptOilChangeAction(lifted, 'wrench', 'oilDrainPlug', 1_500);

    expect(attempted.stepIndex).toBe(lifted.stepIndex);
    expect(attempted.mistakes).toBe(1);
    expect(attempted.safetyViolations).toBe(1);
    expect(attempted.feedback?.type).toBe('error');
    expect(attempted.feedback?.message).toMatch(/axle stands/i);
    expect(attempted.feedback?.messageAm).toBeTruthy();
    expect(attempted.attempts.at(-1)?.outcome).toBe('safety-violation');
    expect(attempted.attempts.at(-1)?.penalty).toBe(
      OIL_MISTAKE_PENALTY + OIL_SAFETY_PENALTY,
    );
  });

  it('blocks removing the drain plug before the drain pan is placed', () => {
    const standsReady = advanceToStep(3); // drain pan step is current
    expect(OIL_CHANGE_STEPS[standsReady.stepIndex]?.id).toBe('drain-pan');
    const attempted = attemptOilChangeAction(standsReady, 'wrench', 'oilDrainPlug', 1_600);

    expect(attempted.stepIndex).toBe(3);
    expect(attempted.safetyViolations).toBe(1);
    expect(attempted.feedback?.message).toMatch(/drain pan/i);
    expect(attempted.attempts.at(-1)?.outcome).toBe('safety-violation');
  });

  it('blocks lowering early and starting before the oil service is finished', () => {
    const drainPanStep = advanceToStep(3);
    const jackAttempt = attemptOilChangeAction(drainPanStep, 'jack', 'jackPoint', 1_700);
    expect(jackAttempt.stepIndex).toBe(3);
    expect(jackAttempt.safetyViolations).toBe(1);
    expect(jackAttempt.feedback?.message).toMatch(/do not lower/i);

    const refitStep = advanceToStep(8);
    expect(OIL_CHANGE_STEPS[refitStep.stepIndex]?.id).toBe('refit-drain-plug');
    const startAttempt = attemptOilChangeAction(refitStep, 'ignitionKey', 'ignitionSwitch', 1_800);
    expect(startAttempt.stepIndex).toBe(8);
    expect(startAttempt.safetyViolations).toBe(1);
    expect(startAttempt.feedback?.message).toMatch(/do not start/i);
  });

  it('requires the torque wrench for the refit step, not the socket wrench', () => {
    const refitStep = advanceToStep(8);
    const torqueStep = OIL_CHANGE_STEPS[refitStep.stepIndex];
    expect(torqueStep?.tool).toBe('torqueWrench');

    const withSocket = attemptOilChangeAction(refitStep, 'wrench', 'oilDrainPlug', 1_900);
    expect(withSocket.stepIndex).toBe(8);
    expect(withSocket.mistakes).toBe(1);
    expect(withSocket.safetyViolations).toBe(0);
    expect(withSocket.feedback?.message).toMatch(/Torque wrench/i);
    expect(withSocket.feedback?.messageAm).toBeTruthy();

    const withTorque = attemptOilChangeAction(withSocket, 'torqueWrench', 'oilDrainPlug', 1_950);
    expect(withTorque.stepIndex).toBe(9);
    expect(withTorque.feedback?.type).toBe('success');
    expect(withTorque.feedback?.message).toMatch(/30 N·m/);
  });

  it('reduces score below the pass mark when too many mistakes accumulate', () => {
    let state = createOilChangeState(500);
    for (let i = 0; i < 6; i += 1) {
      state = attemptOilChangeAction(state, 'obdScanner', 'hood', 600 + i);
    }
    state = completeAll(state);
    expect(state.completed).toBe(true);
    expect(state.mistakes).toBe(6);
    expect(oilChangeScore(state)).toBe(70);
    expect(oilChangePassed(state)).toBe(false);
  });

  it('ignores further actions once completed', () => {
    const done = completeAll(createOilChangeState(500));
    const again = attemptOilChangeAction(done, 'obdScanner', 'hood', 3_000);
    expect(again.stepIndex).toBe(done.stepIndex);
    expect(again.mistakes).toBe(0);
    expect(again.attempts).toHaveLength(done.attempts.length);
  });
});

describe('oil-change local persistence', () => {
  it('round-trips through storage, restores attempts and clears cleanly', () => {
    let state = createOilChangeState(1_000);
    state = attemptOilChangeAction(state, 'obdScanner', 'hood', 1_100);
    state = completeCurrentStep(state, 1_200);
    const storage = memoryStorage();

    expect(saveOilChangeState(state, storage)).toBe(true);
    expect(storage.values.get(OIL_CHANGE_STORAGE_KEY)).toBe(serializeOilChangeState(state));
    expect(loadOilChangeState(storage)).toEqual(state);

    expect(clearOilChangeState(storage)).toBe(true);
    expect(loadOilChangeState(storage)).toBeNull();
  });

  it('rejects corrupted or structurally invalid saved state', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      expect(parseOilChangeState(null)).toBeNull();
      expect(parseOilChangeState('not json')).toBeNull();
      expect(parseOilChangeState(JSON.stringify({ version: 2, stepIndex: 0 }))).toBeNull();
      expect(
        parseOilChangeState(
          JSON.stringify({
            version: 1,
            stepIndex: -1,
            earned: 0,
            mistakes: 0,
            safetyViolations: 0,
            completed: false,
            feedback: null,
            startedAt: 1,
            attempts: [],
          }),
        ),
      ).toBeNull();
      expect(
        parseOilChangeState(
          JSON.stringify({
            version: 1,
            stepIndex: 0,
            earned: 0,
            mistakes: 0,
            safetyViolations: 0,
            completed: false,
            feedback: { type: 'error', message: 5 },
            startedAt: 1,
            attempts: [],
          }),
        ),
      ).toBeNull();
      expect(
        parseOilChangeState(
          JSON.stringify({
            version: 1,
            stepIndex: 0,
            earned: 0,
            mistakes: 0,
            safetyViolations: 0,
            completed: false,
            feedback: null,
            startedAt: 1,
            attempts: [{ id: 1, outcome: 'made-up' }],
          }),
        ),
      ).toBeNull();
    } finally {
      warn.mockRestore();
    }
  });

  it('returns safely when storage throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    try {
      expect(loadOilChangeState(broken)).toBeNull();
      expect(saveOilChangeState(createOilChangeState(1), broken)).toBe(false);
      expect(clearOilChangeState(broken)).toBe(false);
    } finally {
      warn.mockRestore();
    }
  });
});
