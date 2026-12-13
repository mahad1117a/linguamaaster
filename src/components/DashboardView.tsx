import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  FileText,
  Flame,
  Globe,
  Headphones,
  Layers,
  MessageSquare,
  Mic,
  RefreshCw,
  Search,
  Shuffle,
} from 'lucide-react';
import { useLanguageCurriculum } from '../data/asyncCurriculumLoader';
import { getLanguageMeta } from '../data/languages';
import { useLanguageVocabulary } from '../data/vocabLoader';
import type {
  CustomCurriculumPack,
  DailyLearningStat,
  MistakeRecord,
  RevisionItem,
  UserProfile,
} from '../types/academy';
import { getLastNLocalDateKeys, getLocalDateKey } from '../utils/dateUtils';
import { isDueForReview, isHardCard } from '../utils/sm2';
import {
  calculateStudyStreak,
  computeTodayChecklist,
  getMasteryTier,
} from '../utils/studyMetrics';
import { CountryFlag } from './BrandAndFlags';

interface DashboardViewProps {
  profile: UserProfile;
  revisions: RevisionItem[];
  mistakes: MistakeRecord[];
  dailyStats: DailyLearningStat[];
  customPacks: CustomCurriculumPack[];
  onNavigate: (
    tab: 'home' | 'learn' | 'vocabulary' | 'practice' | 'documents' | 'profile',
    learnSubTab?: string,
    vocabQuery?: string
  ) => void;
}

