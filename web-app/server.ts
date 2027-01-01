/**
 * AutoFix Campus API (Express-compatible).
 *
 * Implements the three endpoints the campus UI calls:
 *   POST /api/campus/extract-pdf   -> real page-by-page text from PDF/DOCX/TXT
 *   POST /api/campus/suggest-quiz  -> Gemini draft questions, only with a key
 *   POST /api/campus/rag-answer    -> class-isolated deterministic RAG answer
 *
 * Honest-failure rules: if a source has no extractable text, or the AI key is
 * missing, the endpoint returns an error. It never invents pages or questions.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
// Static import so Vercel's file tracing includes the native canvas package that
// pdf.js looks up dynamically for DOMMatrix/Path2D/ImageData polyfills.
import '@napi-rs/canvas';
import { PDFParse } from 'pdf-parse';
import { answerRagQuery, type RagDocument } from './src/core/rag.js';
import { parsePagesFromText } from './src/core/pageText.js';
import { PlatformError, type PlatformServices } from './server/platform/model.js';
import { createPlatformRouter } from './server/platform/routes.js';
import { createPlatformFromEnv } from './server/platform/appwritePlatform.js';
import { resolveGeminiConfig } from './server/platform/runtimeConfig.js';

export { parsePagesFromText as splitTextPages };

const here = dirname(fileURLToPath(import.meta.url));
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const MAX_MATERIAL_CHARS = 250_000;
const MAX_QUERY_CHARS = 2_000;
const MAX_RAG_MATERIALS = 50;
const MAX_RAG_CHARS = 2_000_000;

export interface ExtractedPage {
  page: number;
  text: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * Splits plain text into pages. Form-feed is the canonical text page break;
 * explicit "--- PAGE n ---" / "[PAGE n]" markers keep their page numbers.
 */
function decodeCodePoint(value: number): string {
  if (!Number.isFinite(value) || value <= 0 || value > 0x10ffff) return '';
  try {
    return String.fromCodePoint(value);
  } catch {
    return '';
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Small HTML-to-text converter for mammoth's limited output vocabulary. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>/gi, '\t')
    .replace(/<\/(p|div|h[1-6]|li|tr|table|ul|ol|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => decodeCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_match, dec: string) => decodeCodePoint(Number.parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const PAGE_BREAK_MARKER = '[[AUTOFIX-DOCX-PAGE-BREAK]]';

interface MammothNode {
  type?: string;
  breakType?: string;
  children?: MammothNode[];
  [key: string]: unknown;
}

/** Replaces Word page breaks with a text marker so real page boundaries survive HTML conversion. */
function replacePageBreaks(node: MammothNode): MammothNode {
  if (node.type === 'break' && node.breakType === 'page') {
    return {
      type: 'paragraph',
      children: [{ type: 'run', children: [{ type: 'text', value: PAGE_BREAK_MARKER }] }],
    };
  }
  if (Array.isArray(node.children)) {
    return { ...node, children: node.children.map(replacePageBreaks) };
  }
  return node;
}

/** Extracts real page text. DOCX pages are explicit page breaks, not rendered pagination. */
export async function extractPages(file: Express.Multer.File): Promise<ExtractedPage[]> {
  const name = file.originalname.toLowerCase();
  const extension = name.slice(name.lastIndexOf('.'));
  if (extension === '.pdf') {
    let parser: PDFParse | null = null;
    try {
      parser = new PDFParse({ data: new Uint8Array(file.buffer) });
      const result = await parser.getText();
      return result.pages
        .map((page) => ({ page: page.num, text: page.text.trim() }))
        .filter((page) => page.text.length > 0);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'unknown error';
      throw new ApiError(
        422,
        `Could not read this PDF (${detail}). It may be corrupt, encrypted, or a scanned image without a text layer.`,
      );
    } finally {
      if (parser) await parser.destroy().catch(() => undefined);
    }
  }
  if (extension === '.docx') {
    try {
      const result = await mammoth.convertToHtml(
        { buffer: file.buffer },
        { transformDocument: (node: unknown) => replacePageBreaks(node as MammothNode) },
      );
      // Keep empty pages so later page numbers stay true to the source document.
      return result.value.split(PAGE_BREAK_MARKER).map((html, index) => ({ page: index + 1, text: htmlToText(html) }));
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'unknown error';
      throw new ApiError(422, `Could not read this DOCX (${detail}). It may be corrupt or not a Word document.`);
    }
  }
  if (extension === '.txt' || extension === '.md' || extension === '.csv') {
    if (file.buffer.byteLength > MAX_TEXT_BYTES) {
      throw new ApiError(413, 'Text file is larger than 5 MB.');
    }
    return parsePagesFromText(file.buffer.toString('utf8'));
  }
  throw new ApiError(415, 'Unsupported file type. Upload a .pdf, .docx, .txt, .md or .csv file.');
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!/\.(pdf|docx|txt|md|csv)$/i.test(file.originalname)) {
      callback(new ApiError(415, 'Unsupported file type. Upload a .pdf, .docx, .txt, .md or .csv file.'));
      return;
    }
    callback(null, true);
  },
});

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    handler(request, response).catch(next);
  };
}

