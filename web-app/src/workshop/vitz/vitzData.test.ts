import { describe, expect, it } from 'vitest';
import {
  VITZ_SPECS,
  computeVitzTelemetry,
  vitzFaultLabel,
  type VitzTelemetryInput,
} from './vitzData';

const base: VitzTelemetryInput = {
  engineOn: true,
  throttlePct: 0,
  fault: 'healthy',
  secondsSinceStart: 120,
};

describe('Toyota Vitz 1NR-FE telemetry', () => {
  it('is off and safe when the engine is off', () => {
    const t = computeVitzTelemetry({ ...base, engineOn: false });
    expect(t.rpm).toBe(0);
    expect(t.mafGps).toBe(0);
    expect(t.batteryV).toBe(12.6);
    expect(t.dtcs).toEqual([]);
  });

  it('idles at 750 rpm and reaches 5,500 rpm at wide-open throttle', () => {
    expect(computeVitzTelemetry(base).rpm).toBe(VITZ_SPECS.idleRpm);
    expect(computeVitzTelemetry({ ...base, throttlePct: 100 }).rpm).toBe(VITZ_SPECS.wotRpm);
  });

  it('clamps invalid throttle values', () => {
    expect(computeVitzTelemetry({ ...base, throttlePct: -20 }).rpm).toBe(VITZ_SPECS.idleRpm);
    expect(computeVitzTelemetry({ ...base, throttlePct: 250 }).rpm).toBe(VITZ_SPECS.wotRpm);
  });

  it('warms from ambient to 88 C and runs the fan once warm', () => {
    const cold = computeVitzTelemetry({ ...base, secondsSinceStart: 0 });
    expect(cold.coolantC).toBe(28);
    expect(cold.fanSpeedPct).toBe(0);
    const warm = computeVitzTelemetry(base);
    expect(warm.coolantC).toBe(88);
    expect(warm.fanSpeedPct).toBe(100);
    expect(warm.batteryV).toBe(14.1);
  });

  it('stuck thermostat overheats, sets P0128 and a coolant warning', () => {
    const t = computeVitzTelemetry({ ...base, fault: 'stuck_thermostat' });
    expect(t.coolantC).toBe(109.5);
    expect(t.dtcs).toContain('P0128');
    expect(t.warningLights).toContain('coolant_temp');
    expect(t.fanSpeedPct).toBe(100);
  });

  it('faulty coil #2 sets P0302, misfires and loses rpm', () => {
    const healthy = computeVitzTelemetry({ ...base, throttlePct: 50 });
    const faulty = computeVitzTelemetry({ ...base, throttlePct: 50, fault: 'faulty_coil_2' });
    expect(faulty.dtcs).toContain('P0302');
    expect(faulty.misfire).toBe(true);
    expect(faulty.rpm).toBeLessThan(healthy.rpm);
    expect(healthy.misfire).toBe(false);
  });

  it('clogged air filter skews fuel trim lean and reduces MAF, P0101', () => {
    const t = computeVitzTelemetry({ ...base, throttlePct: 40, fault: 'clogged_air_filter' });
    const healthy = computeVitzTelemetry({ ...base, throttlePct: 40 });
    expect(t.dtcs).toContain('P0101');
    expect(t.stftPct).toBeGreaterThan(10);
    expect(t.mafGps).toBeLessThan(healthy.mafGps);
  });

  it('weak battery lowers resting and charging voltage, P0562', () => {
    const resting = computeVitzTelemetry({ ...base, engineOn: false, fault: 'weak_battery' });
    const charging = computeVitzTelemetry({ ...base, fault: 'weak_battery' });
    expect(resting.batteryV).toBe(11.8);
    expect(charging.batteryV).toBe(12.9);
    expect(charging.dtcs).toContain('P0562');
    expect(charging.warningLights).toContain('battery');
  });

  it('keeps the healthy baseline free of DTCs and stays within the documented specs', () => {
    const t = computeVitzTelemetry({ ...base, throttlePct: 35 });
    expect(t.dtcs).toEqual([]);
    expect(t.warningLights).toEqual([]);
    expect(Math.abs(t.stftPct)).toBeLessThanOrEqual(1.5);
    expect(t.fuelBar).toBe(3.8);
    expect(t.engineLoadPct).toBe(35);
  });

  it('provides bilingual fault labels', () => {
    expect(vitzFaultLabel('clogged_air_filter', 'en')).toBe('Clogged air filter');
    expect(vitzFaultLabel('clogged_air_filter', 'am')).toBe('የተዘጋ የአየር ማጣሪያ');
  });
});
