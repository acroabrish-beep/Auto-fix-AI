import {
  OIL_CHANGE_STEPS,
  OIL_MISTAKE_PENALTY,
  OIL_PASS_SCORE,
  OIL_SAFETY_PENALTY,
  getTool,
  getWorkshopPart,
  type OilChangeStep,
  type WorkshopPartId,
  type WorkshopToolId,
} from './workshopData';

export interface TaskFeedback {
  type: 'success' | 'error' | 'info';
  message: string;
  messageAm?: string;
}

export type OilAttemptOutcome =
  | 'advanced'
  | 'wrong-tool'
  | 'wrong-part'
  | 'safety-violation';

export interface OilAttemptEntry {
  id: number;
  stepIndex: number;
  stepId: string;
  tool: WorkshopToolId;
  part: WorkshopPartId;
  outcome: OilAttemptOutcome;
  penalty: number;
  message: string;
  messageAm?: string;
  at: number;
}

export interface OilChangeState {
  stepIndex: number;
  earned: number;
  mistakes: number;
  safetyViolations: number;
  completed: boolean;
  feedback: TaskFeedback | null;
  startedAt: number;
  attempts: OilAttemptEntry[];
}

export const OIL_CHANGE_STORAGE_KEY = 'autofix.oil-change.v1';
export const OIL_MAX_ATTEMPT_LOG = 50;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function stepIndexOf(id: string, fallback: number): number {
  const index = OIL_CHANGE_STEPS.findIndex((step) => step.id === id);
  return index >= 0 ? index : fallback;
}

const INSPECT_INDEX = stepIndexOf('inspect', 0);
const LIFT_INDEX = stepIndexOf('lift', 1);
const STANDS_INDEX = stepIndexOf('stands', 2);
const DRAIN_PAN_INDEX = stepIndexOf('drain-pan', 3);
const LOWER_INDEX = stepIndexOf('lower', 9);
const START_INDEX = stepIndexOf('start', OIL_CHANGE_STEPS.length - 1);

const RISKY_UNDER_CAR_TOOLS = new Set<WorkshopToolId>([
  'jackStand',
  'drainPan',
  'wrench',
  'filterWrench',
  'torqueWrench',
  'funnel',
  'ignitionKey',
]);

const UNDER_CAR_TARGETS = new Set<WorkshopPartId>([
  'jackPoint',
  'drainArea',
  'oilDrainPlug',
  'oilPan',
  'oilFilter',
  'oilFillerCap',
  'dipstick',
  'ignitionSwitch',
]);

export function createOilChangeState(now = Date.now()): OilChangeState {
  return {
    stepIndex: 0,
    earned: 0,
    mistakes: 0,
    safetyViolations: 0,
    completed: false,
    feedback: {
      type: 'info',
      message: 'Select a tool, then click the matching component in the 3D vehicle.',
      messageAm: 'መሳሪያ ይምረጡ፣ ከዚያ በ3ዲ ተሽከርካሪው ውስጥ ተገቢውን ክፍል ይጫኑ።',
    },
    startedAt: now,
    attempts: [],
  };
}

export function oilChangeScore(state: OilChangeState): number {
  const penalty =
    state.mistakes * OIL_MISTAKE_PENALTY + state.safetyViolations * OIL_SAFETY_PENALTY;
  return Math.max(0, Math.min(100, state.earned - penalty));
}

export function oilChangeProgress(state: OilChangeState): number {
  if (OIL_CHANGE_STEPS.length === 0) return 0;
  if (state.completed) return 1;
  return Math.min(1, state.stepIndex / OIL_CHANGE_STEPS.length);
}

export function oilChangePassed(state: OilChangeState): boolean {
  return state.completed && oilChangeScore(state) >= OIL_PASS_SCORE;
}

function nextAttemptId(state: OilChangeState): number {
  return state.attempts.reduce((max, entry) => Math.max(max, entry.id), 0) + 1;
}

