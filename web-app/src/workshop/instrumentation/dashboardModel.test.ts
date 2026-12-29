import { describe, expect, it } from 'vitest';
import {
  COROLLA_DASHBOARD_CONFIG,
  VITZ_DASHBOARD_CONFIG,
  computeDashboardState,
  countActiveWarnings,
  deriveOilPressureKpa,
  gaugeAngle,
  type DashboardInput,
} from './dashboardModel';

function baseInput(overrides: Partial<DashboardInput> = {}): DashboardInput {
  return {
    config: VITZ_DASHBOARD_CONFIG,
    keyState: 'off',
    rpm: 0,
    throttlePct: 0,
    coolantC: 28,
    batteryV: 12.6,
    fuelPct: 62,
    ...overrides,
  };
}

describe('vehicle-specific dashboard configurations', () => {
  it('keeps Vitz and Corolla configurations distinct and vehicle-specific', () => {
    expect(VITZ_DASHBOARD_CONFIG.id).toBe('vitz');
    expect(COROLLA_DASHBOARD_CONFIG.id).toBe('corolla');
    expect(VITZ_DASHBOARD_CONFIG.label).not.toBe(COROLLA_DASHBOARD_CONFIG.label);
    expect(VITZ_DASHBOARD_CONFIG.engine).toContain('1NR-FE');
    expect(COROLLA_DASHBOARD_CONFIG.engine).toContain('1ZZ-FE');
    expect(VITZ_DASHBOARD_CONFIG.redlineRpm).toBeLessThanOrEqual(VITZ_DASHBOARD_CONFIG.maxRpm);
    expect(COROLLA_DASHBOARD_CONFIG.batteryMaxV).toBeGreaterThan(COROLLA_DASHBOARD_CONFIG.batteryMinV);
  });

  it('computes the same state snapshot against the chosen vehicle config', () => {
    const vitz = computeDashboardState(baseInput({ keyState: 'running', rpm: 3000, batteryV: 14.1 }));
    const corolla = computeDashboardState(
      baseInput({
        config: COROLLA_DASHBOARD_CONFIG,
        keyState: 'running',
        rpm: 3000,
        batteryV: 14.1,
      }),
    );
    expect(vitz.vehicleId).toBe('vitz');
    expect(corolla.vehicleId).toBe('corolla');
    expect(vitz.rpmText).toBe(corolla.rpmText);
    expect(vitz.oilPressureKpa).toBe(corolla.oilPressureKpa);
  });
});

describe('gauge math', () => {
  it('maps 0..1 onto -120..+120 degrees and clamps out-of-range ratios', () => {
    expect(gaugeAngle(0)).toBe(-120);
    expect(gaugeAngle(0.5)).toBe(0);
    expect(gaugeAngle(1)).toBe(120);
    expect(gaugeAngle(-4)).toBe(-120);
    expect(gaugeAngle(9)).toBe(120);
    expect(gaugeAngle(Number.NaN)).toBe(-120);
  });

  it('derives educational oil pressure from key state and RPM', () => {
    expect(deriveOilPressureKpa(VITZ_DASHBOARD_CONFIG, 'off', 0)).toBe(0);
    expect(deriveOilPressureKpa(VITZ_DASHBOARD_CONFIG, 'ignition_on', 0)).toBe(0);
    expect(deriveOilPressureKpa(VITZ_DASHBOARD_CONFIG, 'cranking', 260)).toBe(35);
    const idle = deriveOilPressureKpa(VITZ_DASHBOARD_CONFIG, 'running', 750);
    const high = deriveOilPressureKpa(VITZ_DASHBOARD_CONFIG, 'running', 5500);
    expect(idle).toBeGreaterThan(120);
    expect(high).toBeGreaterThan(idle);
    expect(high).toBeLessThanOrEqual(VITZ_DASHBOARD_CONFIG.oilMaxKpa);
  });
});

