import type {
  AppBackupPayload,
  CustomCurriculumPack,
  DailyLearningStat,
  LanguageId,
  LanguagePackStatus,
  MistakeRecord,
  RevisionHistoryEntry,
  RevisionItem,
  UserProfile,
} from '../types/academy';
import { LANGUAGE_CATALOG } from '../data/languages';
import { deduplicateRevisions } from './sm2';

const DB_NAME = 'linguamaster_offline_db';
const DB_VERSION = 2;
const STORE_NAME = 'academy_kv';
const LS_FALLBACK_KEY = 'linguamaster_fallback_state_v1';
export const CURRENT_STATE_SCHEMA_VERSION = 2;

export interface PersistedAcademyState {
  schemaVersion: number;
  profile: UserProfile;
  revisions: RevisionItem[];
  revisionHistory: RevisionHistoryEntry[];
  mistakes: MistakeRecord[];
  dailyStats: DailyLearningStat[];
  packStatuses: Record<LanguageId, LanguagePackStatus>;
  customPacks: CustomCurriculumPack[];
}

export interface LoadStateResult {
  state: PersistedAcademyState;
  recoveryNotice?: string;
}

function createInitialProgressByLanguage(): UserProfile['progressByLanguage'] {
  const result = {} as UserProfile['progressByLanguage'];
  for (const lang of LANGUAGE_CATALOG) {
    result[lang.id] = {
      currentLevel: 'A1',
      completedLessons: [],
      completedGrammar: [],
      completedReading: [],
      completedWriting: [],
      passedExams: [],
      placementCompleted: false,
    };
  }
  return result;
}

export function createDefaultPackStatuses(): Record<LanguageId, LanguagePackStatus> {
  const result = {} as Record<LanguageId, LanguagePackStatus>;
  for (const lang of LANGUAGE_CATALOG) {
    result[lang.id] = {
      languageId: lang.id,
      status: lang.id === 'de' || lang.id === 'fr' || lang.id === 'ar' ? 'downloaded' : 'not-downloaded',
      progressPct: lang.id === 'de' || lang.id === 'fr' || lang.id === 'ar' ? 100 : 0,
      version: lang.version,
      sizeKb: lang.packSizeKb,
      updatedAt: new Date().toISOString(),
    };
  }
  return result;
}

export function createDefaultState(): PersistedAcademyState {
  return {
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    profile: {
      id: 'local-learner-1',
      name: 'Learner',
      explanationLang: 'en',
      activeLanguageId: 'de',
      dailyGoalMinutes: 20,
      interests: ['vocabulary', 'grammar', 'pronunciation', 'listening'],
      theme: 'light',
      onboardingCompleted: false,
      progressByLanguage: createInitialProgressByLanguage(),
      bookmarks: [],
      collections: [
        { id: 'col-travel', name: 'Travel & Relocation', wordIds: [] },
        { id: 'col-work', name: 'Work & Study', wordIds: [] },
      ],
      difficultWords: [],
      difficultWordsByLanguage: {},
      learnedWordIds: [],
      createdAt: new Date().toISOString(),
    },
    revisions: [],
    revisionHistory: [],
    mistakes: [],
    dailyStats: [],
    packStatuses: createDefaultPackStatuses(),
    customPacks: [],
  };
}