function appendAttempt(
  state: OilChangeState,
  step: OilChangeStep,
  toolId: WorkshopToolId,
  partId: WorkshopPartId,
  outcome: OilAttemptOutcome,
  penalty: number,
  message: string,
  messageAm: string,
  at: number,
): OilAttemptEntry[] {
  const entry: OilAttemptEntry = {
    id: nextAttemptId(state),
    stepIndex: state.stepIndex,
    stepId: step.id,
    tool: toolId,
    part: partId,
    outcome,
    penalty,
    message,
    messageAm,
    at,
  };
  return [...state.attempts, entry].slice(-OIL_MAX_ATTEMPT_LOG);
}

interface SafetyViolation {
  message: string;
  messageAm: string;
}

/**
 * Detect attempts that skip a safety-critical prerequisite. These actions are
 * blocked (no step advance) and recorded separately from ordinary mistakes.
 */
function safetyViolationFor(
  state: OilChangeState,
  toolId: WorkshopToolId,
  partId: WorkshopPartId,
): SafetyViolation | null {
  const standsComplete = state.stepIndex > STANDS_INDEX;

  if (!standsComplete) {
    const riskyTool = RISKY_UNDER_CAR_TOOLS.has(toolId);
    const riskyTarget = UNDER_CAR_TARGETS.has(partId) && toolId !== 'hand';
    // Clicking the bonnet with the hand tool is the safe inspection action.
    if (
      state.stepIndex >= INSPECT_INDEX &&
      (riskyTool || riskyTarget) &&
      !(stepMatchesWorkflowStart(state.stepIndex, toolId, partId))
    ) {
      return {
        message:
          'Unsafe bypass blocked: never go underneath a vehicle supported only by a jack. Complete the lift and fit axle stands first.',
        messageAm:
          'አደገኛ መተው ተከልክሏል፦ በጃክ ብቻ በተደገፈ ተሽከርካሪ ስር በፍጹም አይግቡ። መጀመሪያ ማንሳቱን ጨርሰው የድጋፍ ማቆሚያዎችን ይጫኑ።',
      };
    }
  }

  if (
    partId === 'oilDrainPlug' &&
    toolId === 'wrench' &&
    state.stepIndex <= DRAIN_PAN_INDEX
  ) {
    return {
      message:
        'Unsafe bypass blocked: place the drain pan before removing the drain plug so used oil is captured.',
      messageAm:
        'አደገኛ መተው ተከልክሏል፦ የድሮው ዘይት እንዲያዝ የማፍሰሻ መዝጊያውን ከመውጣቱ በፊት የማፍሰሻ ሳህኑን ያስቀምጡ።',
    };
  }

  if (
    toolId === 'jack' &&
    partId === 'jackPoint' &&
    state.stepIndex > LIFT_INDEX &&
    state.stepIndex < LOWER_INDEX
  ) {
    return {
      message:
        'Unsafe bypass blocked: do not lower the vehicle while the drain plug, filter and refill steps are unfinished.',
      messageAm:
        'አደገኛ መተው ተከልክሏል፦ የማፍሰሻ መዝጊያው፣ ማጣሪያውና የመሙያ ደረጃዎች ሳይጠናቀቁ ተሽከርካሪውን አያውርዱ።',
    };
  }

  if ((toolId === 'ignitionKey' || partId === 'ignitionSwitch') && state.stepIndex < START_INDEX) {
    return {
      message:
        'Unsafe bypass blocked: do not start the engine before the drain plug, filter, refill and oil-level check are complete.',
      messageAm:
        'አደገኛ መተው ተከልክሏል፦ የማፍሰሻ መዝጊያው፣ ማጣሪያው፣ መሙያውና የዘይት መጠን ማረጋገጫ ሳይጠናቀቁ ሞተሩን አያስነሱ።',
    };
  }

  return null;
}

function stepMatchesWorkflowStart(
  stepIndex: number,
  toolId: WorkshopToolId,
  partId: WorkshopPartId,
): boolean {
  if (stepIndex === INSPECT_INDEX) return toolId === 'hand' && partId === 'hood';
  if (stepIndex === LIFT_INDEX) return toolId === 'jack' && partId === 'jackPoint';
  if (stepIndex === STANDS_INDEX) return toolId === 'jackStand' && partId === 'jackPoint';
  return false;
}

