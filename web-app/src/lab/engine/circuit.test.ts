import { describe, it, expect } from 'vitest';
import {
  getScenario,
  solveCircuit,
  readVoltage,
  readAcVoltage,
  readDiodeTest,
  readResistance,
  readContinuity,
  validateReading,
  SCENARIO_KEYS,
  NODES,
  MIN_CRANKING_VOLTAGE_V,
  MAX_CABLE_DROP_V,
  MAX_GROUND_DROP_V,
  CHARGING_MIN_V,
  CHARGING_MAX_V,
} from './circuit';

// Expected values were calculated by hand from Ohm's law, independently of the code.
const TOL = 0.05;
const near = (actual: number, expected: number, tol = TOL) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);

describe('scenarios', () => {
  it('lists all twelve scenarios and returns a copy', () => {
    expect(SCENARIO_KEYS).toHaveLength(12);
    const a = getScenario('healthy');
    a.emf = 99;
    expect(getScenario('healthy').emf).toBe(12.6);
  });
});

describe('key off (resting): faults in the cables are invisible', () => {
  it('healthy battery reads 12.60 V', () => {
    near(readVoltage(getScenario('healthy'), 'off', 'BAT_POS', 'BAT_NEG'), 12.6);
  });
  it('weak battery reads 12.20 V', () => {
    near(readVoltage(getScenario('weakBattery'), 'off', 'BAT_POS', 'BAT_NEG'), 12.2);
  });
  it('loose terminal still reads 12.60 V at the starter terminal', () => {
    near(readVoltage(getScenario('looseTerminal'), 'off', 'STARTER_POS', 'BAT_NEG'), 12.6);
  });
  it('bad ground still reads 0 V between body and battery negative', () => {
    near(readVoltage(getScenario('badGround'), 'off', 'STARTER_BODY', 'BAT_NEG'), 0);
  });
  it('draws no current', () => {
    expect(solveCircuit(getScenario('healthy'), 'off').currentA).toBe(0);
  });
});

describe('cranking', () => {
  it('healthy: 203.2 A, post 10.97 V, cable drop 0.41 V, ground drop 0.20 V, starter 10.16 V', () => {
    // I = 12.6 / (0.008 + 0.001 + 0.002 + 0.05 + 0.001) = 203.226 A
    const r = solveCircuit(getScenario('healthy'), 'cranking');
    near(r.currentA, 203.2, 0.2);
    near(r.voltages.BAT_POS, 10.97);
    near(r.cableDropV, 0.41);
    near(r.groundDropV, 0.20);
    near(r.starterVoltageV, 10.16);
    expect(r.voltages.BAT_POS).toBeGreaterThan(MIN_CRANKING_VOLTAGE_V);
    expect(r.cableDropV).toBeLessThan(MAX_CABLE_DROP_V);
    expect(r.groundDropV).toBeLessThan(MAX_GROUND_DROP_V);
  });
  it('weak battery: 164.9 A, post 8.90 V (fails the 9.6 V test)', () => {
    // I = 12.2 / (0.02 + 0.001 + 0.002 + 0.05 + 0.001) = 164.865 A
    const r = solveCircuit(getScenario('weakBattery'), 'cranking');
    near(r.currentA, 164.9, 0.2);
    near(r.voltages.BAT_POS, 8.90);
    expect(r.voltages.BAT_POS).toBeLessThan(MIN_CRANKING_VOLTAGE_V);
  });
  it('loose terminal: battery post looks fine (11.97 V) but the cable drops 7.88 V', () => {
    // I = 12.6 / (0.008 + 0.001 + 0.1 + 0.05 + 0.001) = 78.75 A
    const r = solveCircuit(getScenario('looseTerminal'), 'cranking');
    near(r.currentA, 78.75, 0.2);
    near(r.voltages.BAT_POS, 11.97);
    near(r.cableDropV, 7.88);
    near(r.starterVoltageV, 3.94);
    expect(r.cableDropV).toBeGreaterThan(MAX_CABLE_DROP_V);
  });
  it('BAT_POS to STARTER_POS includes the fuse drop plus the cable drop', () => {
    // 78.75 A x (0.001 ohm fuse + 0.1 ohm cable) = 7.954 V
    const s = getScenario('looseTerminal');
    near(readVoltage(s, 'cranking', 'BAT_POS', 'STARTER_POS'), 7.95);
  });
  it('bad ground: 78.26 A, ground drop 7.83 V', () => {
    // I = 12.6 / (0.008 + 0.001 + 0.002 + 0.05 + 0.1) = 78.261 A
    const r = solveCircuit(getScenario('badGround'), 'cranking');
    near(r.currentA, 78.26, 0.2);
    near(r.groundDropV, 7.83);
    near(readVoltage(getScenario('badGround'), 'cranking', 'STARTER_BODY', 'BAT_NEG'), 7.83);
    expect(r.groundDropV).toBeGreaterThan(MAX_GROUND_DROP_V);
  });
});

