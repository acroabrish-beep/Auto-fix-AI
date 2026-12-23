// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { getTrainingTask } from './trainingTasks';
import { TRAINING_STORAGE_KEY, useTrainingStore } from './trainingStore';

describe('workshop training progress', () => {
  const task = getTrainingTask('training_battery')!;

  beforeEach(() => {
    localStorage.clear();
    useTrainingStore.setState({ activeTaskId: task.id, attempts: {} });
    useTrainingStore.getState().ensureAttempt(task.id);
  });

  it('persists an advanced step to localStorage and restores it', async () => {
    const first = task.steps[0];
    const result = useTrainingStore.getState().act(task.id, first.requiredTool, first.targetPart);
    expect(result?.outcome).toBe('advanced');
    const raw = localStorage.getItem(TRAINING_STORAGE_KEY);
    expect(raw).toContain('"stepIndex":1');

    const saved = JSON.parse(raw ?? '{}') as { state: { attempts: Record<string, { stepIndex: number }> } };
    saved.state.attempts[task.id].stepIndex = 3;
    localStorage.setItem(TRAINING_STORAGE_KEY, JSON.stringify(saved));
    await useTrainingStore.persist.rehydrate();
    expect(useTrainingStore.getState().attempts[task.id]?.stepIndex).toBe(3);
  });

  it('logs hints and restarts a task to a clean attempt', () => {
    useTrainingStore.getState().hint(task.id);
    const afterHint = useTrainingStore.getState().attempts[task.id];
    expect(afterHint.log.at(-1)?.action).toBe('hint');

    useTrainingStore.getState().restart(task.id);
    const restarted = useTrainingStore.getState().attempts[task.id];
    expect(restarted.stepIndex).toBe(0);
    expect(restarted.mistakes).toBe(0);
    expect(restarted.log).toEqual([]);
  });
});