export function attemptOilChangeAction(
  state: OilChangeState,
  toolId: WorkshopToolId,
  partId: WorkshopPartId,
  now = Date.now(),
): OilChangeState {
  if (state.completed) {
    return {
      ...state,
      feedback: {
        type: 'info',
        message: 'This oil change is already complete. Reset the practical to practise again.',
        messageAm: 'ይህ የዘይት ለውጥ አስቀድሞ ተጠናቋል። እንደገና ለመለማመድ ተግባሩን ዳግም ያስጀምሩ።',
      },
    };
  }

  const step = OIL_CHANGE_STEPS[state.stepIndex];
  if (!step) {
    return {
      ...state,
      completed: true,
      feedback: {
        type: 'success',
        message: 'Oil change complete.',
        messageAm: 'የዘይት ለውጥ ተጠናቋል።',
      },
    };
  }

  const violation = safetyViolationFor(state, toolId, partId);
  if (violation) {
    const penalty = OIL_MISTAKE_PENALTY + OIL_SAFETY_PENALTY;
    return {
      ...state,
      mistakes: state.mistakes + 1,
      safetyViolations: state.safetyViolations + 1,
      attempts: appendAttempt(
        state,
        step,
        toolId,
        partId,
        'safety-violation',
        penalty,
        violation.message,
        violation.messageAm,
        now,
      ),
      feedback: {
        type: 'error',
        message: violation.message,
        messageAm: violation.messageAm,
      },
    };
  }

  if (toolId !== step.tool) {
    const expectedTool = getTool(step.tool)?.label ?? step.tool;
    const selectedTool = getTool(toolId)?.label ?? toolId;
    const message = `Wrong tool. This step needs: ${expectedTool}. Selected: ${selectedTool}.`;
    const messageAm = `ትክክል ያልሆነ መሳሪያ። ለዚህ ደረጃ ያስፈልጋል፦ ${expectedTool}። የተመረጠው፦ ${selectedTool}።`;
    return {
      ...state,
      mistakes: state.mistakes + 1,
      attempts: appendAttempt(
        state,
        step,
        toolId,
        partId,
        'wrong-tool',
        OIL_MISTAKE_PENALTY,
        message,
        messageAm,
        now,
      ),
      feedback: { type: 'error', message, messageAm },
    };
  }

  if (partId !== step.part) {
    const expectedPart = getWorkshopPart(step.part)?.label ?? step.part;
    const message = `Wrong component. For this step click: ${expectedPart}.`;
    const messageAm = `ትክክል ያልሆነ ክፍል። ለዚህ ደረጃ ይጫኑ፦ ${expectedPart}።`;
    return {
      ...state,
      mistakes: state.mistakes + 1,
      attempts: appendAttempt(
        state,
        step,
        toolId,
        partId,
        'wrong-part',
        OIL_MISTAKE_PENALTY,
        message,
        messageAm,
        now,
      ),
      feedback: { type: 'error', message, messageAm },
    };
  }

  const nextStepIndex = state.stepIndex + 1;
  const completed = nextStepIndex >= OIL_CHANGE_STEPS.length;
  const message = completed ? `${step.success} Oil change complete.` : step.success;
  const messageAm = completed ? `${step.successAm} የዘይት ለውጥ ተጠናቋል።` : step.successAm;

  return {
    ...state,
    stepIndex: nextStepIndex,
    earned: Math.min(100, state.earned + step.points),
    completed,
    attempts: appendAttempt(
      state,
      step,
      toolId,
      partId,
      'advanced',
      0,
      message,
      messageAm,
      now,
    ),
    feedback: { type: 'success', message, messageAm },
  };
}

export function serializeOilChangeState(state: OilChangeState): string {
  return JSON.stringify({ version: 1, ...state });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

const VALID_OUTCOMES = new Set<OilAttemptOutcome>([
  'advanced',
  'wrong-tool',
  'wrong-part',
  'safety-violation',
]);

function parseFeedback(value: unknown): TaskFeedback | null | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const type = value.type;
  if (type !== 'success' && type !== 'error' && type !== 'info') return undefined;
  if (typeof value.message !== 'string') return undefined;
  const feedback: TaskFeedback = { type, message: value.message };
  if (value.messageAm !== undefined) {
    if (typeof value.messageAm !== 'string') return undefined;
    feedback.messageAm = value.messageAm;
  }
  return feedback;
}

