import { describe, expect, it } from 'vitest';
import {
  OIL_CHANGE_STEPS,
  SYSTEMS,
  WORKSHOP_PARTS,
  WORKSHOP_TOOLS,
} from '../workshopData';
import { TRAINING_STORAGE_KEY } from '../trainingStore';
import { COROLLA_COMPONENTS, COROLLA_STORAGE_KEY } from '../corolla/corollaData';
import { VITZ_SPECS } from './vitzData';

describe('Vitz XP130 regression coverage', () => {
  it('keeps the Vitz workshop parts, systems, tools and oil-change flow intact', () => {
    const partIds = WORKSHOP_PARTS.map((part) => part.id);
    expect(partIds).toEqual(
      expect.arrayContaining([
        'engineBlock',
        'valveCover',
        'battery',
        'starter',
        'alternator',
        'oilFilter',
        'radiator',
        'brakeCaliper',
        'suspensionStrut',
      ]),
    );
    expect(SYSTEMS.map((system) => system.id)).toEqual(
      expect.arrayContaining([
        'engine',
        'electrical',
        'lubrication',
        'cooling',
        'air',
        'brakes',
        'suspension',
        'body',
        'underbody',
      ]),
    );
    expect(WORKSHOP_TOOLS.length).toBeGreaterThan(0);
    expect(OIL_CHANGE_STEPS.length).toBeGreaterThan(0);
    expect(VITZ_SPECS.model).toBe('Vitz (XP130)');
    expect(VITZ_SPECS.engine).toContain('1NR-FE');
  });

  it('keeps Vitz training storage and Corolla component records in separate namespaces', () => {
    expect(COROLLA_STORAGE_KEY).not.toBe(TRAINING_STORAGE_KEY);
    expect(COROLLA_COMPONENTS.every((component) => component.id.startsWith('cor_'))).toBe(true);
    expect(WORKSHOP_PARTS.every((part) => !part.id.startsWith('cor_'))).toBe(true);
  });
});
