import { describe, expect, it } from 'vitest';
import {
  LIGHTING_NODES,
  LIGHTING_SCENARIO_KEYS,
  checkLightingDiagnosis,
  getLightingScenario,
  pickRandomLightingFault,
  readLightingContinuity,
  readLightingResistance,
  readLightingVoltage,
  solveLighting,
} from './lighting';

describe('lighting circuit solver', () => {
  it('solves the healthy circuit with hand-calculated Ohm law values', () => {
    // Rtotal = 0.01 + 0.05 + 0.02 + 0.01 + 2.4 + 0.01 = 2.5 ohm
    // I = 12.6 / 2.5 = 5.04 A
    const state = solveLighting(getLightingScenario('healthy'), true);
    expect(state.currentA).toBeCloseTo(5.04, 6);
    expect(state.voltages.BAT_POS).toBeCloseTo(12.5496, 4);
    expect(state.voltages.FUSE_OUT).toBeCloseTo(12.2976, 4);
    expect(state.voltages.RELAY_OUT).toBeCloseTo(12.1968, 4);
    expect(state.voltages.SWITCH_OUT).toBeCloseTo(12.1464, 4);
    expect(state.voltages.BULB_NEG).toBeCloseTo(0.0504, 4);
    expect(state.bulbDropV).toBeCloseTo(12.096, 3);
    expect(state.groundDropV).toBeCloseTo(0.0504, 4);
    expect(state.bulbLit).toBe(true);
  });

  it('keeps every node finite for every scenario and switch state', () => {
    for (const key of LIGHTING_SCENARIO_KEYS) {
      for (const switchOn of [true, false]) {
        const { voltages } = solveLighting(getLightingScenario(key), switchOn);
        for (const node of LIGHTING_NODES) expect(Number.isFinite(voltages[node])).toBe(true);
      }
    }
  });

  it('shows no lamp and no downstream voltage when the switch is OFF', () => {
    const state = solveLighting(getLightingScenario('healthy'), false);
    expect(state.currentA).toBeLessThan(0.001);
    expect(state.voltages.SWITCH_IN).toBeCloseTo(12.6, 2);
    expect(state.voltages.BULB_POS).toBeCloseTo(0, 2);
    expect(state.bulbLit).toBe(false);
  });
});

describe('lighting fault signatures', () => {
  it('open fuse: full voltage across the fuse, 0 V downstream', () => {
    const s = getLightingScenario('openFuse');
    expect(readLightingVoltage(s, true, 'FUSE_IN', 'FUSE_OUT')).toBeCloseTo(12.6, 1);
    expect(readLightingVoltage(s, true, 'FUSE_OUT', 'BAT_NEG')).toBeCloseTo(0, 1);
  });

  it('faulty relay: voltage at relay input but not output', () => {
    const s = getLightingScenario('faultyRelay');
    expect(readLightingVoltage(s, true, 'RELAY_IN', 'BAT_NEG')).toBeGreaterThan(12);
    expect(readLightingVoltage(s, true, 'RELAY_OUT', 'BAT_NEG')).toBeCloseTo(0, 1);
  });

  it('open bulb: supply voltage present but no current and no light', () => {
    const state = solveLighting(getLightingScenario('openBulb'), true);
    expect(state.voltages.BULB_POS).toBeGreaterThan(12);
    expect(state.currentA).toBeLessThan(0.001);
    expect(state.bulbLit).toBe(false);
  });

  it('bad ground: the ground point rises above 0.3 V under load', () => {
    const state = solveLighting(getLightingScenario('badGround'), true);
    expect(state.groundDropV).toBeGreaterThan(0.3);
    expect(state.voltages.CHASSIS_GND).toBeGreaterThan(0.3);
  });

  it('open ground: the ground point floats near supply voltage', () => {
    const state = solveLighting(getLightingScenario('openGround'), true);
    expect(state.voltages.CHASSIS_GND).toBeGreaterThan(10);
    expect(state.currentA).toBeLessThan(0.001);
  });

  it('high-resistance switch: a large drop across the switch dims the lamp', () => {
    const state = solveLighting(getLightingScenario('highResistanceSwitch'), true);
    expect(state.switchDropV).toBeGreaterThan(1);
    expect(state.bulbDropV).toBeLessThan(11);
  });

  it('weak battery: lower supply voltage everywhere', () => {
    const state = solveLighting(getLightingScenario('weakBattery'), true);
    expect(state.voltages.BAT_POS).toBeLessThan(11.2);
    expect(state.voltages.BAT_POS).toBeGreaterThan(11);
  });
});

describe('lighting resistance and continuity (switch OFF)', () => {
  it('reads each modelled element', () => {
    const s = getLightingScenario('healthy');
    expect(readLightingResistance(s, 'FUSE_IN', 'FUSE_OUT')).toBeCloseTo(0.05, 6);
    expect(readLightingResistance(s, 'BULB_POS', 'BULB_NEG')).toBeCloseTo(2.4, 6);
    expect(readLightingResistance(s, 'CHASSIS_GND', 'BAT_NEG')).toBeCloseTo(0.01, 6);
  });

  it('reports an open element as a very high resistance and no continuity', () => {
    const s = getLightingScenario('openFuse');
    expect(readLightingResistance(s, 'FUSE_IN', 'FUSE_OUT')).toBeGreaterThan(1e6);
    expect(readLightingContinuity(s, 'FUSE_IN', 'FUSE_OUT')).toBe(false);
    expect(readLightingContinuity(getLightingScenario('healthy'), 'FUSE_IN', 'FUSE_OUT')).toBe(true);
  });

  it('never reports continuity for the 2.4 ohm bulb', () => {
    expect(readLightingContinuity(getLightingScenario('healthy'), 'BULB_POS', 'BULB_NEG')).toBe(false);
  });
});

describe('lighting diagnosis scoring', () => {
  it('accepts the correct diagnosis and explains it', () => {
    const result = checkLightingDiagnosis('openFuse', 'openFuse');
    expect(result.correct).toBe(true);
    expect(result.explanation).toContain('Open headlamp fuse');
  });

  it('rejects a wrong diagnosis with the measured fault named', () => {
    const result = checkLightingDiagnosis('badGround', 'openBulb');
    expect(result.correct).toBe(false);
    expect(result.explanation).toContain('Corroded ground');
  });

  it('picks a non-healthy fault deterministically', () => {
    expect(pickRandomLightingFault(() => 0)).toBe('openFuse');
    expect(pickRandomLightingFault(() => 0.999)).toBe('weakBattery');
  });
});
