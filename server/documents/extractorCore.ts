import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type { DocumentChunk, DocumentMetadata, ExtractedDocument } from '../ai/AIProvider.ts';

export const MAX_PDF_PAGES = 120;
export const MAX_ARCHIVE_ENTRIES = 600;
export const MAX_DECOMPRESSED_XML_BYTES = 25 * 1024 * 1024;
export const MAX_EXTRACTION_MS = 15_000;
export const MAX_CHUNKS = 250;
export const MAX_ZIP_EXPANSION_RATIO = 120;

export interface ExtractionCoreOptions {
  signal?: AbortSignal;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const reason = signal.reason;
    if (reason instanceof Error) {
      throw reason;
    }
    throw new Error('Document parsing was aborted due to timeout or cancellation.');
  }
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

export function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'document';
  const cleaned = base.replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '_').trim();
  return cleaned.slice(0, 140) || 'document';
}

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function detectLanguageHint(text: string): string {
  const sample = text.slice(0, 2000).toLowerCase();
  if (/[\u0600-\u06FF]/.test(sample)) {
    return /[ٹڈڑںےہ]/.test(sample) ? 'Urdu / Arabic Script' : 'Arabic';
  }
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) return 'Japanese';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'Korean';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'Chinese';
  if (/[\u0400-\u04FF]/.test(sample)) return 'Russian';
  if (/\b(der|die|das|und|ist|ein|eine|nicht|mit|für|auf)\b/.test(sample) || /[äöüß]/.test(sample)) {
    return 'German';
  }
  if (/\b(le|la|les|et|est|une|dans|pour|avec|vous)\b/.test(sample)) return 'French';
  if (/\b(el|la|los|las|es|una|para|con|por|que)\b/.test(sample)) return 'Spanish';
  return 'English / Mixed';
}

function chunkTextUnits(
  units: { sourceRef: string; text: string }[],
  maxChunkChars = 750
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let index = 0;

  for (const unit of units) {
    if (chunks.length >= MAX_CHUNKS) break;
    const cleaned = cleanExtractedText(unit.text);
    if (!cleaned) continue;

    if (cleaned.length <= maxChunkChars) {
      chunks.push({
        id: `chunk-${index}`,
        index,
        sourceRef: unit.sourceRef,
        text: cleaned,
        wordCount: cleaned.split(/\s+/).filter(Boolean).length,
      });
      index += 1;
      continue;
    }

    const sentences = cleaned.split(/(?<=[.!?۔\n])\s+/);
    let buffer = '';
    for (const sentence of sentences) {
      if (chunks.length >= MAX_CHUNKS) break;
      if ((buffer + ' ' + sentence).trim().length > maxChunkChars && buffer.trim().length > 0) {
        const chunkBody = buffer.trim();
        chunks.push({
          id: `chunk-${index}`,
          index,
          sourceRef: unit.sourceRef,
          text: chunkBody,
          wordCount: chunkBody.split(/\s+/).filter(Boolean).length,
        });
        index += 1;
        buffer = sentence;
      } else {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      }
    }
    if (buffer.trim() && chunks.length < MAX_CHUNKS) {
      const chunkBody = buffer.trim();
      chunks.push({
        id: `chunk-${index}`,
        index,
        sourceRef: unit.sourceRef,
        text: chunkBody,
        wordCount: chunkBody.split(/\s+/).filter(Boolean).length,
      });
      index += 1;
    }
  }

  return chunks;
}

function isEncryptedCFBOfficeBuffer(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  );
}

function isSuspiciousZipEntryPath(entryName: string): boolean {
  if (!entryName || entryName.includes('\u0000')) return true;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(entryName)) return true;
  const parts = entryName.split(/[/\\]/);
  return parts.some((p) => p === '..');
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

function assertSafeOoxmlXml(xml: string, contextLabel: string): void {
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) {
    throw new Error(
      `Invalid ${contextLabel}: XXE DOCTYPE/ENTITY declarations in XML payloads are rejected.`
    );
  }
}

