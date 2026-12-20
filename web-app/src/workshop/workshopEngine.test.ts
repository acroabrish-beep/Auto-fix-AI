import { describe, expect, it } from 'vitest';
import { getScenario } from '../lab/engine/circuit';
import {
  attemptClearDtcs,
  attemptEngineStart,
  batteryVoltage,
  measureDcVoltage,
  measureMeter,
  voltageDropSpec,
} from './workshopEngine';

describe('workshopEngine electrical bridge (regression)', () => {
  it('reads the battery voltage from the circuit engine', () => {
    expect(batteryVoltage(getScenario('healthy'), 'off')).toBeCloseTo(12.6, 6);
    expect(batteryVoltage(getScenario('weakBattery'), 'off')).toBeCloseTo(12.2, 6);
  });

  it('keeps red/black probe polarity', () => {
    const forward = measureDcVoltage(
      getScenario('healthy'),
      'off',
      'batteryPositive',
      'batteryNegative',
    );
    const reversed = measureDcVoltage(
      getScenario('healthy'),
      'off',
      'batteryNegative',
      'batteryPositive',
    );
    expect(forward).not.toBeNull();
    expect(reversed).not.toBeNull();
    expect(reversed!).toBeCloseTo(-forward!, 6);
  });

  it('returns null when a probe is not on an electrical test point', () => {
    expect(
      measureDcVoltage(getScenario('healthy'), 'off', 'batteryPositive', 'oilFilter'),
    ).toBeNull();
  });
});

describe('voltage-drop mode', () => {
  it('displays millivolts and marks a healthy ground path within spec', () => {
    const reading = measureMeter({
      mode: 'voltage_drop',
      scenario: getScenario('healthy'),
      keyState: 'cranking',
      redPart: 'starterCase',
      blackPart: 'batteryNegative',
    });
    expect(reading.unit).toBe('mV');
    expect(reading.display).toMatch(/mV$/);
    expect(reading.voltageDrop?.isGroundPath).toBe(true);
    expect(reading.voltageDrop?.limitMv).toBe(300);
    expect(Number(reading.value)).toBeCloseTo(0.203, 2);
    expect(reading.voltageDrop?.inSpec).toBe(true);
  });

  it('flags a bad ground and a loose positive cable as out of spec', () => {
    const ground = measureMeter({
      mode: 'voltage_drop',
      scenario: getScenario('badGround'),
      keyState: 'cranking',
      redPart: 'starterCase',
      blackPart: 'batteryNegative',
    });
    expect(ground.voltageDrop?.inSpec).toBe(false);

    const cable = measureMeter({
      mode: 'voltage_drop',
      scenario: getScenario('looseTerminal'),
      keyState: 'cranking',
      redPart: 'batteryPositive',
      blackPart: 'starterSolenoid',
    });
    expect(cable.voltageDrop?.isGroundPath).toBe(false);
    expect(cable.voltageDrop?.limitMv).toBe(500);
    expect(cable.voltageDrop?.inSpec).toBe(false);
  });

  it('classifies ground vs positive paths from the probed nodes', () => {
    expect(voltageDropSpec('ALT_GND', 'BAT_POS').isGroundPath).toBe(true);
    expect(voltageDropSpec('BAT_POS', 'STARTER_POS').isGroundPath).toBe(false);
    expect(voltageDropSpec('BAT_POS', 'STARTER_POS').limitMv).toBe(500);
  });

  it('still refuses resistance measurements on an energised circuit', () => {
    const reading = measureMeter({
      mode: 'resistance',
      scenario: getScenario('healthy'),
      keyState: 'running',
      redPart: 'batteryPositive',
      blackPart: 'alternatorBPlus',
    });
    expect(reading.error).toMatch(/ignition OFF/i);
    expect(reading.value).toBeNull();
  });
});

