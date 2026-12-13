import {
  chunkClientTextUnits,
  cleanClientExtractedText,
  detectAndValidateFileMeta,
  detectClientLanguageHint,
  DocumentParsingError,
  sanitizeClientFileName,
  validateMagicSignature,
  type ClientExtractedDocument,
  type DocumentErrorCode,
  type DocumentWorkerStage,
} from '../utils/documentClientAnalysis';

interface WorkerParseRequest {
  type: 'PARSE_DOCUMENT';
  fileName: string;
  mimeType: string;
  buffer: ArrayBuffer;
}

const MAX_PDF_PAGES = 120;
const MAX_ARCHIVE_ENTRIES = 600;
const MAX_DECOMPRESSED_XML_BYTES = 25 * 1024 * 1024;

function postProgress(stage: DocumentWorkerStage, percent: number, message: string) {
  self.postMessage({ type: 'PROGRESS', stage, percent, message });
}

function postError(code: DocumentErrorCode, message: string) {
  self.postMessage({ type: 'ERROR', code, message });
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function isSuspiciousZipPath(entryName: string): boolean {
  if (!entryName || entryName.includes('\u0000')) return true;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(entryName)) return true;
  return entryName.split(/[/\\]/).some((p) => p === '..');
}

const DANGEROUS_ARCHIVE_ENTRY_PATTERNS = [
  /vbaproject\.bin$/i,
  /\.exe$/i,
  /\.dll$/i,
  /\.scr$/i,
  /\.js$/i,
  /\.vbs$/i,
  /\.ps1$/i,
  /\.bat$/i,
  /\.sh$/i,
];

function isDangerousArchiveEntry(entryName: string): boolean {
  const normalized = entryName.replace(/\\/g, '/').toLowerCase();
  return DANGEROUS_ARCHIVE_ENTRY_PATTERNS.some((rx) => rx.test(normalized));
}

function assertSafeOoxmlXml(xml: string, label: string): void {
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      `${label} contains rejected XML DOCTYPE or ENTITY declarations.`
    );
  }
}

async function parseOfficeZip(bytes: Uint8Array, label: 'DOCX' | 'XLSX' | 'PPTX') {
  const { default: JSZip } = await import('jszip');
  let zip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      `Invalid or corrupted ${label} archive. Please verify the file is undamaged.`
    );
  }

  if (zip.file('EncryptionInfo') || zip.file('EncryptedPackage')) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      `This ${label} document is encrypted or password-protected.`
    );
  }

  const entries = Object.values(zip.files);
  if (entries.length === 0 || entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      `${label} archive entry count is invalid or exceeds safe limits.`
    );
  }

  let declaredTotal = 0;
  for (const entry of entries) {
    if (isSuspiciousZipPath(entry.name)) {
      throw new DocumentParsingError(
        'CORRUPTED_FILE',
        `${label} archive contains unsafe entry paths.`
      );
    }
    if (!entry.dir && isDangerousArchiveEntry(entry.name)) {
      throw new DocumentParsingError(
        'CORRUPTED_FILE',
        `${label} archive contains a blocked macro or executable payload.`
      );
    }
    const internal = entry as unknown as { _data?: { uncompressedSize?: number } };
    const size = internal._data?.uncompressedSize;
    if (typeof size === 'number' && Number.isFinite(size) && size > 0) {
      declaredTotal += size;
    }
  }
  if (declaredTotal > MAX_DECOMPRESSED_XML_BYTES) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      `${label} uncompressed size exceeds safe 25 MB limit.`
    );
  }
  return zip;
}

