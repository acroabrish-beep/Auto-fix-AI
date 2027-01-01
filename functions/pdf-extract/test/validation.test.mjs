import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  validateFile,
  authorizeMaterial,
  authorizeMaterialCourse,
  verifyMaterialBinding,
  validateFileSignature,
  extractPdfText,
  extractDocumentText,
  extractDocxText,
  extractPptxText,
  resolveMaterialDocumentBucket,
  MAX_DOCX_EXTRACTED_TEXT,
  MAX_PPTX_EXTRACTED_TEXT,
  MAX_ZIP_ENTRY_DECOMPRESSED_SIZE,
} from '../index.js';

function makeZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const compressed = zlib.deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, compressed);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(0, 16);
    cd.writeUInt32LE(compressed.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }
  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, centralBuf, eocd]);
}

test('validateFile accepts a valid PDF under the size limit', () => {
  assert.doesNotThrow(() => validateFile({ size: 1024, mimeType: 'application/pdf', name: 'valid.pdf' }));
});

test('validateFile rejects empty documents', () => {
  assert.throws(() => validateFile({ size: 0, mimeType: 'application/pdf', name: 'empty.pdf' }), /empty/i);
});

test('validateFile rejects oversized documents', () => {
  assert.throws(() => validateFile({ size: 11 * 1024 * 1024, mimeType: 'application/pdf', name: 'large.pdf' }), /too large/i);
});

test('validateFile rejects unsupported files', () => {
  assert.throws(() => validateFile({ size: 1024, mimeType: 'image/jpeg', name: 'notes.jpg' }), /Only PDF, DOCX, PPTX, and TXT/i);
});

test('validateFile rejects an extension/MIME mismatch', () => {
  assert.throws(
    () => validateFile({ size: 1024, mimeType: 'text/plain', name: 'lesson.pdf' }),
    /does not match/i
  );
});

test('validateFile accepts octet-stream only for a supported extension', () => {
  assert.doesNotThrow(
    () => validateFile({ size: 1024, mimeType: 'application/octet-stream', name: 'lesson.pptx' })
  );
});

test('authorizeMaterial allows matching institution and allowed role', () => {
  assert.equal(
    authorizeMaterial({ institutionId: 'inst-1', role: 'student' }, { institutionId: 'inst-1' }),
    true
  );
});

test('authorizeMaterial rejects missing caller institution', () => {
  assert.throws(
    () => authorizeMaterial({ institutionId: '', role: 'student' }, { institutionId: 'inst-1' }),
    /not affiliated/i
  );
});

test('authorizeMaterial rejects unauthorized role', () => {
  assert.throws(
    () => authorizeMaterial({ institutionId: 'inst-1', role: 'guest' }, { institutionId: 'inst-1' }),
    /not authorized/i
  );
});

test('authorizeMaterial rejects cross-institution access', () => {
  assert.throws(
    () => authorizeMaterial({ institutionId: 'inst-1', role: 'student' }, { institutionId: 'inst-2' }),
    /not authorized/i
  );
});

test('authorizeMaterialCourse accepts a course bound to the material institution', () => {
  assert.equal(
    authorizeMaterialCourse(
      { institutionId: 'inst-1' },
      { programId: 'program-1' },
      { $id: 'program-1', institutionId: 'inst-1' }
    ),
    true
  );
});

test('authorizeMaterialCourse rejects a cross-institution course/material pair', () => {
  assert.throws(
    () => authorizeMaterialCourse(
      { institutionId: 'inst-1' },
      { programId: 'program-2' },
      { $id: 'program-2', institutionId: 'inst-2' }
    ),
    /binding is invalid/i
  );
});

test('authorizeMaterialCourse rejects a course without a program', () => {
  assert.throws(
    () => authorizeMaterialCourse({ institutionId: 'inst-1' }, { programId: '' }, null),
    /not linked to a program/i
  );
});

test('extractPdfText extracts text from a valid PDF', async () => {
  const buffer = fs.readFileSync('test/valid.pdf');
  const result = await extractPdfText(buffer);
  assert.equal(typeof result, 'string');
  assert.match(result, /Hello AutoFix PDF/);
});

test('extractPdfText rejects malformed PDFs', async () => {
  const buffer = fs.readFileSync('test/malformed.pdf');
  await assert.rejects(() => extractPdfText(buffer), /invalid pdf/i);
});

test('extractPdfText rejects empty PDFs', async () => {
  const buffer = fs.readFileSync('test/empty.pdf');
  await assert.rejects(() => extractPdfText(buffer));
});

