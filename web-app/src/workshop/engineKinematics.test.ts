import { describe, expect, it } from 'vitest';
import {
  ENGINE_CYCLE_DEG,
  normalizeCycleDeg,
  pistonTravel,
  valveLift,
} from './engineKinematics';

describe('four-stroke engine kinematics', () => {
  it('normalizes crank angles into the 720-degree cycle', () => {
    expect(normalizeCycleDeg(0)).toBe(0);
    expect(normalizeCycleDeg(ENGINE_CYCLE_DEG)).toBe(0);
    expect(normalizeCycleDeg(725)).toBe(5);
    expect(normalizeCycleDeg(-90)).toBe(630);
  });

  it('moves the piston from TDC to BDC and back every revolution', () => {
    expect(pistonTravel(0, 0)).toBeCloseTo(0, 6);
    expect(pistonTravel(180, 0)).toBeCloseTo(1, 6);
    expect(pistonTravel(360, 0)).toBeCloseTo(0, 6);
    expect(pistonTravel(540, 0)).toBeCloseTo(1, 6);
  });

  it('pairs cylinders 1 & 4 and 2 & 3 in a 4-cylinder inline engine', () => {
    expect(pistonTravel(0, 3)).toBeCloseTo(pistonTravel(0, 0), 6);
    expect(pistonTravel(0, 1)).toBeCloseTo(pistonTravel(0, 2), 6);
    expect(pistonTravel(0, 1)).toBeCloseTo(1 - pistonTravel(0, 0), 6);
  });

  it('opens the intake valve only during the intake stroke', () => {
    expect(valveLift(0, 0, 'intake')).toBeCloseTo(0, 6);
    expect(valveLift(90, 0, 'intake')).toBeCloseTo(1, 6);
    expect(valveLift(180, 0, 'intake')).toBeCloseTo(0, 6);
    expect(valveLift(270, 0, 'intake')).toBe(0);
    expect(valveLift(450, 0, 'intake')).toBe(0);
  });

  it('opens the exhaust valve only during the exhaust stroke', () => {
    expect(valveLift(90, 0, 'exhaust')).toBe(0);
    expect(valveLift(630, 0, 'exhaust')).toBeCloseTo(1, 6);
    expect(valveLift(720, 0, 'exhaust')).toBeCloseTo(0, 6);
  });

  it('shifts valve timing per cylinder following firing order 1-3-4-2', () => {
    // Cylinder 3 starts its intake 180 degrees after cylinder 1.
    expect(valveLift(90, 0, 'intake')).toBeCloseTo(1, 6);
    expect(valveLift(270, 2, 'intake')).toBeCloseTo(1, 6);
    expect(valveLift(270, 1, 'intake')).toBe(0);
  });
});
