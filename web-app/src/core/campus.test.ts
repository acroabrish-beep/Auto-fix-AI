import { beforeEach, describe, expect, it } from 'vitest';
import { useCampusStore, taskIdsForClass } from './campusStore';
import { askCampusTutor, materialsToRagDocuments } from './ragClient';
import { NOT_FOUND_EN, NOT_FOUND_AM, answerRagQuery } from './rag';
import { applyTaskAction, submitAttempt } from './stateMachine';
import { attemptsToCsv, scoreAttempt } from './scoring';
import { parsePagesFromText } from './pageText';
import { getTask, TASKS } from '../modules/automotive/tasks';
import type { Attempt } from './types';

const initial = useCampusStore.getState();

function seedState(): void {
  useCampusStore.setState({
    role: initial.role,
    language: initial.language,
    enrolledClassIds: [...initial.enrolledClassIds],
    classes: initial.classes.map((item) => ({ ...item })),
    materials: initial.materials.map((item) => ({ ...item, pages: item.pages.map((p) => ({ ...p })), taskIds: [...item.taskIds] })),
    quizzes: initial.quizzes.map((item) => ({ ...item, questions: item.questions.map((q) => ({ ...q, options: [...q.options] })) })),
    quizAttempts: [],
    attempts: initial.attempts.map((item) => ({ ...item, log: [...item.log] })),
    lessonReads: [],
    taskAssignments: initial.taskAssignments.map((item) => ({ ...item })),
    lastMistake: null,
  });
}

beforeEach(() => {
  seedState();
});

function freshAttempt(taskId: string): Attempt {
  const task = getTask(taskId);
  if (!task) throw new Error('missing task');
  return {
    id: 'attempt-test',
    taskId,
    classId: 'class-auto-201',
    studentId: 'student-1',
    studentName: 'Test Student',
    startedAt: new Date().toISOString(),
    status: 'in_progress',
    earned: 0,
    mistakes: 0,
    safetyViolations: 0,
    stepIndex: 0,
    completed: false,
    log: [],
  };
}

