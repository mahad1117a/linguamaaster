import type {
  AppBackupPayload,
  CEFRLevel,
  CustomCurriculumPack,
  DailyLearningStat,
  LanguageId,
  LanguagePackStatus,
  LearningInterest,
  MistakeRecord,
  RevisionHistoryEntry,
  RevisionItem,
  UserProfile,
  VocabularyEntry,
} from '../types/academy';
import { LANGUAGE_CATALOG } from '../data/languages';
import { deduplicateRevisions, normalizeReviewDateUtc } from './sm2';

export const DB_NAME = 'linguamaster_offline_db';
export const DB_VERSION = 3;
export const LEGACY_STORE_NAME = 'academy_kv';
export const STORE_USER_PROFILE = 'user_profile';
export const STORE_LESSON_PROGRESS = 'lesson_progress';
export const STORE_SM2_CARDS = 'sm2_cards';
export const STORE_BOOKMARKS_MISTAKES = 'bookmarks_mistakes';
export const STORE_CACHED_PACKS = 'cached_packs';
export const STORE_META_STATE = 'meta_state';

const LS_FALLBACK_KEY = 'linguamaster_fallback_state_v1';
export const CURRENT_STATE_SCHEMA_VERSION = 3;
export const SYNC_CHANNEL_NAME = 'linguamaster_sync_v8';

const MAX_BACKUP_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PACK_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_REVISIONS = 5000;
const MAX_MISTAKES = 100;
const MAX_DAILY_STATS = 365;
const MAX_CUSTOM_PACKS = 50;
const MAX_PACK_WORDS = 2500;
const QUOTA_EVICTION_THRESHOLD = 0.85;

export type GranularStoreName =
  | typeof STORE_USER_PROFILE
  | typeof STORE_LESSON_PROGRESS
  | typeof STORE_SM2_CARDS
  | typeof STORE_BOOKMARKS_MISTAKES
  | typeof STORE_CACHED_PACKS
  | typeof STORE_META_STATE;

export interface LessonProgressRecord {
  lessonId: string;
  lang: LanguageId;
  level: CEFRLevel;
  kind: 'lesson' | 'grammar' | 'reading' | 'writing' | 'exam';
  completedAt: string;
}

export interface Sm2CardRecord extends RevisionItem {
  cardId: string;
  lang: LanguageId;
  nextReviewDate: string; // UTC YYYY-MM-DD
}

export interface BookmarkMistakeRecord {
  id: string;
  type: 'bookmark' | 'mistake' | 'difficult';
  lang: LanguageId;
  payload: string | MistakeRecord;
  updatedAt: string;
}

export interface CachedPackRecord {
  packKey: string; // `${lang}_${level}_v${schemaVersion}` or `${lang}_full_v${schemaVersion}`
  lang: LanguageId;
  level: CEFRLevel | 'ALL';
  schemaVersion: number;
  vocabulary: VocabularyEntry[];
  byteSize: number;
  cachedAt: string;
  lastAccessedAt: number;
}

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

export interface SignedBackupPayload extends AppBackupPayload {
  checksumSha256?: string;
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
            nextReviewDate: r.nextReviewDate ?? normalizeReviewDateUtc(r.nextReviewAt),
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
      ? (parsed.revisionHistory.filter(isPlainObject).slice(0, 200) as unknown as RevisionHistoryEntry[])
      : [],
    mistakes: safeMistakes,
    dailyStats: safeDailyStats,
    packStatuses: mergedPackStatuses,
    customPacks: safeCustomPacks,
  };
}

