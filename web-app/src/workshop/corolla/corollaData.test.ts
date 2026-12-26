import { describe, expect, it } from 'vitest';
import { WORKSHOP_PARTS } from '../workshopData';
import {
  COROLLA_COMPONENTS,
  COROLLA_DEFAULT_CONFIG,
  COROLLA_STORAGE_KEY,
  filterCorollaComponents,
  getUnavailableReason,
} from './corollaData';

describe('corollaData', () => {
  it('has unique component IDs and no Vitz IDs', () => {
    const ids = COROLLA_COMPONENTS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('cor_'))).toBe(true);
  });

  it('uses isolated Corolla storage namespace', () => {
    expect(COROLLA_STORAGE_KEY).toBe('autofix.corolla-2004-training.v1');
    expect(COROLLA_STORAGE_KEY).not.toBe('autofix.workshop-training.v1');
  });

  it('defaults grade to Select Grade and equipment to unknown', () => {
    expect(COROLLA_DEFAULT_CONFIG.grade).toBe('Select Grade');
    expect(COROLLA_DEFAULT_CONFIG.abs).toBe('unknown');
    expect(COROLLA_DEFAULT_CONFIG.moonRoof).toBe('unknown');
  });

  it('enforces C59 and A245E mutual exclusion', () => {
    const c59List = filterCorollaComponents({ ...COROLLA_DEFAULT_CONFIG, transmission: 'C59' });
    const a245eList = filterCorollaComponents({ ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E' });

    expect(c59List.some((c) => c.id === 'cor_mt_c59')).toBe(true);
    expect(c59List.some((c) => c.id === 'cor_at_a245e')).toBe(false);

    expect(a245eList.some((c) => c.id === 'cor_at_a245e')).toBe(true);
    expect(a245eList.some((c) => c.id === 'cor_mt_c59')).toBe(false);
  });

  it('gates ABS, Moon Roof, and excludes unverified diagnostics by default', () => {
    const base = filterCorollaComponents(COROLLA_DEFAULT_CONFIG);
    expect(base.some((c) => c.id === 'cor_abs_ecu')).toBe(false);
    expect(base.some((c) => c.id === 'cor_opt_moonroof')).toBe(false);
    expect(base.some((c) => c.id === 'cor_diag_dtc_module')).toBe(false);

    const withEquipment = filterCorollaComponents({
      ...COROLLA_DEFAULT_CONFIG,
      abs: 'equipped',
      moonRoof: 'equipped',
    });
    expect(withEquipment.some((c) => c.id === 'cor_abs_ecu')).toBe(true);
    expect(withEquipment.some((c) => c.id === 'cor_opt_moonroof')).toBe(true);
  });

  it('explains why unavailable components are hidden', () => {
    const a245e = COROLLA_COMPONENTS.find((c) => c.id === 'cor_at_a245e')!;
    expect(getUnavailableReason(a245e, COROLLA_DEFAULT_CONFIG)).toContain('Requires A245E');

    const diagnostics = COROLLA_COMPONENTS.find((c) => c.id === 'cor_diag_dtc_module')!;
    const reason = getUnavailableReason(diagnostics, COROLLA_DEFAULT_CONFIG);
    expect(reason).toContain('Outside the current verified');
    expect(reason).not.toMatch(/0 PDFs|empty/i);
  });

  it('uses specific printed page references instead of section placeholders', () => {
    for (const component of COROLLA_COMPONENTS) {
      expect(component.sources.length).toBeGreaterThan(0);
      for (const source of component.sources) {
        expect(source.pdfFilename.trim().length).toBeGreaterThan(0);
        expect(source.printedPage.trim().length).toBeGreaterThan(0);
        expect(source.printedPage).not.toMatch(/^Sec\./);
      }
    }

    const block = COROLLA_COMPONENTS.find((c) => c.id === 'cor_eng_cyl_block')!;
    expect(block.descriptionEn).not.toMatch(/aluminum/i);
    expect(block.sources.some((s) => s.pdfFilename === 'Major Technical Specifications.pdf')).toBe(true);

    const filter = COROLLA_COMPONENTS.find((c) => c.id === 'cor_lube_oil_filter')!;
    expect(filter.descriptionEn).not.toMatch(/spin-on/i);
    expect(filter.sources.some((s) => s.printedPage === '17-10–17-11')).toBe(true);

    const moonroof = COROLLA_COMPONENTS.find((c) => c.id === 'cor_opt_moonroof')!;
    expect(moonroof.sources.some((s) => s.pdfFilename === '140 moon roof.pdf')).toBe(true);
  });

  it('keeps component IDs and labels isolated from the Vitz XP130 workshop', () => {
    const vitzIds = new Set<string>(WORKSHOP_PARTS.map((part) => part.id));
    const corollaIds = new Set(COROLLA_COMPONENTS.map((component) => component.id));

    expect(corollaIds.size).toBe(COROLLA_COMPONENTS.length);
    for (const component of COROLLA_COMPONENTS) {
      expect(vitzIds.has(component.id)).toBe(false);
      expect(component.name).not.toMatch(/Vitz|XP130|1NR-FE/i);
      expect(component.nameAm).not.toMatch(/Vitz|XP130|1NR-FE/i);
    }
    for (const vitzId of vitzIds) {
      expect(vitzId.startsWith('cor_')).toBe(false);
      expect(corollaIds.has(vitzId)).toBe(false);
    }
  });
});
