export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2';

export type LanguageId =
  | 'de'
  | 'fr'
  | 'ar'
  | 'es'
  | 'it'
  | 'pt'
  | 'nl'
  | 'tr'
  | 'ja'
  | 'ko'
  | 'ru'
  | 'zh'
  | 'sv'
  | 'no'
  | 'pl';

export type ExplanationLang = 'en' | 'ur';

export type LearningInterest =
  | 'vocabulary'
  | 'grammar'
  | 'pronunciation'
  | 'listening'
  | 'reading'
  | 'writing'
  | 'speaking';

export interface LanguageProgressState {
  currentLevel: CEFRLevel;
  completedLessons: string[];
  completedGrammar: string[];
  completedReading: string[];
  completedWriting: string[];
  passedExams: CEFRLevel[];
  placementCompleted: boolean;
}

export interface LastLessonBookmark {
  tab: 'learn' | 'practice' | 'vocabulary' | 'documents';
  subTab?: string;
  itemId?: string;
  title?: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  explanationLang: ExplanationLang;
  activeLanguageId: LanguageId;
  dailyGoalMinutes: 10 | 20 | 30 | 45 | 60;
  interests: LearningInterest[];
  theme: 'light' | 'dark';
  onboardingCompleted: boolean;
  progressByLanguage: Record<LanguageId, LanguageProgressState>;
  bookmarks: string[];
  collections: { id: string; name: string; wordIds: string[] }[];
  difficultWords: string[];
  difficultWordsByLanguage?: Partial<Record<LanguageId, string[]>>;
  learnedWordIds?: string[];
  lastLesson?: LastLessonBookmark;
  lastBackupAt?: string;
  createdAt: string;
}

export interface LanguageMetadata {
  id: LanguageId;
  englishName: string;
  nativeName: string;
  speechLocale: string;
  rtl: boolean;
  curriculumScope: 'deep-a1-b2' | 'starter-foundation';
  availableLevels: CEFRLevel[];
  descriptionEn: string;
  descriptionUr: string;
  writingSystemSummaryEn: string;
  writingSystemSummaryUr: string;
  packSizeKb: number;
  vocabPackCount?: number;
  version: string;
}

export interface AlphabetCharacter {
  id: string;
  char: string;
  uppercase?: string;
  lowercase?: string;
  name: string;
  pronunciation: string;
  ipa: string;
  category: string;
  explanationEn: string;
  explanationUr: string;
  mouthGuideEn: string;
  mouthGuideUr: string;
  commonMistakeEn: string;
  commonMistakeUr: string;
  exampleWord: string;
  audioText?: string;
  letterAudioText?: string;
  exampleMeaningEn: string;
  exampleMeaningUr: string;
  arabicForms?: {
    isolated: string;
    initial: string;
    medial: string;
    final: string;
  };
  toneNote?: string;
}

export type WordRelationshipType =
  | 'cognate'
  | 'similar-spelling'
  | 'similar-pronunciation'
  | 'false-friend'
  | 'word-family'
  | 'affix'
  | 'compound'
  | 'synonym-antonym'
  | 'confused'
  | 'loanword';

export interface SmartConnectionEntry {
  id: string;
  languageId: LanguageId;
  type: WordRelationshipType;
  targetWord: string;
  englishAnchor: string;
  meaningEn: string;
  meaningUr: string;
  pronunciation: string;
  ipa: string;
  wordType: string;
  genderOrPlural?: string;
  exampleSentence: string;
  exampleTranslationEn: string;
  exampleTranslationUr: string;
  relatedWords: string[];
  differenceNoteEn: string;
  differenceNoteUr: string;
  memoryTipEn: string;
  memoryTipUr: string;
}

export interface VocabularyEntry {
  id: string;
  languageId: LanguageId;
  word: string;
  meaningEn: string;
  meaningUr: string;
  pronunciation: string;
  ipa: string;
  partOfSpeech: string;
  gender?: string;
  pluralOrConjugation?: string;
  cefrLevel: CEFRLevel;
  topic: string;
  difficulty: 'Core' | 'Intermediate' | 'Advanced';
  similarityToEnglish: 'High' | 'Medium' | 'Low';
  frequencyRank: number;
  exampleSentence: string;
  exampleTranslationEn: string;
  exampleTranslationUr: string;
  synonyms: string[];
  antonyms: string[];
  relatedWords: string[];
  commonMistakeEn: string;
  commonMistakeUr: string;
  audioUrl?: string;
  sourceProvider?: string;
}

export interface GrammarExample {
  positive: string;
  negative: string;
  question: string;
  translationEn: string;
  translationUr: string;
}

