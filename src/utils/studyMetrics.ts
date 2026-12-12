import { LANGUAGE_CATALOG } from '../data/languages';
import type {
  DailyLearningStat,
  LanguageId,
  RevisionItem,
  UserProfile,
} from '../types/academy';
import { getLocalDateKey } from './dateUtils';
import { isDueForReview } from './sm2';

export interface TodayChecklistItem {
  id: string;
  label: string;
  labelUr: string;
  detail: string;
  done: boolean;
  actionTab: 'home' | 'learn' | 'vocabulary' | 'practice' | 'documents';
  actionSubTab?: string;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

export function calculateStudyStreak(
  dailyStats: DailyLearningStat[],
  todayKey: string = getLocalDateKey()
): number {
  const activeDates = new Set(
    dailyStats
      .filter(
        (d) => d.minutesStudied > 0 || d.exercisesCompleted > 0 || d.wordsReviewed > 0
      )
      .map((d) => d.date)
  );
  if (activeDates.size === 0) return 0;

  let cursor = activeDates.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  if (!activeDates.has(cursor)) return 0;

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

export function computeTodayChecklist(
  profile: UserProfile,
  revisions: RevisionItem[],
  dailyStats: DailyLearningStat[],
  activeLangId: LanguageId
): TodayChecklistItem[] {
  const todayKey = getLocalDateKey();
  const todayStat = dailyStats.find((d) => d.date === todayKey);
  const langRevs = revisions.filter((r) => r.languageId === activeLangId);
  const dueRevs = langRevs.filter((r) => isDueForReview(r));
  const langProgress = profile.progressByLanguage[activeLangId];
  const lessonDoneCount =
    langProgress.completedLessons.length +
    langProgress.completedGrammar.length +
    langProgress.completedReading.length;

  const reviewDone = (todayStat?.wordsReviewed ?? 0) >= 1 || (langRevs.length > 0 && dueRevs.length === 0);
  const exerciseDone = (todayStat?.exercisesCompleted ?? 0) >= 3;
  const goalDone = (todayStat?.minutesStudied ?? 0) >= profile.dailyGoalMinutes;

  return [
    {
      id: 'chk-sm2',
      label:
        dueRevs.length > 0
          ? `Review ${Math.min(5, dueRevs.length)} due SM-2 memory cards`
          : langRevs.length === 0
          ? 'Seed your SM-2 vocabulary memory queue'
          : 'All due SM-2 cards reviewed today',
      labelUr:
        dueRevs.length > 0
          ? 'آج کے واجب الادا الفاظ دہرائیں'
          : 'ذخیرہ الفاظ کی SM-2 مشق مکمل',
      detail: `${langRevs.length} cards queued · ${todayStat?.wordsReviewed ?? 0} reviewed today`,
      done: reviewDone,
      actionTab: 'vocabulary',
      actionSubTab: 'revision',
    },
    {
      id: 'chk-practice',
      label: 'Complete 3 practice or quiz questions',
      labelUr: 'کم از کم 3 مشقی سوالات حل کریں',
      detail: `${todayStat?.exercisesCompleted ?? 0} / 3 exercises completed today`,
      done: exerciseDone,
      actionTab: 'practice',
      actionSubTab: 'vocab-drill',
    },
    {
      id: 'chk-goal',
      label: `Reach your ${profile.dailyGoalMinutes}-minute daily study goal`,
      labelUr: `اپنے روزانہ ${profile.dailyGoalMinutes} منٹ کے مطالعے کا ہدف پورا کریں`,
      detail: `${todayStat?.minutesStudied ?? 0} / ${profile.dailyGoalMinutes} min · ${lessonDoneCount} lessons saved`,
      done: goalDone,
      actionTab: 'learn',
      actionSubTab: 'phrasebook',
    },
  ];
}

export function getMasteryTier(totalActions: number): {
  title: string;
  nextThreshold: number;
  pct: number;
} {
  if (totalActions < 10) {
    return { title: 'Foundation Explorer', nextThreshold: 10, pct: Math.round((totalActions / 10) * 100) };
  }
  if (totalActions < 35) {
    return { title: 'Active Builder', nextThreshold: 35, pct: Math.round(((totalActions - 10) / 25) * 100) };
  }
  if (totalActions < 100) {
    return { title: 'Fluent Practitioner', nextThreshold: 100, pct: Math.round(((totalActions - 35) / 65) * 100) };
  }
  return { title: 'Academy Scholar', nextThreshold: totalActions, pct: 100 };
}

export function summarizeLanguageMastery(profile: UserProfile, revisions: RevisionItem[]) {
  return LANGUAGE_CATALOG.map((lang) => {
    const p = profile.progressByLanguage[lang.id];
    const revCount = revisions.filter((r) => r.languageId === lang.id).length;
    const completedTotal =
      p.completedLessons.length +
      p.completedGrammar.length +
      p.completedReading.length +
      p.completedWriting.length;
    return {
      languageId: lang.id,
      englishName: lang.englishName,
      nativeName: lang.nativeName,
      currentLevel: p.currentLevel,
      completedTotal,
      passedExams: p.passedExams.length,
      revCount,
    };
  });
}
