/**
 * Documented four-stroke kinematics used by the 3D engine animation.
 *
 * Cycle: 720 crank degrees = intake (0-180), compression (180-360),
 * power (360-540), exhaust (540-720).
 *
 * Piston travel is the standard slider-crank approximation ignoring rod
 * angularity: 0 at TDC, 1 at BDC, repeating every 360 degrees. In a
 * 4-cylinder inline engine cylinders 1 & 4 rise together and 2 & 3 rise
 * together, 180 degrees opposite.
 *
 * Valve lift is a smooth sine opening during the 180-degree intake or
 * exhaust stroke. These are educational approximations, not live engine data.
 */

export const ENGINE_CYCLE_DEG = 720;
export const PISTON_PHASE_DEG = [0, 180, 180, 0] as const;

export function normalizeCycleDeg(crankDeg: number): number {
  const mod = crankDeg % ENGINE_CYCLE_DEG;
  return mod < 0 ? mod + ENGINE_CYCLE_DEG : mod;
}

export function pistonTravel(crankDeg: number, cylinderIndex: number): number {
  const index = ((cylinderIndex % 4) + 4) % 4;
  const phase = PISTON_PHASE_DEG[index];
  const angle = ((normalizeCycleDeg(crankDeg) + phase) * Math.PI) / 180;
  return (1 - Math.cos(angle)) / 2;
}

export function valveLift(
  crankDeg: number,
  cylinderIndex: number,
  kind: 'intake' | 'exhaust'
): number {
  const cycle = normalizeCycleDeg(crankDeg);
  // Cylinder 1 is the reference; the other cylinders are offset by their
  // firing position in the 720-degree cycle (1-3-4-2).
  const cylinderOffset = [0, 540, 180, 360][((cylinderIndex % 4) + 4) % 4];
  const relativeToCylinder = normalizeCycleDeg(cycle - cylinderOffset);
  const strokeStart = kind === 'intake' ? 0 : 540;
  const relative = normalizeCycleDeg(relativeToCylinder - strokeStart);
  if (relative > 180) return 0;
  return Math.sin((relative / 180) * Math.PI);
}
