import type { WorkshopPartId } from './workshopData';

/**
 * Pure helpers for the 3D workshop controls.
 *
 * Keeping the position and visibility rules here makes them testable without a
 * WebGL context and keeps WorkshopScene from owning UI state.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Per-part separation vectors used by exploded view.
 *
 * These are deliberately in the mesh's local space. The procedural car is not
 * scaled or rotated at the root, so a local offset is predictable even for
 * parts nested inside the hood, door or trunk pivots. Values are educational
 * and only move decorative primitives apart; they are not vehicle dimensions.
 */
export const EXPLODE_OFFSETS: Record<WorkshopPartId, Vec3> = {
  engineBlock: { x: 0, y: 0.18, z: 0 },
  valveCover: { x: 0, y: 0.5, z: 0 },
  sparkPlug: { x: 0, y: 0.7, z: 0.12 },
  pistons: { x: 0, y: 0.35, z: 0.15 },
  crankshaft: { x: 0.4, y: 0.12, z: 0 },
  valves: { x: 0, y: 0.62, z: -0.12 },
  transmission: { x: -0.45, y: 0.15, z: 0 },

  battery: { x: 0.1, y: 0.35, z: 0.25 },
  batteryPositive: { x: 0.2, y: 0.45, z: 0.35 },
  batteryNegative: { x: -0.1, y: 0.45, z: 0.35 },
  starter: { x: 0.15, y: 0.1, z: -0.4 },
  starterSolenoid: { x: 0.15, y: 0.3, z: -0.55 },
  starterCase: { x: 0.05, y: 0.05, z: -0.45 },
  alternator: { x: 0.45, y: 0.2, z: -0.35 },
  alternatorBPlus: { x: 0.5, y: 0.4, z: -0.45 },
  alternatorCase: { x: 0.4, y: 0.1, z: -0.5 },

  oilFillerCap: { x: 0.1, y: 0.55, z: 0.25 },
  oilFilter: { x: 0.55, y: 0.1, z: 0.3 },
  dipstick: { x: -0.1, y: 0.55, z: -0.3 },
  oilDrainPlug: { x: 0, y: -0.3, z: 0.2 },
  oilPan: { x: 0, y: -0.35, z: 0 },

  radiator: { x: 0.65, y: 0.15, z: 0 },
  airFilterBox: { x: 0.2, y: 0.45, z: 0.4 },
  brakeMasterCylinder: { x: -0.2, y: 0.45, z: 0.35 },
  brakeCaliper: { x: 0.2, y: -0.15, z: 0.65 },
  suspensionStrut: { x: -0.3, y: 0.15, z: 0.55 },

  hood: { x: 0, y: 0.55, z: 0 },
  leftDoor: { x: 0, y: 0.1, z: 0.55 },
  rightDoor: { x: 0, y: 0.1, z: -0.55 },
  trunk: { x: -0.15, y: 0.5, z: 0 },
  steeringWheel: { x: -0.2, y: 0.35, z: 0.3 },
  dashboard: { x: 0.1, y: 0.4, z: 0 },
  ignitionSwitch: { x: -0.15, y: 0.5, z: 0.55 },

  jackPoint: { x: 0.1, y: -0.15, z: 0.55 },
  drainArea: { x: 0, y: -0.1, z: 0 },
  fuseBox: { x: 0.1, y: 0.4, z: -0.4 },
  coolantReservoir: { x: 0.3, y: 0.35, z: 0.35 },
  frontWheel: { x: 0.2, y: 0, z: 0.55 },
  cylinderHead: { x: 0, y: 0.45, z: 0 },
  intakeManifold: { x: 0.2, y: 0.3, z: -0.3 },
  throttleBody: { x: 0.35, y: 0.2, z: -0.2 },
  exhaustHeatShield: { x: 0.1, y: 0.2, z: 0.35 },
  batteryHoldDown: { x: 0.1, y: 0.4, z: 0.2 },
  radiatorCap: { x: 0.5, y: 0.35, z: 0.2 },
  coolingFan: { x: 0.55, y: 0.1, z: 0 },
  upperRadiatorHose: { x: 0.4, y: 0.25, z: 0.2 },
  lowerRadiatorHose: { x: 0.4, y: -0.15, z: 0.2 },
  thermostatHousing: { x: 0.3, y: 0.25, z: -0.15 },
  oilFillerNeck: { x: 0.1, y: 0.5, z: 0.2 },
  mainHarness: { x: 0.2, y: 0.3, z: -0.3 },
  engineGround: { x: -0.1, y: 0.2, z: 0.3 },
};

/** Offset for one part. Every selectable part has an explicit offset. */
export function explodeOffset(partId: WorkshopPartId): Vec3 {
  return EXPLODE_OFFSETS[partId];
}

/**
 * Position of a part for the current exploded state.
 * When exploded is false the original base position is returned exactly.
 */
export function explodedPosition(base: Vec3, partId: WorkshopPartId, exploded: boolean): Vec3 {
  if (!exploded) return { x: base.x, y: base.y, z: base.z };
  const offset = explodeOffset(partId);
  return {
    x: base.x + offset.x,
    y: base.y + offset.y,
    z: base.z + offset.z,
  };
}

/** Immutable visibility toggle used by the React state and by tests. */
export function toggleHiddenPart(
  previous: ReadonlySet<WorkshopPartId>,
  partId: WorkshopPartId,
): Set<WorkshopPartId> {
  const next = new Set(previous);
  if (next.has(partId)) next.delete(partId);
  else next.add(partId);
  return next;
}

/**
 * A part is visible only when it is neither removed for service nor hidden by
 * the visibility control. Removed wins so re-showing a hidden part cannot make
 * an unbolted component reappear in the engine bay.
 */
export function isPartVisible(
  partId: WorkshopPartId,
  removedParts?: ReadonlySet<WorkshopPartId>,
  hiddenParts?: ReadonlySet<WorkshopPartId>,
): boolean {
  if (removedParts?.has(partId)) return false;
  if (hiddenParts?.has(partId)) return false;
  return true;
}