describe('multimeter AC ripple and diode modes', () => {
  it('calculates healthy AC ripple from the running charging model', () => {
    const reading = measureMeter({
      mode: 'ac_voltage',
      scenario: getScenario('healthy'),
      keyState: 'running',
      redPart: 'alternatorBPlus',
      blackPart: 'batteryNegative',
    });
    expect(reading.status).toBe('normal');
    expect(reading.display).toBe('0.12 V AC');
    expect(reading.value).toBeCloseTo(0.12, 6);
    expect(reading.explanationEn).toMatch(/Normal alternator AC ripple/i);
    expect((reading.explanationAm ?? '').length).toBeGreaterThan(0);
  });

  it('does not treat an overcharging alternator as high AC ripple unless a ripple fault is explicit', () => {
    const reading = measureMeter({
      mode: 'ac_voltage',
      scenario: getScenario('alternatorOvercharging'),
      keyState: 'running',
      redPart: 'alternatorBPlus',
      blackPart: 'batteryNegative',
    });
    expect(reading.status).toBe('normal');
    expect(reading.display).toBe('0.12 V AC');
    expect(Number(reading.value)).toBeLessThan(0.5);
    expect(reading.explanationEn).toMatch(/Normal alternator AC ripple/i);
  });

  it('flags excessive AC ripple only from an explicit rectifier ripple fault scenario', () => {
    const reading = measureMeter({
      mode: 'ac_voltage',
      scenario: getScenario('alternatorRectifierFault'),
      keyState: 'running',
      redPart: 'alternatorBPlus',
      blackPart: 'batteryNegative',
    });
    expect(reading.status).toBe('high_ripple');
    expect(Number(reading.value)).toBeGreaterThan(0.5);
    expect(reading.explanationEn).toMatch(/rectifier diode/i);
  });

  it('reports no AC output when the engine is off or the alternator is dead', () => {
    const off = measureMeter({
      mode: 'ac_voltage',
      scenario: getScenario('healthy'),
      keyState: 'off',
      redPart: 'alternatorBPlus',
      blackPart: 'batteryNegative',
    });
    expect(off.status).toBe('no_output');
    expect(off.value).toBe(0);

    const dead = measureMeter({
      mode: 'ac_voltage',
      scenario: getScenario('badAlternator'),
      keyState: 'running',
      redPart: 'alternatorBPlus',
      blackPart: 'batteryNegative',
    });
    expect(dead.status).toBe('no_output');
    expect(dead.value).toBeCloseTo(0.02, 6);
  });

  it('rejects AC ripple probes that are not on an alternator output and ground', () => {
    const reading = measureMeter({
      mode: 'ac_voltage',
      scenario: getScenario('healthy'),
      keyState: 'running',
      redPart: 'batteryPositive',
      blackPart: 'batteryNegative',
    });
    expect(reading.status).toBe('no_output');
    expect(reading.explanationEn).toMatch(/alternator B\+/i);
  });

  it('returns an unsupported result instead of a fabricated diode drop with the ignition OFF', () => {
    const reading = measureMeter({
      mode: 'diode',
      scenario: getScenario('healthy'),
      keyState: 'off',
      redPart: 'alternatorBPlus',
      blackPart: 'batteryPositive',
    });
    expect(reading.status).toBe('unsupported');
    expect(reading.value).toBeNull();
    expect(reading.display).toBe('----');
    expect(reading.display).not.toMatch(/0\.54/);
    expect(reading.explanationEn).toMatch(/Unsupported test/i);
    expect(reading.explanationEn).toMatch(/not modelled/i);
    expect(reading.explanationEn).toMatch(/fuse/i);
    expect(reading.explanationAm).toMatch(/የማይደገፍ/);
  });

  it('does not use the fuse path as a diode junction', () => {
    // The fuse is covered by circuit-level continuity/resistance tests; the
    // multimeter bridge exposes no fuse test-point part, so any external pair
    // must not produce a fabricated diode drop.
    const reading = measureMeter({
      mode: 'diode',
      scenario: getScenario('openFuse'),
      keyState: 'off',
      redPart: 'batteryPositive',
      blackPart: 'starterSolenoid',
    });
    expect(reading.status).toBe('unsupported');
    expect(reading.display).toBe('----');
    expect(reading.value).toBeNull();
  });

  it('warns when the diode test is attempted on an energised circuit', () => {
    const energised = measureMeter({
      mode: 'diode',
      scenario: getScenario('healthy'),
      keyState: 'running',
      redPart: 'alternatorBPlus',
      blackPart: 'batteryPositive',
    });
    expect(energised.status).toBe('energized_warning');
    expect(energised.display).toBe('OL');
    expect(energised.value).toBeNull();
    expect(energised.error).toMatch(/ignition OFF/i);
    expect(energised.explanationEn).toMatch(/Turn the ignition key OFF/i);
  });
});

