import type {
  AlphabetCharacter,
  CustomCurriculumPack,
  DialogueScenario,
  GrammarTopic,
  LanguageId,
  PracticeQuestion,
  ReadingPassage,
  SmartConnectionEntry,
  VocabularyEntry,
  WritingPrompt,
} from '../types/academy';
import { ALPHABET_DATA } from './alphabets';
import {
  AR_JA_CONNECTIONS,
  AR_JA_DIALOGUES,
  AR_JA_GRAMMAR,
  AR_JA_READING,
  AR_JA_WRITING,
} from './fullTracksArabicJapanese';
import {
  ZH_CONNECTIONS,
  ZH_DIALOGUES,
  ZH_GRAMMAR,
  ZH_READING,
  ZH_WRITING,
} from './fullTracksChinese';
import {
  GERMANIC_SLAVIC_CONNECTIONS,
  GERMANIC_SLAVIC_DIALOGUES,
  GERMANIC_SLAVIC_GRAMMAR,
  GERMANIC_SLAVIC_READING,
  GERMANIC_SLAVIC_WRITING,
} from './fullTracksGermanicSlavic';
import {
  KO_RU_CONNECTIONS,
  KO_RU_DIALOGUES,
  KO_RU_GRAMMAR,
  KO_RU_READING,
  KO_RU_WRITING,
} from './fullTracksKoreanRussian';
import { WESTERN_PRACTICE_BANK } from './fullTracksPracticeWestern';
import { WORLD_PRACTICE_BANK } from './fullTracksPracticeWorld';
import {
  ROMANCE_CONNECTIONS,
  ROMANCE_DIALOGUES,
  ROMANCE_GRAMMAR,
  ROMANCE_READING,
  ROMANCE_WRITING,
} from './fullTracksRomance';
import {
  GERMAN_DIALOGUES,
  GERMAN_GRAMMAR_TOPICS,
  GERMAN_PRACTICE_BANK,
  GERMAN_READING_PASSAGES,
  GERMAN_SMART_CONNECTIONS,
  GERMAN_VOCABULARY,
  GERMAN_WRITING_PROMPTS,
} from './germanDeepCurriculum';
import { getLanguageMeta } from './languages';
import {
  EXPANDED_STARTER_CONNECTIONS,
  EXPANDED_STARTER_GRAMMAR,
  EXPANDED_STARTER_PRACTICE,
  EXPANDED_STARTER_READING,
  EXPANDED_STARTER_WRITING,
  STARTER_DIALOGUES,
} from './starterCuratedExpansion';
import {
  getFallbackStarterVocab,
  STARTER_GRAMMAR_TOPICS,
  STARTER_PRACTICE_QUESTIONS,
  STARTER_READING_PASSAGES,
  STARTER_SMART_CONNECTIONS,
  STARTER_VOCABULARY,
  STARTER_WRITING_PROMPTS,
} from './starterTracks';

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function getAlphabetForLanguage(languageId: LanguageId): AlphabetCharacter[] {
  return ALPHABET_DATA[languageId] ?? [];
}

export function getVocabularyForLanguage(
  languageId: LanguageId,
  customPacks: CustomCurriculumPack[] = []
): VocabularyEntry[] {
  const base =
    languageId === 'de'
      ? GERMAN_VOCABULARY
      : STARTER_VOCABULARY[languageId] ??
        getFallbackStarterVocab(languageId, getLanguageMeta(languageId).nativeName);

  const imported = customPacks
    .filter((p) => p.languageId === languageId)
    .flatMap((p) => p.vocabulary)
    .filter((item) => item.languageId === languageId);

  const seen = new Set<string>();
  const combined: VocabularyEntry[] = [];
  for (const item of [...base, ...imported]) {
    if (item.languageId === languageId && !seen.has(item.id)) {
      seen.add(item.id);
      combined.push(item);
    }
  }
  return combined;
}

export function getSmartConnectionsForLanguage(
  languageId: LanguageId
): SmartConnectionEntry[] {
  if (languageId === 'de') return GERMAN_SMART_CONNECTIONS;
  return dedupeById([
    ...(STARTER_SMART_CONNECTIONS[languageId] ?? []),
    ...(EXPANDED_STARTER_CONNECTIONS[languageId] ?? []),
    ...(ROMANCE_CONNECTIONS[languageId] ?? []),
    ...(GERMANIC_SLAVIC_CONNECTIONS[languageId] ?? []),
    ...(AR_JA_CONNECTIONS[languageId] ?? []),
    ...(KO_RU_CONNECTIONS[languageId] ?? []),
    ...(ZH_CONNECTIONS[languageId] ?? []),
  ]);
}