function parseAttempts(value: unknown): OilAttemptEntry[] | null {
  if (!Array.isArray(value)) return null;
  const parsed: OilAttemptEntry[] = [];
  for (const rawEntry of value) {
    if (!isRecord(rawEntry)) return null;
    const { id, stepIndex, stepId, tool, part, outcome, penalty, message, messageAm, at } = rawEntry;
    if (
      !isNonNegativeInteger(id) ||
      !isNonNegativeInteger(stepIndex) ||
      stepIndex > OIL_CHANGE_STEPS.length ||
      typeof stepId !== 'string' ||
      typeof tool !== 'string' ||
      getTool(tool as WorkshopToolId) === null ||
      typeof part !== 'string' ||
      getWorkshopPart(part as WorkshopPartId) === null ||
      typeof outcome !== 'string' ||
      !VALID_OUTCOMES.has(outcome as OilAttemptOutcome) ||
      typeof penalty !== 'number' ||
      !Number.isFinite(penalty) ||
      penalty < 0 ||
      typeof message !== 'string' ||
      (messageAm !== undefined && typeof messageAm !== 'string') ||
      typeof at !== 'number' ||
      !Number.isFinite(at)
    ) {
      return null;
    }
    const entry: OilAttemptEntry = {
      id,
      stepIndex,
      stepId,
      tool: tool as WorkshopToolId,
      part: part as WorkshopPartId,
      outcome: outcome as OilAttemptOutcome,
      penalty,
      message,
      at,
    };
    if (typeof messageAm === 'string') entry.messageAm = messageAm;
    parsed.push(entry);
  }
  return parsed.slice(-OIL_MAX_ATTEMPT_LOG);
}

/** Validate untrusted browser storage before restoring an in-progress practical. */
export function parseOilChangeState(raw: string | null): OilChangeState | null {
  if (!raw) return null;

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(raw);
  } catch (error) {
    console.warn('Ignored unreadable saved oil-change state:', error);
    return null;
  }

  if (!isRecord(parsedValue) || parsedValue.version !== 1) return null;

  const { stepIndex, earned, mistakes, safetyViolations, completed, startedAt } = parsedValue;
  if (
    !isNonNegativeInteger(stepIndex) ||
    stepIndex > OIL_CHANGE_STEPS.length ||
    !isNonNegativeInteger(earned) ||
    earned > 100 ||
    !isNonNegativeInteger(mistakes) ||
    !isNonNegativeInteger(safetyViolations) ||
    safetyViolations > mistakes ||
    typeof completed !== 'boolean' ||
    typeof startedAt !== 'number' ||
    !Number.isFinite(startedAt) ||
    startedAt < 0
  ) {
    return null;
  }

  const feedback = parseFeedback(parsedValue.feedback);
  if (feedback === undefined) return null;

  const attempts = parseAttempts(parsedValue.attempts);
  if (attempts === null) return null;

  return {
    stepIndex,
    earned,
    mistakes,
    safetyViolations,
    completed: completed || stepIndex >= OIL_CHANGE_STEPS.length,
    feedback,
    startedAt,
    attempts,
  };
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch (error) {
    console.warn('Local storage is unavailable for oil-change persistence:', error);
    return null;
  }
}

export function loadOilChangeState(
  storage?: StorageLike | null,
): OilChangeState | null {
  const target = storage === undefined ? defaultStorage() : storage;
  if (!target) return null;
  try {
    return parseOilChangeState(target.getItem(OIL_CHANGE_STORAGE_KEY));
  } catch (error) {
    console.warn('Could not read saved oil-change state:', error);
    return null;
  }
}

export function saveOilChangeState(
  state: OilChangeState,
  storage?: StorageLike | null,
): boolean {
  const target = storage === undefined ? defaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(OIL_CHANGE_STORAGE_KEY, serializeOilChangeState(state));
    return true;
  } catch (error) {
    console.warn('Could not save oil-change state locally:', error);
    return false;
  }
}

export function clearOilChangeState(storage?: StorageLike | null): boolean {
  const target = storage === undefined ? defaultStorage() : storage;
  if (!target) return false;
  try {
    target.removeItem(OIL_CHANGE_STORAGE_KEY);
    return true;
  } catch (error) {
    console.warn('Could not clear saved oil-change state:', error);
    return false;
  }
}