test('extractDocumentText extracts text from a valid DOCX', async () => {
  const buffer = fs.readFileSync('test/valid.docx');
  const result = await extractDocumentText(buffer, 'valid.docx');
  assert.match(result, /Hello DOCX text/);
});

test('extractDocumentText extracts text from a valid PPTX', async () => {
  const buffer = fs.readFileSync('test/valid.pptx');
  const result = await extractDocumentText(buffer, 'valid.pptx');
  assert.match(result, /Hello PPTX text/);
});

test('extractDocumentText extracts text from a valid TXT', async () => {
  const buffer = fs.readFileSync('test/valid.txt');
  const result = await extractDocumentText(buffer, 'valid.txt');
  assert.match(result, /Hello TXT text/);
});

test('extractDocumentText rejects malformed DOCX', async () => {
  const buffer = fs.readFileSync('test/malformed.docx');
  await assert.rejects(() => extractDocumentText(buffer, 'malformed.docx'));
});

test('extractDocumentText rejects malformed PPTX', async () => {
  const buffer = fs.readFileSync('test/malformed.pptx');
  await assert.rejects(() => extractDocumentText(buffer, 'malformed.pptx'));
});

test('extractDocumentText rejects empty DOCX', async () => {
  const buffer = fs.readFileSync('test/empty.docx');
  await assert.rejects(() => extractDocumentText(buffer, 'empty.docx'));
});

test('extractDocumentText rejects empty PPTX', async () => {
  const buffer = fs.readFileSync('test/empty.pptx');
  await assert.rejects(() => extractDocumentText(buffer, 'empty.pptx'));
});

test('validateFileSignature accepts valid document magic bytes', () => {
  assert.doesNotThrow(() => validateFileSignature(fs.readFileSync('test/valid.pdf'), 'valid.pdf'));
  assert.doesNotThrow(() => validateFileSignature(fs.readFileSync('test/valid.docx'), 'valid.docx'));
  assert.doesNotThrow(() => validateFileSignature(fs.readFileSync('test/valid.pptx'), 'valid.pptx'));
  assert.doesNotThrow(() => validateFileSignature(fs.readFileSync('test/valid.txt'), 'valid.txt'));
});

test('validateFileSignature rejects a renamed non-PDF file', () => {
  assert.throws(
    () => validateFileSignature(Buffer.from('not a pdf'), 'fake.pdf', 'application/pdf'),
    /not a valid PDF/i
  );
});

test('validateFileSignature rejects a renamed non-ZIP DOCX', () => {
  assert.throws(
    () => validateFileSignature(Buffer.from('not a zip'), 'fake.docx'),
    /not a valid ZIP-based document/i
  );
});

// DOCX decompression limit tests
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function oversizedDocxXml() {
  return makeZip([{
    name: 'word/document.xml',
    content: `<w:document><w:body><w:p><w:r><w:t>${'a'.repeat(MAX_ZIP_ENTRY_DECOMPRESSED_SIZE)}</w:t></w:r></w:p></w:body></w:document>`,
  }]);
}

function oversizedDocxText() {
  return makeZip([{
    name: 'word/document.xml',
    content: `<w:document><w:body><w:p><w:r><w:t>${'a'.repeat(MAX_DOCX_EXTRACTED_TEXT + 1)}</w:t></w:r></w:p></w:body></w:document>`,
  }]);
}

function oversizedPptxXml() {
  return makeZip([{
    name: 'ppt/slides/slide1.xml',
    content: `<p:sld><p:txBody><a:p><a:r><a:t>${'a'.repeat(MAX_ZIP_ENTRY_DECOMPRESSED_SIZE)}</a:t></a:r></a:p></p:txBody></p:sld>`,
  }]);
}

function oversizedPptxText() {
  return makeZip([{
    name: 'ppt/slides/slide1.xml',
    content: `<p:sld><p:txBody><a:p><a:r><a:t>${'a'.repeat(MAX_PPTX_EXTRACTED_TEXT + 1)}</a:t></a:r></a:p></p:txBody></p:sld>`,
  }]);
}

test('extractDocumentText rejects DOCX with decompressed XML over 2 MB', async () => {
  await assert.rejects(
    () => extractDocumentText(oversizedDocxXml(), 'large.docx', DOCX_MIME),
    /DOCX document is too large/i
  );
});

test('extractDocumentText rejects DOCX with extracted text over 50 k characters', async () => {
  await assert.rejects(
    () => extractDocumentText(oversizedDocxText(), 'large-text.docx', DOCX_MIME),
    /DOCX extracted text exceeds maximum length/i
  );
});

test('extractDocxText rejects decompressed XML over 2 MB', async () => {
  await assert.rejects(() => extractDocxText(oversizedDocxXml()), /DOCX document is too large/i);
});

