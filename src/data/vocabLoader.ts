import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CEFRLevel,
  CustomCurriculumPack,
  LanguageId,
  VocabularyEntry,
} from '../types/academy';
import {
  purgeCachedLanguagePack,
  purgeLanguagePacksByLang,
  readCachedLanguagePack,
  writeCachedLanguagePack,
} from '../utils/indexedDbStore';
import { loadCoreVocabularyOnly } from './asyncCurriculumLoader';

interface VocabPackFile {
  schemaVersion: number;
  languageId: LanguageId;
  cefrLevel?: CEFRLevel;
  count: number;
  vocabulary: VocabularyEntry[];
}

export const PACK_SCHEMA_VERSION = 3;
const MIN_FULL_PACK_COUNT = 2000;
const CEFR_ORDER: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2'];

const memoryPackCache = new Map<LanguageId, VocabularyEntry[]>();
const memoryLevelCache = new Map<string, VocabularyEntry[]>();
const inFlightRequests = new Map<LanguageId, Promise<VocabularyEntry[]>>();
const inFlightLevelRequests = new Map<string, Promise<VocabularyEntry[]>>();

let syncCoreVocabProvider:
  | ((languageId: LanguageId, customPacks?: CustomCurriculumPack[]) => VocabularyEntry[])
  | null = null;

export function registerSyncCoreVocabProvider(
  fn: (languageId: LanguageId, customPacks?: CustomCurriculumPack[]) => VocabularyEntry[]
): void {
  syncCoreVocabProvider = fn;
}

function getLevelCacheKey(languageId: LanguageId, level: CEFRLevel): string {
  return `${languageId}_${level}_v${PACK_SCHEMA_VERSION}`;
}

function validateVocabEntries(
  entries: unknown,
  languageId: LanguageId
): VocabularyEntry[] | null {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const valid = entries.filter(
    (item): item is VocabularyEntry =>
      Boolean(
        item &&
          typeof item === 'object' &&
          (item as VocabularyEntry).languageId === languageId &&
          typeof (item as VocabularyEntry).word === 'string' &&
          (item as VocabularyEntry).word.length > 0 &&
          typeof (item as VocabularyEntry).meaningEn === 'string'
      )
  );
  return valid.length === entries.length ? valid : null;
}

function scheduleIdle(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const win = window as unknown as {
    requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(cb, { timeout: 1500 });
    return () => win.cancelIdleCallback?.(id);
  }
  const timer = window.setTimeout(cb, 250);
  return () => window.clearTimeout(timer);
}

export async function removeVocabularyPackFromCache(languageId: LanguageId): Promise<void> {
  memoryPackCache.delete(languageId);
  for (const lvl of CEFR_ORDER) {
    memoryLevelCache.delete(getLevelCacheKey(languageId, lvl));
  }
  await purgeLanguagePacksByLang(languageId);
}

export function getCachedVocabularyPack(languageId: LanguageId): VocabularyEntry[] {
  const full = memoryPackCache.get(languageId);
  if (full && full.length > 0) return full;

  const combined: VocabularyEntry[] = [];
  for (const lvl of CEFR_ORDER) {
    const part = memoryLevelCache.get(getLevelCacheKey(languageId, lvl));
    if (part) combined.push(...part);
  }
  return combined;
}

async function fetchPackJson(
  url: string,
  languageId: LanguageId
): Promise<VocabularyEntry[] | null> {
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    return null;
  }
  const contentType = resp.headers.get('content-type') ?? '';
  if (contentType && !contentType.includes('json') && !contentType.includes('text/plain')) {
    return null;
  }
  const data = (await resp.json().catch(() => null)) as Partial<VocabPackFile> | null;
  if (
    !data ||
    data.schemaVersion !== PACK_SCHEMA_VERSION ||
    data.languageId !== languageId ||
    !Array.isArray(data.vocabulary)
  ) {
    return null;
  }
  return validateVocabEntries(data.vocabulary, languageId);
}

/**
 * Fetches and validates a single CEFR level pack (`/data/packs/{lang}/{level}.json`),
 * persisting it in IndexedDB `cached_packs` keyed by `${lang}_${level}_v${PACK_SCHEMA_VERSION}`.
 */