export function migrateAcademyState(raw: unknown): PersistedAcademyState {
  const defaults = createDefaultState();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const parsed = raw as Partial<PersistedAcademyState>;
  if (!parsed.profile || typeof parsed.profile !== 'object') {
    return defaults;
  }

  const mergedProgress = { ...defaults.profile.progressByLanguage };
  if (parsed.profile.progressByLanguage && typeof parsed.profile.progressByLanguage === 'object') {
    for (const lang of LANGUAGE_CATALOG) {
      const existingLangProg = parsed.profile.progressByLanguage[lang.id];
      if (existingLangProg && typeof existingLangProg === 'object') {
        mergedProgress[lang.id] = {
          currentLevel: existingLangProg.currentLevel ?? 'A1',
          completedLessons: Array.isArray(existingLangProg.completedLessons)
            ? existingLangProg.completedLessons
            : [],
          completedGrammar: Array.isArray(existingLangProg.completedGrammar)
            ? existingLangProg.completedGrammar
            : [],
          completedReading: Array.isArray(existingLangProg.completedReading)
            ? existingLangProg.completedReading
            : [],
          completedWriting: Array.isArray(existingLangProg.completedWriting)
            ? existingLangProg.completedWriting
            : [],
          passedExams: Array.isArray(existingLangProg.passedExams)
            ? existingLangProg.passedExams
            : [],
          placementCompleted: Boolean(existingLangProg.placementCompleted),
        };
      }
    }
  }

  const mergedPackStatuses = { ...defaults.packStatuses };
  if (parsed.packStatuses && typeof parsed.packStatuses === 'object') {
    for (const lang of LANGUAGE_CATALOG) {
      if (parsed.packStatuses[lang.id]) {
        mergedPackStatuses[lang.id] = {
          ...defaults.packStatuses[lang.id],
          ...parsed.packStatuses[lang.id],
        };
      }
    }
  }

  return {
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    profile: {
      ...defaults.profile,
      ...parsed.profile,
      bookmarks: Array.isArray(parsed.profile.bookmarks) ? parsed.profile.bookmarks : [],
      collections: Array.isArray(parsed.profile.collections)
        ? parsed.profile.collections
        : defaults.profile.collections,
      difficultWords: Array.isArray(parsed.profile.difficultWords)
        ? parsed.profile.difficultWords
        : [],
      difficultWordsByLanguage: (() => {
        const existingMap =
          parsed.profile.difficultWordsByLanguage &&
          typeof parsed.profile.difficultWordsByLanguage === 'object'
            ? { ...parsed.profile.difficultWordsByLanguage }
            : {};
        const legacy = Array.isArray(parsed.profile.difficultWords)
          ? parsed.profile.difficultWords
          : [];
        const activeId = parsed.profile.activeLanguageId ?? 'de';
        if (legacy.length > 0 && !existingMap[activeId]) {
          existingMap[activeId] = [...legacy];
        }
        return existingMap;
      })(),
      learnedWordIds: Array.isArray(parsed.profile.learnedWordIds)
        ? parsed.profile.learnedWordIds
        : [],
      interests: Array.isArray(parsed.profile.interests)
        ? parsed.profile.interests
        : defaults.profile.interests,
      progressByLanguage: mergedProgress,
    },
    revisions: Array.isArray(parsed.revisions) ? deduplicateRevisions(parsed.revisions) : [],
    revisionHistory: Array.isArray(parsed.revisionHistory)
      ? parsed.revisionHistory.slice(0, 200)
      : [],
    mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
    dailyStats: Array.isArray(parsed.dailyStats) ? parsed.dailyStats : [],
    packStatuses: mergedPackStatuses,
    customPacks: Array.isArray(parsed.customPacks) ? parsed.customPacks : [],
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadAcademyState(): Promise<LoadStateResult> {
  try {
    const db = await openDB();
    const loaded = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get('state');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (loaded && typeof loaded === 'object' && 'profile' in loaded) {
      return { state: migrateAcademyState(loaded) };
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_FALLBACK_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && 'profile' in parsed) {
        return { state: migrateAcademyState(parsed) };
      }
      return {
        state: createDefaultState(),
        recoveryNotice:
          'Stored local data had an unexpected format and was safely reset to defaults. If you have a JSON backup, you can restore it under Profile & Export.',
      };
    }
  } catch {
    return {
      state: createDefaultState(),
      recoveryNotice:
        'Local storage data appeared corrupted and was recovered cleanly. You can restore a backup JSON anytime in Profile & Export.',
    };
  }

  return { state: createDefaultState() };
}

export async function saveAcademyState(state: PersistedAcademyState): Promise<{
  ok: boolean;
  quotaExceeded?: boolean;
}> {
  let quotaExceeded = false;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      quotaExceeded = true;
    }
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, 'state');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return { ok: true, quotaExceeded };
  } catch {
    return { ok: !quotaExceeded, quotaExceeded };
  }
}