test('extractDocxText rejects extracted text over 50 k characters', async () => {
  await assert.rejects(
    () => extractDocxText(oversizedDocxText()),
    /DOCX extracted text exceeds maximum length/i
  );
});

// PPTX decompression limit tests
test('extractDocumentText rejects PPTX with decompressed slides over 2 MB', async () => {
  await assert.rejects(
    () => extractDocumentText(oversizedPptxXml(), 'large.pptx', PPTX_MIME),
    /PPTX slide exceeds 2 MB/i
  );
});

test('extractPptxText rejects decompressed slides over 2 MB', async () => {
  await assert.rejects(() => extractPptxText(oversizedPptxXml()), /PPTX slide exceeds 2 MB/i);
});

test('extractPptxText rejects extracted text over 50 k characters', async () => {
  await assert.rejects(
    () => extractPptxText(oversizedPptxText()),
    /PPTX extracted text exceeds maximum length/i
  );
});

// Handler format routing tests
test('handler routes PDF correctly', async () => {
  const { default: pdfExtractHandler } = await import('../index.js');
  // Test that the handler can process a PDF request
  // This is a basic smoke test - the full handler requires Appwrite context
  // Verify the extractDocumentText function routes PDF correctly
  const { extractDocumentText } = await import('../index.js');
  const pdfBuffer = fs.readFileSync('test/valid.pdf');
  const result = await extractDocumentText(pdfBuffer, 'test.pdf', 'application/pdf');
  assert.equal(typeof result, 'string');
});

test('handler routes DOCX correctly', async () => {
  const { extractDocumentText } = await import('../index.js');
  const docxBuffer = fs.readFileSync('test/valid.docx');
  const result = await extractDocumentText(docxBuffer, 'test.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(typeof result, 'string');
});

test('handler routes PPTX correctly', async () => {
  const { extractDocumentText } = await import('../index.js');
  const pptxBuffer = fs.readFileSync('test/valid.pptx');
  const result = await extractDocumentText(pptxBuffer, 'test.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  assert.equal(typeof result, 'string');
});

test('handler routes TXT correctly', async () => {
  const { extractDocumentText } = await import('../index.js');
  const txtBuffer = fs.readFileSync('test/valid.txt');
  const result = await extractDocumentText(txtBuffer, 'test.txt', 'text/plain');
  assert.equal(typeof result, 'string');
});

test('verifyMaterialBinding accepts matching fileId and bucketId', () => {
  const result = verifyMaterialBinding(
    { fileId: 'file-1', bucketId: 'course-materials' },
    'file-1',
    'course-materials'
  );
  assert.deepEqual(result, { fileId: 'file-1', bucketId: 'course-materials' });
});

test('verifyMaterialBinding rejects a missing or non-allowlisted bucket', () => {
  assert.throws(
    () => verifyMaterialBinding({ fileId: 'file-1' }, 'file-1', undefined),
    /storage bucket is invalid/i
  );
  assert.throws(
    () => verifyMaterialBinding({ fileId: 'file-1', bucketId: 'public' }, 'file-1', 'public'),
    /storage bucket is invalid/i
  );
});

test('verifyMaterialBinding rejects mismatched fileId', () => {
  assert.throws(
    () => verifyMaterialBinding({ fileId: 'file-1', bucketId: 'course-materials' }, 'file-2', 'course-materials'),
    /fileId does not match/i
  );
});

test('verifyMaterialBinding rejects mismatched bucketId', () => {
  assert.throws(
    () => verifyMaterialBinding({ fileId: 'file-1', bucketId: 'course-materials' }, 'file-1', 'other-bucket'),
    /bucketId does not match/i
  );
});

test('verifyMaterialBinding rejects a missing material document', () => {
  assert.throws(() => verifyMaterialBinding(null, 'file-1', 'course-materials'), /Course material not found/i);
});

test('resolveMaterialDocumentBucket supplies the allowlisted bucket for live rows without bucketId', () => {
  const resolved = resolveMaterialDocumentBucket({ $id: 'material-1', fileId: 'file-1' });
  assert.equal(resolved.bucketId, 'course-materials');
  assert.equal(resolved.fileId, 'file-1');
});

test('resolveMaterialDocumentBucket preserves an explicit bucketId for strict binding checks', () => {
  const material = { $id: 'material-1', fileId: 'file-1', bucketId: 'other-bucket' };
  assert.equal(resolveMaterialDocumentBucket(material), material);
  assert.throws(
    () => verifyMaterialBinding(resolveMaterialDocumentBucket(material), 'file-1', undefined),
    /storage bucket is invalid/i
  );
});
