import { describe, expect, it } from 'vitest';
import { getWorkshopPart, partsForSystem } from './workshopData';

describe('3D engine emulator parts', () => {
  it('exposes pistons, crankshaft and valves as engine parts', () => {
    for (const id of ['pistons', 'crankshaft', 'valves'] as const) {
      const part = getWorkshopPart(id);
      expect(part, id).not.toBeNull();
      expect(part?.system).toBe('engine');
      expect(part?.informationOnly).toBe(true);
      expect(part?.function.length).toBeGreaterThan(10);
      expect(part?.explanation.length).toBeGreaterThan(10);
    }
  });

  it('keeps every protected electrical test point in the electrical system', () => {
    const electrical = partsForSystem('electrical').map((part) => part.id);
    for (const id of [
      'batteryPositive',
      'batteryNegative',
      'starterSolenoid',
      'starterCase',
      'alternatorBPlus',
      'alternatorCase',
    ] as const) {
      expect(electrical).toContain(id);
    }
  });
});
