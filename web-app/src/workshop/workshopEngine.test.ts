import { describe, expect, it } from 'vitest';
import { getScenario } from '../lab/engine/circuit';
import {
  attemptClearDtcs,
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
