import { describe, expect, it } from 'vitest';
import {
  COROLLA_CRANK_DURATION_MS,
  COROLLA_SIMULATION_DISCLAIMER,
  computeCorollaSimulation,
  computeEducationalSpeedKph,
  defaultCorollaGear,
  evaluateCorollaStartConditions,
  getCorollaEngineStateLabel,
  measureCorollaDcVoltage,
  resolveCorollaStartAttempt,
  validateCorollaGearShift,
} from './corollaSimulation';

describe('corollaSimulation', () => {
  it('exposes deterministic labels and labels every snapshot as educational simulation', () => {
    expect(COROLLA_CRANK_DURATION_MS).toBe(900);
    expect(COROLLA_SIMULATION_DISCLAIMER).toMatch(/Educational simulation data only/);
    expect(getCorollaEngineStateLabel('off')).toBe('OFF');
    expect(getCorollaEngineStateLabel('ignition_on')).toBe('IGNITION ON');
    expect(getCorollaEngineStateLabel('cranking')).toBe('CRANKING');
    expect(getCorollaEngineStateLabel('running')).toBe('RUNNING');
    expect(getCorollaEngineStateLabel('stalled')).toBe('STALLED / FAILED TO START');
    expect(computeCorollaSimulation({ keyState: 'off', throttlePct: 0 }).sourceLabel).toBe(
      'EDUCATIONAL_SIMULATION',
    );
  });

  it('requires IGNITION ON before START and requires C59 clutch or A245E P/N', () => {
    expect(resolveCorollaStartAttempt({ keyState: 'off' }).outcome).toBe('blocked');
    expect(resolveCorollaStartAttempt({ keyState: 'stalled', fault: 'fuel_ignition' }).outcome).toBe(
      'blocked',
    );

    const c59NoClutch = resolveCorollaStartAttempt({
      keyState: 'ignition_on',
      transmission: 'C59',
      gear: 'N',
      clutchPressed: false,
    });
    expect(c59NoClutch.outcome).toBe('blocked');
    expect(c59NoClutch.immediateState).toBe('stalled');
    expect(c59NoClutch.explanation).toMatch(/clutch/i);

    const c59Ready = resolveCorollaStartAttempt({
      keyState: 'ignition_on',
      transmission: 'C59',
      gear: 'N',
      clutchPressed: true,
    });
    expect(c59Ready.outcome).toBe('start_cranking');
    expect(c59Ready.immediateState).toBe('cranking');

    const a245eDrive = resolveCorollaStartAttempt({
      keyState: 'ignition_on',
      transmission: 'A245E',
      gear: 'D',
    });
    expect(a245eDrive.outcome).toBe('blocked');
    expect(a245eDrive.explanation).toMatch(/P or N/);

    const a245eNeutral = resolveCorollaStartAttempt({
      keyState: 'ignition_on',
      transmission: 'A245E',
      gear: 'N',
    });
    expect(a245eNeutral.outcome).toBe('start_cranking');
  });

  it('distinguishes immediate stalls from crank-then-stall faults', () => {
    const weakBattery = resolveCorollaStartAttempt({
      keyState: 'ignition_on',
      transmission: 'C59',
      clutchPressed: true,
      fault: 'weak_battery',
    });
    expect(weakBattery.outcome).toBe('blocked');
    expect(weakBattery.immediateState).toBe('stalled');
    expect(weakBattery.explanation).toMatch(/Battery voltage is too low/);

    const starterCircuit = evaluateCorollaStartConditions({
      keyState: 'ignition_on',
      transmission: 'A245E',
      gear: 'P',
      fault: 'starter_circuit',
    });
    expect(starterCircuit.canStart).toBe(false);
    expect(starterCircuit.failedConditions.map((condition) => condition.id)).toContain('starter_circuit');

    for (const fault of ['fuel_ignition', 'sensor_signal'] as const) {
      const resolution = resolveCorollaStartAttempt({
        keyState: 'ignition_on',
        transmission: 'C59',
        clutchPressed: true,
        fault,
      });
      expect(resolution.outcome).toBe('crank_then_stall');
      expect(resolution.immediateState).toBe('cranking');
      expect(resolution.explanation).toMatch(/Failed to start/);
    }
  });

  it('produces consistent RPM, battery, oil pressure, starter and speed snapshots', () => {
    expect(computeCorollaSimulation({ keyState: 'ignition_on', throttlePct: 0 })).toMatchObject({
      rpm: 0,
      batteryV: 12.3,
      oilPressureKpa: 0,
      starterEngaged: false,
      speedKph: 0,
    });

    expect(computeCorollaSimulation({ keyState: 'cranking', throttlePct: 0 })).toMatchObject({
      rpm: 260,
      batteryV: 10.2,
      starterCurrentA: 185,
      starterEngaged: true,
      speedKph: 0,
    });

    expect(
      computeCorollaSimulation({ keyState: 'running', throttlePct: 50, secondsRunning: 31 }),
    ).toMatchObject({
      rpm: 3375,
      batteryV: 14,
      starterEngaged: false,
      coolantC: 90,
      fanOn: true,
    });

    expect(computeCorollaSimulation({ keyState: 'stalled', throttlePct: 0 })).toMatchObject({
      rpm: 0,
      batteryV: 12,
      starterEngaged: false,
      speedKph: 0,
    });
  });

  it('keeps speed at zero unless driving is explicitly enabled with a valid drive gear', () => {
    const base = {
      keyState: 'running' as const,
      throttlePct: 50,
      transmission: 'C59' as const,
      gear: '1' as const,
      clutchPressed: false,
    };
    expect(computeCorollaSimulation(base).speedKph).toBe(0);
    expect(computeCorollaSimulation({ ...base, drivingEnabled: true }).speedKph).toBeGreaterThan(0);
    expect(computeCorollaSimulation({ ...base, drivingEnabled: true }).driving).toBe(true);

    expect(
      computeCorollaSimulation({ ...base, drivingEnabled: true, clutchPressed: true }).speedKph,
    ).toBe(0);
    expect(
      computeCorollaSimulation({ ...base, drivingEnabled: true, gear: 'N' }).speedKph,
    ).toBe(0);

    const automatic = {
      keyState: 'running' as const,
      throttlePct: 50,
      transmission: 'A245E' as const,
      drivingEnabled: true,
    };
    expect(computeCorollaSimulation({ ...automatic, gear: 'P' }).speedKph).toBe(0);
    expect(computeCorollaSimulation({ ...automatic, gear: 'N' }).speedKph).toBe(0);
    expect(computeCorollaSimulation({ ...automatic, gear: 'D' }).speedKph).toBeGreaterThan(0);
    expect(computeEducationalSpeedKph(3375, '1', 50)).toBeLessThan(
      computeEducationalSpeedKph(3375, '5', 50),
    );
  });

  it('validates C59/A245E gear gates and blocks impossible shifts with explanations', () => {
    expect(defaultCorollaGear('C59')).toBe('N');
    expect(defaultCorollaGear('A245E')).toBe('P');

    const noClutch = validateCorollaGearShift({
      transmission: 'C59',
      currentGear: 'N',
      targetGear: '1',
    });
    expect(noClutch.allowed).toBe(false);
    expect(noClutch.reason).toMatch(/clutch/i);

    expect(
      validateCorollaGearShift({
        transmission: 'C59',
        currentGear: 'N',
        targetGear: 'D',
        clutchPressed: true,
      }).allowed,
    ).toBe(false);

    expect(
      validateCorollaGearShift({
        transmission: 'C59',
        currentGear: '2',
        targetGear: 'R',
        clutchPressed: true,
        speedKph: 10,
      }).allowed,
    ).toBe(false);

    expect(
      validateCorollaGearShift({
        transmission: 'A245E',
        currentGear: 'P',
        targetGear: '1',
      }).allowed,
    ).toBe(false);

    expect(
      validateCorollaGearShift({
        transmission: 'A245E',
        currentGear: 'D',
        targetGear: 'P',
        speedKph: 15,
      }).allowed,
    ).toBe(false);

    expect(
      validateCorollaGearShift({
        transmission: 'A245E',
        currentGear: 'P',
        targetGear: 'D',
      }).allowed,
    ).toBe(true);
  });

  it('measures simulated DC voltages for all five states and applies fault adjustments', () => {
    expect(measureCorollaDcVoltage('battery_pos', 'battery_neg', 'off').voltage).toBe(12.6);
    expect(measureCorollaDcVoltage('battery_pos', 'battery_neg', 'ignition_on').voltage).toBe(12.3);
    expect(measureCorollaDcVoltage('battery_pos', 'battery_neg', 'cranking').voltage).toBe(10.2);
    expect(measureCorollaDcVoltage('battery_pos', 'battery_neg', 'running').voltage).toBe(14.1);
    expect(measureCorollaDcVoltage('battery_pos', 'battery_neg', 'stalled').voltage).toBe(12.0);
    expect(
      measureCorollaDcVoltage('battery_pos', 'battery_neg', 'ignition_on', 'weak_battery').voltage,
    ).toBe(10.5);
  });
});
