import { describe, expect, it } from 'vitest';
import { COROLLA_COOLING_LUBRICATION } from './corollaCoolingLubrication';

describe('corollaCoolingLubrication', () => {
  it('provides complete bilingual EN/AM cooling and lubrication topics with source refs', () => {
    expect(COROLLA_COOLING_LUBRICATION.length).toBe(2);
    for (const topic of COROLLA_COOLING_LUBRICATION) {
      expect(topic.titleEn.trim().length).toBeGreaterThan(0);
      expect(topic.titleAm.trim().length).toBeGreaterThan(0);
      expect(topic.keyFactsEn.length).toBe(topic.keyFactsAm.length);
      expect(topic.sourceRef.length).toBeGreaterThan(0);
    }
  });
});
