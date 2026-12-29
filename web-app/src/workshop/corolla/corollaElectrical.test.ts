import { describe, expect, it } from 'vitest';
import { COROLLA_DEFAULT_CONFIG } from './corollaData';
import { COROLLA_VERIFIED_CIRCUITS, filterCorollaCircuits } from './corollaElectrical';

describe('corollaElectrical', () => {
  it('contains the 5 verified EWD533U circuits including engine control circuit 58', () => {
    expect(COROLLA_VERIFIED_CIRCUITS.map((c) => c.number)).toEqual(['52', '56', '58', '142', '154']);
    const circuit58 = COROLLA_VERIFIED_CIRCUITS.find((c) => c.id === 'circuit_58');
    expect(circuit58).toMatchObject({
      manualId: 'EWD533U',
      pdfFilename: '58 engine control.pdf',
      printedPages: '58–60',
      transmissionGate: 'Both',
    });
    expect(circuit58?.connectorIds).toEqual(expect.arrayContaining(['E3–E6', 'E2', 'T1']));
    expect(circuit58?.nodes.map((node) => node.code)).toEqual(
      expect.arrayContaining(['ECM', 'E2', 'T1', 'CKP', 'CMP', 'MAF', 'KNOCK', 'O2S1', 'O2S2']),
    );
  });

  it('gates circuit 142 to A245E only and circuit 154 to ABS only', () => {
    const c59NoAbs = filterCorollaCircuits({ ...COROLLA_DEFAULT_CONFIG, transmission: 'C59', abs: 'unknown' });
    expect(c59NoAbs.map((c) => c.number)).toEqual(['52', '56', '58']);

    const a245eWithAbs = filterCorollaCircuits({ ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E', abs: 'equipped' });
    expect(a245eWithAbs.map((c) => c.number)).toEqual(['52', '56', '58', '142', '154']);
  });
});