function readMaterial(value: unknown): {
  title: string;
  unit: string;
  language: 'en' | 'am';
  pages: ExtractedPage[];
} {
  if (!value || typeof value !== 'object') throw new ApiError(400, 'A material object is required.');
  const record = value as Record<string, unknown>;
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  const unit = typeof record.unit === 'string' ? record.unit.trim() : 'General';
  const language = record.language === 'am' ? 'am' : 'en';
  const rawPages = Array.isArray(record.pages) ? record.pages : [];
  const pages: ExtractedPage[] = [];
  rawPages.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const pageRecord = item as Record<string, unknown>;
    const page = typeof pageRecord.page === 'number' && Number.isInteger(pageRecord.page) && pageRecord.page > 0 ? pageRecord.page : index + 1;
    const text = typeof pageRecord.text === 'string' ? pageRecord.text.trim() : '';
    if (text) pages.push({ page, text });
  });
  if (!title) throw new ApiError(400, 'Material title is required.');
  if (pages.length === 0) throw new ApiError(400, 'Material has no page text to work from.');
  const totalChars = pages.reduce((sum, page) => sum + page.text.length, 0);
  if (totalChars > MAX_MATERIAL_CHARS) {
    throw new ApiError(413, `Material is too large (${totalChars} characters). Split it into smaller units.`);
  }
  return { title, unit: unit || 'General', language, pages };
}

interface SuggestedQuestion {
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

function extractJsonArray(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const candidates = [cleaned];
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start >= 0 && end > start) candidates.push(cleaned.slice(start, end + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next candidate; invalid model output stays an error.
    }
  }
  throw new ApiError(502, 'The AI response was not valid JSON, so no questions were generated.');
}

const QUESTION_STOPWORDS = new Set([
  'the', 'and', 'with', 'for', 'this', 'that', 'from', 'are', 'was', 'were', 'you', 'your',
  'not', 'but', 'can', 'will', 'should', 'must', 'when', 'what', 'which', 'how', 'why',
  'use', 'using', 'onto', 'into', 'has', 'have', 'its', 'all', 'any', 'one', 'two',
  'three', 'four', 'five', 'option', 'answer', 'correct', 'true', 'false',
]);

function contentTokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []).filter((token) => !QUESTION_STOPWORDS.has(token));
}

/** Rejects AI questions that cite a page that does not exist or whose answer is absent from the cited page. */
export function isGroundedQuestion(question: SuggestedQuestion, material: { pages: ExtractedPage[] }): boolean {
  const pageText = new Map(material.pages.map((page) => [page.page, page.text]));
  const citedPages = Array.from(`${question.prompt} ${question.explanation}`.matchAll(/\bp\.?\s*(\d+)\b/gi)).map((match) =>
    Number.parseInt(match[1], 10),
  );
  if (citedPages.length === 0) return false;
  if (citedPages.some((page) => !pageText.has(page))) return false;
  const answerTokens = contentTokens(question.options[question.answerIndex] ?? '');
  if (answerTokens.length === 0) return false;
  const citedTokens = new Set(citedPages.flatMap((page) => contentTokens(pageText.get(page) ?? '')));
  return answerTokens.some((token) => citedTokens.has(token));
}