async function validateAndLoadOfficeZip(
  buffer: Buffer,
  formatLabel: 'DOCX' | 'XLSX' | 'PPTX',
  signal?: AbortSignal
): Promise<JSZip> {
  throwIfAborted(signal);
  if (isEncryptedCFBOfficeBuffer(buffer)) {
    throw new Error(
      `This ${formatLabel} document appears to be password-protected or encrypted. Please unlock it before uploading.`
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error(`Invalid ${formatLabel} archive. Please upload a valid file.`);
  }
  throwIfAborted(signal);

  if (zip.file('EncryptionInfo') || zip.file('EncryptedPackage')) {
    throw new Error(
      `This ${formatLabel} document is encrypted or password-protected. Please remove the password and try again.`
    );
  }

  const entries = Object.values(zip.files);
  if (entries.length === 0) {
    throw new Error(`Invalid ${formatLabel} archive: archive contains no entries.`);
  }
  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new Error(
      `Invalid ${formatLabel} archive: exceeds safe limit of ${MAX_ARCHIVE_ENTRIES} archive entries.`
    );
  }

  let declaredUncompressedTotal = 0;
  for (const entry of entries) {
    if (isSuspiciousZipEntryPath(entry.name)) {
      throw new Error(`Invalid ${formatLabel} archive: suspicious entry path rejected.`);
    }
    if (!entry.dir && isDangerousArchiveEntry(entry.name)) {
      throw new Error(
        `Invalid ${formatLabel} archive: embedded macro or executable payload rejected (${sanitizeFileName(entry.name)}).`
      );
    }
    const internal = entry as unknown as { _data?: { uncompressedSize?: number } };
    const uSize = internal._data?.uncompressedSize;
    if (typeof uSize === 'number' && Number.isFinite(uSize) && uSize > 0) {
      declaredUncompressedTotal += uSize;
    }
  }

  if (declaredUncompressedTotal > MAX_DECOMPRESSED_XML_BYTES) {
    throw new Error(
      `Invalid ${formatLabel} archive: uncompressed size exceeds safe 25 MB limit.`
    );
  }

  const compressedLen = Math.max(1, buffer.byteLength);
  if (
    declaredUncompressedTotal > 1024 * 1024 &&
    declaredUncompressedTotal / compressedLen > MAX_ZIP_EXPANSION_RATIO
  ) {
    throw new Error(
      `Invalid ${formatLabel} archive: suspicious ZIP expansion ratio rejected.`
    );
  }

  return zip;
}

async function extractPdfUnits(
  buffer: Buffer,
  signal?: AbortSignal
): Promise<{
  units: { sourceRef: string; text: string }[];
  unitCount: number;
}> {
  throwIfAborted(signal);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  throwIfAborted(signal);

  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
    verbosity: 0,
  });

  let pdf: Awaited<typeof loadingTask.promise> | null = null;
  try {
    pdf = await loadingTask.promise;
    throwIfAborted(signal);
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(
        `PDF page count (${pdf.numPages}) exceeds the safe ${MAX_PDF_PAGES}-page limit.`
      );
    }

    const units: { sourceRef: string; text: string }[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      throwIfAborted(signal);
      const page = await pdf.getPage(pageNum);
      try {
        throwIfAborted(signal);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        const cleaned = cleanExtractedText(pageText);
        if (cleaned) {
          units.push({ sourceRef: `Page ${pageNum}`, text: cleaned });
        }
      } finally {
        page.cleanup();
      }
    }

    return { units, unitCount: pdf.numPages };
  } catch (err) {
    if (signal?.aborted) {
      throw new Error('Document parsing timed out. Please try a smaller or simpler file.');
    }
    const message = err instanceof Error ? err.message : String(err);
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException' || /password|encrypted/i.test(message)) {
      throw new Error(
        'This PDF is password-protected or encrypted. Please remove the password protection and try again.'
      );
    }
    if (/exceeds the safe \d+-page limit/i.test(message)) {
      throw new Error(message);
    }
    throw new Error('Could not parse this PDF file. Please verify it is a valid, uncorrupted PDF.');
  } finally {
    await pdf?.destroy().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

function extractTextFromParagraphXml(pXml: string): string {
  const textRuns = [...pXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) =>
    decodeXmlEntities(m[1])
  );
  return cleanExtractedText(textRuns.join(''));
}

