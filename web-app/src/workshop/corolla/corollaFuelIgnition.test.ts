import { describe, expect, it } from 'vitest';
import { COROLLA_FUEL_IGNITION } from './corollaFuelIgnition';

describe('corollaFuelIgnition', () => {
  it('provides complete bilingual EN/AM fuel and ignition topics with source refs', () => {
    expect(COROLLA_FUEL_IGNITION.length).toBe(2);
    for (const topic of COROLLA_FUEL_IGNITION) {
      expect(topic.titleEn.trim().length).toBeGreaterThan(0);
      expect(topic.titleAm.trim().length).toBeGreaterThan(0);
      expect(topic.summaryEn.trim().length).toBeGreaterThan(0);
      expect(topic.summaryAm.trim().length).toBeGreaterThan(0);
      expect(topic.keyFactsEn.length).toBe(topic.keyFactsAm.length);
      expect(topic.sourceRef.length).toBeGreaterThan(0);
      expect(topic.sourceRef).not.toMatch(/\bSec\./);
    }
  });

  it('cites verified specifications and wiring pages', () => {
    const [fuel, ignition] = COROLLA_FUEL_IGNITION;
    expect(fuel.sourceRef).toContain('Major Technical Specifications.pdf');
    expect(fuel.sourceRef).toContain('58 engine control.pdf');
    expect(fuel.sourceRef).toContain('11-1 precautions.pdf');

    expect(ignition.sourceRef).toContain('52 starting and ignition.pdf');
    expect(ignition.sourceRef).toContain('53–54');
    expect(ignition.sourceRef).toContain('18-1 on vehicle inspection.pdf');
    expect(ignition.titleEn).not.toMatch(/coil-on-plug/i);
  });
});