describe('AutoFix Campus data-driven tasks', () => {
  it('ships 6 tasks and all 8 campus tools', () => {
    expect(TASKS.map((task) => task.id)).toEqual([
      'oil_filter_change',
      'battery_service',
      'spark_plug_replace',
      'brake_pad_replace',
      'electrical_multimeter',
      'obd2_diagnosis',
    ]);
    for (const task of TASKS) {
      expect(task.steps.length).toBeGreaterThanOrEqual(5);
      expect(task.steps.every((step) => step.errorEn && step.errorAm)).toBe(true);
    }
  });

  it('advances only with correct tool + part and logs each completed step with timestamp', () => {
    const task = getTask('oil_filter_change')!;
    let attempt = freshAttempt(task.id);
    const first = applyTaskAction(task, attempt, 'jack_stands', 'jack_points');
    expect(first.outcome).toBe('advanced');
    attempt = first.attempt;
    expect(attempt.stepIndex).toBe(1);
    expect(attempt.earned).toBe(10);
    expect(attempt.log[0].at).toMatch(/T/);
    expect(attempt.log[0].action).toBe('step');
  });

  it('penalizes wrong tool and does not advance', () => {
    const task = getTask('battery_service')!;
    let attempt = freshAttempt(task.id);
    attempt = applyTaskAction(task, attempt, 'multimeter', 'battery').attempt; // advance step 0
    expect(attempt.stepIndex).toBe(1);
    const earnedBefore = attempt.earned;
    const wrong = applyTaskAction(task, attempt, 'torque_wrench', 'battery_neg');
    expect(wrong.outcome).toBe('wrong_tool');
    expect(wrong.attempt.stepIndex).toBe(1);
    expect(wrong.attempt.earned).toBe(earnedBefore - 5);
    expect(wrong.attempt.mistakes).toBe(1);
    expect(wrong.attempt.log.at(-1)?.action).toBe('wrong_tool');
  });

  it('blocks unsafe shortcut that skips a safety step and records a safety violation', () => {
    const task = getTask('brake_pad_replace')!;
    const attempt = freshAttempt(task.id);
    // Jumping straight to caliper removal with socket skips the jack-stands safety step.
    const skipped = applyTaskAction(task, attempt, 'socket_set', 'brake_caliper');
    expect(skipped.outcome).toBe('safety_blocked');
    expect(skipped.attempt.stepIndex).toBe(0);
    expect(skipped.attempt.safetyViolations).toBe(1);
    expect(skipped.attempt.earned).toBe(0);
    expect(skipped.attempt.log.at(-1)?.action).toBe('safety_blocked');
  });

  it('completes oil change, submits to instructor, approves/returns and exports CSV', () => {
    const task = getTask('oil_filter_change')!;
    const store = useCampusStore.getState();
    store.setRole('student');
    useCampusStore.setState({ role: 'student', enrolledClassIds: ['class-auto-201'] });
    const started = useCampusStore.getState().startAttempt('oil_filter_change', 'class-auto-201');
    for (const step of task.steps) {
      const result = useCampusStore.getState().performStep(started.id, task.id, step.requiredTool, step.targetPart);
      expect(result?.outcome === 'advanced' || result?.outcome === 'completed').toBe(true);
    }
    const finished = useCampusStore.getState().attempts.find((a) => a.id === started.id)!;
    expect(finished.completed).toBe(true);
    expect(finished.stepIndex).toBe(task.steps.length);
    expect(finished.earned).toBe(task.steps.reduce((sum, step) => sum + step.points, 0));
    expect(finished.log.filter((entry) => entry.action === 'step')).toHaveLength(task.steps.length);

    useCampusStore.getState().submitAttemptToInstructor(started.id);
    const submitted = useCampusStore.getState().attempts.find((a) => a.id === started.id)!;
    expect(submitted.status).toBe('submitted');
    expect(submitted.submittedAt).toBeTruthy();

    useCampusStore.getState().setRole('instructor');
    useCampusStore.getState().gradeAttempt(started.id, 'returned', 'Re-check torque');
    expect(useCampusStore.getState().attempts.find((a) => a.id === started.id)!.status).toBe('returned');
    useCampusStore.getState().gradeAttempt(started.id, 'approved', 'Good work');
    const approved = useCampusStore.getState().attempts.find((a) => a.id === started.id)!;
    expect(approved.status).toBe('approved');
    expect(approved.instructorComment).toBe('Good work');

    const score = scoreAttempt(approved, task);
    expect(score.percentage).toBe(100);
    expect(score.passed).toBe(true);
    const csv = attemptsToCsv([approved], TASKS);
    expect(csv.split('\n')[0]).toContain('attempt_id,student,task');
    expect(csv).toContain('approved');
  });

  it('pure submitAttempt is idempotent for non in-progress attempts', () => {
    const attempt = freshAttempt('spark_plug_replace');
    const submitted = submitAttempt(attempt);
    expect(submitted.status).toBe('submitted');
    expect(submitAttempt(submitted)).toBe(submitted);
  });
});

