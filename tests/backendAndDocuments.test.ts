// @vitest-environment node
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../server';
import { extractDocumentFromBuffer } from '../server/documents/extractor';
import { assertSafeOutboundUrl } from '../server/security/ssrfGuard';
import {
  OnlineVocabService,
  sanitizeSafeExternalMediaUrl,
} from '../server/vocab/OnlineVocabService';

function createMinimalValidPdfBuffer(text: string, pageCount = 1): Buffer {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET`;
  const kidRefs = Array.from({ length: pageCount }, (_, i) => `${3 + i} 0 R`).join(' ');
  const contentObjNum = 3 + pageCount;
  const fontObjNum = 4 + pageCount;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `2 0 obj\n<< /Type /Pages /Kids [${kidRefs}] /Count ${pageCount} >>\nendobj\n`,
  ];

  for (let i = 0; i < pageCount; i += 1) {
    objects.push(
      `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentObjNum} 0 R /Resources << /Font << /F1 ${fontObjNum} 0 R >> >> >>\nendobj\n`
    );
  }

  objects.push(
    `${contentObjNum} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`
  );
  objects.push(
    `${fontObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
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

async function createSampleXlsxBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Vocab');
  ws.addRow(['German', 'English']);
  ws.addRow(['das Wasser', 'Water']);
  ws.addRow(['die Anmeldung', 'Registration']);
  const arrBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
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

async function createAuthenticatedAgent(app: ReturnType<typeof createApp>) {
  const agent = request.agent(app);
  const sessRes = await agent.get('/api/session');
  expect(sessRes.status).toBe(200);
  expect(sessRes.body.sessionActive).toBe(true);
  expect(typeof sessRes.body.csrfToken).toBe('string');
  return { agent, csrfToken: sessRes.body.csrfToken as string };
}

describe('Express Backend, Keyless AI Status & Document Lab Endpoints', () => {
  it('returns keyless health, security headers, and rule-based AI availability status', async () => {
    const app = createApp();
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ ok: true, apiKeyRequired: false });
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['content-security-policy']).toContain('frame-ancestors');
    expect(health.headers['content-security-policy']).toContain('https://aistudio.google.com');
    expect(health.headers['x-request-id']).toBeTruthy();

    const aiStatus = await request(app).get('/api/ai/status');
    expect(aiStatus.status).toBe(200);
    expect(aiStatus.body.apiKeyRequired).toBe(false);
    expect(aiStatus.headers['x-csrf-token']).toBeTruthy();
    expect(
      aiStatus.body.providers.some(
        (p: { kind: string; available: boolean }) => p.kind === 'rule-based' && p.available
      )
    ).toBe(true);
  });

  it('extracts PDF, DOCX (including tables), XLSX, and PPTX with exact source references and grounded Q&A', async () => {
    const app = createApp();
    const { agent, csrfToken } = await createAuthenticatedAgent(app);

    // 1. PDF
    const pdfBuf = createMinimalValidPdfBuffer('Der Zug nach Hamburg startet pünktlich.');
    const pdfRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', pdfBuf, 'lesson.pdf');
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.body.document.metadata.unitLabel).toBe('pages');
    expect(pdfRes.body.document.cleanText).toContain('Page 1');
    expect(pdfRes.body.analysis.isAiGenerated).toBe(false);

    // 2. DOCX with table
    const docxBuf = await createSampleDocxBuffer();
    const docxRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', docxBuf, 'notes.docx');
    expect(docxRes.status).toBe(200);
    expect(docxRes.body.document.cleanText).toContain('Bahnhof | Train station');

    // Ask grounded Q&A on DOCX
    const askRes = await agent
      .post('/api/documents/ask')
      .set('X-CSRF-Token', csrfToken)
      .send({
        documentId: docxRes.body.document.metadata.id,
        question: 'Where is the Bahnhof?',
      });
    expect(askRes.status).toBe(200);
    expect(askRes.body.isAiGenerated).toBe(false);
    expect(askRes.body.citations.length).toBeGreaterThan(0);

    // Delete document session
    const delRes = await agent
      .delete(`/api/documents/${docxRes.body.document.metadata.id}`)
      .set('X-CSRF-Token', csrfToken);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    // 3. XLSX (ExcelJS)
    const xlsxBuf = await createSampleXlsxBuffer();
    const xlsxRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', xlsxBuf, 'vocab.xlsx');
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.body.document.cleanText).toContain('Sheet: Vocab');
    expect(xlsxRes.body.document.cleanText).toContain('die Anmeldung | Registration');

    // 4. PPTX
    const pptxBuf = await createSamplePptxBuffer();
    const pptxRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', pptxBuf, 'slides.pptx');
    expect(pptxRes.status).toBe(200);
    expect(pptxRes.body.document.metadata.unitCount).toBe(2);
    expect(pptxRes.body.document.cleanText).toContain('Slide 2');
  });

  it('enforces document session ownership, CSRF validation, and document/session expiration', async () => {
    const app = createApp({ documentTtlMs: 80 });
    const sessionA = await createAuthenticatedAgent(app);
    const sessionB = await createAuthenticatedAgent(app);

    const docxBuf = await createSampleDocxBuffer();
    const uploadRes = await sessionA.agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', sessionA.csrfToken)
      .attach('file', docxBuf, 'private-notes.docx');
    expect(uploadRes.status).toBe(200);
    const docId = uploadRes.body.document.metadata.id as string;

    // Missing session -> 401
    const unauthAsk = await request(app)
      .post('/api/documents/ask')
      .send({ documentId: docId, question: 'What is inside?' });
    expect(unauthAsk.status).toBe(401);

    // Missing CSRF token -> 403
    const noCsrfAsk = await sessionA.agent
      .post('/api/documents/ask')
      .send({ documentId: docId, question: 'What is inside?' });
    expect(noCsrfAsk.status).toBe(403);

    // Session B cannot query Session A's document -> 403
    const crossAsk = await sessionB.agent
      .post('/api/documents/ask')
      .set('X-CSRF-Token', sessionB.csrfToken)
      .send({ documentId: docId, question: 'What is inside?' });
    expect(crossAsk.status).toBe(403);

    // Session B cannot delete Session A's document -> 403
    const crossDel = await sessionB.agent
      .delete(`/api/documents/${docId}`)
      .set('X-CSRF-Token', sessionB.csrfToken);
    expect(crossDel.status).toBe(403);

    // Wait for document TTL expiry -> 404 when no fallbackDocument provided
    await new Promise((r) => setTimeout(r, 110));
    const expiredAsk = await sessionA.agent
      .post('/api/documents/ask')
      .set('X-CSRF-Token', sessionA.csrfToken)
      .send({ documentId: docId, question: 'Still there?' });
    expect(expiredAsk.status).toBe(404);

    // Expired session cookie is rejected
    const shortApp = createApp({ sessionTtlMs: 50 });
    const shortSession = await createAuthenticatedAgent(shortApp);
    await new Promise((r) => setTimeout(r, 70));
    const expiredSessRes = await shortSession.agent
      .post('/api/documents/ask')
      .set('X-CSRF-Token', shortSession.csrfToken)
      .send({ documentId: docId, question: 'Hello' });
    expect(expiredSessRes.status).toBe(401);
  });

  it('rejects missing files, spoofed signatures, ZIP traversal/bombs, oversized files, excessive PDF pages, and malformed fallbackDocument', async () => {
    const app = createApp({ rateLimitMax: 20, rateLimitWindowMs: 60_000 });
    const { agent, csrfToken } = await createAuthenticatedAgent(app);

    // Missing file
    const missing = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .field('targetLanguage', 'German');
    expect(missing.status).toBe(400);

    // Spoofed magic signature
    const fakePdf = Buffer.from('plain text posing as pdf', 'utf8');
    const spoofed = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', fakePdf, 'spoof.pdf');
    expect(spoofed.status).toBe(400);

    // Encrypted OOXML signature D0 CF 11 E0 A1 B1 1A E1
    const encryptedDocx = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]);
    const encRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', encryptedDocx, 'locked.docx');
    expect(encRes.status).toBe(422);
    expect(encRes.body.error).toMatch(/password|encrypted/i);

    // Zip path traversal archive entry rejected
    const traversalZip = new JSZip();
    traversalZip.file('../../evil.txt', 'bad');
    traversalZip.file('word/document.xml', '<w:document/>');
    const travBuf = await traversalZip.generateAsync({ type: 'nodebuffer' });
    const travRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', travBuf, 'traversal.docx');
    expect(travRes.status).toBe(422);
    expect(travRes.body.error).toMatch(/suspicious/i);

    // ZIP bomb simulation (> 120x compression expansion on > 1 MB XML)
    const bigRepeatedXml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${'A'.repeat(2_000_000)}</w:t></w:r></w:p></w:body></w:document>`;
    const bombZip = new JSZip();
    bombZip.file('word/document.xml', bigRepeatedXml);
    const bombBuf = await bombZip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });
    await expect(extractDocumentFromBuffer(bombBuf, 'bomb.docx', 'docx')).rejects.toThrow(
      /expansion ratio|exceeds/i
    );

    // Excessive PDF page count (> 120 pages)
    const manyPagesPdf = createMinimalValidPdfBuffer('Test page', 125);
    const pagesRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', manyPagesPdf, 'too-many-pages.pdf');
    expect(pagesRes.status).toBe(422);
    expect(pagesRes.body.error).toMatch(/120-page limit/i);

    // Oversized file upload (> 15 MB) -> 413
    const oversizedBuf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(15 * 1024 * 1024 + 64, 0x20)]);
    const overRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', oversizedBuf, 'huge.pdf');
    expect(overRes.status).toBe(413);

    // Malformed fallbackDocument rejected with 400
    const badFallback = await agent
      .post('/api/documents/ask')
      .set('X-CSRF-Token', csrfToken)
      .send({
        documentId: 'missing-doc-1234',
        question: 'Summarize this',
        fallbackDocument: {
          metadata: {
            id: 'missing-doc-1234',
            fileName: '../evil.pdf',
            fileType: 'exe',
            sizeBytes: 100,
            unitCount: 1,
            unitLabel: 'pages',
            wordCount: 2,
            charCount: 10,
            extractedAt: '2026-05-01T00:00:00Z',
            detectedLanguageHint: 'German',
          },
          cleanText: 'Hello world',
          chunks: [{ id: 'c0', index: 0, sourceRef: 'Page 1', text: 'Hello', wordCount: 1 }],
        },
      });
    expect(badFallback.status).toBe(400);
  });

  it('enforces differentiated rate limits with Retry-After, resets on expiration, blocks untrusted CORS, and enforces Content-Type', async () => {
    const app = createApp({ rateLimitMax: 2, rateLimitWindowMs: 120 });
    const { agent, csrfToken } = await createAuthenticatedAgent(app);

    // Untrusted cross-origin blocked
    const badCors = await request(app)
      .get('/api/vocab/status')
      .set('Origin', 'https://untrusted.attacker.test');
    expect(badCors.status).toBe(403);

    // Invalid Content-Type on JSON POST rejected with 415
    const wrongCt = await request(app)
      .post('/api/vocab/lookup')
      .set('Content-Type', 'text/plain')
      .send('raw body');
    expect(wrongCt.status).toBe(415);

    // Exhaust rate limit on /api/documents/analyze (max 2)
    await agent.post('/api/documents/analyze').set('X-CSRF-Token', csrfToken).attach('file', Buffer.from('bad'), 'a.pdf');
    await agent.post('/api/documents/analyze').set('X-CSRF-Token', csrfToken).attach('file', Buffer.from('bad'), 'a.pdf');
    const limited = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', Buffer.from('bad'), 'a.pdf');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);

    // Rate limit expires cleanly after window
    await new Promise((r) => setTimeout(r, 150));
    const afterWindow = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', Buffer.from('bad'), 'a.pdf');
    expect(afterWindow.status).toBe(400);
  });

  it('blocks SSRF metadata/private IPs and validates Public APIs catalog, countries, TTS, and fallback behavior', async () => {
    // SSRF guard checks
    await expect(
      assertSafeOutboundUrl('http://169.254.169.254/latest/meta-data/', { allowHttp: true })
    ).rejects.toThrow();
    await expect(
      assertSafeOutboundUrl('http://127.0.0.1:8080/admin', { allowHttp: true, allowLoopback: false })
    ).rejects.toThrow();
    await expect(
      assertSafeOutboundUrl('http://10.0.0.5/internal', { allowHttp: true })
    ).rejects.toThrow();
    await expect(
      assertSafeOutboundUrl('ftp://example.com/file', { allowHttp: true })
    ).rejects.toThrow();
    await expect(
      assertSafeOutboundUrl('https://user:pass@api.dictionaryapi.dev/', { allowHttp: false })
    ).rejects.toThrow();

    // Legitimate local AI loopback allowed ONLY when allowLoopback: true
    const localUrl = await assertSafeOutboundUrl('http://127.0.0.1:11434/api/chat', {
      allowHttp: true,
      allowLoopback: true,
    });
    expect(localUrl.hostname).toBe('127.0.0.1');

    // Public API routes
    const app = createApp();
    const statusRes = await request(app).get('/api/vocab/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.apiKeyRequired).toBe(false);

    const invalidLang = await request(app)
      .post('/api/vocab/lookup')
      .send({ query: 'book', languageId: 'xx' });
    expect(invalidLang.status).toBe(400);

    const emptyQuery = await request(app)
      .post('/api/vocab/lookup')
      .send({ query: '   ', languageId: 'ar' });
    expect(emptyQuery.status).toBe(400);

    const catalogRes = await request(app).get('/api/public-apis/catalog');
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.source).toContain('public-apis');
    expect(catalogRes.body.apis.length).toBeGreaterThanOrEqual(4);

    const countryRes = await request(app).get('/api/vocab/countries?lang=ar');
    expect(countryRes.status).toBe(200);
    expect(countryRes.body.languageId).toBe('ar');
    expect(countryRes.body.countries.length).toBeGreaterThan(0);

    const pingRes = await request(app).get('/api/public-apis/ping?provider=free-dict');
    expect(pingRes.status).toBe(200);
    expect(typeof pingRes.body.latencyMs).toBe('number');

    const badTtsEmpty = await request(app).get('/api/tts?text=&lang=ar');
    expect(badTtsEmpty.status).toBe(400);

    const badTtsLang = await request(app).get('/api/tts?text=hello&lang=invalid_xx');
    expect(badTtsLang.status).toBe(400);

    const ttsRes = await request(app).get(`/api/tts?text=${encodeURIComponent('بَا')}&lang=ar-SA`);
    expect([200, 503]).toContain(ttsRes.status);

    expect(sanitizeSafeExternalMediaUrl('https://api.dictionaryapi.dev/media/a.mp3')).toBe(
      'https://api.dictionaryapi.dev/media/a.mp3'
    );
    expect(sanitizeSafeExternalMediaUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeSafeExternalMediaUrl('http://127.0.0.1/secret.mp3')).toBeUndefined();
    expect(sanitizeSafeExternalMediaUrl('https://169.254.169.254/latest/meta-data')).toBeUndefined();

    const badTranslate = await request(app)
      .post('/api/vocab/translate-sentence')
      .send({ text: 'Hallo', from: 'en|http://evil', to: 'de' });
    expect(badTranslate.status).toBe(400);
  });

  it('handles malformed Public API responses and timeouts with safe offline fallback', async () => {
    const service = new OnlineVocabService();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response('{malformed json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      const lookupRes = await service.lookup('Bahnhof-fallback-check', 'de', 'to-english');
      expect(lookupRes.apiKeyRequired).toBe(false);
      expect(lookupRes.source).toBe('offline-local-fallback');
      expect(lookupRes.onlineUsed).toBe(false);

      const countries = await service.getLanguageCountries('de');
      expect(countries.length).toBeGreaterThan(0);
      expect(countries[0].name).toBeTruthy();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
