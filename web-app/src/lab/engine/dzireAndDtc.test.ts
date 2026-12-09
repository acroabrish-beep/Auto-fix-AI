import { describe, expect, it } from 'vitest';
import { SUZUKI_DZIRE_SPECS } from '../data/suzukiDzire';

describe('Suzuki Dzire Digital Twin specs', () => {
  it('defines the 2020-2023 Suzuki Dzire K12M/K12N vehicle', () => {
    expect(SUZUKI_DZIRE_SPECS.vehicle.make).toBe('Suzuki');
    expect(SUZUKI_DZIRE_SPECS.vehicle.model).toBe('Dzire');
    expect(SUZUKI_DZIRE_SPECS.vehicle.engine).toContain('K12M');
  });

  it('includes CKP, ECT, TPS, and CAN-Bus 60 ohm termination specs', () => {
    const ids = SUZUKI_DZIRE_SPECS.components.map((c) => c.id);
    expect(ids).toEqual(['ckp', 'ect', 'tps', 'can_bus']);
    const can = SUZUKI_DZIRE_SPECS.components.find((c) => c.id === 'can_bus')!;
    expect(can.multimeterSpec.min).toBeLessThanOrEqual(60);
    expect(can.multimeterSpec.max).toBeGreaterThanOrEqual(60);
  });

  it('includes multi-module fault presets across ECM, ABS, and SRS', () => {
    const modules = new Set(SUZUKI_DZIRE_SPECS.faultPresets.map((f) => f.module));
    expect(modules.has('ECM')).toBe(true);
    expect(modules.has('ABS')).toBe(true);
    expect(modules.has('SRS')).toBe(true);
  });
});