describe('running (charging)', () => {
  it('healthy: alternator 14.20 V and battery post 14.18 V, within the charging window', () => {
    const s = getScenario('healthy');
    near(readVoltage(s, 'running', 'ALT_BPLUS', 'ALT_GND'), 14.19);
    const post = readVoltage(s, 'running', 'BAT_POS', 'BAT_NEG');
    near(post, 14.18);
    expect(post).toBeGreaterThanOrEqual(CHARGING_MIN_V);
    expect(post).toBeLessThanOrEqual(CHARGING_MAX_V);
  });
  it('loose terminal: battery post only 13.20 V while charging', () => {
    near(readVoltage(getScenario('looseTerminal'), 'running', 'BAT_POS', 'BAT_NEG'), 13.2);
  });
  it('bad alternator: battery post about 12.48 V (no charging)', () => {
    const post = readVoltage(getScenario('badAlternator'), 'running', 'BAT_POS', 'BAT_NEG');
    near(post, 12.48);
    expect(post).toBeLessThan(CHARGING_MIN_V);
  });
  it('the starter is not connected while running', () => {
    expect(solveCircuit(getScenario('healthy'), 'running').starterVoltageV).toBe(0);
  });
});

describe('meter behaviour', () => {
  it('swapped probes give the negative of the reading', () => {
    const s = getScenario('healthy');
    const a = readVoltage(s, 'off', 'BAT_POS', 'BAT_NEG');
    const b = readVoltage(s, 'off', 'BAT_NEG', 'BAT_POS');
    near(a, -b, 1e-9);
  });
  it('both probes on the same point read 0', () => {
    expect(readVoltage(getScenario('healthy'), 'off', 'BAT_POS', 'BAT_POS')).toBe(0);
  });
  it('noise stays within +/- 0.02 V', () => {
    const s = getScenario('healthy');
    const lo = readVoltage(s, 'off', 'BAT_POS', 'BAT_NEG', { noise: true, random: () => 0 });
    const hi = readVoltage(s, 'off', 'BAT_POS', 'BAT_NEG', { noise: true, random: () => 0.999999 });
    near(lo, 12.58, 1e-6);
    near(hi, 12.62, 1e-4);
  });
  it('noise is off by default, so results are repeatable', () => {
    const s = getScenario('healthy');
    expect(readVoltage(s, 'off', 'BAT_POS', 'BAT_NEG')).toBe(readVoltage(s, 'off', 'BAT_POS', 'BAT_NEG'));
  });
  it('every node returns a finite number in every key state', () => {
    for (const k of SCENARIO_KEYS) {
      for (const st of ['off', 'cranking', 'running'] as const) {
        const { voltages } = solveCircuit(getScenario(k), st);
        for (const n of NODES) expect(Number.isFinite(voltages[n])).toBe(true);
      }
    }
  });
});