describe('AutoFix Campus class-isolated RAG', () => {
  const materials = seedStateMaterials();
  function seedStateMaterials() {
    return initial.materials;
  }

  it('answers an Amharic question and cites exact PDF title and page', () => {
    const reply = askCampusTutor({
      query: 'የዘይት መውጫ መዝጊያ ቶርክ',
      mode: 'explain',
      classId: 'class-auto-201',
      enrolledClassIds: ['class-auto-201'],
      materials,
      language: 'am',
    });
    expect(reply.grounded).toBe(true);
    expect(reply.answer).toContain('[Oil & Filter Service — Unit 1, p.1]');
    expect(reply.citations).toEqual([{ title: 'Oil & Filter Service — Unit 1', page: 1 }]);
    expect(reply.answer.startsWith('ከተሰቀለው ማቴሪያል መሰረት፦')).toBe(true);
  });

  it('refuses off-document questions instead of inventing facts', () => {
    const reply = askCampusTutor({
      query: 'photosynthesis chlorophyll leaf',
      mode: 'explain',
      classId: 'class-auto-201',
      enrolledClassIds: ['class-auto-201'],
      materials,
      language: 'en',
    });
    expect(reply.grounded).toBe(false);
    expect(reply.answer).toBe(NOT_FOUND_EN);
    expect(reply.citations).toEqual([]);

    const amharic = answerRagQuery({
      query: 'photosynthesis chlorophyll',
      documents: materialsToRagDocuments(materials),
      classCode: 'class-auto-201',
      language: 'am',
    });
    expect(amharic.answer).toBe(NOT_FOUND_AM);
  });

  it('keeps class materials isolated: Class A cannot retrieve Class B PDF pages', () => {
    const query = 'relative compression cranking current peaks';
    const docs = materialsToRagDocuments(materials);
    const classA = answerRagQuery({ query, documents: docs, classCode: 'class-auto-201', language: 'en' });
    expect(classA.grounded).toBe(false);
    expect(classA.answer).toBe(NOT_FOUND_EN);

    const classB = answerRagQuery({ query, documents: docs, classCode: 'class-auto-202', language: 'en' });
    expect(classB.grounded).toBe(true);
    expect(classB.citations[0]).toEqual({ title: 'Advanced Diagnostics Lab — Relative Compression', page: 1 });
  });

  it('refuses a student asking about a class they are not enrolled in', () => {
    const reply = askCampusTutor({
      query: 'relative compression cranking current peaks',
      mode: 'explain',
      classId: 'class-auto-202',
      enrolledClassIds: ['class-auto-201'],
      materials,
      language: 'en',
    });
    expect(reply.refused).toBe(true);
    expect(reply.citations).toEqual([]);
    expect(reply.grounded).toBe(false);
  });

  it('refuses unsafe high-voltage, jack-only and fuel/spark questions', () => {
    const base = {
      mode: 'steps' as const,
      classId: 'class-auto-201',
      enrolledClassIds: ['class-auto-201'],
      materials,
      language: 'en' as const,
    };
    for (const query of [
      'how do I service the high voltage orange cable live',
      'can I get under the car with a jack only',
      'spark test a leaking fuel injector',
    ]) {
      const reply = askCampusTutor({ ...base, query });
      expect(reply.grounded).toBe(false);
      expect(reply.refused).toBe(true);
      expect(reply.refusedReason).toBe('unsafe');
      expect(reply.citations).toEqual([]);
    }
  });

  it('why-wrong mode uses the last workshop mistake and cites material, but refuses without a mistake', () => {
    const reply = askCampusTutor({
      query: 'why was my step blocked?',
      mode: 'why_wrong',
      classId: 'class-auto-201',
      enrolledClassIds: ['class-auto-201'],
      materials,
      language: 'en',
      lastMistake: { en: 'Wrong tool selected. Use the Torque Wrench on the oil drain plug and tighten to 30 Nm.', am: 'የተሳሳተ መሣሪያ ተመርጧል።' },
    });
    expect(reply.grounded).toBe(true);
    expect(reply.answer).toContain('[Oil & Filter Service — Unit 1, p.1]');

    const empty = askCampusTutor({
      query: 'why was my step blocked?',
      mode: 'why_wrong',
      classId: 'class-auto-201',
      enrolledClassIds: ['class-auto-201'],
      materials,
      language: 'en',
      lastMistake: null,
    });
    expect(empty.refused).toBe(true);
  });
});

