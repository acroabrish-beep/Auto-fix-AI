import { describe, expect, it } from 'vitest';
import {
  CAMERA_VIEW_LABELS,
  CAMERA_VIEW_PRESETS,
  VITZ_TRAINING_MODEL,
  getWorkshopPart,
  partsForSystem,
  type CameraView,
} from './workshopData';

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

  it('provides a labelled, distinct camera preset for every workshop view', () => {
    const views = Object.keys(CAMERA_VIEW_LABELS) as CameraView[];
    expect(views).toEqual(expect.arrayContaining(['exterior', 'front', 'rear', 'side', 'top', 'engine', 'underbody', 'interior', 'brakes']));
    const positions = new Set<string>();
    for (const view of views) {
      const preset = CAMERA_VIEW_PRESETS[view];
      expect(preset, view).toBeDefined();
      expect(preset.position.every(Number.isFinite)).toBe(true);
      expect(preset.target.every(Number.isFinite)).toBe(true);
      positions.add(preset.position.join(','));
    }
    expect(positions.size).toBe(views.length);
  });

  it('exposes the fuse box, coolant reservoir and front wheel as selectable parts', () => {
    for (const id of ['fuseBox', 'coolantReservoir', 'frontWheel'] as const) {
      const part = getWorkshopPart(id);
      expect(part, id).not.toBeNull();
      expect(part?.function.length, id).toBeGreaterThan(10);
    }
  });

  it('labels the vehicle as an approximation and claims no licensed OEM asset', () => {
    expect(VITZ_TRAINING_MODEL.modelYears).toBe('2010–2014 target specification');
    expect(VITZ_TRAINING_MODEL.engine).toContain('1NR-FE');
    expect(VITZ_TRAINING_MODEL.licensedAsset).toBeNull();
    expect(VITZ_TRAINING_MODEL.accuracyNote).toMatch(/not OEM CAD/);
  });
});
