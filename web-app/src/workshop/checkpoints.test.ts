import { describe, expect, it } from 'vitest';
import { getScenario } from '../lab/engine/circuit';
import { CHECKPOINTS, checkpointById, evaluateCheckpoint, type CheckpointState } from './checkpoints';
import type { WorkshopPartId } from './workshopData';

function stateFor(id: string, scenarioKey: Parameters<typeof getScenario>[0], overrides: Partial<CheckpointState> = {}): CheckpointState {
  const checkpoint = checkpointById(id);
  if (!checkpoint) throw new Error(`Unknown checkpoint ${id}`);
  return {
    scenario: getScenario(scenarioKey),
    keyState: checkpoint.keyState,
    redPart: checkpoint.redPart as WorkshopPartId,
    blackPart: checkpoint.blackPart as WorkshopPartId,
    ...overrides,
  };
}

describe('guided checkpoints', () => {
  it('defines the full battery/starting/charging set with bilingual text', () => {
    expect(CHECKPOINTS.map((c) => c.id)).toEqual([
      'resting-voltage',
      'cranking-voltage',
      'charging-voltage',
      'positive-cable-drop',
      'ground-drop',
      'charging-circuit-drop',
      'alternator-output',
    ]);
    for (const checkpoint of CHECKPOINTS) {
      expect(checkpoint.titleAm.length).toBeGreaterThan(5);
      expect(checkpoint.hintAm.length).toBeGreaterThan(5);
    }
  });

  it('passes every checkpoint on the healthy circuit with the right setup', () => {
    for (const checkpoint of CHECKPOINTS) {
      const result = evaluateCheckpoint(checkpoint, stateFor(checkpoint.id, 'healthy'));
      expect(result.status, `${checkpoint.id}: ${result.message}`).toBe('pass');
    }
  });

  it('requires the correct key state before measuring', () => {
    const result = evaluateCheckpoint(
      checkpointById('charging-voltage')!,
      stateFor('charging-voltage', 'healthy', { keyState: 'off' }),
    );
    expect(result.status).toBe('setup');
    expect(result.valueV).toBeNull();
    expect(result.message).toMatch(/ignition/i);
  });

  it('requires the correct red/black probe placement', () => {
    const result = evaluateCheckpoint(
      checkpointById('ground-drop')!,
      stateFor('ground-drop', 'healthy', { redPart: 'batteryNegative', blackPart: 'starterCase' }),
    );
    expect(result.status).toBe('setup');
    expect(result.message).toMatch(/RED probe/i);
  });

  it('fails the ground drop on a bad engine ground', () => {
    const result = evaluateCheckpoint(checkpointById('ground-drop')!, stateFor('ground-drop', 'badGround'));
    expect(result.status).toBe('fail');
    expect(result.valueV).toBeGreaterThan(0.3);
    expect(result.messageAm).toContain('አልተሳካም');
  });

  it('fails the positive feed drop on a corroded terminal', () => {
    const result = evaluateCheckpoint(
      checkpointById('positive-cable-drop')!,
      stateFor('positive-cable-drop', 'highResistanceTerminal'),
    );
    expect(result.status).toBe('fail');
    expect(result.valueV).toBeGreaterThan(0.7);
  });

  it('fails charging checks on a dead or overcharging alternator', () => {
    const dead = evaluateCheckpoint(
      checkpointById('alternator-output')!,
      stateFor('alternator-output', 'badAlternator'),
    );
    const over = evaluateCheckpoint(
      checkpointById('alternator-output')!,
      stateFor('alternator-output', 'alternatorOvercharging'),
    );
    const deadCharge = evaluateCheckpoint(
      checkpointById('charging-voltage')!,
      stateFor('charging-voltage', 'badAlternator'),
    );
    expect(dead.status).toBe('fail');
    expect(over.status).toBe('fail');
    expect(deadCharge.status).toBe('fail');
  });

  it('fails the positive feed drop when the main fuse is open', () => {
    const result = evaluateCheckpoint(
      checkpointById('positive-cable-drop')!,
      stateFor('positive-cable-drop', 'openFuse'),
    );
    expect(result.status).toBe('fail');
    expect(result.valueV).toBeGreaterThan(10);
  });
});