export function openAcademyDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.createObjectStore(LEGACY_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(STORE_USER_PROFILE)) {
        db.createObjectStore(STORE_USER_PROFILE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_LESSON_PROGRESS)) {
        const lp = db.createObjectStore(STORE_LESSON_PROGRESS, { keyPath: 'lessonId' });
        lp.createIndex('lang', 'lang', { unique: false });
        lp.createIndex('level', 'level', { unique: false });
        lp.createIndex('completedAt', 'completedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SM2_CARDS)) {
        const sm2 = db.createObjectStore(STORE_SM2_CARDS, { keyPath: 'cardId' });
        sm2.createIndex('lang', 'lang', { unique: false });
        sm2.createIndex('nextReviewDate', 'nextReviewDate', { unique: false });
        sm2.createIndex('easeFactor', 'easeFactor', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BOOKMARKS_MISTAKES)) {
        const bm = db.createObjectStore(STORE_BOOKMARKS_MISTAKES, { keyPath: 'id' });
        bm.createIndex('type', 'type', { unique: false });
        bm.createIndex('lang', 'lang', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CACHED_PACKS)) {
        const cp = db.createObjectStore(STORE_CACHED_PACKS, { keyPath: 'packKey' });
        cp.createIndex('lang', 'lang', { unique: false });
        cp.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META_STATE)) {
        db.createObjectStore(STORE_META_STATE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function txGet<T>(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function txGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function buildLessonProgressRecords(profile: UserProfile): LessonProgressRecord[] {
  const now = new Date().toISOString();
  const records: LessonProgressRecord[] = [];
  for (const lang of LANGUAGE_CATALOG) {
    const prog = profile.progressByLanguage[lang.id];
    if (!prog) continue;
    for (const id of prog.completedLessons) {
      records.push({ lessonId: `${lang.id}:lesson:${id}`, lang: lang.id, level: prog.currentLevel, kind: 'lesson', completedAt: now });
    }
    for (const id of prog.completedGrammar) {
      records.push({ lessonId: `${lang.id}:grammar:${id}`, lang: lang.id, level: prog.currentLevel, kind: 'grammar', completedAt: now });
    }
    for (const id of prog.completedReading) {
      records.push({ lessonId: `${lang.id}:reading:${id}`, lang: lang.id, level: prog.currentLevel, kind: 'reading', completedAt: now });
    }
    for (const id of prog.completedWriting) {
      records.push({ lessonId: `${lang.id}:writing:${id}`, lang: lang.id, level: prog.currentLevel, kind: 'writing', completedAt: now });
    }
    for (const lvl of prog.passedExams) {
      records.push({ lessonId: `${lang.id}:exam:${lvl}`, lang: lang.id, level: lvl, kind: 'exam', completedAt: now });
    }
  }
  return records;
}

function buildSm2Records(revisions: RevisionItem[]): Sm2CardRecord[] {
  return revisions.map((r) => ({
    ...r,
    cardId: r.id,
    lang: r.languageId,
    nextReviewDate: r.nextReviewDate ?? normalizeReviewDateUtc(r.nextReviewAt),
  }));
}

function buildBookmarkMistakeRecords(state: PersistedAcademyState): BookmarkMistakeRecord[] {
  const now = new Date().toISOString();
  const records: BookmarkMistakeRecord[] = [];
  for (const bmId of state.profile.bookmarks) {
    const prefix = bmId.split('-')[0];
    const lang = LANGUAGE_CATALOG.some((l) => l.id === prefix)
      ? (prefix as LanguageId)
      : state.profile.activeLanguageId;
    records.push({ id: `bm:${bmId}`, type: 'bookmark', lang, payload: bmId, updatedAt: now });
  }
  for (const m of state.mistakes) {
    records.push({ id: `mk:${m.id}`, type: 'mistake', lang: m.languageId, payload: m, updatedAt: m.recordedAt });
  }
  const byLang = state.profile.difficultWordsByLanguage ?? {};
  for (const [langKey, words] of Object.entries(byLang)) {
    for (const word of words ?? []) {
      records.push({
        id: `df:${langKey}:${word.slice(0, 60)}`,
        type: 'difficult',
        lang: langKey as LanguageId,
        payload: word,
        updatedAt: now,
      });
    }
  }
  return records;
}

async function writeGranularStoresNow(
  state: PersistedAcademyState,
  storesToWrite?: Set<GranularStoreName>
): Promise<{ ok: boolean; quotaExceeded?: boolean }> {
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
    const db = await openAcademyDB();
    const targetStores: GranularStoreName[] = storesToWrite
      ? Array.from(storesToWrite)
      : [
          STORE_USER_PROFILE,
          STORE_LESSON_PROGRESS,
          STORE_SM2_CARDS,
          STORE_BOOKMARKS_MISTAKES,
          STORE_META_STATE,
        ];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(targetStores, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);

      if (targetStores.includes(STORE_USER_PROFILE)) {
        tx.objectStore(STORE_USER_PROFILE).put(state.profile);
      }
      if (targetStores.includes(STORE_LESSON_PROGRESS)) {
        const lpStore = tx.objectStore(STORE_LESSON_PROGRESS);
        lpStore.clear();
        for (const rec of buildLessonProgressRecords(state.profile)) {
          lpStore.put(rec);
        }
      }
      if (targetStores.includes(STORE_SM2_CARDS)) {
        const sm2Store = tx.objectStore(STORE_SM2_CARDS);
        sm2Store.clear();
        for (const rec of buildSm2Records(state.revisions)) {
          sm2Store.put(rec);
        }
      }
      if (targetStores.includes(STORE_BOOKMARKS_MISTAKES)) {
        const bmStore = tx.objectStore(STORE_BOOKMARKS_MISTAKES);
        bmStore.clear();
        for (const rec of buildBookmarkMistakeRecords(state)) {
          bmStore.put(rec);
        }
      }
      if (targetStores.includes(STORE_META_STATE)) {
        const metaStore = tx.objectStore(STORE_META_STATE);
        metaStore.put(state.schemaVersion, 'schemaVersion');
        metaStore.put(state.revisionHistory, 'revisionHistory');
        metaStore.put(state.dailyStats, 'dailyStats');
        metaStore.put(state.packStatuses, 'packStatuses');
        metaStore.put(state.customPacks, 'customPacks');
        metaStore.put(state.mistakes, 'mistakes');
      }
    });

    return { ok: true, quotaExceeded };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      quotaExceeded = true;
    }
    return { ok: !quotaExceeded, quotaExceeded };
  }
}

