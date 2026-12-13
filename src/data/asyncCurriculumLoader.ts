import { useEffect, useState } from 'react';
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
import { getLanguageMeta } from './languages';

export interface LanguageCurriculumBundle {
  languageId: LanguageId;
  scopeLabel: 'Full A1–B2 Track' | 'Starter Foundation Track';
  alphabet: AlphabetCharacter[];
  coreVocabulary: VocabularyEntry[];
  grammar: GrammarTopic[];
  connections: SmartConnectionEntry[];
  reading: ReadingPassage[];
  dialogues: DialogueScenario[];
  writing: WritingPrompt[];
  practice: PracticeQuestion[];
}

const curriculumCache = new Map<LanguageId, LanguageCurriculumBundle>();
const inFlightCurriculum = new Map<LanguageId, Promise<LanguageCurriculumBundle>>();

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

export function getCachedCurriculumBundle(languageId: LanguageId): LanguageCurriculumBundle | null {
  return curriculumCache.get(languageId) ?? null;
}

export async function loadLanguageCurriculum(
  languageId: LanguageId
): Promise<LanguageCurriculumBundle> {
  const cached = curriculumCache.get(languageId);
  if (cached) return cached;

  const existing = inFlightCurriculum.get(languageId);
  if (existing) return existing;

  const task = (async (): Promise<LanguageCurriculumBundle> => {
    const meta = getLanguageMeta(languageId);
    const scopeLabel: LanguageCurriculumBundle['scopeLabel'] =
      meta.curriculumScope === 'deep-a1-b2' ? 'Full A1–B2 Track' : 'Starter Foundation Track';

    if (languageId === 'de') {
      const [alphaMod, deMod] = await Promise.all([
        import('./alphabets_german'),
        import('./germanDeepCurriculum'),
      ]);
      const bundle: LanguageCurriculumBundle = {
        languageId: 'de',
        scopeLabel,
        alphabet: alphaMod.GERMAN_ALPHABET,
        coreVocabulary: deMod.GERMAN_VOCABULARY,
        grammar: deMod.GERMAN_GRAMMAR_TOPICS,
        connections: deMod.GERMAN_SMART_CONNECTIONS,
        reading: deMod.GERMAN_READING_PASSAGES,
        dialogues: deMod.GERMAN_DIALOGUES,
        writing: deMod.GERMAN_WRITING_PROMPTS,
        practice: deMod.GERMAN_PRACTICE_BANK,
      };
      curriculumCache.set(languageId, bundle);
      return bundle;
    }

    const starterMod = await import('./starterTracks');
    const expMod = await import('./starterCuratedExpansion');

    let alphabet: AlphabetCharacter[] = [];
    if (
      languageId === 'ar' ||
      languageId === 'ja' ||
      languageId === 'ko' ||
      languageId === 'ru' ||
      languageId === 'zh'
    ) {
      const worldAlpha = await import('./alphabets_world');
      alphabet =
        languageId === 'ar'
          ? worldAlpha.ARABIC_ALPHABET
          : languageId === 'ja'
          ? worldAlpha.JAPANESE_ALPHABET
          : languageId === 'ko'
          ? worldAlpha.KOREAN_ALPHABET
          : languageId === 'ru'
          ? worldAlpha.RUSSIAN_ALPHABET
          : worldAlpha.CHINESE_ALPHABET;
    } else {
      const euroAlpha = await import('./alphabets_european');
      alphabet = euroAlpha.EUROPEAN_ALPHABETS[languageId] ?? [];
    }

    let extraConnections: SmartConnectionEntry[] = [];
    let extraGrammar: GrammarTopic[] = [];
    let extraReading: ReadingPassage[] = [];
    let extraDialogues: DialogueScenario[] = [];
    let extraWriting: WritingPrompt[] = [];
    let extraPractice: PracticeQuestion[] = [];

    if (languageId === 'fr' || languageId === 'es' || languageId === 'it' || languageId === 'pt') {
      const [romMod, pracMod] = await Promise.all([
        import('./fullTracksRomance'),
        import('./fullTracksPracticeWestern'),
      ]);
      extraConnections = romMod.ROMANCE_CONNECTIONS[languageId] ?? [];
      extraGrammar = romMod.ROMANCE_GRAMMAR[languageId] ?? [];
      extraReading = romMod.ROMANCE_READING[languageId] ?? [];
      extraDialogues = romMod.ROMANCE_DIALOGUES[languageId] ?? [];
      extraWriting = romMod.ROMANCE_WRITING[languageId] ?? [];
      extraPractice = pracMod.WESTERN_PRACTICE_BANK[languageId] ?? [];
    } else if (
      languageId === 'nl' ||
      languageId === 'sv' ||
      languageId === 'no' ||
      languageId === 'pl' ||
      languageId === 'tr'
    ) {
      const gsMod = await import('./fullTracksGermanicSlavic');
      const pracMod =
        languageId === 'tr'
          ? await import('./fullTracksPracticeWorld')
          : await import('./fullTracksPracticeWestern');
      extraConnections = gsMod.GERMANIC_SLAVIC_CONNECTIONS[languageId] ?? [];
      extraGrammar = gsMod.GERMANIC_SLAVIC_GRAMMAR[languageId] ?? [];
      extraReading = gsMod.GERMANIC_SLAVIC_READING[languageId] ?? [];
      extraDialogues = gsMod.GERMANIC_SLAVIC_DIALOGUES[languageId] ?? [];
      extraWriting = gsMod.GERMANIC_SLAVIC_WRITING[languageId] ?? [];
      extraPractice =
        'WESTERN_PRACTICE_BANK' in pracMod
          ? pracMod.WESTERN_PRACTICE_BANK[languageId] ?? []
          : pracMod.WORLD_PRACTICE_BANK[languageId] ?? [];
    } else if (languageId === 'ar' || languageId === 'ja') {
      const [ajMod, pracMod] = await Promise.all([
        import('./fullTracksArabicJapanese'),
        import('./fullTracksPracticeWorld'),
      ]);
      extraConnections = ajMod.AR_JA_CONNECTIONS[languageId] ?? [];
      extraGrammar = ajMod.AR_JA_GRAMMAR[languageId] ?? [];
      extraReading = ajMod.AR_JA_READING[languageId] ?? [];
      extraDialogues = ajMod.AR_JA_DIALOGUES[languageId] ?? [];
      extraWriting = ajMod.AR_JA_WRITING[languageId] ?? [];
      extraPractice = pracMod.WORLD_PRACTICE_BANK[languageId] ?? [];
    } else if (languageId === 'ko' || languageId === 'ru') {
      const [krMod, pracMod] = await Promise.all([
        import('./fullTracksKoreanRussian'),
        import('./fullTracksPracticeWorld'),
      ]);
      extraConnections = krMod.KO_RU_CONNECTIONS[languageId] ?? [];
      extraGrammar = krMod.KO_RU_GRAMMAR[languageId] ?? [];
      extraReading = krMod.KO_RU_READING[languageId] ?? [];
      extraDialogues = krMod.KO_RU_DIALOGUES[languageId] ?? [];
      extraWriting = krMod.KO_RU_WRITING[languageId] ?? [];
      extraPractice = pracMod.WORLD_PRACTICE_BANK[languageId] ?? [];
    } else if (languageId === 'zh') {
      const [zhMod, pracMod] = await Promise.all([
        import('./fullTracksChinese'),
        import('./fullTracksPracticeWorld'),
      ]);
      extraConnections = zhMod.ZH_CONNECTIONS[languageId] ?? [];
      extraGrammar = zhMod.ZH_GRAMMAR[languageId] ?? [];
      extraReading = zhMod.ZH_READING[languageId] ?? [];
      extraDialogues = zhMod.ZH_DIALOGUES[languageId] ?? [];
      extraWriting = zhMod.ZH_WRITING[languageId] ?? [];
      extraPractice = pracMod.WORLD_PRACTICE_BANK[languageId] ?? [];
    }

    const coreVocabulary =
      starterMod.STARTER_VOCABULARY[languageId] ??
      starterMod.getFallbackStarterVocab(languageId, meta.nativeName);

    const bundle: LanguageCurriculumBundle = {
      languageId,
      scopeLabel,
      alphabet,
      coreVocabulary,
      grammar: dedupeById([
        ...(starterMod.STARTER_GRAMMAR_TOPICS[languageId] ?? []),
        ...(expMod.EXPANDED_STARTER_GRAMMAR[languageId] ?? []),
        ...extraGrammar,
      ]).sort((a, b) => a.order - b.order),
      connections: dedupeById([
        ...(starterMod.STARTER_SMART_CONNECTIONS[languageId] ?? []),
        ...(expMod.EXPANDED_STARTER_CONNECTIONS[languageId] ?? []),
        ...extraConnections,
      ]),
      reading: dedupeById([
        ...(starterMod.STARTER_READING_PASSAGES[languageId] ?? []),
        ...(expMod.EXPANDED_STARTER_READING[languageId] ?? []),
        ...extraReading,
      ]),
      dialogues: dedupeById([
        ...(expMod.STARTER_DIALOGUES[languageId] ?? []),
        ...extraDialogues,
      ]),
      writing: dedupeById([
        ...(starterMod.STARTER_WRITING_PROMPTS[languageId] ?? []),
        ...(expMod.EXPANDED_STARTER_WRITING[languageId] ?? []),
        ...extraWriting,
      ]),
      practice: dedupeById([
        ...(starterMod.STARTER_PRACTICE_QUESTIONS[languageId] ?? []),
        ...(expMod.EXPANDED_STARTER_PRACTICE[languageId] ?? []),
        ...extraPractice,
      ]),
    };

    curriculumCache.set(languageId, bundle);
    return bundle;
  })().finally(() => {
    inFlightCurriculum.delete(languageId);
  });

  inFlightCurriculum.set(languageId, task);
  return task;
}