export interface GrammarTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface GrammarTopic {
  id: string;
  languageId: LanguageId;
  cefrLevel: CEFRLevel;
  order: number;
  title: string;
  titleUr: string;
  objectiveEn: string;
  objectiveUr: string;
  explanationEn: string;
  explanationUr: string;
  structurePattern: string;
  tables: GrammarTable[];
  examples: GrammarExample[];
  exceptionsEn: string;
  exceptionsUr: string;
  commonMistakesEn: string;
  commonMistakesUr: string;
  quiz: PracticeQuestion[];
}

export interface ReadingWordGloss {
  meaningEn: string;
  meaningUr: string;
  ipa: string;
  pos: string;
  grammarNote: string;
}

export interface ReadingPassage {
  id: string;
  languageId: LanguageId;
  cefrLevel: CEFRLevel;
  title: string;
  titleUr: string;
  category: string;
  text: string;
  translationEn: string;
  translationUr: string;
  glossedWords: Record<string, ReadingWordGloss>;
  questions: PracticeQuestion[];
}

export interface DialogueScenario {
  id: string;
  languageId: LanguageId;
  cefrLevel: CEFRLevel;
  situation: 'Work & Office' | 'Shopping' | 'Travel' | 'Interview' | 'Daily Life';
  title: string;
  titleUr: string;
  lines: {
    speaker: string;
    text: string;
    translationEn: string;
    translationUr: string;
  }[];
}

export interface WritingPrompt {
  id: string;
  languageId: LanguageId;
  cefrLevel: CEFRLevel;
  kind: 'spelling' | 'sentence-construction' | 'grammar-correction' | 'paragraph' | 'formal-informal';
  title: string;
  titleUr: string;
  promptEn: string;
  promptUr: string;
  starterText?: string;
  expectedKeywords: string[];
  sampleSolution: string;
  rubricNotesEn: string;
  rubricNotesUr: string;
}

export type PracticeMode =
  | 'mcq'
  | 'matching'
  | 'translation'
  | 'fill-blank'
  | 'sentence-order'
  | 'listening'
  | 'reading'
  | 'spelling'
  | 'grammar-fix'
  | 'flashcards'
  | 'true-false'
  | 'pronunciation'
  | 'word-id'
  | 'similar-words'
  | 'sentence-formation';

export interface PracticeQuestion {
  id: string;
  languageId: LanguageId;
  cefrLevel: CEFRLevel;
  mode: PracticeMode;
  topic?: string;
  skill?: 'Vocabulary' | 'Grammar' | 'Reading' | 'Listening' | 'Writing' | 'Speaking';
  difficulty?: 'Easy' | 'Standard' | 'Challenge';
  promptEn: string;
  promptUr: string;
  targetText?: string;
  audioText?: string;
  options?: string[];
  pairs?: { left: string; right: string }[];
  orderedTokens?: string[];
  correctAnswer: string;
  explanationEn: string;
  explanationUr: string;
}

export interface RevisionItem {
  id: string;
  languageId: LanguageId;
  word: string;
  meaningEn: string;
  meaningUr: string;
  ipa: string;
  example: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  weakCount: number;
  lastResponseMs: number;
  nextReviewAt: string;
  nextReviewDate?: string;
  lastReviewedAt?: string;
}

export interface RevisionHistoryEntry {
  id: string;
  revisionId: string;
  languageId: LanguageId;
  word: string;
  quality: 1 | 2 | 3 | 4 | 5;
  intervalDays: number;
  responseMs: number;
  reviewedAt: string;
}

export interface MistakeRecord {
  id: string;
  languageId: LanguageId;
  source: string;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  explanationEn: string;
  explanationUr: string;
  recordedAt: string;
}

export interface DailyLearningStat {
  date: string; // Local YYYY-MM-DD
  minutesStudied: number;
  exercisesCompleted: number;
  correctCount: number;
  totalAttempts: number;
  wordsReviewed: number;
  reviewCorrectCount?: number;
  reviewTotalCount?: number;
}

export interface LanguagePackStatus {
  languageId: LanguageId;
  status: 'downloaded' | 'paused' | 'not-downloaded';
  progressPct: number;
  version: string;
  sizeKb: number;
  updatedAt: string;
}

export interface CustomCurriculumPack {
  schemaVersion: number;
  languageId: LanguageId;
  packName: string;
  version: string;
  vocabulary: VocabularyEntry[];
  grammarTopics?: GrammarTopic[];
}

export interface AppBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  checksumSha256?: string;
  profile: UserProfile;
  revisions: RevisionItem[];
  revisionHistory?: RevisionHistoryEntry[];
  mistakes: MistakeRecord[];
  dailyStats: DailyLearningStat[];
  packStatuses: Record<LanguageId, LanguagePackStatus>;
  customPacks: CustomCurriculumPack[];
}
