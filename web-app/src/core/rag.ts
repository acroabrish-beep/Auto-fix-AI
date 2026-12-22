/**
 * AutoFix Campus - offline-capable RAG core.
 *
 * Deterministic, dependency-free retrieval:
 *  - chunks preserve the exact PDF page number,
 *  - dense embeddings are hashed bag-of-words vectors (normalized),
 *  - retrieval filters strictly by the student's enrolled class,
 *  - a small Amharic/English automotive glossary lets Amharic queries match
 *    English source material without a network call,
 *  - answers always cite [PDF Title, p.X],
 *  - off-document questions get an honest refusal,
 *  - unsafe workshop questions are refused before retrieval.
 */

export interface RagPage {
  page: number;
  text: string;
}

export interface RagDocument {
  id: string;
  title: string;
  classCode: string;
  pages: RagPage[];
}

export interface RagChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  classCode: string;
  page: number;
  text: string;
  embedding: number[];
}

export interface RagMatch extends RagChunk {
  score: number;
}

export interface RagCitation {
  title: string;
  page: number;
}

export type RagRefusalReason = 'not_found' | 'unsafe' | 'no_class_material';

export interface RagAnswer {
  answer: string;
  citations: RagCitation[];
  grounded: boolean;
  refusedReason?: RagRefusalReason;
}

export const NOT_FOUND_EN = 'Not found in the uploaded material for your class.';
export const NOT_FOUND_AM = 'በክፍልዎ የተሰቀለ ማቴሪያል ውስጥ አልተገኘም።';

/** Minimal automotive glossary: Amharic term -> English source tokens. */
export const AM_EN_GLOSSARY: Record<string, string[]> = {
  'ብሬክ': ['brake'],
  'ፓድ': ['pad'],
  'ዲስክ': ['rotor', 'disc'],
  'ዘይት': ['oil'],
  'ማጣሪያ': ['filter'],
  'ባትሪ': ['battery'],
  'ቮልቴጅ': ['voltage'],
  'ጎማ': ['wheel', 'tire'],
  'ሞተር': ['engine', 'motor'],
  'ሙቀት': ['temperature'],
  'ሴንሰር': ['sensor'],
  'ፊውዝ': ['fuse'],
  'መሬት': ['ground'],
  'ክራንክ': ['crank'],
  'ግፊት': ['pressure'],
  'ነዳጅ': ['fuel'],
  'ፕላግ': ['plug'],
  'ስታርተር': ['starter'],
  'አልተርኔተር': ['alternator'],
  'ቶርክ': ['torque'],
  'ንጭ': ['specification', 'spec'],
};

const ETHIOPIC = /[\u1200-\u137f]/;

/**
 * Grammar words and generic procedural verbs are removed from retrieval
 * scoring so a shared "the" or "replace" cannot fake topical grounding.
 */
const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for',
  'from', 'how', 'i', 'if', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or',
  'should', 'that', 'the', 'this', 'to', 'was', 'we', 'what', 'when', 'where',
  'which', 'with', 'you',
  'check', 'find', 'fix', 'install', 'inspect', 'locate', 'measure', 'read',
  'remove', 'repair', 'replace', 'test', 'use', 'using',
]);

export function tokenize(text: string): string[] {
  const raw = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const tokens: string[] = [];
  for (const token of raw) {
    if (STOPWORDS.has(token)) continue;
    tokens.push(token);
    if (ETHIOPIC.test(token)) {
      for (const [amharic, english] of Object.entries(AM_EN_GLOSSARY)) {
        if (token.includes(amharic) || amharic.includes(token)) tokens.push(...english);
      }
    }
  }
  return tokens;
}

function hashToken(token: string): number {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export const EMBEDDING_DIMENSIONS = 96;

export function embedText(text: string, dimensions = EMBEDDING_DIMENSIONS): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  for (const token of tokenize(text)) {
    vector[hashToken(token) % dimensions] += 1;
  }
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return magnitude === 0 ? vector : vector.map((value) => value / magnitude);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < length; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

/** Splits each page into ~wordsPerChunk chunks while keeping the exact page number. */
export function chunkDocument(document: RagDocument, wordsPerChunk = 500): RagChunk[] {
  const chunks: RagChunk[] = [];
  for (const page of document.pages) {
    const words = page.text.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    for (let offset = 0; offset < words.length; offset += wordsPerChunk) {
      const text = words.slice(offset, offset + wordsPerChunk).join(' ');
      chunks.push({
        id: `${document.id}-p${page.page}-c${offset / wordsPerChunk}`,
        documentId: document.id,
        documentTitle: document.title,
        classCode: document.classCode,
        page: page.page,
        text,
        embedding: embedText(text),
      });
    }
  }
  return chunks;
}

export function buildIndex(documents: readonly RagDocument[]): RagChunk[] {
  return documents.flatMap((document) => chunkDocument(document));
}

export interface RetrieveOptions {
  classCode: string;
  topK?: number;
  minScore?: number;
}

export function retrieve(
  index: readonly RagChunk[],
  query: string,
  options: RetrieveOptions
): RagMatch[] {
  const queryTokens = Array.from(new Set(tokenize(query)));
  const queryEmbedding = embedText(query);
  const minScore = options.minScore ?? 0.12;

  return index
    .filter((chunk) => chunk.classCode === options.classCode)
    .map((chunk) => {
      const cosine = Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding));
      const chunkTokens = new Set(tokenize(chunk.text));
      const hits = queryTokens.filter((token) => chunkTokens.has(token)).length;
      const lexical = queryTokens.length > 0 ? hits / queryTokens.length : 0;
      return { match: { ...chunk, score: 0.6 * cosine + 0.4 * lexical }, hits };
    })
    // Hashed embeddings can collide without sharing any real token. Require at
    // least one lexical match (including bilingual glossary expansions) so an
    // unrelated question is never "grounded" by a hash collision.
    .filter(({ hits, match }) => hits > 0 && match.score >= minScore)
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, options.topK ?? 3)
    .map(({ match }) => match);
}