export interface CrossTabSyncMessage {
  type: 'STORE_UPDATED';
  stores: GranularStoreName[];
  senderId: string;
  timestamp: number;
}

const TAB_SENDER_ID = `tab-${Math.random().toString(36).slice(2, 10)}`;

export function createSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(SYNC_CHANNEL_NAME);
  } catch {
    return null;
  }
}

export function subscribeCrossTabSync(
  onRemoteUpdate: (msg: CrossTabSyncMessage) => void
): () => void {
  const channel = createSyncChannel();
  if (!channel) return () => {};
  channel.onmessage = (ev: MessageEvent<CrossTabSyncMessage>) => {
    const data = ev.data;
    if (data && data.type === 'STORE_UPDATED' && data.senderId !== TAB_SENDER_ID) {
      onRemoteUpdate(data);
    }
  };
  return () => {
    try {
      channel.close();
    } catch {
      // ignore
    }
  };
}

/**
 * Coalesces rapid state mutations into 300ms debounced batches per store
 * with serialized transactional write locks and hydration protection.
 */
export class WriteQueueManager {
  private pendingState: PersistedAcademyState | null = null;
  private dirtyStores = new Set<GranularStoreName>();
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private lockPromise: Promise<{ ok: boolean; quotaExceeded?: boolean }> = Promise.resolve({
    ok: true,
  });
  private hydrated = false;
  private pendingResolvers: Array<(res: { ok: boolean; quotaExceeded?: boolean }) => void> = [];
  private readonly debounceMs: number;