function validateQuestions(value: unknown, material: { pages: ExtractedPage[] }): SuggestedQuestion[] {
  if (!Array.isArray(value)) throw new ApiError(502, 'The AI response did not contain a question list.');
  const questions: SuggestedQuestion[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const prompt = typeof record.prompt === 'string' ? record.prompt.trim() : '';
    const options = Array.isArray(record.options)
      ? record.options.filter((option): option is string => typeof option === 'string').map((option) => option.trim()).filter(Boolean).slice(0, 4)
      : [];
    const answerIndex = typeof record.answerIndex === 'number' && Number.isInteger(record.answerIndex) ? record.answerIndex : -1;
    const explanation = typeof record.explanation === 'string' ? record.explanation.trim() : '';
    if (!prompt || options.length < 2 || answerIndex < 0 || answerIndex >= options.length) continue;
    const question: SuggestedQuestion = { prompt, options, answerIndex, explanation };
    if (!isGroundedQuestion(question, material)) continue;
    questions.push(question);
  }
  if (questions.length === 0) {
    throw new ApiError(502, 'The AI response did not contain grounded multiple-choice questions. Nothing was saved.');
  }
  return questions.slice(0, 6);
}

async function suggestWithGemini(material: ReturnType<typeof readMaterial>): Promise<SuggestedQuestion[]> {
  const gemini = resolveGeminiConfig();
  const apiKey = gemini.apiKey;
  if (!apiKey) {
    throw new ApiError(
      503,
      `Quiz suggestion is not configured on this server (${gemini.error || 'GEMINI_API_KEY is missing'}). No questions were generated.`,
    );
  }
  const source = material.pages.map((page) => `--- PAGE ${page.page} ---\n${page.text}`).join('\n\n');
  const prompt = [
    'You are an automotive instructor assistant. Create 4 multiple-choice quiz questions using ONLY the material below.',
    'Return a strict JSON array (no markdown) shaped as:',
    '[{"prompt":"...","options":["...","...","...","..."],"answerIndex":0,"explanation":"..."}]',
    'Rules:',
    '- Every correct answer must be explicitly supported by the material. Do not use outside knowledge.',
    '- Each explanation must cite the supporting page as (p.N).',
    '- Exactly one option is correct; the other three must be plausible but wrong.',
    '- If the material is too thin to support 4 questions, return fewer rather than inventing facts.',
    `Material: "${material.title}" (${material.unit}, language: ${material.language})`,
    source,
  ].join('\n');
  let response: globalThis.Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gemini.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    throw new ApiError(502, 'The AI service could not be reached. No questions were generated.');
  }
  if (!response.ok) {
    if (response.status === 503) {
      throw new ApiError(
        503,
        'The AI service is temporarily at capacity (HTTP 503). No questions were generated. Please try again shortly.',
      );
    }
    if (response.status === 429) {
      throw new ApiError(
        429,
        'The AI service rate limit or quota was exceeded (HTTP 429). No questions were generated. Please try again later.',
      );
    }
    throw new ApiError(502, `The AI service rejected the request (HTTP ${response.status}). No questions were generated.`);
  }
  let payload: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new ApiError(502, 'The AI service returned an invalid response. No questions were generated.');
  }
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
  if (!text.trim()) throw new ApiError(502, 'The AI service returned an empty response. No questions were generated.');
  return validateQuestions(extractJsonArray(text), material);
}

interface RagMaterialInput {
  id: string;
  title: string;
  classId: string;
  pages: ExtractedPage[];
}