export type SafetyCategory = 'high_voltage' | 'unsupported_jack' | 'fuel_ignition_spark';

export interface SafetyCheck {
  unsafe: boolean;
  category?: SafetyCategory;
  messageEn: string;
  messageAm: string;
}

const SAFETY_RULES: Array<{
  category: SafetyCategory;
  pattern: RegExp;
  messageEn: string;
  messageAm: string;
}> = [
  {
    category: 'high_voltage',
    pattern:
      /(high[\s-]?voltage|hv (battery|cable|system)|battery pack|inverter|400\s?v|orange (cable|harness)|ከፍተኛ ቮልቴጅ|ባትሪ ፓክ)/i,
    messageEn:
      'Refused: high-voltage systems can be lethal. Only trained HV technicians with insulated PPE and the manufacturer procedure may work on them.',
    messageAm:
      'ተከልክሏል፦ ከፍተኛ ቮልቴጅ ስርዓቶች ለሞት ሊያዳርጉ ይችላሉ። የሰለጠነ የHV ቴክኒሻን በተገቢው መከላከያ መሣሪያና በአምራቹ መመሪያ ብቻ መስራት አለበት።',
  },
  {
    category: 'unsupported_jack',
    pattern:
      /(jack only|only (a )?jack|without (jack )?stands|no (jack )?stands|under the car with (a |just )?jack|ጃክ ብቻ|ስታንድ ያለ)/i,
    messageEn:
      'Refused: never work under a vehicle supported only by a jack. Use rated jack stands on a level surface.',
    messageAm:
      'ተከልክሏል፦ በጃክ ብቻ ተደግፎ በተሽከርካሪው ስር አይሰሩ። በሚዛን መሬት ላይ በተፈቀደ ጃክ ስታንድ ይጠቀሙ።',
  },
  {
    category: 'fuel_ignition_spark',
    pattern:
      /((spark|ignition).{0,40}(fuel|petrol|gasoline)|(fuel|petrol|gasoline).{0,40}(spark|ignition)|open fuel|fuel line.{0,30}(open|disconnect))/i,
    messageEn:
      'Refused: never test for spark near an open fuel line or fuel vapour. Relieve fuel pressure, ventilate and use the manufacturer procedure.',
    messageAm:
      'ተከልክሏል፦ ነዳጅ መስመር ክፍት ሆኖ ስፓርክ አይፈተሽ። የነዳጅ ግፊቱን ያስወግዱ፣ አየር እንዲገባ ያድርጉና የአምራቹን መመሪያ ይከተሉ።',
  },
];

export function checkWorkshopSafety(query: string): SafetyCheck {
  for (const rule of SAFETY_RULES) {
    if (rule.pattern.test(query)) {
      return {
        unsafe: true,
        category: rule.category,
        messageEn: rule.messageEn,
        messageAm: rule.messageAm,
      };
    }
  }
  return {
    unsafe: false,
    messageEn: 'No blocking safety rule detected.',
    messageAm: 'ማስጠንቀቂያ የሚያስፈልገው አደገኛ ነገር አልተገኘም።',
  };
}

function bestSentence(text: string, query: string): string {
  const queryTokens = new Set(tokenize(query));
  const sentences = text.split(/(?<=[.!?።])\s+/).filter((sentence) => sentence.trim().length > 0);
  let best = '';
  let bestHits = -1;
  for (const sentence of sentences) {
    const tokens = new Set(tokenize(sentence));
    let hits = 0;
    for (const token of queryTokens) if (tokens.has(token)) hits += 1;
    if (hits > bestHits) {
      bestHits = hits;
      best = sentence;
    }
  }
  return (best || text).trim().slice(0, 320);
}

export interface AnswerRagOptions {
  query: string;
  documents: readonly RagDocument[];
  classCode: string;
  language?: 'en' | 'am';
  topK?: number;
}

export function answerRagQuery(options: AnswerRagOptions): RagAnswer {
  const language = options.language ?? 'en';
  const safety = checkWorkshopSafety(options.query);
  if (safety.unsafe) {
    return {
      answer: language === 'am' ? safety.messageAm : safety.messageEn,
      citations: [],
      grounded: false,
      refusedReason: 'unsafe',
    };
  }

  const classDocuments = options.documents.filter(
    (document) => document.classCode === options.classCode
  );
  if (classDocuments.length === 0) {
    return {
      answer: language === 'am' ? NOT_FOUND_AM : NOT_FOUND_EN,
      citations: [],
      grounded: false,
      refusedReason: 'no_class_material',
    };
  }

  const matches = retrieve(buildIndex(classDocuments), options.query, {
    classCode: options.classCode,
    topK: options.topK ?? 2,
  });
  if (matches.length === 0) {
    return {
      answer: language === 'am' ? NOT_FOUND_AM : NOT_FOUND_EN,
      citations: [],
      grounded: false,
      refusedReason: 'not_found',
    };
  }

  const best = matches[0];
  const citation = `[${best.documentTitle}, p.${best.page}]`;
  const sentence = bestSentence(best.text, options.query);
  const prefix = language === 'am' ? 'ከተሰቀለው ማቴሪያል መሰረት፦ ' : '';
  return {
    answer: `${prefix}${sentence} ${citation}`,
    citations: [{ title: best.documentTitle, page: best.page }],
    grounded: true,
  };
}
