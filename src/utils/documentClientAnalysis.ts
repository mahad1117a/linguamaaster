export type DocumentFileType = 'pdf' | 'docx' | 'xlsx' | 'pptx';
export type DocumentErrorCode = 'UNSUPPORTED_FORMAT' | 'CORRUPTED_FILE' | 'EMPTY_DOCUMENT';
export type DocumentWorkerStage = 'validating' | 'extracting' | 'indexing';

export interface ClientDocumentChunk {
  id: string;
  index: number;
  sourceRef: string;
  text: string;
  wordCount: number;
}

export interface ClientExtractedDocument {
  metadata: {
    id: string;
    fileName: string;
    fileType: DocumentFileType;
    sizeBytes: number;
    unitCount: number;
    unitLabel: 'pages' | 'sections' | 'sheets' | 'slides';
    wordCount: number;
    charCount: number;
    extractedAt: string;
    detectedLanguageHint: string;
  };
  cleanText: string;
  chunks: ClientDocumentChunk[];
}

export interface ClientFlashcardSuggestion {
  id: string;
  term: string;
  meaningEn: string;
  meaningUr: string;
  contextSentence: string;
  sourceRef: string;
  partOfSpeech: string;
}

export interface ClientDocumentAnalysisOutput {
  provenance: 'rule-based' | 'local-ai' | 'public-ai';
  isAiGenerated: boolean;
  providerLabel: string;
  fallbackNotice?: string;
  summary: string[];
  keywords: { term: string; score: number; frequency: number }[];
  vocabulary: ClientFlashcardSuggestion[];
  exercises: {
    id: string;
    type: 'cloze' | 'comprehension';
    question: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    sourceRef: string;
  }[];
}

export interface ClientDocumentAskOutput {
  provenance: 'rule-based' | 'local-ai' | 'public-ai';
  isAiGenerated: boolean;
  providerLabel: string;
  fallbackNotice?: string;
  answer: string;
  citations: { sourceRef: string; excerpt: string; relevance: number }[];
}

export class DocumentParsingError extends Error {
  readonly code: DocumentErrorCode;

  constructor(code: DocumentErrorCode, message: string) {
    super(message);
    this.name = 'DocumentParsingError';
    this.code = code;
  }
}

const EXT_MAP: Record<string, DocumentFileType> = {
  pdf: 'pdf',
  docx: 'docx',
  xlsx: 'xlsx',
  pptx: 'pptx',
};

const ALLOWED_MIME_MAP: Record<DocumentFileType, Set<string>> = {
  pdf: new Set(['application/pdf', 'application/x-pdf']),
  docx: new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ]),
  xlsx: new Set([
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
    'application/octet-stream',
  ]),
  pptx: new Set([
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'application/octet-stream',
  ]),
};

export function sanitizeClientFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'document';
  const cleaned = base.replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '_').trim();
  return cleaned.slice(0, 140) || 'document';
}

export function detectAndValidateFileMeta(
  fileName: string,
  mimeType = ''
): DocumentFileType {
  const safeName = sanitizeClientFileName(fileName);
  const ext = safeName.split('.').pop()?.toLowerCase() ?? '';
  const fileType = EXT_MAP[ext];
  if (!fileType) {
    throw new DocumentParsingError(
      'UNSUPPORTED_FORMAT',
      'Unsupported file format. Accepted formats: .pdf, .docx, .xlsx, .pptx.'
    );
  }
  const normalizedMime = mimeType.trim().toLowerCase();
  if (normalizedMime && !ALLOWED_MIME_MAP[fileType].has(normalizedMime)) {
    throw new DocumentParsingError(
      'UNSUPPORTED_FORMAT',
      `Unsupported MIME type "${normalizedMime}" for .${fileType} file.`
    );
  }
  return fileType;
}

export function validateMagicSignature(
  bytes: Uint8Array,
  fileType: DocumentFileType
): void {
  if (!bytes || bytes.byteLength < 8) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      `This .${fileType} file is empty or truncated and cannot be read.`
    );
  }

  // Legacy CFB encrypted Office envelope check
  if (
    fileType !== 'pdf' &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    throw new DocumentParsingError(
      'CORRUPTED_FILE',
      `This ${fileType.toUpperCase()} document is encrypted or password-protected. Please unlock it first.`
    );
  }

  if (fileType === 'pdf') {
    const head = String.fromCharCode(...bytes.slice(0, 16));
    if (!head.includes('%PDF-')) {
      throw new DocumentParsingError(
        'UNSUPPORTED_FORMAT',
        'File binary signature does not match a valid %PDF- header.'
      );
    }
    return;
  }

  // OOXML containers must start with PK zip magic signature
  const isZipSig =
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
  if (!isZipSig) {
    throw new DocumentParsingError(
      'UNSUPPORTED_FORMAT',
      `File binary signature does not match a valid .${fileType} archive.`
    );
  }
}

