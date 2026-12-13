import type { LanguageId, RevisionHistoryEntry, RevisionItem } from '../types/academy';
import { getLocalDateKey } from './dateUtils';

/**
 * Returns UTC midnight ISO date string (`YYYY-MM-DD`) so timezone travel
 * or Daylight Saving Time shifts never prematurely lock or duplicate due cards.
 */
export function normalizeReviewDateUtc(input?: string | Date | number): string {
  if (input === undefined) {
    return new Date().toISOString().slice(0, 10);
  }
  const d = input instanceof Date ? input : new Date(input);
  if (!Number.isFinite(d.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

/**
 * Configurable SM-2-inspired Spaced Repetition Engine with UTC-midnight date normalization.
 */
export function scheduleNextReview(
  item: RevisionItem,
  quality: 1 | 2 | 3 | 4 | 5, // 1 = forgot, 3 = hard, 4 = good, 5 = easy
  responseMs: number,
  nowMs: number = Date.now()
): RevisionItem {
  let easeFactor = item.easeFactor || 2.5;
  let repetitions = item.repetitions || 0;
  let intervalDays = item.intervalDays || 0;
  let lapses = item.lapses || 0;
  let weakCount = item.weakCount || 0;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 0;
    lapses += 1;
    weakCount += 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else {
    repetitions += 1;
    if (repetitions === 1) {
      intervalDays = 0;
    } else if (repetitions === 2) {
      intervalDays = 1;
    } else if (repetitions === 3) {
      intervalDays = 3;
    } else if (repetitions === 4) {
      intervalDays = 7;
    } else {
      intervalDays = Math.max(8, Math.round(intervalDays * easeFactor));
    }

    const qDiff = 5 - quality;
    easeFactor = Math.max(1.3, easeFactor + (0.1 - qDiff * (0.08 + qDiff * 0.02)));
  }

  const delayMs =
    intervalDays === 0
      ? quality < 3
        ? 5 * 60 * 1000
        : 4 * 60 * 60 * 1000
      : intervalDays * 24 * 60 * 60 * 1000;

  // Normalize multi-day due dates to UTC midnight boundary while keeping same-day timestamps exact
  const nextInstant = new Date(nowMs + delayMs);
  const nextUtcDate = normalizeReviewDateUtc(nextInstant);
  const nextReviewAt =
    intervalDays >= 1 ? `${nextUtcDate}T00:00:00.000Z` : nextInstant.toISOString();

  return {
    ...item,
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays,
    repetitions,
    lapses,
    weakCount,
    lastResponseMs: responseMs,
    lastReviewedAt: new Date(nowMs).toISOString(),
    nextReviewAt,
    nextReviewDate: nextUtcDate,
  };
}

export function createInitialRevisionItem(params: {
  id: string;
  languageId: RevisionItem['languageId'];
  word: string;
  meaningEn: string;
  meaningUr: string;
  ipa: string;
  example: string;
  isMistake?: boolean;
}): RevisionItem {
  const nowIso = new Date().toISOString();
  return {
    id: params.id,
    languageId: params.languageId,
    word: params.word,
    meaningEn: params.meaningEn,
    meaningUr: params.meaningUr,
    ipa: params.ipa,
    example: params.example,
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: params.isMistake ? 1 : 0,
    weakCount: params.isMistake ? 1 : 0,
    lastResponseMs: 0,
    nextReviewAt: nowIso,
    nextReviewDate: normalizeReviewDateUtc(nowIso),
  };
}

export function isDueForReview(item: RevisionItem, nowMs = Date.now()): boolean {
  const ts = new Date(item.nextReviewAt).getTime();
  if (!Number.isFinite(ts)) return true;
  if (item.intervalDays >= 1) {
    const dueUtcDay = item.nextReviewDate ?? normalizeReviewDateUtc(ts);
    const todayUtcDay = normalizeReviewDateUtc(nowMs);
    return dueUtcDay <= todayUtcDay;
  }
  return ts <= nowMs;
}

export function classifyRevisionQueue(
  item: RevisionItem,
  now: Date = new Date()
): 'overdue' | 'today' | 'upcoming' {
  const nextTs = new Date(item.nextReviewAt).getTime();
  if (!Number.isFinite(nextTs)) return 'today';

  if (item.intervalDays >= 1) {
    const dueUtcDay = item.nextReviewDate ?? normalizeReviewDateUtc(nextTs);
    const todayUtcDay = normalizeReviewDateUtc(now);
    if (dueUtcDay > todayUtcDay) return 'upcoming';
    if (dueUtcDay < todayUtcDay) return 'overdue';
    return 'today';
  }

  const nowMs = now.getTime();
  if (nextTs > nowMs) return 'upcoming';

  const scheduledDay = getLocalDateKey(new Date(nextTs));
  const todayDay = getLocalDateKey(now);
  if (scheduledDay < todayDay) return 'overdue';
  return 'today';
}

export function isHardCard(item: RevisionItem): boolean {
  return item.easeFactor < 2.1 || item.weakCount > 0 || item.lapses > 0;
}

export function deduplicateRevisions(items: RevisionItem[]): RevisionItem[] {
  const seen = new Set<string>();
  const deduped: RevisionItem[] = [];
  for (const item of items) {
    const key = `${item.languageId}::${item.word.trim().toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }
  return deduped;
}

export function computeRevisionAccuracy(
  history: RevisionHistoryEntry[],
  languageId: LanguageId
): { totalReviews: number; successfulReviews: number; accuracyPct: number } {
  const filtered = history.filter((h) => h.languageId === languageId);
  const totalReviews = filtered.length;
  const successfulReviews = filtered.filter((h) => h.quality >= 3).length;
  const accuracyPct = totalReviews > 0 ? Math.round((successfulReviews / totalReviews) * 100) : 0;
  return { totalReviews, successfulReviews, accuracyPct };
}
