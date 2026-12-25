import { describe, expect, it } from 'vitest';
import { COROLLA_DEFAULT_CONFIG } from './corollaData';
import { COROLLA_VERIFIED_CIRCUITS, filterCorollaCircuits } from './corollaElectrical';

describe('corollaElectrical', () => {
  it('contains only the 4 verified EWD533U circuits', () => {
    expect(COROLLA_VERIFIED_CIRCUITS.map((c) => c.number)).toEqual(['52', '56', '142', '154']);
  });

  it('gates circuit 142 to A245E only and circuit 154 to ABS only', () => {
    const c59NoAbs = filterCorollaCircuits({ ...COROLLA_DEFAULT_CONFIG, transmission: 'C59', abs: 'unknown' });
    expect(c59NoAbs.map((c) => c.number)).toEqual(['52', '56']);

    const a245eWithAbs = filterCorollaCircuits({ ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E', abs: 'equipped' });
    expect(a245eWithAbs.map((c) => c.number)).toEqual(['52', '56', '142', '154']);
  });
});
