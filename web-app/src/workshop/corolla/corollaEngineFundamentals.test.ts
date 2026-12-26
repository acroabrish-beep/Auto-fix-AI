import { describe, expect, it } from 'vitest';
import { COROLLA_ENGINE_FUNDAMENTALS } from './corollaEngineFundamentals';

describe('corollaEngineFundamentals', () => {
  it('provides complete bilingual EN/AM engine fundamentals grounded in RM1037U/EWD533U', () => {
    expect(COROLLA_ENGINE_FUNDAMENTALS.length).toBeGreaterThanOrEqual(2);
    for (const topic of COROLLA_ENGINE_FUNDAMENTALS) {
      expect(topic.titleEn.trim().length).toBeGreaterThan(0);
      expect(topic.titleAm.trim().length).toBeGreaterThan(0);
      expect(topic.summaryEn.trim().length).toBeGreaterThan(0);
      expect(topic.summaryAm.trim().length).toBeGreaterThan(0);
      expect(topic.keyFactsEn.length).toBe(topic.keyFactsAm.length);
      expect(topic.sourceRef.length).toBeGreaterThan(0);
      expect(topic.sourceRef).not.toMatch(/\bSec\./);
    }
  });

  it('cites verified 1ZZ-FE specifications and sealing pages', () => {
    const [architecture, sealing] = COROLLA_ENGINE_FUNDAMENTALS;
    expect(architecture.sourceRef).toContain('Major Technical Specifications.pdf');
    expect(architecture.sourceRef).toContain('138–140');
    expect(architecture.sourceRef).toContain('14-1 engine assembly.pdf');

    expect(sealing.sourceRef).toContain('Major Technical Specifications.pdf');
    expect(sealing.sourceRef).toContain('14-108 cylinder head gasket1.pdf');
    expect(sealing.sourceRef).toContain('14-128 timing chain oil seal.pdf');
    expect(sealing.sourceRef).toContain('14-130 engine rear oil seal.pdf');
    expect(sealing.summaryEn).not.toMatch(/aluminum/i);
  });
});
