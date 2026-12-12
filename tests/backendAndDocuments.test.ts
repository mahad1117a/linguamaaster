// @vitest-environment node
import JSZip from 'jszip';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { createApp } from '../server';

function createMinimalValidPdfBuffer(text: string): Buffer {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

async function createSampleDocxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>Der Bahnhof in Berlin ist modern und groß.</w:t></w:r></w:p>
        <w:tbl>
          <w:tr>
            <w:tc><w:p><w:r><w:t>Bahnhof</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>Train station</w:t></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>
      </w:body>
    </w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

function createSampleXlsxBuffer(): Buffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['German', 'English'],
    ['das Wasser', 'Water'],
    ['die Anmeldung', 'Registration'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Vocab');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

async function createSamplePptxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    '<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Willkommen in Deutschland</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
  );
  zip.file(
    'ppt/slides/slide2.xml',
    '<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Wichtige Vokabeln für den Termin.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('Express Backend, Keyless AI Status & Document Lab Endpoints', () => {
  it('returns keyless health and rule-based AI availability status', async () => {
    const app = createApp();
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ ok: true, apiKeyRequired: false });

    const aiStatus = await request(app).get('/api/ai/status');
    expect(aiStatus.status).toBe(200);
    expect(aiStatus.body.apiKeyRequired).toBe(false);
    expect(aiStatus.body.providers.some((p: { kind: string; available: boolean }) => p.kind === 'rule-based' && p.available)).toBe(true);
  });

  it('extracts PDF, DOCX (including tables), XLSX, and PPTX with exact source references and grounded Q&A', async () => {
    const app = createApp();

    // 1. PDF
    const pdfBuf = createMinimalValidPdfBuffer('Der Zug nach Hamburg startet pünktlich.');
    const pdfRes = await request(app)
      .post('/api/documents/analyze')
      .attach('file', pdfBuf, 'lesson.pdf');
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.body.document.metadata.unitLabel).toBe('pages');
    expect(pdfRes.body.document.cleanText).toContain('Page 1');
    expect(pdfRes.body.analysis.isAiGenerated).toBe(false);

    // 2. DOCX with table
    const docxBuf = await createSampleDocxBuffer();
    const docxRes = await request(app)
      .post('/api/documents/analyze')
      .attach('file', docxBuf, 'notes.docx');
    expect(docxRes.status).toBe(200);
    expect(docxRes.body.document.cleanText).toContain('Bahnhof | Train station');

    // Ask grounded Q&A on DOCX
    const askRes = await request(app)
      .post('/api/documents/ask')
      .send({
        documentId: docxRes.body.document.metadata.id,
        question: 'Where is the Bahnhof?',
      });
    expect(askRes.status).toBe(200);
    expect(askRes.body.isAiGenerated).toBe(false);
    expect(askRes.body.citations.length).toBeGreaterThan(0);

    // Delete document session
    const delRes = await request(app).delete(`/api/documents/${docxRes.body.document.metadata.id}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    // 3. XLSX
    const xlsxBuf = createSampleXlsxBuffer();
    const xlsxRes = await request(app)
      .post('/api/documents/analyze')
      .attach('file', xlsxBuf, 'vocab.xlsx');
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.body.document.cleanText).toContain('Sheet: Vocab');
    expect(xlsxRes.body.document.cleanText).toContain('die Anmeldung | Registration');

    // 4. PPTX
    const pptxBuf = await createSamplePptxBuffer();
    const pptxRes = await request(app)
      .post('/api/documents/analyze')
      .attach('file', pptxBuf, 'slides.pptx');
    expect(pptxRes.status).toBe(200);
    expect(pptxRes.body.document.metadata.unitCount).toBe(2);
    expect(pptxRes.body.document.cleanText).toContain('Slide 2');
  });

  it('rejects missing files, spoofed magic signatures, encrypted OOXML, and enforces rate limits', async () => {
    const app = createApp({ rateLimitMax: 4, rateLimitWindowMs: 60_000 });

    const missing = await request(app).post('/api/documents/analyze');
    expect(missing.status).toBe(400);

    const fakePdf = Buffer.from('plain text posing as pdf', 'utf8');
    const spoofed = await request(app)
      .post('/api/documents/analyze')
      .attach('file', fakePdf, 'spoof.pdf');
    expect(spoofed.status).toBe(400);

    // Simulated CFB encrypted OOXML signature D0 CF 11 E0 A1 B1 1A E1
    const encryptedDocx = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]);
    const encRes = await request(app)
      .post('/api/documents/analyze')
      .attach('file', encryptedDocx, 'locked.docx');
    expect(encRes.status).toBe(422);
    expect(encRes.body.error).toMatch(/password|encrypted/i);

    // Next 2 requests push over rateLimitMax = 4
    await request(app).post('/api/documents/analyze');
    const limited = await request(app).post('/api/documents/analyze');
    expect(limited.status).toBe(429);
  });

  it('serves keyless live vocabulary lookup status and handles lookup validation cleanly', async () => {
    const app = createApp();

    const statusRes = await request(app).get('/api/vocab/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.apiKeyRequired).toBe(false);
    expect(Array.isArray(statusRes.body.providers)).toBe(true);

    const invalidLang = await request(app)
      .post('/api/vocab/lookup')
      .send({ query: 'book', languageId: 'xx' });
    expect(invalidLang.status).toBe(400);

    const emptyQuery = await request(app)
      .post('/api/vocab/lookup')
      .send({ query: '   ', languageId: 'ar' });
    expect(emptyQuery.status).toBe(400);
  });

  it('serves Public APIs catalog, countries cultural data, and sentence translation endpoints', async () => {
    const app = createApp();

    const catalogRes = await request(app).get('/api/public-apis/catalog');
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.source).toContain('public-apis');
    expect(Array.isArray(catalogRes.body.apis)).toBe(true);
    expect(catalogRes.body.apis.length).toBeGreaterThanOrEqual(4);

    const countryRes = await request(app).get('/api/vocab/countries?lang=ar');
    expect(countryRes.status).toBe(200);
    expect(countryRes.body.languageId).toBe('ar');
    expect(Array.isArray(countryRes.body.countries)).toBe(true);
    expect(countryRes.body.countries.length).toBeGreaterThan(0);
    expect(countryRes.body.countries[0].capital).toBeDefined();

    const pingRes = await request(app).get('/api/public-apis/ping?provider=free-dict');
    expect(pingRes.status).toBe(200);
    expect(typeof pingRes.body.latencyMs).toBe('number');

    const badTtsEmpty = await request(app).get('/api/tts?text=&lang=ar');
    expect(badTtsEmpty.status).toBe(400);

    const badTtsLang = await request(app).get('/api/tts?text=hello&lang=invalid_xx');
    expect(badTtsLang.status).toBe(400);

    const ttsRes = await request(app).get(`/api/tts?text=${encodeURIComponent('بَا')}&lang=ar-SA`);
    expect([200, 503]).toContain(ttsRes.status);
    if (ttsRes.status === 200) {
      expect(ttsRes.headers['content-type']).toContain('audio/mpeg');
    }
  });
});
