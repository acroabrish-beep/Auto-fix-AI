// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TrainingPanel } from './TrainingPanel';
import { useTrainingStore } from './trainingStore';
import { getTrainingTask } from './trainingTasks';

describe('TrainingPanel', () => {
  const task = getTrainingTask('training_oil_service')!;

  beforeEach(() => {
    localStorage.clear();
    useTrainingStore.setState({ activeTaskId: task.id, attempts: {} });
  });

  it('lists all eight activities and arms the required tool for the current step', () => {
    const onSelectTool = vi.fn();
    const onSetCameraView = vi.fn();
    render(
      <TrainingPanel
        language="en"
        selectedTool={null}
        onSelectTool={onSelectTool}
        onSetCameraView={onSetCameraView}
        onSelectPart={vi.fn()}
      />,
    );
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.options).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: /Hand \/ new part/i }));
    expect(onSelectTool).toHaveBeenCalledWith('hand');

    fireEvent.change(select, { target: { value: 'training_brakes_tyres' } });
    expect(onSetCameraView).toHaveBeenCalledWith('brakes');
  });

  it('shows bilingual step guidance and a hint, and reflects a completed action', () => {
    render(
      <TrainingPanel
        language="am"
        selectedTool={null}
        onSelectTool={vi.fn()}
        onSetCameraView={vi.fn()}
        onSelectPart={vi.fn()}
      />,
    );
    expect(screen.getByTestId('training-panel').textContent).toContain(task.title.am);
    fireEvent.click(screen.getByRole('button', { name: /ፍንጭ/ }));
    expect(screen.getByTestId('training-panel').textContent).toContain(task.steps[0].hintAm);

    const first = task.steps[0];
    useTrainingStore.getState().ensureAttempt(task.id);
    act(() => {
      useTrainingStore.getState().act(task.id, first.requiredTool, first.targetPart);
    });
    expect(useTrainingStore.getState().attempts[task.id].stepIndex).toBe(1);
  });
});
