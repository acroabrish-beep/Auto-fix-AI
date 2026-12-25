import { describe, expect, it } from 'vitest';
import { COROLLA_ENGINE_FUNDAMENTALS } from './corollaEngineFundamentals';

describe('corollaEngineFundamentals', () => {
  it('provides complete bilingual EN/AM engine fundamentals grounded in RM1037U/EWD533U', () => {
    expect(COROLLA_ENGINE_FUNDAMENTALS.length).toBeGreaterThanOrEqual(2);
    for (const topic of COROLLA_ENGINE_FUNDAMENTALS) {
      expect(topic.titleEn.trim().length).toBeGreaterThan(0);
      expect(topic.titleAm.trim().length).toBeGreaterThan(0);
      expect(topic.keyFactsEn.length).toBe(topic.keyFactsAm.length);
      expect(topic.sourceRef.length).toBeGreaterThan(0);
    }
  });
});