describe('resistance and continuity measurement states', () => {
  it('reports continuity on a modelled healthy cable path', () => {
    const reading = measureMeter({
      mode: 'continuity',
      scenario: getScenario('healthy'),
      keyState: 'off',
      redPart: 'batteryPositive',
      blackPart: 'starterSolenoid',
    });

    expect(reading.value).toBe(true);
    expect(reading.display).toBe('BEEP');
  });

  it('distinguishes an open cable from an unmodelled pair', () => {
    const open = measureMeter({
      mode: 'continuity',
      scenario: getScenario('openFuse'),
      keyState: 'off',
      redPart: 'batteryPositive',
      blackPart: 'starterSolenoid',
    });

    const unmodelled = measureMeter({
      mode: 'continuity',
      scenario: getScenario('healthy'),
      keyState: 'off',
      redPart: 'batteryPositive',
      blackPart: 'alternatorBPlus',
    });

    expect(open.value).toBe(false);
    expect(open.display).toBe('OPEN');

    expect(unmodelled.value).toBeNull();
    expect(unmodelled.display).toBe('----');
  });

  it('displays OL for an open resistance path', () => {
    const reading = measureMeter({
      mode: 'resistance',
      scenario: getScenario('openFuse'),
      keyState: 'off',
      redPart: 'batteryPositive',
      blackPart: 'starterSolenoid',
    });

    expect(reading.value).toBeNull();
    expect(reading.display).toBe('OL');
  });

  it('keeps unmodelled resistance paths distinct from open paths', () => {
    const reading = measureMeter({
      mode: 'resistance',
      scenario: getScenario('healthy'),
      keyState: 'off',
      redPart: 'batteryPositive',
      blackPart: 'alternatorBPlus',
    });

    expect(reading.value).toBe(999);
    expect(reading.display).toBe('999 Ω');
  });
});

describe('engine starting system', () => {
  it('starts a healthy car with a real starter current', () => {
    const attempt = attemptEngineStart(getScenario('healthy'));
    expect(attempt.outcome).toBe('started');
    expect(attempt.starterCurrentA).toBeGreaterThan(150);
    expect(attempt.batteryUnderLoadV).toBeGreaterThan(9.6);
    expect(attempt.starterVoltageV).toBeGreaterThan(9);
    expect(attempt.dtcs).toEqual([]);
  });

  it('does not crank with an open main fuse', () => {
    const attempt = attemptEngineStart(getScenario('openFuse'));
    expect(attempt.outcome).toBe('no_crank');
    expect(attempt.starterCurrentA).toBeLessThan(1);
    expect(attempt.dtcs).toContain('P0620');
  });

  it('slow-cranks but will not start on a weak or discharged battery', () => {
    expect(attemptEngineStart(getScenario('weakBattery')).outcome).toBe('slow_crank');
    expect(attemptEngineStart(getScenario('dischargedBattery')).outcome).toBe('slow_crank');
  });

  it('slow-cranks with a bad ground or corroded terminal', () => {
    expect(attemptEngineStart(getScenario('badGround')).outcome).toBe('slow_crank');
    expect(attemptEngineStart(getScenario('highResistanceTerminal')).outcome).toBe('slow_crank');
  });

  it('still starts with a dead alternator but keeps the warning', () => {
    const attempt = attemptEngineStart(getScenario('badAlternator'));
    expect(attempt.outcome).toBe('started_with_warning');
    expect(attempt.starterCurrentA).toBeGreaterThan(150);
  });

  it('warns when the alternator is overcharging', () => {
    expect(attemptEngineStart(getScenario('alternatorOvercharging')).outcome).toBe(
      'started_with_warning'
    );
  });

  it('returns bilingual feedback for every outcome', () => {
    for (const key of ['healthy', 'openFuse', 'weakBattery', 'badAlternator'] as const) {
      const attempt = attemptEngineStart(getScenario(key));
      expect(attempt.message.length).toBeGreaterThan(10);
      expect(attempt.messageAm.length).toBeGreaterThan(10);
    }
  });
});

describe('DTC clearing gate', () => {
  it('blocks clearing while the physical fault is still present', () => {
    const result = attemptClearDtcs(getScenario('weakBattery'));
    expect(result.cleared).toBe(false);
    expect(result.remaining).toContain('P0562');
    expect(result.message).toMatch(/repair/i);
  });

  it('allows clearing once the circuit has been repaired', () => {
    const result = attemptClearDtcs(getScenario('healthy'));
    expect(result.cleared).toBe(true);
    expect(result.remaining).toEqual([]);
  });
});
