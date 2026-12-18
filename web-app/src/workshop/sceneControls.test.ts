import { describe, expect, it } from 'vitest';
import {
  EXPLODE_OFFSETS,
  explodeOffset,
  explodedPosition,
  isPartVisible,
  toggleHiddenPart,
} from './sceneControls';
import { WORKSHOP_PARTS, type WorkshopPartId } from './workshopData';

describe('exploded view controls', () => {
  it('separates every selectable part and restores the exact base position', () => {
    const base = { x: 1.25, y: -0.5, z: 0.75 };
    const parts = WORKSHOP_PARTS.map((part) => part.id);

    for (const partId of parts) {
      const offset = explodeOffset(partId);
      expect(Math.abs(offset.x) + Math.abs(offset.y) + Math.abs(offset.z)).toBeGreaterThan(0);

      const exploded = explodedPosition(base, partId, true);
      expect(exploded).toEqual({
        x: base.x + offset.x,
        y: base.y + offset.y,
        z: base.z + offset.z,
      });
      expect(exploded).not.toEqual(base);

      const restored = explodedPosition(base, partId, false);
      expect(restored).toEqual(base);
      expect(restored).not.toBe(base);
    }
    expect(Object.keys(EXPLODE_OFFSETS)).toHaveLength(parts.length);
  });

  it('uses distinct separation vectors for parts that sit next to each other', () => {
    expect(explodeOffset('battery')).not.toEqual(explodeOffset('oilFilter'));
    expect(explodeOffset('leftDoor').z).toBeGreaterThan(0);
    expect(explodeOffset('rightDoor').z).toBeLessThan(0);
    expect(explodeOffset('valveCover').y).toBeGreaterThan(explodeOffset('engineBlock').y);
  });
});

describe('component visibility toggles', () => {
  it('toggles immutably and leaves the previous set untouched', () => {
    const initial = new Set<WorkshopPartId>(['battery']);
    const hidden = toggleHiddenPart(initial, 'alternator');
    expect(hidden.has('alternator')).toBe(true);
    expect(initial.has('alternator')).toBe(false);

    const shown = toggleHiddenPart(hidden, 'alternator');
    expect(shown.has('alternator')).toBe(false);
    expect(hidden.has('alternator')).toBe(true);
  });

  it('keeps removed parts hidden even when the visibility toggle is on', () => {
    const removed = new Set<WorkshopPartId>(['valveCover']);
    const hidden = new Set<WorkshopPartId>(['battery']);
    expect(isPartVisible('valveCover', removed, hidden)).toBe(false);
    expect(isPartVisible('battery', removed, hidden)).toBe(false);
    expect(isPartVisible('alternator', removed, hidden)).toBe(true);
  });
});