async function extractPdfClient(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
    verbosity: 0,
  });

  let pdf: Awaited<typeof loadingTask.promise> | null = null;
  try {
    pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new DocumentParsingError(
        'CORRUPTED_FILE',
        `PDF page count (${pdf.numPages}) exceeds the safe ${MAX_PDF_PAGES}-page limit.`
      );
    }

    const units: { sourceRef: string; text: string }[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const pct = 30 + Math.round((pageNum / Math.max(1, pdf.numPages)) * 50);
      postProgress('extracting', pct, `Extracting PDF page ${pageNum} of ${pdf.numPages}...`);
      const page = await pdf.getPage(pageNum);
      try {
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        const cleaned = cleanClientExtractedText(pageText);
        if (cleaned) {
          units.push({ sourceRef: `Page ${pageNum}`, text: cleaned });
        }
      } finally {
        page.cleanup();
      }
    }
    return { units, unitCount: pdf.numPages, unitLabel: 'pages' as const };
  } catch (err) {
    if (err instanceof DocumentParsingError) throw err;
    const msg = err instanceof Error ? err.message : '';
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException' || /password|encrypted/i.test(msg)) {
      throw new DocumentParsingError(
        'CORRUPTED_FILE',
        'This PDF is password-protected or encrypted. Remove the password before uploading.'
      );
    }
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      'Could not parse this PDF file. Please verify it is a valid, uncorrupted PDF.'
    );
  } finally {
    await pdf?.destroy().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

async function extractDocxClient(bytes: Uint8Array) {
  const zip = await parseOfficeZip(bytes, 'DOCX');
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      'Invalid DOCX archive: missing word/document.xml.'
    );
  }
  postProgress('extracting', 55, 'Extracting Word paragraphs and tables...');
  const rawBytes = await docFile.async('uint8array');
  if (rawBytes.byteLength > MAX_DECOMPRESSED_XML_BYTES) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      'DOCX XML content exceeds safe 25 MB limit.'
    );
  }
  const xml = new TextDecoder('utf-8').decode(rawBytes);
  assertSafeOoxmlXml(xml, 'DOCX');
  const paragraphMatches = xml.match(/<w:p[\s\S]*?<\/w:p>/g) ?? [];
  const blocks: string[] = [];
  for (const pXml of paragraphMatches) {
    const runs = [...pXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) =>
      decodeXmlEntities(m[1])
    );
    const line = cleanClientExtractedText(runs.join(''));
    if (line) blocks.push(line);
  }
  const units: { sourceRef: string; text: string }[] = [];
  for (let i = 0; i < blocks.length; i += 8) {
    units.push({
      sourceRef: `Section ${Math.floor(i / 8) + 1}`,
      text: blocks.slice(i, i + 8).join('\n'),
    });
  }
  return { units, unitCount: Math.max(1, units.length), unitLabel: 'sections' as const };
}

async function extractXlsxClient(bytes: Uint8Array) {
  const zip = await parseOfficeZip(bytes, 'XLSX');
  for (const [entryName, file] of Object.entries(zip.files)) {
    if (file.dir || !entryName.toLowerCase().endsWith('.xml')) continue;
    const chunk = await file.async('uint8array');
    if (chunk.byteLength > MAX_DECOMPRESSED_XML_BYTES) {
      throw new DocumentParsingError('CORRUPTED_FILE', 'XLSX XML entry exceeds safe 25 MB limit.');
    }
    assertSafeOoxmlXml(new TextDecoder('utf-8').decode(chunk), 'XLSX');
  }
  postProgress('extracting', 50, 'Loading Excel worksheets in worker...');
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  try {
    const xlsxBuffer = new Uint8Array(bytes.byteLength);
    xlsxBuffer.set(bytes);
    await workbook.xlsx.load(xlsxBuffer.buffer);
  } catch {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      'Invalid or encrypted XLSX spreadsheet. Please verify the file.'
    );
  }
  if (workbook.worksheets.length === 0) {
    throw new DocumentParsingError(
      'EMPTY_DOCUMENT',
      'This Excel workbook contains zero worksheets.'
    );
  }

  const units: { sourceRef: string; text: string }[] = [];
  for (const ws of workbook.worksheets.slice(0, 50)) {
    const lines: string[] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      if (lines.length >= 10000) return;
      const cells: string[] = [];
      const limit = Math.min(row.cellCount || 100, 100);
      for (let col = 1; col <= limit; col += 1) {
        const v = row.getCell(col).value;
        if (v === null || v === undefined) continue;
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          const s = String(v).trim();
          if (s) cells.push(s);
        } else if (typeof v === 'object' && 'result' in v && v.result !== undefined) {
          cells.push(String(v.result).trim());
        } else if (typeof v === 'object' && 'text' in v && typeof v.text === 'string') {
          cells.push(v.text.trim());
        }
      }
      if (cells.length > 0) lines.push(cells.join(' | '));
    });
    if (lines.length > 0) {
      units.push({ sourceRef: `Sheet: ${ws.name}`, text: lines.join('\n') });
    }
  }
  return { units, unitCount: workbook.worksheets.length, unitLabel: 'sheets' as const };
}