export function getGrammarForLanguage(languageId: LanguageId): GrammarTopic[] {
  if (languageId === 'de') return GERMAN_GRAMMAR_TOPICS;
  return dedupeById([
    ...(STARTER_GRAMMAR_TOPICS[languageId] ?? []),
    ...(EXPANDED_STARTER_GRAMMAR[languageId] ?? []),
    ...(ROMANCE_GRAMMAR[languageId] ?? []),
    ...(GERMANIC_SLAVIC_GRAMMAR[languageId] ?? []),
    ...(AR_JA_GRAMMAR[languageId] ?? []),
    ...(KO_RU_GRAMMAR[languageId] ?? []),
    ...(ZH_GRAMMAR[languageId] ?? []),
  ]).sort((a, b) => a.order - b.order);
}

export function getReadingForLanguage(languageId: LanguageId): ReadingPassage[] {
  if (languageId === 'de') return GERMAN_READING_PASSAGES;
  return dedupeById([
    ...(STARTER_READING_PASSAGES[languageId] ?? []),
    ...(EXPANDED_STARTER_READING[languageId] ?? []),
    ...(ROMANCE_READING[languageId] ?? []),
    ...(GERMANIC_SLAVIC_READING[languageId] ?? []),
    ...(AR_JA_READING[languageId] ?? []),
    ...(KO_RU_READING[languageId] ?? []),
    ...(ZH_READING[languageId] ?? []),
  ]);
}

export function getDialoguesForLanguage(languageId: LanguageId): DialogueScenario[] {
  if (languageId === 'de') return GERMAN_DIALOGUES;
  return dedupeById([
    ...(STARTER_DIALOGUES[languageId] ?? []),
    ...(ROMANCE_DIALOGUES[languageId] ?? []),
    ...(GERMANIC_SLAVIC_DIALOGUES[languageId] ?? []),
    ...(AR_JA_DIALOGUES[languageId] ?? []),
    ...(KO_RU_DIALOGUES[languageId] ?? []),
    ...(ZH_DIALOGUES[languageId] ?? []),
  ]);
}

export function getWritingForLanguage(languageId: LanguageId): WritingPrompt[] {
  if (languageId === 'de') return GERMAN_WRITING_PROMPTS;
  return dedupeById([
    ...(STARTER_WRITING_PROMPTS[languageId] ?? []),
    ...(EXPANDED_STARTER_WRITING[languageId] ?? []),
    ...(ROMANCE_WRITING[languageId] ?? []),
    ...(GERMANIC_SLAVIC_WRITING[languageId] ?? []),
    ...(AR_JA_WRITING[languageId] ?? []),
    ...(KO_RU_WRITING[languageId] ?? []),
    ...(ZH_WRITING[languageId] ?? []),
  ]);
}

export function getPracticeForLanguage(languageId: LanguageId): PracticeQuestion[] {
  if (languageId === 'de') return GERMAN_PRACTICE_BANK;
  return dedupeById([
    ...(STARTER_PRACTICE_QUESTIONS[languageId] ?? []),
    ...(EXPANDED_STARTER_PRACTICE[languageId] ?? []),
    ...(WESTERN_PRACTICE_BANK[languageId] ?? []),
    ...(WORLD_PRACTICE_BANK[languageId] ?? []),
  ]);
}

export interface CurriculumCompletenessReport {
  languageId: LanguageId;
  scopeLabel: 'Full A1–B2 Track' | 'Starter Foundation Track';
  alphabetCount: number;
  vocabularyCount: number;
  connectionsCount: number;
  grammarCount: number;
  readingCount: number;
  dialogueCount: number;
  writingCount: number;
  practiceCount: number;
  totalItems: number;
}

export function getCurriculumCompleteness(languageId: LanguageId): CurriculumCompletenessReport {
  const meta = getLanguageMeta(languageId);
  const alphabetCount = getAlphabetForLanguage(languageId).length;
  const vocabularyCount = Math.max(
    getVocabularyForLanguage(languageId).length,
    meta.vocabPackCount ?? 0
  );
  const connectionsCount = getSmartConnectionsForLanguage(languageId).length;
  const grammarCount = getGrammarForLanguage(languageId).length;
  const readingCount = getReadingForLanguage(languageId).length;
  const dialogueCount = getDialoguesForLanguage(languageId).length;
  const writingCount = getWritingForLanguage(languageId).length;
  const practiceCount = getPracticeForLanguage(languageId).length;

  return {
    languageId,
    scopeLabel: meta.curriculumScope === 'deep-a1-b2' ? 'Full A1–B2 Track' : 'Starter Foundation Track',
    alphabetCount,
    vocabularyCount,
    connectionsCount,
    grammarCount,
    readingCount,
    dialogueCount,
    writingCount,
    practiceCount,
    totalItems:
      alphabetCount +
      vocabularyCount +
      connectionsCount +
      grammarCount +
      readingCount +
      dialogueCount +
      writingCount +
      practiceCount,
  };
}

import { registerSyncCoreVocabProvider } from './vocabLoader';
registerSyncCoreVocabProvider(getVocabularyForLanguage);