  constructor(debounceMs = 300) {
    this.debounceMs = debounceMs;
  }

  setHydrated(ready: boolean): void {
    this.hydrated = ready;
  }

  isHydrated(): boolean {
    return this.hydrated;
  }

  enqueue(
    state: PersistedAcademyState,
    stores: GranularStoreName[] = [
      STORE_USER_PROFILE,
      STORE_LESSON_PROGRESS,
      STORE_SM2_CARDS,
      STORE_BOOKMARKS_MISTAKES,
      STORE_META_STATE,
    ],
    options: { bypassHydrationGuard?: boolean } = {}
  ): Promise<{ ok: boolean; quotaExceeded?: boolean }> {
    if (!this.hydrated && !options.bypassHydrationGuard) {
      return Promise.resolve({ ok: false });
    }

    this.pendingState = state;
    for (const s of stores) {
      this.dirtyStores.add(s);
    }

    return new Promise((resolve) => {
      this.pendingResolvers.push(resolve);
      if (this.debounceTimer !== null) {
        clearTimeout(this.debounceTimer);
      }
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        void this.flush();
      }, this.debounceMs);
    });
  }

  flush(): Promise<{ ok: boolean; quotaExceeded?: boolean }> {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    const stateToWrite = this.pendingState;
    if (!stateToWrite) {
      return this.lockPromise;
    }

    const storesSnapshot = new Set(this.dirtyStores);
    const resolvers = this.pendingResolvers;
    this.pendingState = null;
    this.dirtyStores.clear();
    this.pendingResolvers = [];

    this.lockPromise = this.lockPromise.then(async () => {
      const res = await writeGranularStoresNow(stateToWrite, storesSnapshot);
      if (res.ok) {
        const ch = createSyncChannel();
        if (ch) {
          try {
            const msg: CrossTabSyncMessage = {
              type: 'STORE_UPDATED',
              stores: Array.from(storesSnapshot),
              senderId: TAB_SENDER_ID,
              timestamp: Date.now(),
            };
            ch.postMessage(msg);
            ch.close();
          } catch {
            // ignore
          }
        }
      }
      for (const r of resolvers) r(res);
      return res;
    });

    return this.lockPromise;
  }

  reset(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.pendingState = null;
    this.dirtyStores.clear();
    for (const r of this.pendingResolvers) r({ ok: false });
    this.pendingResolvers = [];
  }
}

export const writeQueueManager = new WriteQueueManager(300);