async function extractPptxClient(bytes: Uint8Array) {
  const zip = await parseOfficeZip(bytes, 'PPTX');
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      const numB = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      return numA - numB;
    });

  if (slidePaths.length === 0) {
    throw new DocumentParsingError(
      'EMPTY_DOCUMENT',
      'Invalid PPTX archive: no slides with text found.'
    );
  }

  const units: { sourceRef: string; text: string }[] = [];
  for (let i = 0; i < slidePaths.length; i += 1) {
    const slidePath = slidePaths[i];
    const pct = 35 + Math.round(((i + 1) / slidePaths.length) * 45);
    postProgress('extracting', pct, `Extracting Slide ${i + 1} of ${slidePaths.length}...`);
    const slideNum = slidePath.match(/slide(\d+)\.xml/)?.[1] ?? String(i + 1);
    const rawBytes = await zip.file(slidePath)!.async('uint8array');
    const xml = new TextDecoder('utf-8').decode(rawBytes);
    assertSafeOoxmlXml(xml, 'PPTX');
    const runs = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) =>
      decodeXmlEntities(m[1])
    );
    const cleaned = cleanClientExtractedText(runs.join(' '));
    if (cleaned) {
      units.push({ sourceRef: `Slide ${slideNum}`, text: cleaned });
    }
  }
  return { units, unitCount: slidePaths.length, unitLabel: 'slides' as const };
}

self.onmessage = async (event: MessageEvent<WorkerParseRequest>) => {
  const payload = event.data;
  if (!payload || payload.type !== 'PARSE_DOCUMENT') return;

  let bytes: Uint8Array | null = null;
  try {
    postProgress('validating', 15, 'Validating file format and magic-byte header...');
    const safeName = sanitizeClientFileName(payload.fileName);
    const fileType = detectAndValidateFileMeta(safeName, payload.mimeType);
    bytes = new Uint8Array(payload.buffer);
    validateMagicSignature(bytes, fileType);

    postProgress('extracting', 30, `Loading ${fileType.toUpperCase()} parser in background worker...`);
    const extracted =
      fileType === 'pdf'
        ? await extractPdfClient(bytes)
        : fileType === 'docx'
        ? await extractDocxClient(bytes)
        : fileType === 'xlsx'
        ? await extractXlsxClient(bytes)
        : await extractPptxClient(bytes);

    postProgress('indexing', 92, 'Chunking text and building search index...');
    const cleanText = cleanClientExtractedText(
      extracted.units.map((u) => `[${u.sourceRef}]\n${u.text}`).join('\n\n')
    );

    if (!cleanText) {
      throw new DocumentParsingError(
        'EMPTY_DOCUMENT',
        'No extractable text was found in this document. Scanned image-only PDFs require OCR.'
      );
    }

    const chunks = chunkClientTextUnits(extracted.units);
    const wordCount = cleanText.split(/\s+/).filter(Boolean).length;
    const docId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const document: ClientExtractedDocument = {
      metadata: {
        id: docId,
        fileName: safeName,
        fileType,
        sizeBytes: bytes.byteLength,
        unitCount: extracted.unitCount,
        unitLabel: extracted.unitLabel,
        wordCount,
        charCount: cleanText.length,
        extractedAt: new Date().toISOString(),
        detectedLanguageHint: detectClientLanguageHint(cleanText),
      },
      cleanText,
      chunks,
    };

    bytes = null;
    postProgress('indexing', 100, 'Document ready');
    self.postMessage({ type: 'COMPLETE', document });
  } catch (err) {
    bytes = null;
    if (err instanceof DocumentParsingError) {
      postError(err.code, err.message);
      return;
    }
    postError(
      'CORRUPTED_FILE',
      err instanceof Error ? err.message : 'Unexpected document parsing error.'
    );
  }
};
