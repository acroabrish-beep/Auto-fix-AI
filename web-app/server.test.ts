import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import JSZip from 'jszip';
import { NOT_FOUND_EN } from './src/core/rag';
import { app, htmlToText, splitTextPages } from './server';

interface ExtractResponse {
  pages: Array<{ page: number; text: string }>;
}

interface ErrorResponse {
  error: string;
  questions?: unknown;
}

interface RagResponse {
  answer: string;
  citations: Array<{ title: string; page: number }>;
  grounded: boolean;
  refusedReason?: string;
}

let server: Server;
let base: string;

beforeAll(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

/** Builds a minimal valid one-page PDF with a real text layer. */
function makePdf(text: string): Buffer {
  const escaped = text.replace(/([\\()])/g, '\\$1');
  const stream = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

/** Builds a minimal DOCX with explicit Word page breaks between pages. */
async function makeDocx(pages: string[]): Promise<Buffer> {
  const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = pages
    .map((text, index) => {
      const paragraph = `<w:p><w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
      const pageBreak = index < pages.length - 1 ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : '';
      return paragraph + pageBreak;
    })
    .join('');
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function uploadFile(content: Blob, fileName: string): Promise<{ status: number; data: ExtractResponse & ErrorResponse }> {
  const form = new FormData();
  form.append('file', content, fileName);
  const response = await fetch(`${base}/api/campus/extract-pdf`, { method: 'POST', body: form });
  const data = (await response.json()) as ExtractResponse & ErrorResponse;
  return { status: response.status, data };
}

async function postJson<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: (await response.json()) as T };
}

describe('page text parsing', () => {
  it('keeps explicit page numbers instead of renumbering', () => {
    const pages = splitTextPages('--- PAGE 7 ---\nBrake pad limit is 3 mm.\n--- PAGE 9 ---\nCaliper bolt torque is 85 Nm.');
    expect(pages).toEqual([
      { page: 7, text: 'Brake pad limit is 3 mm.' },
      { page: 9, text: 'Caliper bolt torque is 85 Nm.' },
    ]);
  });

  it('converts mammoth HTML to readable text', () => {
    expect(htmlToText('<p>Torque is 30&nbsp;Nm &amp; limit 3 mm.</p><p>Next line</p>')).toBe('Torque is 30 Nm & limit 3 mm.\nNext line');
  });
});

describe('POST /api/campus/extract-pdf', () => {
  it('extracts real page text from a PDF', async () => {
    const pdf = makePdf('Drain plug torque is 30 Nm.');
    const { status, data } = await uploadFile(new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'oil.pdf');
    expect(status).toBe(200);
    expect(data.pages).toHaveLength(1);
    expect(data.pages[0].page).toBe(1);
    expect(data.pages[0].text).toContain('30 Nm');
  });

  it('extracts DOCX text and treats explicit Word page breaks as real pages', async () => {
    const docx = await makeDocx(['First page content.', 'Second page content.']);
    const { status, data } = await uploadFile(
      new Blob([new Uint8Array(docx)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
      'lesson.docx',
    );
    expect(status).toBe(200);
    expect(data.pages).toEqual([
      { page: 1, text: 'First page content.' },
      { page: 2, text: 'Second page content.' },
    ]);
  });

  it('reports a PDF with no text layer honestly instead of fabricating pages', async () => {
    const pdf = makePdf('');
    const { status, data } = await uploadFile(new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'scanned.pdf');
    expect(status).toBe(422);
    expect(data.error).toMatch(/No text layer/);
  });

  it('accepts a text upload and preserves page markers', async () => {
    const { status, data } = await uploadFile(
      new Blob(['--- PAGE 3 ---\nFirst page text.\n--- PAGE 5 ---\nSecond page text.'], { type: 'text/plain' }),
      'notes.txt',
    );
    expect(status).toBe(200);
    expect(data.pages).toEqual([
      { page: 3, text: 'First page text.' },
      { page: 5, text: 'Second page text.' },
    ]);
  });

  it('rejects a request without a file instead of inventing pages', async () => {
    const form = new FormData();
    const response = await fetch(`${base}/api/campus/extract-pdf`, { method: 'POST', body: form });
    const data = (await response.json()) as ErrorResponse;
    expect(response.status).toBe(400);
    expect(data.error).toMatch(/No file uploaded/);
  });

  it('rejects an unsupported file type', async () => {
    const { status, data } = await uploadFile(new Blob(['hello'], { type: 'application/octet-stream' }), 'payload.exe');
    expect(status).toBe(415);
    expect(data.error).toMatch(/Unsupported file type/);
  });
});

describe('POST /api/campus/suggest-quiz', () => {
  it('returns an honest 503 with no questions when GEMINI_API_KEY is missing', async () => {
    const previous = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const { status, data } = await postJson<ErrorResponse>('/api/campus/suggest-quiz', {
        material: {
          title: 'Brake Manual',
          unit: 'Brakes',
          language: 'en',
          pages: [{ page: 1, text: 'Minimum brake pad thickness is 3 mm.' }],
        },
      });
      expect(status).toBe(503);
      expect(data.error).toMatch(/GEMINI_API_KEY/);
      expect(data.questions).toBeUndefined();
    } finally {
      if (previous === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = previous;
    }
  });

  it('rejects a material with no pages', async () => {
    const { status, data } = await postJson<ErrorResponse>('/api/campus/suggest-quiz', {
      material: { title: 'Empty', pages: [] },
    });
    expect(status).toBe(400);
    expect(data.error).toMatch(/no page text/);
  });
});

describe('POST /api/campus/rag-answer', () => {
  const materials = [
    {
      id: 'mat-a',
      title: 'Class A Brake Manual',
      classId: 'class-a',
      pages: [{ page: 2, text: 'Minimum brake pad thickness is 3 mm. Torque the caliper bolts to 85 Nm.' }],
    },
    {
      id: 'mat-b',
      title: 'Class B Diagnostics Manual',
      classId: 'class-b',
      pages: [{ page: 1, text: 'Relative compression compares cranking current peaks with injectors disabled.' }],
    },
  ];

  it('answers from the requested class only and cites the exact page', async () => {
    const { status, data } = await postJson<RagResponse>('/api/campus/rag-answer', {
      query: 'brake pad thickness',
      classId: 'class-a',
      language: 'en',
      materials,
    });
    expect(status).toBe(200);
    expect(data.grounded).toBe(true);
    expect(data.answer).toContain('3 mm');
    expect(data.answer).not.toContain('cranking current');
    expect(data.citations).toEqual([{ title: 'Class A Brake Manual', page: 2 }]);
  });

  it('cannot retrieve another class material even when it is sent in the request', async () => {
    const { data } = await postJson<RagResponse>('/api/campus/rag-answer', {
      query: 'relative compression cranking current',
      classId: 'class-a',
      language: 'en',
      materials,
    });
    expect(data.grounded).toBe(false);
    expect(data.answer).toBe(NOT_FOUND_EN);
    expect(data.citations).toEqual([]);
  });

  it('refuses unsafe workshop questions before retrieval', async () => {
    const { data } = await postJson<RagResponse>('/api/campus/rag-answer', {
      query: 'how do I work under the car with a jack only',
      classId: 'class-a',
      language: 'en',
      materials,
    });
    expect(data.grounded).toBe(false);
    expect(data.refusedReason).toBe('unsafe');
    expect(data.citations).toEqual([]);
  });
});