export async function loadAcademyState(): Promise<LoadStateResult> {
  try {
    const db = await openAcademyDB();
    const profiles = await txGetAll<UserProfile>(db, STORE_USER_PROFILE);
    if (profiles.length > 0 && isPlainObject(profiles[0])) {
      const profile = profiles[0];
      const [sm2Cards, bmRecords, metaSchema, revHistory, dailyStats, packStatuses, customPacks, storedMistakes] =
        await Promise.all([
          txGetAll<Sm2CardRecord>(db, STORE_SM2_CARDS),
          txGetAll<BookmarkMistakeRecord>(db, STORE_BOOKMARKS_MISTAKES),
          txGet<number>(db, STORE_META_STATE, 'schemaVersion'),
          txGet<RevisionHistoryEntry[]>(db, STORE_META_STATE, 'revisionHistory'),
          txGet<DailyLearningStat[]>(db, STORE_META_STATE, 'dailyStats'),
          txGet<Record<LanguageId, LanguagePackStatus>>(db, STORE_META_STATE, 'packStatuses'),
          txGet<CustomCurriculumPack[]>(db, STORE_META_STATE, 'customPacks'),
          txGet<MistakeRecord[]>(db, STORE_META_STATE, 'mistakes'),
        ]);

      const mistakesFromBm = bmRecords
        .filter((r) => r.type === 'mistake' && isPlainObject(r.payload))
        .map((r) => r.payload as MistakeRecord);

      const reconstructed: Partial<PersistedAcademyState> = {
        schemaVersion: metaSchema ?? CURRENT_STATE_SCHEMA_VERSION,
        profile,
        revisions: sm2Cards,
        revisionHistory: revHistory ?? [],
        mistakes: storedMistakes && storedMistakes.length >= mistakesFromBm.length ? storedMistakes : mistakesFromBm,
        dailyStats: dailyStats ?? [],
        packStatuses: packStatuses ?? createDefaultPackStatuses(),
        customPacks: customPacks ?? [],
      };
      writeQueueManager.setHydrated(true);
      return { state: migrateAcademyState(reconstructed) };
    }

    // One-time V7 -> V8 migration from legacy monolithic academy_kv store
    if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
      const legacy = await txGet<unknown>(db, LEGACY_STORE_NAME, 'state');
      if (legacy && typeof legacy === 'object' && 'profile' in legacy) {
        const migrated = migrateAcademyState(legacy);
        await writeGranularStoresNow(migrated);
        writeQueueManager.setHydrated(true);
        return { state: migrated };
      }
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_FALLBACK_KEY) : null;
    if (raw) {
      const parsed = safeJsonParse(raw);
      if (isPlainObject(parsed) && 'profile' in parsed) {
        const migrated = migrateAcademyState(parsed);
        writeQueueManager.setHydrated(true);
        return { state: migrated };
      }
      writeQueueManager.setHydrated(true);
      return {
        state: createDefaultState(),
        recoveryNotice:
          'Stored local data had an unexpected format and was safely reset to defaults. If you have a JSON backup, you can restore it under Profile & Export.',
      };
    }
  } catch {
    writeQueueManager.setHydrated(true);
    return {
      state: createDefaultState(),
      recoveryNotice:
        'Local storage data appeared corrupted and was recovered cleanly. You can restore a backup JSON anytime in Profile & Export.',
    };
  }

  writeQueueManager.setHydrated(true);
  return { state: createDefaultState() };
}

export async function saveAcademyState(
  state: PersistedAcademyState,
  options: { immediate?: boolean; stores?: GranularStoreName[] } = {}
): Promise<{
  ok: boolean;
  quotaExceeded?: boolean;
}> {
  if (options.immediate) {
    return writeGranularStoresNow(state, options.stores ? new Set(options.stores) : undefined);
  }
  return writeQueueManager.enqueue(state, options.stores, { bypassHydrationGuard: true });
}

export async function readCachedLanguagePack(packKey: string): Promise<CachedPackRecord | null> {
  try {
    const db = await openAcademyDB();
    const rec = await txGet<CachedPackRecord>(db, STORE_CACHED_PACKS, packKey);
    if (!rec || !isPlainObject(rec) || !Array.isArray(rec.vocabulary)) {
      return null;
    }
    // Touch LRU timestamp asynchronously
    const tx = db.transaction(STORE_CACHED_PACKS, 'readwrite');
    tx.objectStore(STORE_CACHED_PACKS).put({ ...rec, lastAccessedAt: Date.now() });
    return rec;
  } catch {
    return null;
  }
}