describe('AC ripple model', () => {
  it('healthy alternator has normal AC ripple and DC charging voltage', () => {
    const s = getScenario('healthy');
    const ripple = readAcVoltage(s, 'running', 'ALT_BPLUS', 'BAT_NEG');
    expect(ripple.status).toBe('normal');
    near(ripple.acRippleV, 0.12, 1e-9);
    near(readVoltage(s, 'running', 'BAT_POS', 'BAT_NEG'), 14.18);
  });

  it('overcharging alternator keeps normal AC ripple because ripple is independent of regulator voltage', () => {
    const s = getScenario('alternatorOvercharging');
    const ripple = readAcVoltage(s, 'running', 'ALT_BPLUS', 'BAT_NEG');
    expect(ripple.status).toBe('normal');
    near(ripple.acRippleV, 0.12, 1e-9);
    expect(readVoltage(s, 'running', 'BAT_POS', 'BAT_NEG')).toBeGreaterThan(15);
  });

  it('explicit rectifier ripple fault produces high AC ripple with normal DC regulation', () => {
    const s = getScenario('alternatorRectifierFault');
    const ripple = readAcVoltage(s, 'running', 'ALT_BPLUS', 'BAT_NEG');
    expect(ripple.status).toBe('high_ripple');
    expect(ripple.acRippleV).toBeGreaterThan(0.5);
    near(readVoltage(s, 'running', 'BAT_POS', 'BAT_NEG'), 14.18);
  });

  it('uses alternatorRippleV rather than inferring from alternatorVoltage', () => {
    const explicitFault = { ...getScenario('healthy'), alternatorRippleV: 1.1 };
    expect(readAcVoltage(explicitFault, 'running', 'ALT_BPLUS', 'BAT_NEG').status).toBe('high_ripple');

    const explicitNormal = {
      ...getScenario('alternatorOvercharging'),
      alternatorVoltage: 15.5,
      alternatorRippleV: 0.12,
    };
    const ripple = readAcVoltage(explicitNormal, 'running', 'ALT_BPLUS', 'BAT_NEG');
    expect(ripple.status).toBe('normal');
    near(ripple.acRippleV, 0.12, 1e-9);
  });
});

describe('fuse continuity and diode test support', () => {
  it('intact fuse has near-zero resistance and continuity', () => {
    const s = getScenario('healthy');
    expect(readResistance(s, 'FUSE_IN', 'FUSE_OUT')).toBeLessThan(0.01);
    expect(readContinuity(s, 'FUSE_IN', 'FUSE_OUT')).toBe(true);
  });

  it('open fuse has OL resistance and no continuity', () => {
    const s = getScenario('openFuse');
    expect(readResistance(s, 'FUSE_IN', 'FUSE_OUT')).toBe(Infinity);
    expect(readContinuity(s, 'FUSE_IN', 'FUSE_OUT')).toBe(false);
  });

  it('does not fabricate a diode drop for external alternator or fuse test points', () => {
    const altPair = readDiodeTest(getScenario('healthy'), 'off', 'ALT_BPLUS', 'BAT_POS');
    expect(altPair.status).toBe('unsupported');
    expect(altPair.forwardDropV).toBeNull();

    const fusePair = readDiodeTest(getScenario('healthy'), 'off', 'FUSE_IN', 'FUSE_OUT');
    expect(fusePair.status).toBe('unsupported');
    expect(fusePair.forwardDropV).toBeNull();
  });

  it('still warns when a diode test is attempted with the ignition on', () => {
    const res = readDiodeTest(getScenario('healthy'), 'running', 'ALT_BPLUS', 'BAT_POS');
    expect(res.status).toBe('energized_warning');
  });
});

describe('validateReading', () => {
  it('accepts a reading within tolerance', () => {
    expect(validateReading(12.62, 12.6).withinTolerance).toBe(true);
  });
  it('rejects readings that are too high or too low with a message', () => {
    expect(validateReading(13.0, 12.6).errorMessage).toMatch(/higher/);
    expect(validateReading(12.0, 12.6).errorMessage).toMatch(/lower/);
  });
  it('supports a custom tolerance', () => {
    expect(validateReading(12.9, 12.6, 0.5).withinTolerance).toBe(true);
  });
});
