import type { Attempt, AttemptLog, LogAction, TaskDef } from './types';

/**
 * Data-driven practical task engine. Steps advance only when the required tool
 * is applied to the required part in order. Wrong tools/parts deduct points and
 * are logged without advancing; attempting to jump past a safety step blocks
 * progress and records a safety violation.
 */

export type TaskOutcome = 'advanced' | 'completed' | 'wrong_tool' | 'wrong_part' | 'safety_blocked' | 'ignored';

export interface TaskActionResult {
  attempt: Attempt;
  outcome: TaskOutcome;
  log: AttemptLog | null;
}

function entry(
  attempt: Attempt,
  action: LogAction,
  pointsDelta: number,
  messageEn: string,
  messageAm: string,
  toolId?: string,
  partId?: string,
): AttemptLog {
  return {
    at: new Date().toISOString(),
    stepIndex: attempt.stepIndex,
    action,
    toolId,
    partId,
    pointsDelta,
    messageEn,
    messageAm,
  };
}

export function applyTaskAction(
  task: TaskDef,
  attempt: Attempt,
  toolId: string,
  partId: string,
): TaskActionResult {
  if (attempt.completed || attempt.status !== 'in_progress') {
    return { attempt, outcome: 'ignored', log: null };
  }
  const step = task.steps[attempt.stepIndex];
  if (!step) return { attempt, outcome: 'ignored', log: null };

  const missingPrecondition = step.preconditions.find(
    (needed) => !task.steps.slice(0, attempt.stepIndex).some((done) => done.id === needed),
  );
  if (missingPrecondition) {
    const base = { ...attempt, stepIndex: attempt.stepIndex };
    const log = entry(
      base,
      'wrong_part',
      -step.penalty,
      `Prerequisite step "${missingPrecondition}" is not complete.`,
      `ቅድመ ሁኔታው ደረጃ "${missingPrecondition}" አልተጠናቀቀም።`,
      toolId,
      partId,
    );
    return { attempt: { ...base, earned: Math.max(0, base.earned - step.penalty), mistakes: base.mistakes + 1, log: [...base.log, log] }, outcome: 'wrong_part', log };
  }

  if (toolId === step.requiredTool && partId === step.targetPart) {
    const nextIndex = attempt.stepIndex + 1;
    const completed = nextIndex >= task.steps.length;
    const earned = attempt.earned + step.points;
    const log = entry(attempt, 'step', step.points, step.successEn, step.successAm, toolId, partId);
    const next: Attempt = {
      ...attempt,
      earned,
      stepIndex: nextIndex,
      completed,
      log: [...attempt.log, log],
    };
    if (completed) {
      const completeLog = entry(next, 'complete', 0, 'All steps complete — ready to submit.', 'ሁሉም ደረጃዎች ተጠናቀዋል — ለማስገባት ተዘጋጅቷል።');
      next.log = [...next.log, completeLog];
    }
    return { attempt: next, outcome: completed ? 'completed' : 'advanced', log };
  }

  const toolIsRight = toolId === step.requiredTool;
  const partIsRight = partId === step.targetPart;

  // If the tool + part actually match a *future* step, check whether an
  // intervening safety step is being skipped. This is how unsafe shortcuts
  // (e.g. working under the car before placing stands) are caught even though
  // normal progression is linear.
  const futureIndex = task.steps.findIndex(
    (candidate, index) => index > attempt.stepIndex && candidate.requiredTool === toolId && candidate.targetPart === partId,
  );
  if (futureIndex > attempt.stepIndex) {
    const skipped = task.steps.slice(attempt.stepIndex, futureIndex).find((candidate) => candidate.isSafetyStep);
    if (skipped) {
      const penalty = Math.max(step.penalty, skipped.penalty);
      const log = entry(
        attempt,
        'safety_blocked',
        -penalty,
        `Safety step skipped: ${skipped.title.en}. ${step.errorEn}`,
        `የደህንነት ደረጃ ተዘሏል፦ ${skipped.title.am}። ${step.errorAm}`,
        toolId,
        partId,
      );
      return {
        attempt: {
          ...attempt,
          earned: Math.max(0, attempt.earned - penalty),
          mistakes: attempt.mistakes + 1,
          safetyViolations: attempt.safetyViolations + 1,
          log: [...attempt.log, log],
        },
        outcome: 'safety_blocked',
        log,
      };
    }
  }

  const action: LogAction = toolIsRight ? 'wrong_part' : 'wrong_tool';
  const messageEn = step.errorEn;
  const messageAm = step.errorAm;
  const penalty = step.penalty;
  const log = entry(
    attempt,
    action,
    -penalty,
    toolIsRight ? `Wrong part for this step. ${messageEn}` : `Wrong tool selected. ${messageEn}`,
    toolIsRight ? `ለዚህ ደረጃ የተሳሳተ ክፍል። ${messageAm}` : `የተሳሳተ መሣሪያ ተመርጧል። ${messageAm}`,
    toolId,
    partId,
  );
  return {
    attempt: {
      ...attempt,
      earned: Math.max(0, attempt.earned - penalty),
      mistakes: attempt.mistakes + 1,
      log: [...attempt.log, log],
    },
    outcome: toolIsRight ? 'wrong_part' : 'wrong_tool',
    log,
  };
}

export function addHintLog(task: TaskDef, attempt: Attempt): Attempt {
  const step = task.steps[attempt.stepIndex];
  if (!step) return attempt;
  const log = entry(attempt, 'hint', 0, step.hintEn, step.hintAm);
  return { ...attempt, log: [...attempt.log, log] };
}

export function submitAttempt(attempt: Attempt): Attempt {
  if (attempt.status !== 'in_progress') return attempt;
  const log = entry(attempt, 'submit', 0, 'Submitted to instructor for review.', 'ለግምገት ለአስተማሪ ተልኳል።');
  return { ...attempt, status: 'submitted', submittedAt: new Date().toISOString(), log: [...attempt.log, log] };
}

/** Returns a human-readable replay timeline for an attempt. */
export function describeLog(log: AttemptLog): string {
  return `[${new Date(log.at).toLocaleTimeString()}] ${log.action}${log.toolId ? ` · tool:${log.toolId}` : ''}${log.partId ? ` · part:${log.partId}` : ''} · ${log.pointsDelta >= 0 ? '+' : ''}${log.pointsDelta}`;
}