export function cleanClientExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function detectClientLanguageHint(text: string): string {
  const sample = text.slice(0, 2000).toLowerCase();
  if (/[\u0600-\u06FF]/.test(sample)) {
    return /[ٹڈڑںےہ]/.test(sample) ? 'Urdu / Arabic Script' : 'Arabic';
  }
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) return 'Japanese';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'Korean';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'Chinese';
  if (/[\u0400-\u04FF]/.test(sample)) return 'Russian';
  if (
    /\b(der|die|das|und|ist|ein|eine|nicht|mit|für|auf)\b/.test(sample) ||
    /[äöüß]/.test(sample)
  ) {
    return 'German';
  }
  if (/\b(le|la|les|et|est|une|dans|pour|avec|vous)\b/.test(sample)) return 'French';
  if (/\b(el|la|los|las|es|una|para|con|por|que)\b/.test(sample)) return 'Spanish';
  return 'English / Mixed';
}

export function chunkClientTextUnits(
  units: { sourceRef: string; text: string }[],
  maxChunkChars = 750,
  maxChunks = 250
): ClientDocumentChunk[] {
  const chunks: ClientDocumentChunk[] = [];
  let index = 0;

  for (const unit of units) {
    if (chunks.length >= maxChunks) break;
    const cleaned = cleanClientExtractedText(unit.text);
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
      if (chunks.length >= maxChunks) break;
      if ((buffer + ' ' + sentence).trim().length > maxChunkChars && buffer.trim().length > 0) {
        const body = buffer.trim();
        chunks.push({
          id: `chunk-${index}`,
          index,
          sourceRef: unit.sourceRef,
          text: body,
          wordCount: body.split(/\s+/).filter(Boolean).length,
        });
        index += 1;
        buffer = sentence;
      } else {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      }
    }
    if (buffer.trim() && chunks.length < maxChunks) {
      const body = buffer.trim();
      chunks.push({
        id: `chunk-${index}`,
        index,
        sourceRef: unit.sourceRef,
        text: body,
        wordCount: body.split(/\s+/).filter(Boolean).length,
      });
      index += 1;
    }
  }
  return chunks;
}

const CLIENT_STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'can', 'will', 'all',
  'about', 'into', 'than', 'then', 'their', 'there', 'these', 'those', 'what',
  'when', 'where', 'which', 'who', 'why', 'how', 'also', 'more', 'most', 'some',
  'such', 'only', 'over', 'very', 'just', 'page', 'slide', 'sheet', 'section',
  'der', 'die', 'das', 'und', 'ein', 'eine', 'einen', 'einem', 'einer', 'ist',
  'sind', 'war', 'nicht', 'mit', 'auf', 'für', 'von', 'den', 'dem', 'des',
]);

function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !CLIENT_STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