export async function loadLevelVocabularyPack(
  languageId: LanguageId,
  level: CEFRLevel,
  forceRefresh = false
): Promise<VocabularyEntry[]> {
  const cacheKey = getLevelCacheKey(languageId, level);
  if (!forceRefresh && memoryLevelCache.has(cacheKey)) {
    return memoryLevelCache.get(cacheKey)!;
  }
  if (!forceRefresh && inFlightLevelRequests.has(cacheKey)) {
    return inFlightLevelRequests.get(cacheKey)!;
  }

  const task = (async () => {
    if (!forceRefresh) {
      const cached = await readCachedLanguagePack(cacheKey);
      if (cached && cached.schemaVersion === PACK_SCHEMA_VERSION && cached.lang === languageId) {
        const validated = validateVocabEntries(cached.vocabulary, languageId);
        if (validated) {
          memoryLevelCache.set(cacheKey, validated);
          return validated;
        }
        // Corrupted IndexedDB pack -> purge cleanly and re-fetch
        await purgeCachedLanguagePack(cacheKey);
      }
    }

    if (typeof fetch !== 'function') {
      return [];
    }

    try {
      const entries = await fetchPackJson(
        `/data/packs/${languageId}/${level.toLowerCase()}.json?v=${PACK_SCHEMA_VERSION}`,
        languageId
      );
      if (!entries) return [];

      memoryLevelCache.set(cacheKey, entries);
      await writeCachedLanguagePack(
        {
          packKey: cacheKey,
          lang: languageId,
          level,
          schemaVersion: PACK_SCHEMA_VERSION,
          vocabulary: entries,
        },
        languageId
      );
      return entries;
    } catch {
      return [];
    } finally {
      inFlightLevelRequests.delete(cacheKey);
    }
  })();

  inFlightLevelRequests.set(cacheKey, task);
  return task;
}

/**
 * Loads the isolated 2,300+ word dictionary pack for a single language.
 * Strictly validates schemaVersion & languageId isolation, with cache-bypass retry on stale/HTML responses.
 */
export async function loadVocabularyPack(
  languageId: LanguageId,
  forceRefresh = false
): Promise<VocabularyEntry[]> {
  if (!forceRefresh && memoryPackCache.has(languageId)) {
    const existing = memoryPackCache.get(languageId)!;
    if (existing.length >= MIN_FULL_PACK_COUNT) {
      return existing;
    }
  }
  if (!forceRefresh && inFlightRequests.has(languageId)) {
    return inFlightRequests.get(languageId)!;
  }

  const fullKey = `${languageId}_ALL_v${PACK_SCHEMA_VERSION}`;
  const task = (async () => {
    if (!forceRefresh) {
      const cached = await readCachedLanguagePack(fullKey);
      if (
        cached &&
        cached.schemaVersion === PACK_SCHEMA_VERSION &&
        cached.lang === languageId &&
        cached.vocabulary.length >= MIN_FULL_PACK_COUNT
      ) {
        const validated = validateVocabEntries(cached.vocabulary, languageId);
        if (validated) {
          memoryPackCache.set(languageId, validated);
          return validated;
        }
        await purgeCachedLanguagePack(fullKey);
      }
    }

    if (typeof fetch !== 'function') {
      return [];
    }

    try {
      let isolated = await fetchPackJson(`/vocab/${languageId}.json?v=${PACK_SCHEMA_VERSION}`, languageId);
      if (!isolated || isolated.length < MIN_FULL_PACK_COUNT) {
        isolated = await fetchPackJson(
          `/vocab/${languageId}.json?v=${PACK_SCHEMA_VERSION}&t=${Date.now()}`,
          languageId
        );
      }
      if (!isolated) {
        return [];
      }
      memoryPackCache.set(languageId, isolated);
      await writeCachedLanguagePack(
        {
          packKey: fullKey,
          lang: languageId,
          level: 'ALL',
          schemaVersion: PACK_SCHEMA_VERSION,
          vocabulary: isolated,
        },
        languageId
      );
      return isolated;
    } catch {
      return [];
    } finally {
      inFlightRequests.delete(languageId);
    }
  })();

  inFlightRequests.set(languageId, task);
  return task;
}

/**
 * Merges curated core entries + custom imported packs + loaded dictionary entries
 * strictly for `languageId`, deduplicating by lowercased word so enriched curated entries win.
 */
export function mergeIsolatedVocabulary(
  languageId: LanguageId,
  customPacks: CustomCurriculumPack[],
  packEntries: VocabularyEntry[],
  coreEntriesOverride?: VocabularyEntry[]
): VocabularyEntry[] {
  const coreRaw =
    coreEntriesOverride ??
    (syncCoreVocabProvider ? syncCoreVocabProvider(languageId, customPacks) : []);

  const customImported = customPacks
    .filter((p) => p.languageId === languageId)
    .flatMap((p) => p.vocabulary)
    .filter((entry) => entry.languageId === languageId);

  const core = [...coreRaw, ...customImported].filter((entry) => entry.languageId === languageId);
  const isolatedPack = packEntries.filter((entry) => entry.languageId === languageId);

  const seenIds = new Set<string>();
  const seenWords = new Set<string>();
  const merged: VocabularyEntry[] = [];

  for (const item of core) {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      seenWords.add(item.word.trim().toLowerCase());
      merged.push(item);
    }
  }

  for (const item of isolatedPack) {
    const key = item.word.trim().toLowerCase();
    if (!seenIds.has(item.id) && !seenWords.has(key)) {
      seenIds.add(item.id);
      seenWords.add(key);
      merged.push(item);
    }
  }

  return merged;
}

