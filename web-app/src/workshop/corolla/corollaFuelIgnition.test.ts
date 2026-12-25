import { describe, expect, it } from 'vitest';
import { COROLLA_FUEL_IGNITION } from './corollaFuelIgnition';

describe('corollaFuelIgnition', () => {
  it('provides complete bilingual EN/AM fuel and ignition topics with source refs', () => {
    expect(COROLLA_FUEL_IGNITION.length).toBe(2);
    for (const topic of COROLLA_FUEL_IGNITION) {
      expect(topic.titleEn.trim().length).toBeGreaterThan(0);
      expect(topic.titleAm.trim().length).toBeGreaterThan(0);
      expect(topic.keyFactsEn.length).toBe(topic.keyFactsAm.length);
      expect(topic.sourceRef.length).toBeGreaterThan(0);
    }
  });
});
