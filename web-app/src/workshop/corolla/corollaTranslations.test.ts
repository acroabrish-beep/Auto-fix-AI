import { describe, expect, it } from 'vitest';
import { COROLLA_TRANSLATIONS } from './corollaTranslations';

describe('corollaTranslations', () => {
  it('has identical keys in English and Amharic with no empty values', () => {
    const enKeys = Object.keys(COROLLA_TRANSLATIONS.en).sort();
    const amKeys = Object.keys(COROLLA_TRANSLATIONS.am).sort();
    expect(amKeys).toEqual(enKeys);

    for (const k of enKeys) {
      expect(COROLLA_TRANSLATIONS.en[k].trim().length).toBeGreaterThan(0);
      expect(COROLLA_TRANSLATIONS.am[k].trim().length).toBeGreaterThan(0);
    }
  });
});
