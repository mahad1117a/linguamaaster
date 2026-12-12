import type {
  AppBackupPayload,
  CustomCurriculumPack,
  DailyLearningStat,
  LanguageId,
  LanguagePackStatus,
  LearningInterest,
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

const MAX_BACKUP_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PACK_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_REVISIONS = 5000;
const MAX_MISTAKES = 100;
const MAX_DAILY_STATS = 365;
const MAX_CUSTOM_PACKS = 50;
const MAX_PACK_WORDS = 2500;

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

function safeJsonParse(rawText: string): unknown {
  return JSON.parse(rawText, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function safeStr(val: unknown, fallback: string, maxLen = 200): string {
  return typeof val === 'string' ? val.slice(0, maxLen) : fallback;
}

function safeStrArray(val: unknown, maxItems = 5000, maxItemLen = 180): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .slice(0, maxItems)
    .map((v) => v.slice(0, maxItemLen));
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
  if (!isPlainObject(raw)) {
    return defaults;
  }

  const parsed = raw as Partial<PersistedAcademyState>;
  if (!isPlainObject(parsed.profile)) {
    return defaults;
  }

  const mergedProgress = { ...defaults.profile.progressByLanguage };
  if (isPlainObject(parsed.profile.progressByLanguage)) {
    for (const lang of LANGUAGE_CATALOG) {
      const existingLangProg = parsed.profile.progressByLanguage[lang.id];
      if (isPlainObject(existingLangProg)) {
        const level =
          existingLangProg.currentLevel === 'A1' ||
          existingLangProg.currentLevel === 'A2' ||
          existingLangProg.currentLevel === 'B1' ||
          existingLangProg.currentLevel === 'B2'
            ? existingLangProg.currentLevel
            : 'A1';
        mergedProgress[lang.id] = {
          currentLevel: level,
          completedLessons: safeStrArray(existingLangProg.completedLessons, 1000, 100),
          completedGrammar: safeStrArray(existingLangProg.completedGrammar, 1000, 100),
          completedReading: safeStrArray(existingLangProg.completedReading, 1000, 100),
          completedWriting: safeStrArray(existingLangProg.completedWriting, 1000, 100),
          passedExams: safeStrArray(existingLangProg.passedExams, 20, 10).filter(
            (e): e is 'A1' | 'A2' | 'B1' | 'B2' =>
              e === 'A1' || e === 'A2' || e === 'B1' || e === 'B2'
          ),
          placementCompleted: Boolean(existingLangProg.placementCompleted),
        };
      }
    }
  }

  const mergedPackStatuses = { ...defaults.packStatuses };
  if (isPlainObject(parsed.packStatuses)) {
    for (const lang of LANGUAGE_CATALOG) {
      const st = parsed.packStatuses[lang.id];
      if (isPlainObject(st)) {
        mergedPackStatuses[lang.id] = {
          ...defaults.packStatuses[lang.id],
          status:
            st.status === 'downloaded' ||
            st.status === 'paused' ||
            st.status === 'not-downloaded'
              ? st.status
              : defaults.packStatuses[lang.id].status,
          progressPct:
            typeof st.progressPct === 'number' && Number.isFinite(st.progressPct)
              ? Math.min(100, Math.max(0, st.progressPct))
              : defaults.packStatuses[lang.id].progressPct,
          updatedAt: safeStr(st.updatedAt, defaults.packStatuses[lang.id].updatedAt, 64),
        };
      }
    }
  }

  const validLang = LANGUAGE_CATALOG.some((l) => l.id === parsed.profile?.activeLanguageId)
    ? (parsed.profile.activeLanguageId as LanguageId)
    : 'de';

  const safeCollections = Array.isArray(parsed.profile.collections)
    ? parsed.profile.collections
        .filter(isPlainObject)
        .slice(0, 100)
        .map((c, idx) => ({
          id: safeStr(c.id, `col-${idx}`, 64),
          name: safeStr(c.name, 'Collection', 80),
          wordIds: safeStrArray(c.wordIds, 1000, 100),
        }))
    : defaults.profile.collections;

  const safeRevisions = Array.isArray(parsed.revisions)
    ? deduplicateRevisions(
        parsed.revisions
          .filter(
            (r): r is RevisionItem =>
              isPlainObject(r) &&
              typeof r.id === 'string' &&
              typeof r.word === 'string' &&
              typeof r.languageId === 'string' &&
              LANGUAGE_CATALOG.some((l) => l.id === r.languageId)
          )
          .slice(0, MAX_REVISIONS)
          .map((r) => ({
            ...r,
            easeFactor:
              typeof r.easeFactor === 'number' && Number.isFinite(r.easeFactor)
                ? Math.min(5, Math.max(1.3, r.easeFactor))
                : 2.5,
            intervalDays:
              typeof r.intervalDays === 'number' && Number.isFinite(r.intervalDays)
                ? Math.max(0, Math.round(r.intervalDays))
                : 0,
            repetitions:
              typeof r.repetitions === 'number' && Number.isFinite(r.repetitions)
                ? Math.max(0, Math.round(r.repetitions))
                : 0,
            lapses:
              typeof r.lapses === 'number' && Number.isFinite(r.lapses)
                ? Math.max(0, Math.round(r.lapses))
                : 0,
          }))
      )
    : [];

  const safeMistakes = Array.isArray(parsed.mistakes)
    ? parsed.mistakes
        .filter((m): m is MistakeRecord => isPlainObject(m) && typeof m.id === 'string')
        .slice(0, MAX_MISTAKES)
    : [];

  const safeDailyStats = Array.isArray(parsed.dailyStats)
    ? parsed.dailyStats
        .filter((d): d is DailyLearningStat => isPlainObject(d) && typeof d.date === 'string')
        .slice(-MAX_DAILY_STATS)
    : [];

  const safeCustomPacks = Array.isArray(parsed.customPacks)
    ? parsed.customPacks
        .filter(
          (p): p is CustomCurriculumPack =>
            isPlainObject(p) &&
            typeof p.packName === 'string' &&
            typeof p.languageId === 'string' &&
            LANGUAGE_CATALOG.some((l) => l.id === p.languageId) &&
            Array.isArray(p.vocabulary)
        )
        .slice(0, MAX_CUSTOM_PACKS)
    : [];

  return {
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    profile: {
      ...defaults.profile,
      id: safeStr(parsed.profile.id, defaults.profile.id, 64),
      name: safeStr(parsed.profile.name, defaults.profile.name, 80).trim() || 'Learner',
      explanationLang: parsed.profile.explanationLang === 'ur' ? 'ur' : 'en',
      activeLanguageId: validLang,
      dailyGoalMinutes:
        parsed.profile.dailyGoalMinutes === 10 ||
        parsed.profile.dailyGoalMinutes === 20 ||
        parsed.profile.dailyGoalMinutes === 30 ||
        parsed.profile.dailyGoalMinutes === 45 ||
        parsed.profile.dailyGoalMinutes === 60
          ? parsed.profile.dailyGoalMinutes
          : defaults.profile.dailyGoalMinutes,
      theme: parsed.profile.theme === 'dark' ? 'dark' : 'light',
      onboardingCompleted: Boolean(parsed.profile.onboardingCompleted),
      createdAt: safeStr(parsed.profile.createdAt, defaults.profile.createdAt, 64),
      lastBackupAt:
        typeof parsed.profile.lastBackupAt === 'string'
          ? parsed.profile.lastBackupAt.slice(0, 64)
          : undefined,
      lastLesson: isPlainObject(parsed.profile.lastLesson) ? parsed.profile.lastLesson : undefined,
      bookmarks: safeStrArray(parsed.profile.bookmarks, 5000, 120),
      collections: safeCollections,
      difficultWords: safeStrArray(parsed.profile.difficultWords, 1000, 200),
      difficultWordsByLanguage: (() => {
        const existingMap: Partial<Record<LanguageId, string[]>> = {};
        if (isPlainObject(parsed.profile.difficultWordsByLanguage)) {
          for (const lang of LANGUAGE_CATALOG) {
            const list = parsed.profile.difficultWordsByLanguage[lang.id];
            if (Array.isArray(list)) {
              existingMap[lang.id] = safeStrArray(list, 1000, 200);
            }
          }
        }
        const legacy = safeStrArray(parsed.profile.difficultWords, 1000, 200);
        if (legacy.length > 0 && !existingMap[validLang]) {
          existingMap[validLang] = [...legacy];
        }
        return existingMap;
      })(),
      learnedWordIds: safeStrArray(parsed.profile.learnedWordIds, 5000, 120),
      interests: Array.isArray(parsed.profile.interests)
        ? safeStrArray(parsed.profile.interests, 20, 40).filter(
            (i): i is LearningInterest =>
              i === 'vocabulary' ||
              i === 'grammar' ||
              i === 'pronunciation' ||
              i === 'listening' ||
              i === 'reading' ||
              i === 'writing' ||
              i === 'speaking'
          )
        : defaults.profile.interests,
      progressByLanguage: mergedProgress,
    },
    revisions: safeRevisions,
    revisionHistory: Array.isArray(parsed.revisionHistory)
      ? parsed.revisionHistory.filter(isPlainObject).slice(0, 200) as unknown as RevisionHistoryEntry[]
      : [],
    mistakes: safeMistakes,
    dailyStats: safeDailyStats,
    packStatuses: mergedPackStatuses,
    customPacks: safeCustomPacks,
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
      const parsed = safeJsonParse(raw);
      if (isPlainObject(parsed) && 'profile' in parsed) {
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
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { valid: false, error: 'Custom pack JSON cannot be empty.' };
  }
  if (rawText.length > MAX_PACK_IMPORT_BYTES) {
    return { valid: false, error: 'Custom pack file exceeds the safe 5 MB import limit.' };
  }

  try {
    const parsed = safeJsonParse(rawText);
    if (!isPlainObject(parsed)) {
      return { valid: false, error: 'Pack must be a JSON object.' };
    }
    const obj = parsed;
    if (
      typeof obj.schemaVersion !== 'number' ||
      !Number.isFinite(obj.schemaVersion) ||
      obj.schemaVersion < 1 ||
      obj.schemaVersion > 10
    ) {
      return { valid: false, error: 'Missing or invalid numeric schemaVersion.' };
    }
    if (typeof obj.languageId !== 'string' || !LANGUAGE_CATALOG.some((l) => l.id === obj.languageId)) {
      return { valid: false, error: 'Invalid or unsupported languageId.' };
    }
    if (typeof obj.packName !== 'string' || !obj.packName.trim() || obj.packName.length > 120) {
      return { valid: false, error: 'Pack must include a valid packName (1–120 characters).' };
    }
    if (!Array.isArray(obj.vocabulary)) {
      return { valid: false, error: 'Pack must contain a vocabulary array.' };
    }
    if (obj.vocabulary.length > MAX_PACK_WORDS) {
      return {
        valid: false,
        error: `Custom pack exceeds the safe ${MAX_PACK_WORDS}-word limit.`,
      };
    }

    const cleanVocab = obj.vocabulary
      .filter((v): v is Record<string, unknown> => isPlainObject(v))
      .map((v, idx) => ({
        id:
          typeof v.id === 'string' && v.id
            ? v.id.slice(0, 64)
            : `custom-${Date.now()}-${idx}`,
        languageId: obj.languageId as LanguageId,
        word: safeStr(v.word, '', 200).trim(),
        meaningEn: safeStr(v.meaningEn, '', 300).trim(),
        meaningUr: safeStr(v.meaningUr, '', 300).trim() || 'ترجمہ دستیاب نہیں',
        pronunciation: safeStr(v.pronunciation, '', 200).trim(),
        ipa: safeStr(v.ipa, '', 120).trim(),
        partOfSpeech: safeStr(v.partOfSpeech, 'Noun', 40).trim(),
        gender: typeof v.gender === 'string' ? v.gender.slice(0, 30) : undefined,
        pluralOrConjugation:
          typeof v.pluralOrConjugation === 'string'
            ? v.pluralOrConjugation.slice(0, 120)
            : undefined,
        cefrLevel: (['A1', 'A2', 'B1', 'B2'].includes(String(v.cefrLevel))
          ? v.cefrLevel
          : 'A1') as 'A1' | 'A2' | 'B1' | 'B2',
        topic: safeStr(v.topic, 'Imported Pack', 80).trim(),
        difficulty: 'Core' as const,
        similarityToEnglish: 'Medium' as const,
        frequencyRank:
          typeof v.frequencyRank === 'number' && Number.isFinite(v.frequencyRank)
            ? v.frequencyRank
            : 500 + idx,
        exampleSentence: safeStr(v.exampleSentence, '', 400).trim(),
        exampleTranslationEn: safeStr(v.exampleTranslationEn, '', 400).trim(),
        exampleTranslationUr: safeStr(v.exampleTranslationUr, '', 400).trim(),
        synonyms: Array.isArray(v.synonyms) ? safeStrArray(v.synonyms, 20, 80) : [],
        antonyms: Array.isArray(v.antonyms) ? safeStrArray(v.antonyms, 20, 80) : [],
        relatedWords: Array.isArray(v.relatedWords) ? safeStrArray(v.relatedWords, 20, 80) : [],
        commonMistakeEn: safeStr(v.commonMistakeEn, '', 400).trim(),
        commonMistakeUr: safeStr(v.commonMistakeUr, '', 400).trim(),
      }))
      .filter((v) => v.word.length > 0 && v.meaningEn.length > 0);

    if (cleanVocab.length === 0) {
      return {
        valid: false,
        error: 'Pack contained zero valid vocabulary records (word + meaningEn required).',
      };
    }

    return {
      valid: true,
      pack: {
        schemaVersion: obj.schemaVersion,
        languageId: obj.languageId as LanguageId,
        packName: obj.packName.trim(),
        version: typeof obj.version === 'string' ? obj.version.slice(0, 32) : '1.0.0',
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
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { valid: false, error: 'Backup file is empty.' };
  }
  if (rawText.length > MAX_BACKUP_IMPORT_BYTES) {
    return {
      valid: false,
      error: 'Backup file exceeds the safe 10 MB import size limit.',
    };
  }

  try {
    const parsed = safeJsonParse(rawText) as Partial<AppBackupPayload>;
    if (
      !isPlainObject(parsed) ||
      !isPlainObject(parsed.profile) ||
      typeof parsed.schemaVersion !== 'number' ||
      !Number.isInteger(parsed.schemaVersion) ||
      parsed.schemaVersion < 1 ||
      parsed.schemaVersion > CURRENT_STATE_SCHEMA_VERSION ||
      !isPlainObject(parsed.profile.progressByLanguage)
    ) {
      return { valid: false, error: 'Invalid LinguaMaster backup file structure or schema version.' };
    }
    if (parsed.revisions !== undefined && !Array.isArray(parsed.revisions)) {
      return { valid: false, error: 'Malformed revisions list in backup file.' };
    }
    if (parsed.mistakes !== undefined && !Array.isArray(parsed.mistakes)) {
      return { valid: false, error: 'Malformed mistakes list in backup file.' };
    }
    if (parsed.dailyStats !== undefined && !Array.isArray(parsed.dailyStats)) {
      return { valid: false, error: 'Malformed dailyStats list in backup file.' };
    }

    const migrated = migrateAcademyState(parsed);
    return {
      valid: true,
      payload: {
        schemaVersion: migrated.schemaVersion,
        exportedAt:
          typeof parsed.exportedAt === 'string'
            ? parsed.exportedAt.slice(0, 64)
            : new Date().toISOString(),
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