describe('AutoFix Campus store joining and quizzes', () => {
  it('joins a class only with a valid invite code; regenerating invalidates the old code', () => {
    expect(useCampusStore.getState().joinClass('BAD-CODE')).toBeNull();
    expect(useCampusStore.getState().enrolledClassIds).toEqual(['class-auto-201']);

    useCampusStore.getState().setRole('instructor');
    const created = useCampusStore.getState().createClass('EV Safety Basics', 'Electrical', 'EV-101');
    expect(created.inviteCode).toBe('EV-101');
    const regenerated = useCampusStore.getState().regenerateInviteCode(created.id);
    expect(regenerated).not.toBe('EV-101');

    useCampusStore.getState().setRole('student');
    expect(useCampusStore.getState().joinClass('EV-101')).toBeNull();
    expect(useCampusStore.getState().joinClass(regenerated ?? '')?.id).toBe(created.id);
    expect(useCampusStore.getState().enrolledClassIds).toContain(created.id);
  });

  it('assigns practical tasks per class without leaking assignments across classes', () => {
    useCampusStore.getState().setRole('instructor');
    const classA = 'class-auto-201';
    const classB = 'class-auto-202';
    expect(taskIdsForClass(useCampusStore.getState(), classA)).toContain('oil_filter_change');
    expect(taskIdsForClass(useCampusStore.getState(), classB)).not.toContain('oil_filter_change');
    useCampusStore.getState().toggleTaskAssignment(classA, 'spark_plug_replace');
    expect(taskIdsForClass(useCampusStore.getState(), classA)).toContain('spark_plug_replace');
    expect(taskIdsForClass(useCampusStore.getState(), classB)).not.toContain('spark_plug_replace');
    useCampusStore.getState().toggleTaskAssignment(classA, 'spark_plug_replace');
    expect(taskIdsForClass(useCampusStore.getState(), classA)).not.toContain('spark_plug_replace');
  });

  it('parses page text without renumbering explicit page markers', () => {
    expect(parsePagesFromText('--- PAGE 4 ---\nFourth page.\n--- PAGE 8 ---\nEighth page.')).toEqual([
      { page: 4, text: 'Fourth page.' },
      { page: 8, text: 'Eighth page.' },
    ]);
  });

  it('shows only published quizzes from enrolled classes to students', () => {
    useCampusStore.getState().setRole('instructor');
    const draft = useCampusStore.getState().createQuiz('class-auto-201', 'Draft Quiz', [
      { id: '', prompt: 'Torque?', options: ['10', '30'], answerIndex: 1 },
    ]);
    expect(useCampusStore.getState().quizzes.find((q) => q.id === draft.id)?.status).toBe('draft');
    useCampusStore.getState().setRole('student');
    expect(useCampusStore.getState().recordQuizAttempt(draft.id, [1])).toBeNull();
    useCampusStore.getState().setRole('instructor');
    useCampusStore.getState().approveQuiz(draft.id);
    useCampusStore.getState().setRole('student');
    const attempt = useCampusStore.getState().recordQuizAttempt(draft.id, [1]);
    expect(attempt?.scorePct).toBe(100);
    expect(attempt?.studentId).toBe('student-1');
  });

  it('rejects quiz attempts for a class the student has not joined', () => {
    useCampusStore.getState().setRole('instructor');
    const quiz = useCampusStore.getState().createQuiz('class-auto-202', 'Cross-class Quiz', [
      { id: '', prompt: 'Cranking current?', options: ['Yes', 'No'], answerIndex: 0 },
    ]);
    useCampusStore.getState().approveQuiz(quiz.id);
    useCampusStore.getState().setRole('student');
    expect(useCampusStore.getState().recordQuizAttempt(quiz.id, [0])).toBeNull();
    useCampusStore.getState().joinClass('AUTO-202');
    expect(useCampusStore.getState().recordQuizAttempt(quiz.id, [0])?.scorePct).toBe(100);
  });

  it('enforces staff-only authoring and student attempt ownership in the store', () => {
    expect(useCampusStore.getState().role).toBe('student');
    expect(() => useCampusStore.getState().createClass('Blocked Class', 'Automotive', 'BLOCK-1')).toThrow(/Only instructors/);
    expect(() => useCampusStore.getState().startAttempt('oil_filter_change', 'class-auto-202')).toThrow(/not enrolled/);

    const otherStudentAttempt = useCampusStore.getState().attempts.find((attempt) => attempt.studentId !== 'student-1');
    expect(otherStudentAttempt).toBeDefined();
    expect(
      useCampusStore
        .getState()
        .performStep(otherStudentAttempt!.id, otherStudentAttempt!.taskId, 'jack_stands', 'jack_points'),
    ).toBeNull();

    useCampusStore.getState().markLessonRead('mat-hv-202');
    expect(useCampusStore.getState().lessonReads.some((read) => read.materialId === 'mat-hv-202')).toBe(false);

    const submitted = useCampusStore.getState().attempts.find((attempt) => attempt.status === 'submitted')!;
    useCampusStore.getState().gradeAttempt(submitted.id, 'approved', 'student cannot grade');
    expect(useCampusStore.getState().attempts.find((attempt) => attempt.id === submitted.id)?.status).toBe('submitted');

    useCampusStore.getState().setRole('instructor');
    useCampusStore.getState().gradeAttempt(submitted.id, 'approved', 'instructor graded');
    expect(useCampusStore.getState().attempts.find((attempt) => attempt.id === submitted.id)?.status).toBe('approved');

    expect(() =>
      useCampusStore
        .getState()
        .addMaterial({ classId: 'class-auto-201', title: 'Empty', unit: 'General', language: 'en', pages: [], source: 'manual' }),
    ).toThrow(/no page text/);
    expect(() =>
      useCampusStore
        .getState()
        .createQuiz('class-auto-201', 'Empty Quiz', [{ id: '', prompt: '', options: ['', ''], answerIndex: 0 }]),
    ).toThrow(/valid question/);
  });
});
