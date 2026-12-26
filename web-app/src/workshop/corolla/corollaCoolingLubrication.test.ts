import { describe, expect, it } from 'vitest';
import {
  COROLLA_COOLING_LUBRICATION,
  COROLLA_COOLING_SYSTEM,
  COROLLA_LUBRICATION_SYSTEM,
} from './corollaCoolingLubrication';

describe('corollaCoolingLubrication', () => {
  it('provides complete bilingual EN/AM cooling and lubrication topics with source refs', () => {
    expect(COROLLA_COOLING_LUBRICATION.length).toBe(2);
    for (const topic of COROLLA_COOLING_LUBRICATION) {
      expect(topic.titleEn.trim().length).toBeGreaterThan(0);
      expect(topic.titleAm.trim().length).toBeGreaterThan(0);
      expect(topic.summaryEn.trim().length).toBeGreaterThan(0);
      expect(topic.summaryAm.trim().length).toBeGreaterThan(0);
      expect(topic.keyFactsEn.length).toBe(topic.keyFactsAm.length);
      expect(topic.sourceRef.length).toBeGreaterThan(0);
      expect(topic.sourceRef).not.toMatch(/\bSec\./);
    }
  });

  it('separates Phase 2.2 cooling content from Phase 2.3 lubrication content', () => {
    expect(COROLLA_COOLING_SYSTEM.map((topic) => topic.system)).toEqual(['Cooling']);
    expect(COROLLA_LUBRICATION_SYSTEM.map((topic) => topic.system)).toEqual(['Lubrication']);
    expect(COROLLA_COOLING_LUBRICATION).toEqual([...COROLLA_COOLING_SYSTEM, ...COROLLA_LUBRICATION_SYSTEM]);
  });

  it('cites the verified cooling service and wiring sources', () => {
    const cooling = COROLLA_COOLING_SYSTEM[0];
    expect(cooling.sourceRef).toContain('16-10 water pump1.pdf');
    expect(cooling.sourceRef).toContain('16-11 thermostat.pdf');
    expect(cooling.sourceRef).toContain('16-13 radiator.pdf');
    expect(cooling.sourceRef).toContain('16-6 cooling fan1.pdf');
    expect(cooling.sourceRef).toContain('58 engine control.pdf');
    expect(cooling.sourceRef).toContain('p. 60');
    expect(cooling.keyFactsEn.join(' ')).toContain('E2');
    expect(cooling.keyFactsEn.join(' ')).toContain('THW');
    expect(cooling.keyFactsEn.join(' ')).toContain('E3–E6');
  });

  it('cites oil pressure, pump, filter, and seal sources for lubrication', () => {
    const lubrication = COROLLA_LUBRICATION_SYSTEM[0];
    expect(lubrication.sourceRef).toContain('17-1 on vehicle inspection.pdf');
    expect(lubrication.sourceRef).toContain('17-3 oil pump1.pdf');
    expect(lubrication.sourceRef).toContain('17-10 oil filter.pdf');
    expect(lubrication.sourceRef).toContain('14-128 timing chain oil seal.pdf');
    expect(lubrication.sourceRef).toContain('14-130 engine rear oil seal.pdf');
    expect(lubrication.keyFactsEn.join(' ')).toMatch(/29 kPa.*294–539 kPa/);
    expect(lubrication.summaryEn).not.toMatch(/spin-on/i);
  });
});
