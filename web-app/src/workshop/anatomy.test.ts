import { describe, expect, it } from 'vitest';
import {
  ANATOMY_GROUPS,
  anatomyEntry,
  anatomyGroup,
  anatomyPartExists,
  missingEntries,
  modelledEntries,
  pickAnatomyText,
  referencedPartIds,
} from './anatomy';
import { ELECTRICAL_TEST_POINTS } from './workshopEngine';

describe('vehicle anatomy catalogue', () => {
  it('covers the six requested vehicle system groups', () => {
    expect(ANATOMY_GROUPS.map((group) => group.id)).toEqual([
      'body_frame',
      'engine_subsystems',
      'transmission_drivetrain',
      'suspension_wheels',
      'control_systems',
      'electrical_equipment',
    ]);
  });

  it('only references 3D parts that exist in the workshop scene', () => {
    for (const partId of referencedPartIds()) {
      expect(anatomyPartExists(partId)).toBe(true);
    }
  });

  it('never marks an entry as both modelled and missing', () => {
    for (const group of ANATOMY_GROUPS) {
      for (const entry of group.entries) {
        expect(Boolean(entry.partId) !== Boolean(entry.missing3d)).toBe(true);
      }
    }
  });

  it('has at least one modelled 3D entry per group', () => {
    for (const group of ANATOMY_GROUPS) {
      expect(modelledEntries(group).length).toBeGreaterThan(0);
    }
  });

  it('includes every electrical test point in the electrical equipment tour', () => {
    const electrical = anatomyGroup('electrical_equipment');
    expect(electrical).toBeDefined();
    const partIds = modelledEntries(electrical!).map((entry) => entry.partId);
    for (const testPoint of ELECTRICAL_TEST_POINTS) {
      expect(partIds).toContain(testPoint);
    }
  });

  it('explicitly reports anatomy that has no 3D model yet', () => {
    const transmission = anatomyGroup('transmission_drivetrain');
    expect(transmission).toBeDefined();
    const missing = missingEntries(transmission!);
    expect(missing.map((entry) => entry.id)).toEqual(
      expect.arrayContaining(['clutch', 'differential', 'axle-shafts']),
    );
    expect(missing.every((entry) => entry.missing3d === true)).toBe(true);
  });

  it('looks entries up across groups', () => {
    expect(anatomyEntry('bat-pos')?.partId).toBe('batteryPositive');
    expect(anatomyEntry('does-not-exist')).toBeUndefined();
  });

  it('returns Amharic only when available and requested', () => {
    expect(pickAnatomyText('am', 'Battery', 'ባትሪ')).toBe('ባትሪ');
    expect(pickAnatomyText('en', 'Battery', 'ባትሪ')).toBe('Battery');
    expect(pickAnatomyText('am', 'Battery')).toBe('Battery');
    expect(pickAnatomyText('om', 'Battery', 'ባትሪ')).toBe('Battery');
  });
});