const EMPTY_CUSTOM_PACKS: CustomCurriculumPack[] = [];

export function useLanguageVocabulary(
  languageId: LanguageId,
  customPacks: CustomCurriculumPack[] = EMPTY_CUSTOM_PACKS,
  activeLevel: CEFRLevel = 'A1',
  levelProgressPct = 0
): {
  vocabulary: VocabularyEntry[];
  packLoaded: boolean;
  loadingPack: boolean;
  packError: string | null;
  reloadPack: () => void;
} {
  const syncCore = useMemo(
    () => (syncCoreVocabProvider ? syncCoreVocabProvider(languageId, customPacks) : null),
    [languageId, customPacks]
  );
  const [asyncCoreEntries, setAsyncCoreEntries] = useState<VocabularyEntry[]>([]);
  const coreEntries = syncCore ?? asyncCoreEntries;
  const [packEntries, setPackEntries] = useState<VocabularyEntry[]>(() =>
    getCachedVocabularyPack(languageId)
  );
  const [loadingPack, setLoadingPack] = useState<boolean>(
    () => getCachedVocabularyPack(languageId).length < MIN_FULL_PACK_COUNT
  );
  const [packError, setPackError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const reloadPack = useCallback(() => {
    memoryPackCache.delete(languageId);
    for (const lvl of CEFR_ORDER) {
      memoryLevelCache.delete(getLevelCacheKey(languageId, lvl));
    }
    setReloadNonce((n) => n + 1);
  }, [languageId]);

  useEffect(() => {
    if (syncCore !== null) return;
    let cancelled = false;
    loadCoreVocabularyOnly(languageId, customPacks)
      .then((entries) => {
        if (!cancelled) setAsyncCoreEntries(entries);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [languageId, customPacks, syncCore]);

  useEffect(() => {
    let cancelled = false;
    let cancelIdle: (() => void) | null = null;
    const force = reloadNonce > 0;

    const cachedFull = !force ? memoryPackCache.get(languageId) : undefined;
    if (cachedFull && cachedFull.length >= MIN_FULL_PACK_COUNT) {
      setPackEntries(cachedFull);
      setLoadingPack(false);
      setPackError(null);
      return;
    }

    setLoadingPack(true);
    setPackError(null);

    // Phase 1: Fetch active CEFR level first for minimal boot payload
    loadLevelVocabularyPack(languageId, activeLevel, force)
      .then((levelEntries) => {
        if (cancelled) return;
        if (levelEntries.length > 0) {
          setPackEntries(levelEntries);
        }

        // Prefetch next CEFR level immediately if progress > 75%
        const curIdx = CEFR_ORDER.indexOf(activeLevel);
        const nextLevel = curIdx >= 0 && curIdx < CEFR_ORDER.length - 1 ? CEFR_ORDER[curIdx + 1] : null;
        if (nextLevel && levelProgressPct >= 75) {
          void loadLevelVocabularyPack(languageId, nextLevel, false);
        }

        // Phase 2: On idle, hydrate full 2,300-word pack so A-Z & cross-level browsing stays instant
        cancelIdle = scheduleIdle(() => {
          if (cancelled) return;
          loadVocabularyPack(languageId, force)
            .then((fullEntries) => {
              if (!cancelled) {
                if (fullEntries.length > 0) {
                  setPackEntries(fullEntries);
                } else if (levelEntries.length === 0) {
                  setPackError(
                    'Full offline dictionary could not be loaded yet. Click Retry to fetch the 2,300-word pack.'
                  );
                }
                setLoadingPack(false);
              }
            })
            .catch(() => {
              if (!cancelled) {
                setLoadingPack(false);
                if (levelEntries.length === 0) {
                  setPackError(
                    'Full offline dictionary could not be loaded yet. Click Retry to fetch the 2,300-word pack.'
                  );
                }
              }
            });
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingPack(false);
          setPackError(
            'Full offline dictionary could not be loaded yet. Click Retry to fetch the 2,300-word pack.'
          );
        }
      });

    return () => {
      cancelled = true;
      cancelIdle?.();
    };
  }, [languageId, activeLevel, levelProgressPct, reloadNonce]);

  const vocabulary = useMemo(
    () => mergeIsolatedVocabulary(languageId, customPacks, packEntries, coreEntries),
    [languageId, customPacks, packEntries, coreEntries]
  );

  return {
    vocabulary,
    packLoaded: packEntries.length >= MIN_FULL_PACK_COUNT,
    loadingPack,
    packError,
    reloadPack,
  };
}