export function validateCustomPackJSON(rawText: string): {
  valid: boolean;
  pack?: CustomCurriculumPack;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'Pack must be a JSON object.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
      return { valid: false, error: 'Missing or invalid numeric schemaVersion.' };
    }
    if (typeof obj.languageId !== 'string' || !LANGUAGE_CATALOG.some((l) => l.id === obj.languageId)) {
      return { valid: false, error: 'Invalid or unsupported languageId.' };
    }
    if (typeof obj.packName !== 'string' || !obj.packName.trim()) {
      return { valid: false, error: 'Pack must include a non-empty packName.' };
    }
    if (!Array.isArray(obj.vocabulary)) {
      return { valid: false, error: 'Pack must contain a vocabulary array.' };
    }

    const cleanVocab = obj.vocabulary
      .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
      .map((v, idx) => ({
        id: typeof v.id === 'string' && v.id ? v.id : `custom-${Date.now()}-${idx}`,
        languageId: obj.languageId as LanguageId,
        word: String(v.word ?? '').trim(),
        meaningEn: String(v.meaningEn ?? '').trim(),
        meaningUr: String(v.meaningUr ?? '').trim() || 'ترجمہ دستیاب نہیں',
        pronunciation: String(v.pronunciation ?? '').trim(),
        ipa: String(v.ipa ?? '').trim(),
        partOfSpeech: String(v.partOfSpeech ?? 'Noun').trim(),
        gender: typeof v.gender === 'string' ? v.gender : undefined,
        pluralOrConjugation: typeof v.pluralOrConjugation === 'string' ? v.pluralOrConjugation : undefined,
        cefrLevel: (['A1', 'A2', 'B1', 'B2'].includes(String(v.cefrLevel)) ? v.cefrLevel : 'A1') as 'A1' | 'A2' | 'B1' | 'B2',
        topic: String(v.topic ?? 'Imported Pack').trim(),
        difficulty: 'Core' as const,
        similarityToEnglish: 'Medium' as const,
        frequencyRank: typeof v.frequencyRank === 'number' ? v.frequencyRank : 500 + idx,
        exampleSentence: String(v.exampleSentence ?? '').trim(),
        exampleTranslationEn: String(v.exampleTranslationEn ?? '').trim(),
        exampleTranslationUr: String(v.exampleTranslationUr ?? '').trim(),
        synonyms: Array.isArray(v.synonyms) ? v.synonyms.map(String) : [],
        antonyms: Array.isArray(v.antonyms) ? v.antonyms.map(String) : [],
        relatedWords: Array.isArray(v.relatedWords) ? v.relatedWords.map(String) : [],
        commonMistakeEn: String(v.commonMistakeEn ?? '').trim(),
        commonMistakeUr: String(v.commonMistakeUr ?? '').trim(),
      }))
      .filter((v) => v.word.length > 0 && v.meaningEn.length > 0);

    if (cleanVocab.length === 0) {
      return { valid: false, error: 'Pack contained zero valid vocabulary records (word + meaningEn required).' };
    }

    return {
      valid: true,
      pack: {
        schemaVersion: obj.schemaVersion,
        languageId: obj.languageId as LanguageId,
        packName: obj.packName.trim(),
        version: typeof obj.version === 'string' ? obj.version : '1.0.0',
        vocabulary: cleanVocab,
      },
    };
  } catch {
    return { valid: false, error: 'Invalid JSON syntax. No scripts or unsafe payloads allowed.' };
  }
}

export function validateBackupPayload(rawText: string): {
  valid: boolean;
  payload?: AppBackupPayload;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as Partial<AppBackupPayload>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.profile ||
      typeof parsed.profile !== 'object' ||
      typeof parsed.schemaVersion !== 'number' ||
      parsed.schemaVersion < 1 ||
      !parsed.profile.progressByLanguage
    ) {
      return { valid: false, error: 'Invalid LinguaMaster backup file structure.' };
    }
    const migrated = migrateAcademyState(parsed);
    return {
      valid: true,
      payload: {
        schemaVersion: migrated.schemaVersion,
        exportedAt: parsed.exportedAt ?? new Date().toISOString(),
        profile: migrated.profile,
        revisions: migrated.revisions,
        revisionHistory: migrated.revisionHistory,
        mistakes: migrated.mistakes,
        dailyStats: migrated.dailyStats,
        packStatuses: migrated.packStatuses,
        customPacks: migrated.customPacks,
      },
    };
  } catch {
    return { valid: false, error: 'Could not parse backup JSON file.' };
  }
}
