import { describe, expect, it } from 'vitest';
import { COROLLA_DEFAULT_CONFIG } from './corollaData';
import { filterCorollaTrainingTasks } from './corollaTrainingTasks';

describe('corollaTrainingTasks', () => {
  it('filters training tasks by transmission and ABS equipment', () => {
    const c59Tasks = filterCorollaTrainingTasks({ ...COROLLA_DEFAULT_CONFIG, transmission: 'C59', abs: 'unknown' });
    expect(c59Tasks.some((t) => t.id === 'cor_task_c59_start')).toBe(true);
    expect(c59Tasks.some((t) => t.id === 'cor_task_a245e_ect')).toBe(false);
    expect(c59Tasks.some((t) => t.id === 'cor_task_abs_sensors')).toBe(false);

    const a245eAbsTasks = filterCorollaTrainingTasks({
      ...COROLLA_DEFAULT_CONFIG,
      transmission: 'A245E',
      abs: 'equipped',
    });
    expect(a245eAbsTasks.some((t) => t.id === 'cor_task_a245e_ect')).toBe(true);
    expect(a245eAbsTasks.some((t) => t.id === 'cor_task_abs_sensors')).toBe(true);
    expect(a245eAbsTasks.some((t) => t.id === 'cor_task_c59_start')).toBe(false);
  });

  it('uses specific printed page references in training task sources', () => {
    for (const task of filterCorollaTrainingTasks({ ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E', abs: 'equipped' })) {
      expect(task.sourceRef).not.toMatch(/\bSec\./);
    }
  });
});