export function analyzeDocumentLocallyClient(
  doc: ClientExtractedDocument,
  targetLanguage: string
): ClientDocumentAnalysisOutput {
  const tokens = tokenizeText(doc.cleanText);
  const freqMap = new Map<string, number>();
  for (const token of tokens) {
    freqMap.set(token, (freqMap.get(token) ?? 0) + 1);
  }
  const totalTokens = Math.max(1, tokens.length);
  const keywords = [...freqMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([term, frequency]) => ({
      term,
      frequency,
      score: Number(((frequency / totalTokens) * 100).toFixed(2)),
    }));

  const topTerms = new Set(keywords.map((k) => k.term));
  const sentences: { text: string; sourceRef: string }[] = [];
  for (const chunk of doc.chunks) {
    const parts = chunk.text
      .split(/(?<=[.!?۔])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 24 && s.length <= 280);
    for (const part of parts) {
      sentences.push({ text: part, sourceRef: chunk.sourceRef });
    }
  }

  const summary = sentences
    .map((s, idx) => {
      const sTokens = tokenizeText(s.text);
      const overlap = sTokens.reduce((acc, t) => acc + (topTerms.has(t) ? 1 : 0), 0);
      return { ...s, score: overlap + (idx < 4 ? 1.5 : 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((s) => `[${s.sourceRef}] ${s.text}`);

  if (summary.length === 0 && doc.chunks.length > 0) {
    summary.push(`[${doc.chunks[0].sourceRef}] ${doc.chunks[0].text.slice(0, 220)}...`);
  }

  const vocabulary: ClientFlashcardSuggestion[] = keywords.slice(0, 10).map((kw, idx) => {
    const matchChunk =
      doc.chunks.find((c) => c.text.toLowerCase().includes(kw.term)) ?? doc.chunks[0];
    const contextSentence =
      sentences.find((s) => s.text.toLowerCase().includes(kw.term))?.text ??
      (matchChunk ? matchChunk.text.slice(0, 140) : '');
    const displayTerm = kw.term.charAt(0).toUpperCase() + kw.term.slice(1);
    return {
      id: `worker-vocab-${idx + 1}`,
      term: displayTerm,
      meaningEn: `Key ${targetLanguage} / study term (${kw.frequency}x in document)`,
      meaningUr: `دستاویز میں اہم لفظ (${kw.frequency} مرتبہ استعمال)`,
      contextSentence,
      sourceRef: matchChunk?.sourceRef ?? 'Document',
      partOfSpeech: 'Keyword',
    };
  });

  const exercises: ClientDocumentAnalysisOutput['exercises'] = [];
  const distractorPool = keywords.map((k) => k.term);
  for (const s of sentences) {
    if (exercises.length >= 4) break;
    const targetWord = s.text.split(/\s+/).find((w) => {
      const clean = w.toLowerCase().replace(/[^\p{L}]/gu, '');
      return clean.length >= 5 && topTerms.has(clean);
    });
    if (!targetWord) continue;
    const cleanTarget = targetWord.replace(/[^\p{L}\p{N}-]/gu, '');
    const masked = s.text.replace(targetWord, '________');
    const distractors = distractorPool
      .filter((d) => d.toLowerCase() !== cleanTarget.toLowerCase())
      .slice(0, 3)
      .map((d) => d.charAt(0).toUpperCase() + d.slice(1));
    if (distractors.length < 2) continue;
    exercises.push({
      id: `worker-ex-${exercises.length + 1}`,
      type: 'cloze',
      question: `Complete the sentence from ${s.sourceRef}: "${masked}"`,
      options: [cleanTarget, ...distractors].sort((a, b) => a.localeCompare(b)),
      correctAnswer: cleanTarget,
      explanation: `Extracted locally from ${s.sourceRef}.`,
      sourceRef: s.sourceRef,
    });
  }

  return {
    provenance: 'rule-based',
    isAiGenerated: false,
    providerLabel: 'In-Browser Web Worker NLP (Offline-Ready)',
    summary,
    keywords,
    vocabulary,
    exercises,
  };
}

export function answerQuestionLocallyClient(
  doc: ClientExtractedDocument,
  question: string
): ClientDocumentAskOutput {
  const qTokens = tokenizeText(question);
  if (qTokens.length === 0) {
    return {
      provenance: 'rule-based',
      isAiGenerated: false,
      providerLabel: 'Local Browser Search & Excerpt Matcher',
      answer: 'Please enter a specific keyword or question to search across the extracted sections.',
      citations: [],
    };
  }
  const matches = doc.chunks
    .map((chunk) => {
      const lower = chunk.text.toLowerCase();
      let score = 0;
      for (const t of qTokens) {
        if (lower.includes(t)) score += 2;
      }
      return { chunk, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (matches.length === 0) {
    return {
      provenance: 'rule-based',
      isAiGenerated: false,
      providerLabel: 'Local Browser Search & Excerpt Matcher',
      answer: `No exact matches were found for "${question}" in ${doc.metadata.fileName}.`,
      citations: [],
    };
  }

  const top = matches[0].chunk;
  return {
    provenance: 'rule-based',
    isAiGenerated: false,
    providerLabel: 'Local Browser Search & Excerpt Matcher',
    answer: `Relevant passage found in ${top.sourceRef}: "${top.text.slice(0, 320)}${top.text.length > 320 ? '...' : ''}"`,
    citations: matches.map((m) => ({
      sourceRef: m.chunk.sourceRef,
      excerpt: m.chunk.text.slice(0, 240),
      relevance: m.score,
    })),
  };
}