export async function loadCoreVocabularyOnly(
  languageId: LanguageId,
  customPacks: CustomCurriculumPack[] = []
): Promise<VocabularyEntry[]> {
  const base =
    languageId === 'de'
      ? (await import('./germanDeepCurriculum')).GERMAN_VOCABULARY
      : await (async () => {
          const starter = await import('./starterTracks');
          const meta = getLanguageMeta(languageId);
          return (
            starter.STARTER_VOCABULARY[languageId] ??
            starter.getFallbackStarterVocab(languageId, meta.nativeName)
          );
        })();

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

export function useLanguageCurriculum(languageId: LanguageId): {
  curriculum: LanguageCurriculumBundle | null;
  loading: boolean;
} {
  const [curriculum, setCurriculum] = useState<LanguageCurriculumBundle | null>(() =>
    getCachedCurriculumBundle(languageId)
  );
  const [loading, setLoading] = useState<boolean>(() => !curriculumCache.has(languageId));

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedCurriculumBundle(languageId);
    if (cached) {
      setCurriculum(cached);
      setLoading(false);
      return;
    }

    setLoading(true);
    loadLanguageCurriculum(languageId)
      .then((bundle) => {
        if (!cancelled) {
          setCurriculum(bundle);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [languageId]);

  return { curriculum, loading };
}
