// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  classifyRevisionQueue,
  computeRevisionAccuracy,
  createInitialRevisionItem,
  deduplicateRevisions,
  scheduleNextReview,
} from '../src/utils/sm2';

describe('SM-2 Spaced Repetition Engine', () => {
  it('progresses through 0d -> 1d -> 3d -> 7d -> dynamic intervals on successful recalls', () => {
    const baseNow = new Date('2026-05-01T10:00:00Z').getTime();
    let card = createInitialRevisionItem({
      id: 'rev-1',
      languageId: 'de',
      word: 'das Wasser',
      meaningEn: 'water',
      meaningUr: 'پانی',
      ipa: '/ˈvasɐ/',
      example: 'Ich trinke Wasser.',
    });

    card = scheduleNextReview(card, 4, 1500, baseNow);
    expect(card.repetitions).toBe(1);
    expect(card.intervalDays).toBe(0);

    card = scheduleNextReview(card, 4, 1400, baseNow + 4 * 3600_000);
    expect(card.repetitions).toBe(2);
    expect(card.intervalDays).toBe(1);

    card = scheduleNextReview(card, 5, 1100, baseNow + 28 * 3600_000);
    expect(card.repetitions).toBe(3);
    expect(card.intervalDays).toBe(3);

    card = scheduleNextReview(card, 4, 1300, baseNow + 4 * 86400_000);
    expect(card.repetitions).toBe(4);
    expect(card.intervalDays).toBe(7);

    card = scheduleNextReview(card, 5, 1000, baseNow + 11 * 86400_000);
    expect(card.repetitions).toBe(5);
    expect(card.intervalDays).toBeGreaterThanOrEqual(8);
  });

  it('resets repetitions and flags weak/lapses when quality < 3', () => {
    const baseNow = new Date('2026-05-01T10:00:00Z').getTime();
    let card = createInitialRevisionItem({
      id: 'rev-2',
      languageId: 'de',
      word: 'der Bahnhof',
      meaningEn: 'train station',
      meaningUr: 'ریلوے اسٹیشن',
      ipa: '/ˈbaːnhoːf/',
      example: 'Wo ist der Bahnhof?',
    });
    card = scheduleNextReview(card, 4, 1200, baseNow);
    card = scheduleNextReview(card, 4, 1200, baseNow + 5 * 3600_000);
    expect(card.repetitions).toBe(2);

    const lapsed = scheduleNextReview(card, 1, 2500, baseNow + 2 * 86400_000);
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(0);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.weakCount).toBe(1);
    expect(lapsed.easeFactor).toBeLessThan(card.easeFactor);
  });

  it('classifies overdue, today, and upcoming queues accurately', () => {
    const now = new Date('2026-05-10T14:00:00');
    const overdueCard = {
      ...createInitialRevisionItem({
        id: 'c1',
        languageId: 'de',
        word: 'eins',
        meaningEn: 'one',
        meaningUr: 'ایک',
        ipa: '/aɪ̯ns/',
        example: '',
      }),
      nextReviewAt: new Date('2026-05-08T09:00:00').toISOString(),
    };
    const todayCard = {
      ...overdueCard,
      id: 'c2',
      nextReviewAt: new Date('2026-05-10T08:00:00').toISOString(),
    };
    const upcomingCard = {
      ...overdueCard,
      id: 'c3',
      nextReviewAt: new Date('2026-05-13T10:00:00').toISOString(),
    };

    expect(classifyRevisionQueue(overdueCard, now)).toBe('overdue');
    expect(classifyRevisionQueue(todayCard, now)).toBe('today');
    expect(classifyRevisionQueue(upcomingCard, now)).toBe('upcoming');
  });

  it('deduplicates identical words per language and computes revision accuracy', () => {
    const itemA = createInitialRevisionItem({
      id: 'r1',
      languageId: 'de',
      word: 'Haus',
      meaningEn: 'house',
      meaningUr: 'گھر',
      ipa: '/haʊ̯s/',
      example: '',
    });
    const itemADup = { ...itemA, id: 'r2', word: ' haus ' };
    expect(deduplicateRevisions([itemA, itemADup])).toHaveLength(1);

    const acc = computeRevisionAccuracy(
      [
        {
          id: 'h1',
          revisionId: 'r1',
          languageId: 'de',
          word: 'Haus',
          quality: 4,
          intervalDays: 1,
          responseMs: 900,
          reviewedAt: new Date().toISOString(),
        },
        {
          id: 'h2',
          revisionId: 'r1',
          languageId: 'de',
          word: 'Haus',
          quality: 1,
          intervalDays: 0,
          responseMs: 2200,
          reviewedAt: new Date().toISOString(),
        },
        {
          id: 'h3',
          revisionId: 'r3',
          languageId: 'fr',
          word: 'bonjour',
          quality: 5,
          intervalDays: 3,
          responseMs: 800,
          reviewedAt: new Date().toISOString(),
        },
      ],
      'de'
    );
    expect(acc.totalReviews).toBe(2);
    expect(acc.successfulReviews).toBe(1);
    expect(acc.accuracyPct).toBe(50);
  });
});