interface GlobalSearchHit {
  id: string;
  kind: 'Vocabulary' | 'Grammar' | 'Connection' | 'Reading' | 'Dialogue';
  title: string;
  subtitle: string;
  action: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  revisions,
  mistakes,
  dailyStats,
  customPacks,
  onNavigate,
}) => {
  const [globalQuery, setGlobalQuery] = useState('');

  useEffect(() => {
    setGlobalQuery('');
  }, [profile.activeLanguageId]);

  const activeLang = getLanguageMeta(profile.activeLanguageId);
  const langProgress = profile.progressByLanguage[profile.activeLanguageId];
  const { curriculum } = useLanguageCurriculum(profile.activeLanguageId);

  const grammarList = curriculum?.grammar ?? [];
  const connectionsList = curriculum?.connections ?? [];
  const readingList = curriculum?.reading ?? [];
  const dialogueList = curriculum?.dialogues ?? [];
  const alphabetCount = curriculum?.alphabet.length ?? 0;

  const levelProgressPct = useMemo(() => {
    const grammarDone = langProgress.completedGrammar.length;
    const totalG = Math.max(grammarList.length, 13);
    return Math.min(100, Math.round((grammarDone / totalG) * 100));
  }, [langProgress.completedGrammar.length, grammarList.length]);

  const { vocabulary: vocabList } = useLanguageVocabulary(
    profile.activeLanguageId,
    customPacks,
    langProgress.currentLevel,
    levelProgressPct
  );

  const dueRevisions = useMemo(
    () => revisions.filter((r) => r.languageId === profile.activeLanguageId && isDueForReview(r)),
    [revisions, profile.activeLanguageId]
  );
  const hardCardsCount = useMemo(
    () => revisions.filter((r) => r.languageId === profile.activeLanguageId && isHardCard(r)).length,
    [revisions, profile.activeLanguageId]
  );
  const langMistakes = useMemo(
    () => mistakes.filter((m) => m.languageId === profile.activeLanguageId),
    [mistakes, profile.activeLanguageId]
  );

  const todayStr = getLocalDateKey();
  const todayStat = dailyStats.find((d) => d.date === todayStr);
  const minutesToday = todayStat?.minutesStudied ?? 0;
  const goalPct = Math.min(100, Math.round((minutesToday / profile.dailyGoalMinutes) * 100));
  const streakDays = calculateStudyStreak(dailyStats);
  const todayChecklist = computeTodayChecklist(
    profile,
    revisions,
    dailyStats,
    profile.activeLanguageId
  );
  const totalExercisesDone = dailyStats.reduce((sum, d) => sum + d.exercisesCompleted, 0);
  const totalWordsReviewed = dailyStats.reduce((sum, d) => sum + d.wordsReviewed, 0);
  const masteryTier = getMasteryTier(
    langProgress.completedLessons.length +
      langProgress.completedGrammar.length +
      totalExercisesDone +
      totalWordsReviewed
  );

  const wordsMasteredCount = useMemo(() => {
    const masteredRevs = revisions.filter(
      (r) => r.languageId === activeLang.id && r.repetitions > 0
    ).length;
    const learnedIds = (profile.learnedWordIds ?? []).filter((id) =>
      id.startsWith(`${activeLang.id}-`)
    ).length;
    return Math.max(masteredRevs, learnedIds);
  }, [revisions, activeLang.id, profile.learnedWordIds]);

  const weakestSkillLabel = useMemo(() => {
    if (langMistakes.length > 0) return langMistakes[0].source;
    if (hardCardsCount > 0) return `Recall (${hardCardsCount} hard)`;
    if (langProgress.completedGrammar.length === 0) return 'Grammar Foundation';
    return 'All balanced';
  }, [langMistakes, hardCardsCount, langProgress.completedGrammar.length]);

  const recentActivity = useMemo(() => {
    const items: { id: string; title: string; detail: string; tab: 'learn' | 'vocabulary' | 'practice'; sub?: string }[] = [];
    if (profile.lastLesson) {
      items.push({
        id: 'last-lesson',
        title: profile.lastLesson.title ?? 'Last Active Session',
        detail: `${activeLang.englishName} · ${profile.lastLesson.tab}`,
        tab: profile.lastLesson.tab === 'documents' ? 'learn' : profile.lastLesson.tab,
        sub: profile.lastLesson.subTab,
      });
    }
    for (const gId of langProgress.completedGrammar.slice(-2).reverse()) {
      const topic = grammarList.find((g) => g.id === gId);
      items.push({
        id: `act-g-${gId}`,
        title: topic ? topic.title : `Grammar Module (${gId})`,
        detail: 'Completed Grammar Lesson',
        tab: 'learn',
        sub: 'grammar',
      });
    }
    if (items.length < 3) {
      items.push({
        id: 'act-alpha',
        title: `${activeLang.englishName} Alphabet & Phonetics`,
        detail: 'Foundation Sound Lab',
        tab: 'learn',
        sub: 'alphabet',
      });
    }
    return items.slice(0, 3);
  }, [profile.lastLesson, activeLang.englishName, langProgress.completedGrammar, grammarList]);

  const last7Days = getLastNLocalDateKeys(7).map(({ key, label }) => {
    const found = dailyStats.find((s) => s.date === key);
    return {
      dateKey: key,
      label,
      minutes: found?.minutesStudied ?? 0,
    };
  });
  const maxWeeklyMinutes = Math.max(profile.dailyGoalMinutes, ...last7Days.map((d) => d.minutes));

  const searchHits = useMemo<GlobalSearchHit[]>(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: GlobalSearchHit[] = [];

    for (const v of vocabList) {
      if (
        v.word.toLowerCase().includes(q) ||
        v.meaningEn.toLowerCase().includes(q) ||
        v.meaningUr.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `v-${v.id}`,
          kind: 'Vocabulary',
          title: v.word,
          subtitle: `${v.meaningEn} · ${v.cefrLevel}`,
          action: () => onNavigate('vocabulary', undefined, v.word),
        });
      }
      if (hits.length >= 4) break;
    }

    for (const g of grammarList) {
      if (g.title.toLowerCase().includes(q) || g.explanationEn.toLowerCase().includes(q)) {
        hits.push({
          id: `g-${g.id}`,
          kind: 'Grammar',
          title: g.title,
          subtitle: `${g.cefrLevel} Grammar Lesson`,
          action: () => onNavigate('learn', 'grammar'),
        });
      }
    }

    for (const c of connectionsList) {
      if (c.targetWord.toLowerCase().includes(q) || c.englishAnchor.toLowerCase().includes(q)) {
        hits.push({
          id: `c-${c.id}`,
          kind: 'Connection',
          title: `${c.targetWord} ↔ ${c.englishAnchor}`,
          subtitle: c.meaningEn,
          action: () => onNavigate('learn', 'connections'),
        });
      }
    }

    for (const r of readingList) {
      if (r.title.toLowerCase().includes(q) || r.text.toLowerCase().includes(q)) {
        hits.push({
          id: `r-${r.id}`,
          kind: 'Reading',
          title: r.title,
          subtitle: `${r.cefrLevel} · ${r.category}`,
          action: () => onNavigate('learn', 'reading'),
        });
      }
    }

    for (const d of dialogueList) {
      if (d.title.toLowerCase().includes(q) || d.situation.toLowerCase().includes(q)) {
        hits.push({
          id: `d-${d.id}`,
          kind: 'Dialogue',
          title: d.title,
          subtitle: `${d.cefrLevel} · ${d.situation}`,
          action: () => onNavigate('learn', 'reading'),
        });
      }
    }

    return hits.slice(0, 8);
  }, [globalQuery, vocabList, grammarList, connectionsList, readingList, dialogueList, onNavigate]);

  const isUrdu = profile.explanationLang === 'ur';
  const scopeLabel =
    activeLang.curriculumScope === 'deep-a1-b2' ? 'Full A1–B2 Track' : 'Starter Foundation Track';
  const displayVocabTotal = Math.max(vocabList.length, activeLang.vocabPackCount ?? 0);
  const ringRadius = 18;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - goalPct / 100);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* V8 Top Summary Strip */}
      <section
        aria-label="Active study summary"
        className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white transition-colors"
          >
            <CountryFlag languageId={activeLang.id} className="w-6 h-4 rounded shrink-0" />
            <span>
              {activeLang.englishName} ({activeLang.nativeName})
            </span>
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-[#0F294A]/10 dark:bg-teal-950/60 text-[#0F294A] dark:text-teal-300 text-xs font-semibold">
            CEFR {langProgress.currentLevel}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold tabular-nums">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            {streakDays}d streak
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-end text-xs">
            <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
              {minutesToday} / {profile.dailyGoalMinutes} min
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Daily Goal</div>
          </div>
          <svg width="44" height="44" viewBox="0 0 44 44" aria-label={`Daily goal ${goalPct}%`} className="shrink-0 -rotate-90">
            <circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              className="text-slate-200 dark:text-slate-800"
            />
            <circle
              cx="22"
              cy="22"
              r={ringRadius}
              fill="none"
              stroke="#0D9488"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
            />
          </svg>
        </div>
      </section>

      {/* Global Academy Search */}
      <section className="space-y-3" aria-label="Academy search">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder={`Search ${activeLang.englishName} words, grammar topics, connections, dialogues, or reading...`}
            aria-label="Global academy search"
            className="w-full min-h-[44px] ps-10 pe-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
          />
          {searchHits.length > 0 && (
            <div className="mt-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm divide-y divide-slate-100 dark:divide-slate-800">
              {searchHits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => {
                    setGlobalQuery('');
                    hit.action();
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 text-start hover:bg-slate-50 dark:hover:bg-slate-900 flex items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{hit.title}</span>
                    <span className="ms-2 text-xs text-slate-500">{hit.subtitle}</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#0D9488] shrink-0">{hit.kind}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Hero / Primary Action Card */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F294A] via-[#13426B] to-[#0D9488] text-white p-5 sm:p-8 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch relative z-10">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            <div>
              <div className="text-xs font-medium text-teal-100/90 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-white">
                  {activeLang.englishName} ({activeLang.nativeName})
                </span>
                <span aria-hidden="true">·</span>
                <span>CEFR {langProgress.currentLevel}</span>
                <span aria-hidden="true">·</span>
                <span>{scopeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {displayVocabTotal.toLocaleString()} words ready
                </span>
              </div>
              <h1 className="mt-2.5 text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
                Welcome back, {profile.name}
              </h1>
              <p className="mt-2 text-slate-100/90 leading-relaxed max-w-2xl text-sm sm:text-base">
                {activeLang.descriptionEn}
              </p>
              {isUrdu && (
                <p
                  className="mt-2.5 text-sm text-teal-50/95 font-urdu bg-white/10 rounded-xl px-3.5 py-2 border border-white/15"
                  dir="rtl"
                  lang="ur"
                >
                  {activeLang.descriptionUr}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {dueRevisions.length > 0 && !profile.lastLesson ? (
                <button
                  type="button"
                  onClick={() => onNavigate('vocabulary', 'revision')}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  Continue Learning · {dueRevisions.length} Due Cards
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              ) : profile.lastLesson ? (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(profile.lastLesson!.tab, profile.lastLesson!.subTab)
                  }
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  Resume: {profile.lastLesson.title ?? 'Last Lesson'}
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('learn', 'alphabet')}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  Continue Learning
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('vocabulary', 'revision')}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-4 h-4 text-teal-200" />
                Today&apos;s Revision ({dueRevisions.length})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vocabulary', undefined, '__online__')}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="w-4 h-4 text-sky-200" />
                Online Lookup (Free)
              </button>
              <button
                type="button"
                onClick={() => onNavigate('practice', 'vocab-drill')}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Mic className="w-4 h-4 text-amber-200" />
                2,300-Word Quiz
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="w-4 h-4 text-indigo-200" />
                Document Lab
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl p-5 flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <CountryFlag languageId={activeLang.id} className="w-10 h-7 rounded shadow-sm" />
                <div>
                  <div className="text-sm font-semibold text-white flex items-center gap-2">
                    <span>Daily Study Goal</span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 tabular-nums">
                      <Flame className="w-3.5 h-3.5" />
                      {streakDays}d streak
                    </span>
                  </div>
                  <div className="text-xs text-teal-100/85 tabular-nums">
                    {minutesToday} / {profile.dailyGoalMinutes} min · {masteryTier.title}
                  </div>
                </div>
              </div>
              <span className="text-lg font-bold text-amber-300 tabular-nums">
                {goalPct}%
              </span>
            </div>

            <div className="w-full h-2.5 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-300 to-teal-300 transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            </div>

            <div>
              <div className="text-xs font-medium text-teal-100/85 mb-3">
                Weekly Activity (minutes)
              </div>
              <div className="grid grid-cols-7 gap-2 items-end h-20">
                {last7Days.map((day) => {
                  const hPct = Math.max(10, Math.round((day.minutes / maxWeeklyMinutes) * 100));
                  return (
                    <div key={day.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <div
                        className="w-full max-w-[22px] rounded-t bg-gradient-to-t from-teal-300/90 to-amber-200/95 transition-all"
                        style={{ height: `${hPct}%` }}
                        title={`${day.label} (${day.dateKey}): ${day.minutes} min`}
                      />
                      <span className="text-[11px] text-teal-100/85">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Focused 4-Column Metrics Grid (2x2 mobile, 4x1 desktop) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Key learning metrics">
        <button
          type="button"
          onClick={() => onNavigate('vocabulary', 'revision')}
          className="min-h-[44px] text-start bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-teal-500 rounded-xl p-4 sm:p-5 hover:border-teal-400 transition-colors"
        >
          <div className="text-xs font-medium text-teal-700 dark:text-teal-400">Due Revision Cards</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {dueRevisions.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {displayVocabTotal.toLocaleString()} words in library
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('learn', 'grammar')}
          className="min-h-[44px] text-start bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-indigo-500 rounded-xl p-4 sm:p-5 hover:border-indigo-400 transition-colors"
        >
          <div className="text-xs font-medium text-indigo-700 dark:text-indigo-400">Words Mastered &amp; Grammar</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {wordsMasteredCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {langProgress.completedGrammar.length} / {grammarList.length || 13} grammar topics
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('practice')}
          className="min-h-[44px] text-start bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-amber-500 rounded-xl p-4 sm:p-5 hover:border-amber-400 transition-colors"
        >
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">Today&apos;s Study &amp; Exams</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {minutesToday} min
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {langProgress.passedExams.length} / {activeLang.availableLevels.length} CEFR exams passed
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('vocabulary', 'revision')}
          className="min-h-[44px] text-start bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-rose-500 rounded-xl p-4 sm:p-5 hover:border-rose-400 transition-colors"
        >
          <div className="text-xs font-medium text-rose-700 dark:text-rose-400">Weakest Skill &amp; Mistakes</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {langMistakes.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {weakestSkillLabel}
          </div>
        </button>
      </section>

      {/* Today's Guided Study Checklist & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Today&apos;s Guided Study Checklist ({activeLang.englishName})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {todayChecklist.filter((c) => c.done).length} of {todayChecklist.length} daily milestones completed · Tier: {masteryTier.title}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {todayChecklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.actionTab, item.actionSubTab)}
                className={`min-h-[44px] p-4 rounded-xl border text-start transition-colors flex items-start gap-3 ${
                  item.done
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-[#0D9488]'
                }`}
              >
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {item.label}
                  </div>
                  {isUrdu && (
                    <div className="text-[11px] font-urdu text-slate-600 dark:text-slate-300" dir="rtl" lang="ur">
                      {item.labelUr}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.detail}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Recent Activity
          </h2>
          <div className="space-y-2">
            {recentActivity.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigate(act.tab, act.sub)}
                className="w-full min-h-[44px] p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0D9488] text-start transition-colors flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {act.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {act.detail}
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 rtl:rotate-180" />
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Quick Skill Launchers */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Academy Modules for {activeLang.englishName}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Zero API key required · Instant audio &amp; bilingual support
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: 'Alphabet & Sounds',
              desc: 'Letter-by-letter phonetics, IPA, Harakat vowel lab, mouth tips & interactive audio quiz.',
              icon: BookOpen,
              accent: 'border-t-4 border-t-teal-500 hover:border-teal-400',
              iconBox: 'bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400',
              action: () => onNavigate('learn', 'alphabet'),
            },
            {
              title: 'Survival Phrasebook',
              desc: 'Ready-to-speak greetings, travel, cafe, shopping & emergency phrases with slow audio.',
              icon: MessageSquare,
              accent: 'border-t-4 border-t-emerald-500 hover:border-emerald-400',
              iconBox: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400',
              action: () => onNavigate('learn', 'phrasebook'),
            },
            {
              title: 'Smart Connections',
              desc: 'Cognates, false friends, roots, compounds & memory hooks.',
              icon: Layers,
              accent: 'border-t-4 border-t-indigo-500 hover:border-indigo-400',
              iconBox: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400',
              action: () => onNavigate('learn', 'connections'),
            },
            {
              title: 'Listening & Speaking Lab',
              desc: 'Playlist mode, repeat-after-me loop, mic comparison & self-check.',
              icon: Headphones,
              accent: 'border-t-4 border-t-sky-500 hover:border-sky-400',
              iconBox: 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400',
              action: () => onNavigate('learn', 'speaking'),
            },
            {
              title: '15-Mode Practice & Vocab Quiz',
              desc: 'All 15 exercise types, live 2,300-word quiz generator, timed mode & A1–B2 exams.',
              icon: Mic,
              accent: 'border-t-4 border-t-amber-500 hover:border-amber-400',
              iconBox: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400',
              action: () => onNavigate('practice'),
            },
            {
              title: 'Speed Word Match Game',
              desc: 'Interactive 5-pair matching rounds generated straight from the 2,300-word pack.',
              icon: Shuffle,
              accent: 'border-t-4 border-t-rose-500 hover:border-rose-400',
              iconBox: 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400',
              action: () => onNavigate('practice', 'vocab-match'),
            },
          ].map((mod) => (
            <button
              key={mod.title}
              type="button"
              onClick={mod.action}
              className={`min-h-[44px] p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 ${mod.accent} text-start transition-colors flex flex-col justify-between gap-4`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${mod.iconBox}`}>
                <mod.icon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">{mod.title}</h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {mod.desc}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Active Language A1–B2 Academy Roadmap */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#0D9488]" />
              {activeLang.englishName} ({activeLang.nativeName}) — A1 to B2 Roadmap
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {activeLang.writingSystemSummaryEn}
            </p>
            {isUrdu && (
              <p className="text-xs font-urdu text-slate-600 dark:text-slate-300 mt-1" dir="rtl" lang="ur">
                {activeLang.writingSystemSummaryUr}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="min-h-[44px] px-2 text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Switch Language &amp; Offline Packs
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(
            [
              { lvl: 'A1' as const, label: 'Foundation', accent: 'border-t-teal-500' },
              { lvl: 'A2' as const, label: 'Elementary', accent: 'border-t-sky-500' },
              { lvl: 'B1' as const, label: 'Intermediate', accent: 'border-t-indigo-500' },
              { lvl: 'B2' as const, label: 'Upper-Intermediate', accent: 'border-t-amber-500' },
            ] as const
          ).map(({ lvl, label, accent }) => {
            const levelVocabCount = vocabList.filter((v) => v.cefrLevel === lvl).length;
            const levelGrammarCount = grammarList.filter((g) => g.cefrLevel === lvl).length;
            const passed = langProgress.passedExams.includes(lvl);
            const isCurrent = langProgress.currentLevel === lvl;

            return (
              <div
                key={lvl}
                className={`p-4 rounded-xl bg-white dark:bg-[#111827] border ${
                  isCurrent
                    ? 'border-[#0D9488] bg-gradient-to-br from-[#0D9488]/5 to-sky-500/5'
                    : 'border-slate-200 dark:border-slate-800'
                } border-t-4 ${accent} flex flex-col justify-between gap-3`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      CEFR {lvl} · {label}
                    </span>
                    {passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : isCurrent ? (
                      <span className="text-[11px] font-semibold text-[#0D9488] whitespace-nowrap">
                        Active
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {levelGrammarCount} grammar · {levelVocabCount.toLocaleString()} words
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {passed ? 'Exam passed' : 'Exam & drills ready offline'}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onNavigate('learn', 'grammar')}
                    className="flex-1 min-h-[44px] py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    Grammar
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('practice', lvl)}
                    className="flex-1 min-h-[44px] py-2 px-2.5 rounded-lg bg-[#0F294A] hover:bg-[#173B69] text-white text-xs font-medium whitespace-nowrap"
                  >
                    {lvl} Exam
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2.5">
            <CountryFlag languageId={activeLang.id} className="w-8 h-5 rounded shadow-sm shrink-0" />
            <span className="font-medium text-slate-900 dark:text-white">
              {activeLang.englishName} ({activeLang.nativeName})
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {alphabetCount > 0 ? `${alphabetCount} sounds · ` : ''}
              {displayVocabTotal.toLocaleString()} words · {grammarList.length || 13} grammar topics
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
