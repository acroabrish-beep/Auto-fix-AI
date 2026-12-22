import type { Attempt, TaskDef } from './types';

export interface AttemptScore {
  totalPoints: number;
  earned: number;
  percentage: number;
  letter: 'A' | 'B' | 'C' | 'D' | 'F';
  passed: boolean;
}

export const PASS_PERCENTAGE = 75;

export function totalTaskPoints(task: TaskDef): number {
  return task.steps.reduce((sum, step) => sum + step.points, 0);
}

export function scoreAttempt(attempt: Attempt, task: TaskDef): AttemptScore {
  const totalPoints = totalTaskPoints(task);
  const earned = Math.max(0, Math.min(totalPoints, attempt.earned));
  const percentage = totalPoints === 0 ? 0 : Math.round((earned / totalPoints) * 100);
  const letter =
    percentage >= 90 ? 'A' : percentage >= 80 ? 'B' : percentage >= 70 ? 'C' : percentage >= 60 ? 'D' : 'F';
  return { totalPoints, earned, percentage, letter, passed: percentage >= PASS_PERCENTAGE };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Deterministic CSV export for instructor grade sheets. */
export function attemptsToCsv(attempts: readonly Attempt[], tasks: readonly TaskDef[]): string {
  const header = [
    'attempt_id',
    'student',
    'task',
    'class',
    'status',
    'earned',
    'max_points',
    'percent',
    'mistakes',
    'safety_violations',
    'submitted_at',
    'instructor_comment',
  ];
  const rows = attempts.map((attempt) => {
    const task = tasks.find((item) => item.id === attempt.taskId);
    const score = task ? scoreAttempt(attempt, task) : null;
    return [
      attempt.id,
      attempt.studentName,
      task?.title.en ?? attempt.taskId,
      attempt.classId,
      attempt.status,
      attempt.earned,
      score?.totalPoints ?? '',
      score?.percentage ?? '',
      attempt.mistakes,
      attempt.safetyViolations,
      attempt.submittedAt ?? '',
      attempt.instructorComment ?? '',
    ]
      .map(csvCell)
      .join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

export function scoreQuiz(answers: readonly number[], answerKey: readonly number[]): number {
  if (answerKey.length === 0) return 0;
  const correct = answerKey.reduce((sum, key, index) => sum + (answers[index] === key ? 1 : 0), 0);
  return Math.round((correct / answerKey.length) * 100);
}
