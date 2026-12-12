export type ProviderKind = 'rule-based' | 'local-ai' | 'public-ai';

export interface ProviderAvailability {
  kind: ProviderKind;
  name: string;
  available: boolean;
  requiresExternalTransfer: boolean;
  requiresApiKey: false;
  capabilities: ('summarize' | 'keywords' | 'flashcards' | 'exercises' | 'qa')[];
  reason: string;
  rateLimitNote?: string;
}

export interface DocumentChunk {
  id: string;
  index: number;
  sourceRef: string;
  text: string;
  wordCount: number;
}

export interface DocumentMetadata {
  id: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'xlsx' | 'pptx';
  sizeBytes: number;
  unitCount: number;
  unitLabel: 'pages' | 'sections' | 'sheets' | 'slides';
  wordCount: number;
  charCount: number;
  extractedAt: string;
  detectedLanguageHint: string;
}

export interface ExtractedDocument {
  metadata: DocumentMetadata;
  cleanText: string;
  chunks: DocumentChunk[];
}

export interface FlashcardSuggestion {
  id: string;
  term: string;
  meaningEn: string;
  meaningUr: string;
  contextSentence: string;
  sourceRef: string;
  partOfSpeech: string;
}

export interface RuleExerciseSuggestion {
  id: string;
  type: 'cloze' | 'comprehension';
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  sourceRef: string;
}

export interface DocumentAnalysisOutput {
  provenance: ProviderKind;
  isAiGenerated: boolean;
  providerLabel: string;
  fallbackNotice?: string;
  summary: string[];
  keywords: { term: string; score: number; frequency: number }[];
  vocabulary: FlashcardSuggestion[];
  exercises: RuleExerciseSuggestion[];
}

export interface DocumentAskOutput {
  provenance: ProviderKind;
  isAiGenerated: boolean;
  providerLabel: string;
  fallbackNotice?: string;
  answer: string;
  citations: { sourceRef: string; excerpt: string; relevance: number }[];
}

export interface AIProvider {
  readonly kind: ProviderKind;
  readonly name: string;
  readonly requiresExternalTransfer: boolean;
  checkAvailability(): Promise<ProviderAvailability>;
  analyzeDocument(
    doc: ExtractedDocument,
    targetLanguage: string
  ): Promise<DocumentAnalysisOutput>;
  answerQuestion(
    doc: ExtractedDocument,
    question: string,
    targetLanguage: string
  ): Promise<DocumentAskOutput>;
}