export async function purgeCachedLanguagePack(packKey: string): Promise<void> {
  try {
    const db = await openAcademyDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_CACHED_PACKS, 'readwrite');
      tx.objectStore(STORE_CACHED_PACKS).delete(packKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function purgeLanguagePacksByLang(languageId: LanguageId): Promise<void> {
  try {
    const db = await openAcademyDB();
    const all = await txGetAll<CachedPackRecord>(db, STORE_CACHED_PACKS);
    const toDelete = all.filter((p) => p.lang === languageId).map((p) => p.packKey);
    if (toDelete.length === 0) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_CACHED_PACKS, 'readwrite');
      const store = tx.objectStore(STORE_CACHED_PACKS);
      for (const k of toDelete) store.delete(k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function evictLruCachedPacksIfNeeded(activeLanguageId: LanguageId): Promise<number> {
  try {
    let shouldEvict = false;
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const estimate = await navigator.storage.estimate();
      if (
        typeof estimate.usage === 'number' &&
        typeof estimate.quota === 'number' &&
        estimate.quota > 0 &&
        estimate.usage / estimate.quota > QUOTA_EVICTION_THRESHOLD
      ) {
        shouldEvict = true;
      }
    }
    if (!shouldEvict) return 0;

    const db = await openAcademyDB();
    const all = await txGetAll<CachedPackRecord>(db, STORE_CACHED_PACKS);
    const evictable = all
      .filter((p) => p.lang !== activeLanguageId)
      .sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

    let removed = 0;
    const toRemove = evictable.slice(0, Math.max(1, Math.ceil(evictable.length / 2)));
    if (toRemove.length > 0) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_CACHED_PACKS, 'readwrite');
        const store = tx.objectStore(STORE_CACHED_PACKS);
        for (const p of toRemove) {
          store.delete(p.packKey);
          removed += 1;
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    return removed;
  } catch {
    return 0;
  }
}

export async function writeCachedLanguagePack(
  record: Omit<CachedPackRecord, 'lastAccessedAt' | 'cachedAt' | 'byteSize'>,
  activeLanguageId: LanguageId
): Promise<void> {
  try {
    await evictLruCachedPacksIfNeeded(activeLanguageId);
    const db = await openAcademyDB();
    const byteSize = JSON.stringify(record.vocabulary).length;
    const fullRecord: CachedPackRecord = {
      ...record,
      byteSize,
      cachedAt: new Date().toISOString(),
      lastAccessedAt: Date.now(),
    };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_CACHED_PACKS, 'readwrite');
      tx.objectStore(STORE_CACHED_PACKS).put(fullRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota errors safely
  }
}

export async function computeSha256Hex(input: string): Promise<string> {
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash if SubtleCrypto is absent in restricted contexts
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function createSignedBackupPayload(
  state: Pick<
    PersistedAcademyState,
    'profile' | 'revisions' | 'revisionHistory' | 'mistakes' | 'dailyStats' | 'packStatuses' | 'customPacks'
  >
): Promise<SignedBackupPayload> {
  const corePayload: AppBackupPayload = {
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile: state.profile,
    revisions: state.revisions,
    revisionHistory: state.revisionHistory,
    mistakes: state.mistakes,
    dailyStats: state.dailyStats,
    packStatuses: state.packStatuses,
    customPacks: state.customPacks,
  };
  const checksumSha256 = await computeSha256Hex(JSON.stringify(corePayload));
  return { ...corePayload, checksumSha256 };
}

export async function validateBackupPayloadWithChecksum(rawText: string): Promise<{
  valid: boolean;
  payload?: AppBackupPayload;
  checksumVerified?: boolean;
  error?: string;
}> {
  const baseCheck = validateBackupPayload(rawText);
  if (!baseCheck.valid || !baseCheck.payload) {
    return baseCheck;
  }

  try {
    const rawObj = safeJsonParse(rawText) as SignedBackupPayload;
    if (typeof rawObj.checksumSha256 === 'string' && rawObj.checksumSha256.length > 0) {
      const { checksumSha256, ...withoutSig } = rawObj;
      const computed = await computeSha256Hex(JSON.stringify(withoutSig));
      if (computed !== checksumSha256) {
        return {
          valid: false,
          checksumVerified: false,
          error: 'Backup integrity check failed (SHA-256 checksum mismatch). File may be altered or corrupted.',
        };
      }
      return { valid: true, payload: baseCheck.payload, checksumVerified: true };
    }
    // V7 legacy backup without checksumSha256 — still accepted cleanly after schema migration
    return { valid: true, payload: baseCheck.payload, checksumVerified: false };
  } catch {
    return baseCheck;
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