async function extractDocxUnits(
  buffer: Buffer,
  signal?: AbortSignal
): Promise<{
  units: { sourceRef: string; text: string }[];
  unitCount: number;
}> {
  const zip = await validateAndLoadOfficeZip(buffer, 'DOCX', signal);

  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Invalid DOCX archive: missing word/document.xml');
  }

  const rawBytes = await docFile.async('uint8array');
  throwIfAborted(signal);
  if (rawBytes.byteLength > MAX_DECOMPRESSED_XML_BYTES) {
    throw new Error('Invalid DOCX archive: decompressed XML content exceeds safe 25 MB limit.');
  }
  const xml = new TextDecoder('utf-8').decode(rawBytes);
  assertSafeOoxmlXml(xml, 'DOCX');

  const blocks: string[] = [];
  const tablePlaceholders: string[] = [];
  const xmlWithTablesReplaced = xml.replace(/<w:tbl[\s\S]*?<\/w:tbl>/g, (tableXml) => {
    throwIfAborted(signal);
    const rows = tableXml.match(/<w:tr[\s\S]*?<\/w:tr>/g) ?? [];
    const formattedRows: string[] = [];
    for (const rowXml of rows) {
      const cells = rowXml.match(/<w:tc[\s\S]*?<\/w:tc>/g) ?? [];
      const cellTexts = cells
        .map((cellXml) => {
          const ps = cellXml.match(/<w:p[\s\S]*?<\/w:p>/g) ?? [];
          return ps.map(extractTextFromParagraphXml).filter(Boolean).join(' ');
        })
        .filter(Boolean);
      if (cellTexts.length > 0) {
        formattedRows.push(cellTexts.join(' | '));
      }
    }
    const token = `__LINGUA_TBL_${tablePlaceholders.length}__`;
    tablePlaceholders.push(formattedRows.join('\n'));
    return `<w:p><w:r><w:t>${token}</w:t></w:r></w:p>`;
  });

  const paragraphMatches = xmlWithTablesReplaced.match(/<w:p[\s\S]*?<\/w:p>/g) ?? [];
  for (const pXml of paragraphMatches) {
    throwIfAborted(signal);
    const joined = extractTextFromParagraphXml(pXml);
    if (!joined) continue;
    const tblMatch = joined.match(/^__LINGUA_TBL_(\d+)__$/);
    if (tblMatch) {
      const tableText = tablePlaceholders[Number(tblMatch[1])];
      if (tableText) blocks.push(tableText);
    } else {
      blocks.push(joined);
    }
  }

  const units: { sourceRef: string; text: string }[] = [];
  const sectionSize = 8;
  for (let i = 0; i < blocks.length; i += sectionSize) {
    const sectionIndex = Math.floor(i / sectionSize) + 1;
    units.push({
      sourceRef: `Section ${sectionIndex}`,
      text: blocks.slice(i, i + sectionSize).join('\n'),
    });
  }

  return { units, unitCount: Math.max(1, units.length) };
}

function readSafeExcelCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('')
        .trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
  }
  return '';
}

async function extractXlsxUnits(
  buffer: Buffer,
  signal?: AbortSignal
): Promise<{
  units: { sourceRef: string; text: string }[];
  unitCount: number;
}> {
  const zip = await validateAndLoadOfficeZip(buffer, 'XLSX', signal);

  let xmlByteSum = 0;
  for (const [entryName, file] of Object.entries(zip.files)) {
    throwIfAborted(signal);
    if (file.dir || !entryName.toLowerCase().endsWith('.xml')) continue;
    const chunk = await file.async('uint8array');
    xmlByteSum += chunk.byteLength;
    if (xmlByteSum > MAX_DECOMPRESSED_XML_BYTES) {
      throw new Error('Invalid XLSX archive: decompressed XML exceeds safe 25 MB limit.');
    }
    const xmlStr = new TextDecoder('utf-8').decode(chunk);
    assertSafeOoxmlXml(xmlStr, 'XLSX');
  }

  throwIfAborted(signal);
  // Workbook.xlsx.load reads purely in-memory from Buffer without creating temp files
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/password|encrypt/i.test(msg)) {
      throw new Error(
        'This Excel file is password-protected. Please remove the password and try again.'
      );
    }
    throw new Error('Invalid XLSX spreadsheet. Please upload a valid .xlsx file.');
  }
  throwIfAborted(signal);

  if (workbook.worksheets.length === 0) {
    throw new Error('Invalid XLSX spreadsheet: workbook contains no worksheets.');
  }

  const units: { sourceRef: string; text: string }[] = [];
  const MAX_SHEETS = 50;
  const MAX_ROWS_PER_SHEET = 10_000;
  const MAX_COLS_PER_ROW = 100;

  for (const worksheet of workbook.worksheets.slice(0, MAX_SHEETS)) {
    throwIfAborted(signal);
    const lines: string[] = [];
    let rowsRead = 0;

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      throwIfAborted(signal);
      if (rowNumber > MAX_ROWS_PER_SHEET || rowsRead >= MAX_ROWS_PER_SHEET) return;
      rowsRead += 1;

      const cellTexts: string[] = [];
      const colLimit = Math.min(row.cellCount || MAX_COLS_PER_ROW, MAX_COLS_PER_ROW);
      for (let colIdx = 1; colIdx <= colLimit; colIdx += 1) {
        const text = readSafeExcelCellText(row.getCell(colIdx));
        if (text) cellTexts.push(text);
      }
      if (cellTexts.length > 0) {
        lines.push(cellTexts.join(' | '));
      }
    });

    if (lines.length > 0) {
      units.push({
        sourceRef: `Sheet: ${worksheet.name}`,
        text: lines.join('\n'),
      });
    }
  }

  return { units, unitCount: workbook.worksheets.length };
}

