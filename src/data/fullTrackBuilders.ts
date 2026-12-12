import type {
  CEFRLevel,
  DialogueScenario,
  GrammarTopic,
  LanguageId,
  PracticeMode,
  PracticeQuestion,
  ReadingPassage,
  SmartConnectionEntry,
  WordRelationshipType,
  WritingPrompt,
} from '../types/academy';

export interface CompactGrammarInput {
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
  tableTitle: string;
  headers: string[];
  rows: string[][];
  pos: string;
  neg: string;
  q: string;
  exEn: string;
  exUr: string;
  exceptionsEn: string;
  exceptionsUr: string;
  commonMistakesEn: string;
  commonMistakesUr: string;
  quizPromptEn: string;
  quizPromptUr: string;
  quizOptions: string[];
  quizAnswer: string;
  quizExpEn: string;
  quizExpUr: string;
}

export function gTopic(cfg: CompactGrammarInput): GrammarTopic {
  return {
    id: cfg.id,
    languageId: cfg.languageId,
    cefrLevel: cfg.cefrLevel,
    order: cfg.order,
    title: cfg.title,
    titleUr: cfg.titleUr,
    objectiveEn: cfg.objectiveEn,
    objectiveUr: cfg.objectiveUr,
    explanationEn: cfg.explanationEn,
    explanationUr: cfg.explanationUr,
    structurePattern: cfg.structurePattern,
    tables: [
      {
        title: cfg.tableTitle,
        headers: cfg.headers,
        rows: cfg.rows,
      },
    ],
    examples: [
      {
        positive: cfg.pos,
        negative: cfg.neg,
        question: cfg.q,
        translationEn: cfg.exEn,
        translationUr: cfg.exUr,
      },
    ],
    exceptionsEn: cfg.exceptionsEn,
    exceptionsUr: cfg.exceptionsUr,
    commonMistakesEn: cfg.commonMistakesEn,
    commonMistakesUr: cfg.commonMistakesUr,
    quiz: [
      {
        id: `${cfg.id}-q1`,
        languageId: cfg.languageId,
        cefrLevel: cfg.cefrLevel,
        mode: 'mcq',
        promptEn: cfg.quizPromptEn,
        promptUr: cfg.quizPromptUr,
        options: cfg.quizOptions,
        correctAnswer: cfg.quizAnswer,
        explanationEn: cfg.quizExpEn,
        explanationUr: cfg.quizExpUr,
      },
    ],
  };
}

export function sConn(
  id: string,
  languageId: LanguageId,
  type: WordRelationshipType,
  targetWord: string,
  englishAnchor: string,
  meaningEn: string,
  meaningUr: string,
  pronunciation: string,
  ipa: string,
  wordType: string,
  exampleSentence: string,
  exampleTranslationEn: string,
  exampleTranslationUr: string,
  relatedWords: string[],
  differenceNoteEn: string,
  differenceNoteUr: string,
  memoryTipEn: string,
  memoryTipUr: string
): SmartConnectionEntry {
  return {
    id,
    languageId,
    type,
    targetWord,
    englishAnchor,
    meaningEn,
    meaningUr,
    pronunciation,
    ipa,
    wordType,
    exampleSentence,
    exampleTranslationEn,
    exampleTranslationUr,
    relatedWords,
    differenceNoteEn,
    differenceNoteUr,
    memoryTipEn,
    memoryTipUr,
  };
}

export function rPassage(
  id: string,
  languageId: LanguageId,
  cefrLevel: CEFRLevel,
  title: string,
  titleUr: string,
  category: string,
  text: string,
  translationEn: string,
  translationUr: string,
  glossedWords: ReadingPassage['glossedWords'],
  promptEn: string,
  promptUr: string,
  options: string[],
  correctAnswer: string,
  explanationEn: string,
  explanationUr: string
): ReadingPassage {
  return {
    id,
    languageId,
    cefrLevel,
    title,
    titleUr,
    category,
    text,
    translationEn,
    translationUr,
    glossedWords,
    questions: [
      {
        id: `${id}-q1`,
        languageId,
        cefrLevel,
        mode: 'reading',
        promptEn,
        promptUr,
        options,
        correctAnswer,
        explanationEn,
        explanationUr,
      },
    ],
  };
}

export function dlg(
  id: string,
  languageId: LanguageId,
  cefrLevel: CEFRLevel,
  situation: DialogueScenario['situation'],
  title: string,
  titleUr: string,
  lines: [string, string, string, string][]
): DialogueScenario {
  return {
    id,
    languageId,
    cefrLevel,
    situation,
    title,
    titleUr,
    lines: lines.map(([speaker, text, translationEn, translationUr]) => ({
      speaker,
      text,
      translationEn,
      translationUr,
    })),
  };
}

export function wPrompt(
  id: string,
  languageId: LanguageId,
  cefrLevel: CEFRLevel,
  kind: WritingPrompt['kind'],
  title: string,
  titleUr: string,
  promptEn: string,
  promptUr: string,
  starterText: string,
  expectedKeywords: string[],
  sampleSolution: string,
  rubricNotesEn: string,
  rubricNotesUr: string
): WritingPrompt {
  return {
    id,
    languageId,
    cefrLevel,
    kind,
    title,
    titleUr,
    promptEn,
    promptUr,
    starterText,
    expectedKeywords,
    sampleSolution,
    rubricNotesEn,
    rubricNotesUr,
  };
}

export function pQuestion(
  id: string,
  languageId: LanguageId,
  cefrLevel: CEFRLevel,
  mode: PracticeMode,
  skill: NonNullable<PracticeQuestion['skill']>,
  topic: string,
  promptEn: string,
  promptUr: string,
  correctAnswer: string,
  explanationEn: string,
  explanationUr: string,
  extra: Partial<Pick<PracticeQuestion, 'options' | 'pairs' | 'orderedTokens' | 'audioText' | 'targetText' | 'difficulty'>> = {}
): PracticeQuestion {
  return {
    id,
    languageId,
    cefrLevel,
    mode,
    skill,
    topic,
    difficulty: extra.difficulty ?? (cefrLevel === 'A1' ? 'Easy' : cefrLevel === 'B2' ? 'Challenge' : 'Standard'),
    promptEn,
    promptUr,
    correctAnswer,
    explanationEn,
    explanationUr,
    ...extra,
  };
}
