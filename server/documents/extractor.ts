import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import crypto from 'node:crypto';
import type { DocumentChunk, DocumentMetadata, ExtractedDocument } from '../ai/AIProvider.ts';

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
    if (buffer.trim()) {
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
  // OLE2 Compound File Binary signature D0 CF 11 E0 A1 B1 1A E1 is used by encrypted OOXML wrappers
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  );
}

async function extractPdfUnits(buffer: Buffer): Promise<{
  units: { sourceRef: string; text: string }[];
  unitCount: number;
}> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  try {
    const pdf = await loadingTask.promise;
    const units: { sourceRef: string; text: string }[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      const cleaned = cleanExtractedText(pageText);
      if (cleaned) {
        units.push({ sourceRef: `Page ${pageNum}`, text: cleaned });
      }
    }

    return { units, unitCount: pdf.numPages };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException' || /password|encrypted/i.test(message)) {
      throw new Error(
        'This PDF is password-protected or encrypted. Please remove the password protection and try again.'
      );
    }
    throw new Error('Could not parse this PDF file. Please verify it is a valid, uncorrupted PDF.');
  }
}

function extractTextFromParagraphXml(pXml: string): string {
  const textRuns = [...pXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) =>
    decodeXmlEntities(m[1])
  );
  return cleanExtractedText(textRuns.join(''));
}

async function extractDocxUnits(buffer: Buffer): Promise<{
  units: { sourceRef: string; text: string }[];
  unitCount: number;
}> {
  if (isEncryptedCFBOfficeBuffer(buffer)) {
    throw new Error(
      'This DOCX document appears to be password-protected or encrypted. Please unlock it before uploading.'
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('Invalid DOCX archive. Please upload a valid .docx file.');
  }

  if (zip.file('EncryptionInfo') || zip.file('EncryptedPackage')) {
    throw new Error(
      'This DOCX document is encrypted or password-protected. Please remove the password and try again.'
    );
  }

  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Invalid DOCX archive: missing word/document.xml');
  }

  const xml = await docFile.async('string');

  // Preserve table row/cell structure while extracting standalone paragraphs cleanly
  const blocks: string[] = [];
  const tablePlaceholders: string[] = [];
  const xmlWithTablesReplaced = xml.replace(/<w:tbl[\s\S]*?<\/w:tbl>/g, (tableXml) => {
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

function extractXlsxUnits(buffer: Buffer): {
  units: { sourceRef: string; text: string }[];
  unitCount: number;
} {
  if (isEncryptedCFBOfficeBuffer(buffer)) {
    throw new Error(
      'This Excel workbook appears to be password-protected or encrypted. Please unlock it before uploading.'
    );
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/password|encrypt/i.test(msg)) {
      throw new Error('This Excel file is password-protected. Please remove the password and try again.');
    }
    throw new Error('Invalid XLSX spreadsheet. Please upload a valid .xlsx file.');
  }

  const units: { sourceRef: string; text: string }[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
      header: 1,
      defval: '',
    });
    const lines = rows
      .map((row) =>
        row
          .map((cell) => String(cell ?? '').trim())
          .filter(Boolean)
          .join(' | ')
      )
      .filter(Boolean);

    if (lines.length > 0) {
      units.push({
        sourceRef: `Sheet: ${sheetName}`,
        text: lines.join('\n'),
      });
    }
  }

  return { units, unitCount: workbook.SheetNames.length };
}

async function extractPptxUnits(buffer: Buffer): Promise<{
  units: { sourceRef: string; text: string }[];
  unitCount: number;
}> {
  if (isEncryptedCFBOfficeBuffer(buffer)) {
    throw new Error(
      'This PowerPoint deck appears to be password-protected or encrypted. Please unlock it before uploading.'
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('Invalid PPTX archive. Please upload a valid .pptx file.');
  }

  if (zip.file('EncryptionInfo') || zip.file('EncryptedPackage')) {
    throw new Error(
      'This PowerPoint presentation is encrypted or password-protected. Please remove the password first.'
    );
  }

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

  const units: { sourceRef: string; text: string }[] = [];
  for (const slidePath of slidePaths) {
    const slideNum = slidePath.match(/slide(\d+)\.xml/)?.[1] ?? '?';
    const xml = await zip.file(slidePath)!.async('string');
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

export async function extractDocumentFromBuffer(
  buffer: Buffer,
  rawFileName: string,
  fileType: 'pdf' | 'docx' | 'xlsx' | 'pptx'
): Promise<ExtractedDocument> {
  const fileName = sanitizeFileName(rawFileName);
  let units: { sourceRef: string; text: string }[] = [];
  let unitCount = 0;
  let unitLabel: DocumentMetadata['unitLabel'] = 'pages';

  if (fileType === 'pdf') {
    const res = await extractPdfUnits(buffer);
    units = res.units;
    unitCount = res.unitCount;
    unitLabel = 'pages';
  } else if (fileType === 'docx') {
    const res = await extractDocxUnits(buffer);
    units = res.units;
    unitCount = res.unitCount;
    unitLabel = 'sections';
  } else if (fileType === 'xlsx') {
    const res = extractXlsxUnits(buffer);
    units = res.units;
    unitCount = res.unitCount;
    unitLabel = 'sheets';
  } else {
    const res = await extractPptxUnits(buffer);
    units = res.units;
    unitCount = res.unitCount;
    unitLabel = 'slides';
  }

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
