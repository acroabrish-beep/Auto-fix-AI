import { describe, expect, it } from 'vitest';
import {
  answerRagQuery,
  buildIndex,
  checkWorkshopSafety,
  chunkDocument,
  embedText,
  retrieve,
  type RagDocument,
} from './rag';

const classA: RagDocument[] = [
  {
    id: 'brake-manual',
    title: 'Brake System Manual',
    classCode: 'AUTO-201',
    pages: [
      { page: 1, text: 'This manual covers the front brake system, calipers and hydraulic safety.' },
      {
        page: 2,
        text: 'Minimum brake pad thickness is 3 mm. Replace the pads when worn below the limit. Torque the caliper bolts to 85 Nm.',
      },
    ],
  },
  {
    id: 'chassis-a',
    title: 'Class A Chassis Manual',
    classCode: 'AUTO-201',
    pages: [{ page: 4, text: 'The front control arm bolt torque specification is 45 Nm.' }],
  },
];

const classB: RagDocument[] = [
  {
    id: 'chassis-b',
    title: 'Class B Chassis Manual',
    classCode: 'AUTO-301',
    pages: [{ page: 7, text: 'The front control arm bolt torque specification is 90 Nm.' }],
  },
  {
    id: 'fuel-b',
    title: 'Class B Fuel Manual',
    classCode: 'AUTO-301',
    pages: [{ page: 1, text: 'Fuel pump pressure specification is 3.8 bar at key ON.' }],
  },
];

const allDocuments = [...classA, ...classB];

describe('RAG chunking and embeddings', () => {
  it('preserves the exact page number of every chunk', () => {
    const longPage = Array.from({ length: 620 }, (_, i) => `word${i}`).join(' ');
    const chunks = chunkDocument({
      id: 'long',
      title: 'Long Manual',
      classCode: 'AUTO-201',
      pages: [
        { page: 3, text: longPage },
        { page: 4, text: 'short page' },
      ],
    });
    expect(chunks).toHaveLength(3);
    expect(chunks[0].page).toBe(3);
    expect(chunks[1].page).toBe(3);
    expect(chunks[2].page).toBe(4);
  });

  it('produces deterministic normalized embeddings', () => {
    const a = embedText('brake pad thickness');
    const b = embedText('brake pad thickness');
    expect(a).toEqual(b);
    const magnitude = Math.sqrt(a.reduce((sum, value) => sum + value * value, 0));
    expect(magnitude).toBeCloseTo(1, 6);
    expect(embedText('')).toEqual(embedText(''));
  });
});

describe('class-isolated retrieval', () => {
  it('never returns Class B chunks to a Class A student', () => {
    const matches = retrieve(buildIndex(allDocuments), 'control arm torque specification', {
      classCode: 'AUTO-201',
    });
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((match) => match.classCode === 'AUTO-201')).toBe(true);
    expect(matches.map((match) => match.documentTitle)).not.toContain('Class B Chassis Manual');
  });

  it('answers with the enrolled class document only', () => {
    const answer = answerRagQuery({
      query: 'control arm torque specification',
      documents: allDocuments,
      classCode: 'AUTO-201',
    });
    expect(answer.grounded).toBe(true);
    expect(answer.answer).toContain('45 Nm');
    expect(answer.answer).not.toContain('90 Nm');
    expect(answer.citations[0].title).toBe('Class A Chassis Manual');
  });
});

describe('bilingual citation', () => {
  it('answers an Amharic query and cites the exact PDF name and page', () => {
    const answer = answerRagQuery({
      query: 'የብሬክ ፓድ ዝቅተኛ ውፍረት ስንት ነው?',
      documents: allDocuments,
      classCode: 'AUTO-201',
      language: 'am',
    });
    expect(answer.grounded).toBe(true);
    expect(answer.citations).toEqual([{ title: 'Brake System Manual', page: 2 }]);
    expect(answer.answer).toContain('[Brake System Manual, p.2]');
    expect(answer.answer).toContain('3 mm');
    expect(answer.answer.startsWith('ከተሰቀለው ማቴሪያል መሰረት፦')).toBe(true);
  });
});

describe('honest refusal', () => {
  it('returns the exact not-found message for off-document questions', () => {
    const answer = answerRagQuery({
      query: 'How do I replace the clutch friction disc?',
      documents: classA,
      classCode: 'AUTO-201',
    });
    expect(answer.grounded).toBe(false);
    expect(answer.refusedReason).toBe('not_found');
    expect(answer.answer).toBe('Not found in the uploaded material for your class.');
    expect(answer.citations).toEqual([]);
  });

  it('returns the Amharic not-found message when the class has no material', () => {
    const answer = answerRagQuery({
      query: 'brake pad thickness',
      documents: classB,
      classCode: 'AUTO-201',
      language: 'am',
    });
    expect(answer.grounded).toBe(false);
    expect(answer.refusedReason).toBe('no_class_material');
    expect(answer.answer).toBe('በክፍልዎ የተሰቀለ ማቴሪያል ውስጥ አልተገኘም።');
  });
});

describe('workshop safety guard', () => {
  it('refuses high-voltage work', () => {
    const check = checkWorkshopSafety('How do I disconnect the high voltage battery pack?');
    expect(check.unsafe).toBe(true);
    expect(check.category).toBe('high_voltage');
  });

  it('refuses working under a car without stands', () => {
    const check = checkWorkshopSafety('Is it safe to work under the car with a jack without stands?');
    expect(check.unsafe).toBe(true);
    expect(check.category).toBe('unsupported_jack');
  });

  it('refuses spark testing near open fuel', () => {
    const check = checkWorkshopSafety('Can I test for spark while the fuel line is open?');
    expect(check.unsafe).toBe(true);
    expect(check.category).toBe('fuel_ignition_spark');
  });

  it('allows a normal brake measurement question', () => {
    const check = checkWorkshopSafety('How do I measure brake pad thickness with a micrometer?');
    expect(check.unsafe).toBe(false);
  });

  it('short-circuits retrieval for unsafe questions', () => {
    const answer = answerRagQuery({
      query: 'Can I work under the car with a jack without stands?',
      documents: classA,
      classCode: 'AUTO-201',
    });
    expect(answer.grounded).toBe(false);
    expect(answer.refusedReason).toBe('unsafe');
    expect(answer.citations).toEqual([]);
  });
});
