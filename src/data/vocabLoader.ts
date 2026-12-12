import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CustomCurriculumPack, LanguageId, VocabularyEntry } from '../types/academy';
import { getVocabularyForLanguage } from './curriculumIndex';

interface VocabPackFile {
  schemaVersion: number;
  languageId: LanguageId;
  count: number;
  vocabulary: VocabularyEntry[];
}

interface StoredVocabRecord {
  schemaVersion: number;
  vocabulary: VocabularyEntry[];
}

export const PACK_SCHEMA_VERSION = 3;
const MIN_FULL_PACK_COUNT = 2000;

const memoryPackCache = new Map<LanguageId, VocabularyEntry[]>();
const inFlightRequests = new Map<LanguageId, Promise<VocabularyEntry[]>>();

const IDB_NAME = 'linguamaster_vocab_packs_v4';
const IDB_STORE = 'packs';

function openVocabDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open vocab DB'));
  });
}

async function readPackFromIdb(languageId: LanguageId): Promise<VocabularyEntry[] | null> {
  try {
    const db = await openVocabDB();
    return await new Promise<VocabularyEntry[] | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(languageId);
      req.onsuccess = () => {
        const val = req.result as StoredVocabRecord | VocabularyEntry[] | undefined;
        if (
          val &&
          !Array.isArray(val) &&
          typeof val === 'object' &&
          val.schemaVersion === PACK_SCHEMA_VERSION &&
          Array.isArray(val.vocabulary) &&
          val.vocabulary.length >= MIN_FULL_PACK_COUNT &&
          val.vocabulary.every((item) => item?.languageId === languageId)
        ) {
          resolve(val.vocabulary);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writePackToIdb(languageId: LanguageId, entries: VocabularyEntry[]): Promise<void> {
  try {
    const db = await openVocabDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const record: StoredVocabRecord = {
        schemaVersion: PACK_SCHEMA_VERSION,
        vocabulary: entries,
      };
      const req = store.put(record, languageId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota / test-env errors
  }
}

export async function removeVocabularyPackFromCache(languageId: LanguageId): Promise<void> {
  memoryPackCache.delete(languageId);
  try {
    const db = await openVocabDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.delete(languageId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export function getCachedVocabularyPack(languageId: LanguageId): VocabularyEntry[] {
  return memoryPackCache.get(languageId) ?? [];
}

async function fetchPackJson(url: string, languageId: LanguageId): Promise<VocabularyEntry[] | null> {
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    return null;
  }
  const contentType = resp.headers.get('content-type') ?? '';
  if (contentType && !contentType.includes('json') && !contentType.includes('text/plain')) {
    return null;
  }
  const data = (await resp.json().catch(() => null)) as Partial<VocabPackFile> | null;
  if (!data || data.languageId !== languageId || !Array.isArray(data.vocabulary)) {
    return null;
  }
  const isolated = data.vocabulary.filter(
    (item): item is VocabularyEntry =>
      Boolean(item && typeof item === 'object' && item.languageId === languageId && item.word)
  );
  return isolated.length > 0 ? isolated : null;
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

  const task = (async () => {
    if (!forceRefresh) {
      const cached = await readPackFromIdb(languageId);
      if (cached && cached.length >= MIN_FULL_PACK_COUNT) {
        memoryPackCache.set(languageId, cached);
        return cached;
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
      await writePackToIdb(languageId, isolated);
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
 * Merges curated core entries + custom imported packs + loaded 2,300+ dictionary pack
 * strictly for `languageId`, deduplicating by lowercased word so enriched curated entries win.
 */
export function mergeIsolatedVocabulary(
  languageId: LanguageId,
  customPacks: CustomCurriculumPack[],
  packEntries: VocabularyEntry[]
): VocabularyEntry[] {
  const core = getVocabularyForLanguage(languageId, customPacks).filter(
    (entry) => entry.languageId === languageId
  );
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

export function useLanguageVocabulary(
  languageId: LanguageId,
  customPacks: CustomCurriculumPack[] = []
): {
  vocabulary: VocabularyEntry[];
  packLoaded: boolean;
  loadingPack: boolean;
  packError: string | null;
  reloadPack: () => void;
} {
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
    setReloadNonce((n) => n + 1);
  }, [languageId]);

  useEffect(() => {
    let cancelled = false;
    const force = reloadNonce > 0;
    const cached = !force ? getCachedVocabularyPack(languageId) : [];
    if (cached.length >= MIN_FULL_PACK_COUNT) {
      setPackEntries(cached);
      setLoadingPack(false);
      setPackError(null);
      return () => {
        cancelled = true;
      };
    }

    setPackEntries(cached);
    setLoadingPack(true);
    setPackError(null);
    loadVocabularyPack(languageId, force)
      .then((entries) => {
        if (!cancelled) {
          setPackEntries(entries);
          setLoadingPack(false);
          if (entries.length === 0) {
            setPackError('Full offline dictionary could not be loaded yet. Click Retry to fetch the 2,300-word pack.');
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingPack(false);
          setPackError('Full offline dictionary could not be loaded yet. Click Retry to fetch the 2,300-word pack.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [languageId, reloadNonce]);

  const vocabulary = useMemo(
    () => mergeIsolatedVocabulary(languageId, customPacks, packEntries),
    [languageId, customPacks, packEntries]
  );

  return {
    vocabulary,
    packLoaded: packEntries.length >= MIN_FULL_PACK_COUNT,
    loadingPack,
    packError,
    reloadPack,
  };
}