function readRagRequest(body: unknown): {
  query: string;
  classId: string;
  language: 'en' | 'am';
  mode: string;
  documents: RagDocument[];
} {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'A JSON request body is required.');
  const record = body as Record<string, unknown>;
  const query = typeof record.query === 'string' ? record.query.trim() : '';
  const classId = typeof record.classId === 'string' ? record.classId.trim() : '';
  const language = record.language === 'am' ? 'am' : 'en';
  const mode = typeof record.mode === 'string' ? record.mode : 'explain';
  if (!query) throw new ApiError(400, 'A query is required.');
  if (query.length > MAX_QUERY_CHARS) throw new ApiError(413, 'The query is too long.');
  if (!classId) throw new ApiError(400, 'A classId is required so retrieval can stay class-isolated.');
  const rawMaterials = Array.isArray(record.materials) ? record.materials : [];
  if (rawMaterials.length > MAX_RAG_MATERIALS) throw new ApiError(413, 'Too many materials in one request.');
  const materials: RagMaterialInput[] = [];
  let totalChars = 0;
  for (const item of rawMaterials) {
    if (!item || typeof item !== 'object') continue;
    const material = item as Record<string, unknown>;
    const id = typeof material.id === 'string' && material.id ? material.id : `material-${materials.length + 1}`;
    const title = typeof material.title === 'string' && material.title.trim() ? material.title.trim() : 'Untitled Material';
    const materialClassId = typeof material.classId === 'string' ? material.classId : '';
    if (materialClassId !== classId) continue; // never retrieve across class boundaries
    const pages = Array.isArray(material.pages)
      ? material.pages.flatMap((page, index) => {
          if (!page || typeof page !== 'object') return [];
          const pageRecord = page as Record<string, unknown>;
          const number = typeof pageRecord.page === 'number' && pageRecord.page > 0 ? pageRecord.page : index + 1;
          const text = typeof pageRecord.text === 'string' ? pageRecord.text : '';
          totalChars += text.length;
          return text.trim() ? [{ page: number, text }] : [];
        })
      : [];
    if (pages.length > 0) materials.push({ id, title, classId: materialClassId, pages });
  }
  if (totalChars > MAX_RAG_CHARS) throw new ApiError(413, 'The supplied material is too large for one request.');
  return {
    query,
    classId,
    language,
    mode,
    documents: materials.map((material) => ({
      id: material.id,
      title: material.title,
      classCode: material.classId,
      pages: material.pages,
    })),
  };
}

export interface CreateAppOptions {
  /** Optional injected Platform services (used by automated tests). */
  platform?: PlatformServices | null;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  // Phase 1A Platform API: server-enforced tenant authorization for service requests.
  const platform =
    options.platform !== undefined ? options.platform : createPlatformFromEnv();
  app.use('/api/v1', createPlatformRouter(platform));

  app.get('/api/campus/health', (_request, response) => {
    const gemini = resolveGeminiConfig();
    response.json({ ok: true, quizSuggestionConfigured: Boolean(gemini.apiKey), model: gemini.model });
  });

  app.post('/api/campus/extract-pdf', upload.single('file'), asyncRoute(async (request, response) => {
    const file = request.file;
    if (!file) throw new ApiError(400, 'No file uploaded. Send a multipart field named "file".');
    const pages = await extractPages(file);
    if (pages.length === 0 || pages.every((page) => page.text.trim().length === 0)) {
      throw new ApiError(
        422,
        'No text layer was found in this file (it may be a scanned image). Upload a .txt file or paste the page text manually.',
      );
    }
    response.json({ pages });
  }));

  app.post('/api/campus/suggest-quiz', asyncRoute(async (request, response) => {
    const material = readMaterial((request.body as { material?: unknown } | undefined)?.material);
    const questions = await suggestWithGemini(material);
    response.json({ questions });
  }));

  app.post('/api/campus/rag-answer', (request, response) => {
    const { query, classId, language, mode, documents } = readRagRequest(request.body);
    const answer = answerRagQuery({ query, documents, classCode: classId, language, topK: 2 });
    response.json({ ...answer, mode });
  });

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Unknown API route.' });
  });

  const distDir = join(here, 'dist');
  if (existsSync(join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.use((request, response, next) => {
      if (request.method !== 'GET') return next();
      response.sendFile(join(distDir, 'index.html'));
    });
  }

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof PlatformError) {
      response.status(error.status).json({ error: error.message });
      return;
    }
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      response.status(status).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 20 MB.' : `Upload failed: ${error.code}` });
      return;
    }
    if (error instanceof ApiError) {
      response.status(error.status).json({ error: error.message });
      return;
    }
    const status =
      error && typeof error === 'object' && 'status' in error && typeof (error as { status: unknown }).status === 'number'
        ? (error as { status: number }).status
        : null;
    if (status === 400 || status === 413) {
      response.status(status).json({ error: status === 413 ? 'Request body is too large.' : 'Invalid JSON request body.' });
      return;
    }
    console.error('[campus-api] Unhandled error:', error);
    response.status(500).json({ error: 'Unexpected server error.' });
  });

  return app;
}

export const app = createApp();
export const PORT = Number(process.env.PORT || 8787);