async function extractPptxUnits(
  buffer: Buffer,
  signal?: AbortSignal
): Promise<{
  units: { sourceRef: string; text: string }[];
  unitCount: number;
}> {
  const zip = await validateAndLoadOfficeZip(buffer, 'PPTX', signal);

  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      const numB = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      return numA - numB;
    });

  if (slidePaths.length === 0) {
    throw new Error('Invalid PPTX archive: no slides found');
  }
  if (slidePaths.length > 250) {
    throw new Error('Invalid PPTX archive: exceeds safe 250-slide limit.');
  }

  let totalSlideBytes = 0;
  const units: { sourceRef: string; text: string }[] = [];
  for (const slidePath of slidePaths) {
    throwIfAborted(signal);
    const slideNum = slidePath.match(/slide(\d+)\.xml/)?.[1] ?? '?';
    const rawBytes = await zip.file(slidePath)!.async('uint8array');
    totalSlideBytes += rawBytes.byteLength;
    if (totalSlideBytes > MAX_DECOMPRESSED_XML_BYTES) {
      throw new Error('Invalid PPTX archive: decompressed XML content exceeds safe 25 MB limit.');
    }
    const xml = new TextDecoder('utf-8').decode(rawBytes);
    assertSafeOoxmlXml(xml, 'PPTX');
    const textRuns = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) =>
      decodeXmlEntities(m[1])
    );
    const cleaned = cleanExtractedText(textRuns.join(' '));
    if (cleaned) {
      units.push({
        sourceRef: `Slide ${slideNum}`,
        text: cleaned,
      });
    }
  }

  return { units, unitCount: slidePaths.length };
}

export async function extractDocumentCore(
  buffer: Buffer,
  rawFileName: string,
  fileType: 'pdf' | 'docx' | 'xlsx' | 'pptx',
  options: ExtractionCoreOptions = {}
): Promise<ExtractedDocument> {
  const { signal } = options;
  throwIfAborted(signal);
  const fileName = sanitizeFileName(rawFileName);

  let extractionResult: {
    units: { sourceRef: string; text: string }[];
    unitCount: number;
    unitLabel: DocumentMetadata['unitLabel'];
  };

  if (fileType === 'pdf') {
    const res = await extractPdfUnits(buffer, signal);
    extractionResult = { ...res, unitLabel: 'pages' };
  } else if (fileType === 'docx') {
    const res = await extractDocxUnits(buffer, signal);
    extractionResult = { ...res, unitLabel: 'sections' };
  } else if (fileType === 'xlsx') {
    const res = await extractXlsxUnits(buffer, signal);
    extractionResult = { ...res, unitLabel: 'sheets' };
  } else {
    const res = await extractPptxUnits(buffer, signal);
    extractionResult = { ...res, unitLabel: 'slides' };
  }

  throwIfAborted(signal);
  const { units, unitCount, unitLabel } = extractionResult;

  const cleanText = cleanExtractedText(
    units.map((u) => `[${u.sourceRef}]\n${u.text}`).join('\n\n')
  );
  const chunks = chunkTextUnits(units);
  const wordCount = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 0;

  const metadata: DocumentMetadata = {
    id: crypto.randomUUID(),
    fileName,
    fileType,
    sizeBytes: buffer.byteLength,
    unitCount,
    unitLabel,
    wordCount,
    charCount: cleanText.length,
    extractedAt: new Date().toISOString(),
    detectedLanguageHint: detectLanguageHint(cleanText),
  };

  return { metadata, cleanText, chunks };
}
