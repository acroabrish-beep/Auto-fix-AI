import { describe, expect, it } from 'vitest';
import { applyTaskAction } from '../core/stateMachine';
import { WORKSHOP_TRAINING_TASKS, getTrainingTask, ENGINE_BAY_TOUR_TASK_ID } from './trainingTasks';
import { createTrainingAttempt } from './trainingStore';
import { getTool, getWorkshopPart, type WorkshopPartId, type WorkshopToolId } from './workshopData';

describe('workshop training task catalogue', () => {
  it('ships the eight priority activities plus the engine bay tour with unique ids', () => {
    expect(WORKSHOP_TRAINING_TASKS).toHaveLength(9);
    expect(new Set(WORKSHOP_TRAINING_TASKS.map((task) => task.id)).size).toBe(9);
    for (const id of [
      'training_oil_service',
      'training_battery',
      'training_charging',
      'training_starter',
      'training_fuse_relay',
      'training_cooling',
      'training_obd',
      'training_brakes_tyres',
      ENGINE_BAY_TOUR_TASK_ID,
    ]) {
      expect(getTrainingTask(id), id).toBeDefined();
    }
  });

  it('runs the engine bay tour as hand-tool identification over the full component sequence', () => {
    const tour = getTrainingTask(ENGINE_BAY_TOUR_TASK_ID)!;
    expect(tour.steps.length).toBeGreaterThanOrEqual(12);
    expect(tour.steps.every((item) => item.requiredTool === 'hand')).toBe(true);
    expect(tour.steps.map((item) => item.targetPart)).toEqual(
      expect.arrayContaining([
        'battery',
        'batteryPositive',
        'batteryNegative',
        'alternator',
        'starter',
        'fuseBox',
        'airFilterBox',
        'throttleBody',
        'radiator',
        'coolantReservoir',
        'oilFillerCap',
        'oilFilter',
        'oilPan',
        'oilDrainPlug',
      ]),
    );
  });

  it('gives every step bilingual instructions, valid tools/parts and complete prerequisites', () => {
    for (const task of WORKSHOP_TRAINING_TASKS) {
      expect(task.title.en.length, task.id).toBeGreaterThan(3);
      expect(task.title.am.length, task.id).toBeGreaterThan(3);
      expect(task.safety.en.length, task.id).toBeGreaterThan(10);
      expect(task.safety.am.length, task.id).toBeGreaterThan(10);
      expect(task.steps.length, task.id).toBeGreaterThanOrEqual(4);
      const seen = new Set<string>();
      for (const step of task.steps) {
        expect(step.title.en, step.id).toBeTruthy();
        expect(step.title.am, step.id).toBeTruthy();
        expect(step.instruction.en, step.id).toBeTruthy();
        expect(step.instruction.am, step.id).toBeTruthy();
        expect(step.hintEn, step.id).toBeTruthy();
        expect(step.hintAm, step.id).toBeTruthy();
        expect(step.errorEn, step.id).toBeTruthy();
        expect(step.errorAm, step.id).toBeTruthy();
        expect(step.successEn, step.id).toBeTruthy();
        expect(step.successAm, step.id).toBeTruthy();
        const tool = getTool(step.requiredTool as WorkshopToolId);
        expect(tool, `${task.id}/${step.id} tool`).not.toBeNull();
        expect(tool?.implemented, `${task.id}/${step.id} tool implemented`).toBe(true);
        expect(task.requiredTools).toContain(step.requiredTool);
        expect(getWorkshopPart(step.targetPart as WorkshopPartId), `${task.id}/${step.id} part`).not.toBeNull();
        for (const prerequisite of step.preconditions) {
          expect(seen.has(prerequisite), `${step.id} prerequisite ${prerequisite}`).toBe(true);
        }
        seen.add(step.id);
      }
    }
  });

  it('advances each task on the first correct tool + part action', () => {
    for (const task of WORKSHOP_TRAINING_TASKS) {
      const attempt = createTrainingAttempt(task.id);
      const first = task.steps[0];
      const result = applyTaskAction(task, attempt, first.requiredTool, first.targetPart);
      expect(['advanced', 'completed'], task.id).toContain(result.outcome);
      expect(result.attempt.stepIndex, task.id).toBe(1);
      expect(result.attempt.earned, task.id).toBe(first.points);
    }
  });

  it('penalises an incompatible tool without advancing', () => {
    const task = getTrainingTask('training_oil_service')!;
    const result = applyTaskAction(task, createTrainingAttempt(task.id), 'torqueWrench', 'oilFilter');
    expect(result.outcome).toBe('wrong_tool');
    expect(result.attempt.stepIndex).toBe(0);
    expect(result.attempt.mistakes).toBe(1);
    expect(result.attempt.earned).toBe(0);
  });

  it('blocks removing a wheel before the vehicle is on stands and records a safety violation', () => {
    const task = getTrainingTask('training_brakes_tyres')!;
    const result = applyTaskAction(task, createTrainingAttempt(task.id), 'wrench', 'frontWheel');
    expect(result.outcome).toBe('safety_blocked');
    expect(result.attempt.stepIndex).toBe(0);
    expect(result.attempt.safetyViolations).toBe(1);
    expect(result.log?.action).toBe('safety_blocked');
  });
});