describe('computeDashboardState across engine states', () => {
  it('OFF: no RPM, no lamps, ignition off', () => {
    const state = computeDashboardState(
      baseInput({ keyState: 'off', rpm: 4200, batteryV: 12.6, coolantC: 90, bulbCheck: true }),
    );
    expect(state.engineStateLabel).toBe('OFF');
    expect(state.rpm).toBe(0);
    expect(state.rpmText).toBe('0 rpm');
    expect(state.ignitionOn).toBe(false);
    expect(state.starterEngaged).toBe(false);
    expect(state.tone).toBe('off');
    expect(state.warningLights).toEqual({
      battery: false,
      oil: false,
      checkEngine: false,
      coolantTemp: false,
    });
    expect(state.bulbCheckActive).toBe(false);
    expect(countActiveWarnings(state)).toBe(0);
    expect(state.oilPressureKpa).toBe(0);
  });

  it('IGNITION ON: performs a bulb self-check for all lamps while engine is stopped', () => {
    const state = computeDashboardState(
      baseInput({ keyState: 'ignition_on', rpm: 0, bulbCheck: true }),
    );
    expect(state.engineStateLabel).toBe('IGNITION ON');
    expect(state.ignitionOn).toBe(true);
    expect(state.starterEngaged).toBe(false);
    expect(state.rpm).toBe(0);
    expect(state.bulbCheckActive).toBe(true);
    expect(state.warningLights).toEqual({
      battery: true,
      oil: true,
      checkEngine: true,
      coolantTemp: true,
    });
    expect(state.tone).toBe('check');
  });

  it('IGNITION ON after bulb check: keeps battery/oil/check-engine lamps and only hot coolant lamp', () => {
    const cold = computeDashboardState(
      baseInput({ keyState: 'ignition_on', coolantC: 60, bulbCheck: false }),
    );
    expect(cold.bulbCheckActive).toBe(false);
    expect(cold.warningLights).toEqual({
      battery: true,
      oil: true,
      checkEngine: true,
      coolantTemp: false,
    });
    const hot = computeDashboardState(
      baseInput({ keyState: 'ignition_on', coolantC: 108, bulbCheck: false }),
    );
    expect(hot.warningLights.coolantTemp).toBe(true);
  });

  it('CRANKING: reports starter engaged and simulated cranking RPM', () => {
    const state = computeDashboardState(
      baseInput({ keyState: 'cranking', rpm: 0, throttlePct: 25, batteryV: 10.4 }),
    );
    expect(state.engineStateLabel).toBe('CRANKING');
    expect(state.starterEngaged).toBe(true);
    expect(state.rpm).toBe(260);
    expect(state.throttlePct).toBe(25);
    expect(state.batteryText).toBe('10.4 V');
    expect(state.tone).toBe('crank');
    expect(state.warningLights.battery).toBe(true);
    expect(state.warningLights.oil).toBe(true);
    expect(state.warningLights.checkEngine).toBe(true);
  });

  it('CRANKING: honours explicit starter disengagement', () => {
    const state = computeDashboardState(
      baseInput({ keyState: 'cranking', rpm: 300, starterEngaged: false }),
    );
    expect(state.starterEngaged).toBe(false);
    expect(state.rpm).toBe(300);
  });

  it('RUNNING: healthy engine has no warning lamps and derived oil pressure', () => {
    const state = computeDashboardState(
      baseInput({
        keyState: 'running',
        rpm: 2400,
        throttlePct: 40,
        coolantC: 88,
        batteryV: 14.1,
        oilPressureKpa: 280,
      }),
    );
    expect(state.engineStateLabel).toBe('RUNNING');
    expect(state.isRunning).toBe(true);
    expect(state.rpmText).toBe('2400 rpm');
    expect(state.batteryText).toBe('14.1 V');
    expect(state.coolantText).toBe('88 °C');
    expect(state.oilPressureText).toBe('280 kPa');
    expect(state.tone).toBe('run');
    expect(state.warningLights).toEqual({
      battery: false,
      oil: false,
      checkEngine: false,
      coolantTemp: false,
    });
    expect(state.tachAngle).toBeGreaterThan(-120);
    expect(state.tachAngle).toBeLessThanOrEqual(120);
    expect(state.faultLabel).toBeNull();
  });

  it('RUNNING: raises the correct lamps for electrical, oil, engine and coolant faults', () => {
    const weakBattery = computeDashboardState(
      baseInput({ keyState: 'running', rpm: 900, batteryV: 14.1, batteryWarning: true }),
    );
    expect(weakBattery.warningLights.battery).toBe(true);

    const lowVoltage = computeDashboardState(
      baseInput({ keyState: 'running', rpm: 900, batteryV: 12.1 }),
    );
    expect(lowVoltage.warningLights.battery).toBe(true);

    const overVoltage = computeDashboardState(
      baseInput({ keyState: 'running', rpm: 900, batteryV: 15.8 }),
    );
    expect(overVoltage.warningLights.battery).toBe(true);

    const faulted = computeDashboardState(
      baseInput({
        keyState: 'running',
        rpm: 2000,
        coolantC: 108,
        oilPressureWarning: true,
        checkEngine: true,
        faultLabel: 'Simulated test fault',
      }),
    );
    expect(faulted.warningLights).toEqual({
      battery: false,
      oil: true,
      checkEngine: true,
      coolantTemp: true,
    });
    expect(faulted.tone).toBe('fault');
    expect(faulted.faultLabel).toBe('Simulated test fault');
    expect(countActiveWarnings(faulted)).toBe(3);
  });

  it('RUNNING: flags low oil pressure when derived pressure drops below 60 kPa', () => {
    const state = computeDashboardState(
      baseInput({ keyState: 'running', rpm: 1000, oilPressureKpa: 20 }),
    );
    expect(state.warningLights.oil).toBe(true);
    expect(state.oilPressureText).toBe('20 kPa');
  });

  it('STALLED: shows stalled state with battery, oil and check-engine lamps', () => {
    const state = computeDashboardState(
      baseInput({ keyState: 'stalled', rpm: 0, coolantC: 60 }),
    );
    expect(state.engineStateLabel).toBe('STALLED');
    expect(state.isRunning).toBe(false);
    expect(state.ignitionOn).toBe(true);
    expect(state.tone).toBe('fault');
    expect(state.warningLights).toEqual({
      battery: true,
      oil: true,
      checkEngine: true,
      coolantTemp: false,
    });
  });

  it('SHUTDOWN: returns to off state with all lamps off', () => {
    const state = computeDashboardState(
      baseInput({ keyState: 'shutdown', rpm: 0, coolantC: 88, batteryV: 12.6 }),
    );
    expect(state.engineStateLabel).toBe('SHUTDOWN');
    expect(state.ignitionOn).toBe(false);
    expect(state.isRunning).toBe(false);
    expect(state.tone).toBe('off');
    expect(state.rpmText).toBe('0 rpm');
    expect(state.warningLights).toEqual({
      battery: false,
      oil: false,
      checkEngine: false,
      coolantTemp: false,
    });
  });

  it('clamps gauge values into the valid sweep and tolerates missing fuel/oil inputs', () => {
    const state = computeDashboardState({
      config: VITZ_DASHBOARD_CONFIG,
      keyState: 'running',
      rpm: 12000,
      throttlePct: 180,
      coolantC: 300,
      batteryV: 30,
    });
    expect(state.rpm).toBe(VITZ_DASHBOARD_CONFIG.maxRpm);
    expect(state.throttlePct).toBe(100);
    expect(state.coolantC).toBe(150);
    expect(state.fuelPct).toBe(60);
    for (const angle of [state.tachAngle, state.coolantAngle, state.batteryAngle, state.oilAngle, state.fuelAngle]) {
      expect(angle).toBeGreaterThanOrEqual(-120);
      expect(angle).toBeLessThanOrEqual(120);
    }
  });
});
