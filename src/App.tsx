import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Download,
  FileText,
  Home,
  Languages,
  Layers,
  Menu,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Sun,
  Target,
  Timer,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_VERSION } from './constants/version';
import { CountryFlag, LinguaMasterLogo } from './components/BrandAndFlags';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { SkeletonLoader } from './components/SkeletonLoader';
import {
  ActiveSessionContext,
  AuthAndSettingsContext,
  LearningProgressContext,
} from './contexts/AcademyContexts';
import { LANGUAGE_CATALOG } from './data/languages';
import type { SurvivalPhrase } from './data/phrasebookData';
import type {
  AppBackupPayload,
  CEFRLevel,
  CustomCurriculumPack,
  LanguageId,
  LanguagePackStatus,
  LastLessonBookmark,
  MistakeRecord,
  RevisionHistoryEntry,
  UserProfile,
  VocabularyEntry,
} from './types/academy';
import { getLocalDateKey } from './utils/dateUtils';
import {
  createDefaultState,
  loadAcademyState,
  saveAcademyState,
  subscribeCrossTabSync,
  writeQueueManager,
  type PersistedAcademyState,
} from './utils/indexedDbStore';
import {
  createInitialRevisionItem,
  deduplicateRevisions,
  isDueForReview,
  scheduleNextReview,
} from './utils/sm2';
import { useOnlineStatus, usePWAInstall } from './utils/usePWAInstall';

const OnboardingWizard = lazy(() =>
  import('./components/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard }))
);
const QuickJumpModal = lazy(() =>
  import('./components/QuickJumpModal').then((m) => ({ default: m.QuickJumpModal }))
);
const LearnWorkspace = lazy(() =>
  import('./components/LearnWorkspace').then((m) => ({ default: m.LearnWorkspace }))
);
const VocabularyAndRevisionView = lazy(() =>
  import('./components/VocabularyAndRevisionView').then((m) => ({
    default: m.VocabularyAndRevisionView,
  }))
);
const PracticeCenterView = lazy(() =>
  import('./components/PracticeCenterView').then((m) => ({ default: m.PracticeCenterView }))
);
const DocumentLabView = lazy(() =>
  import('./components/DocumentLabView').then((m) => ({ default: m.DocumentLabView }))
);
const ProfileAndExportView = lazy(() =>
  import('./components/ProfileAndExportView').then((m) => ({ default: m.ProfileAndExportView }))
);
const MobileInstallModal = lazy(() =>
  import('./components/MobileInstallModal').then((m) => ({ default: m.MobileInstallModal }))
);

type MainTab = 'home' | 'learn' | 'vocabulary' | 'practice' | 'documents' | 'profile';

export default function App() {
  const [state, setState] = useState<PersistedAcademyState>(() => createDefaultState());
  const [hydrated, setHydrated] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [learnSubTab, setLearnSubTab] = useState<string>('alphabet');
  const [vocabInitialQuery, setVocabInitialQuery] = useState<string>('');
  const [vocabInitialSubView, setVocabInitialSubView] = useState<
    'library' | 'flashcards' | 'online' | 'revision' | undefined
  >(undefined);
  const [practiceInitMode, setPracticeInitMode] = useState<
    'all' | 'placement' | 'vocab-drill' | 'vocab-match' | CEFRLevel
  >('all');
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [swUpdateReg, setSwUpdateReg] = useState<ServiceWorkerRegistration | null>(null);

  // Built-in 15-minute Focus Study Timer
  const [focusSecondsLeft, setFocusSecondsLeft] = useState(15 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickJumpOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    loadAcademyState()
      .then((loaded) => {
        setState(loaded.state);
        if (loaded.recoveryNotice) setRecoveryNotice(loaded.recoveryNotice);
        setHydrated(true);
      })
      .catch(() => {
        setHydrated(true);
      });
  }, []);

  // Multi-tab IndexedDB sync & unload write-queue flush
  useEffect(() => {
    const unsubscribe = subscribeCrossTabSync(() => {
      loadAcademyState()
        .then((loaded) => {
          setState(loaded.state);
        })
        .catch(() => {
          // Ignore transient sync read error
        });
    });

    const handleFlush = () => {
      if (document.visibilityState === 'hidden') {
        void writeQueueManager.flush();
      }
    };
    const handlePageHide = () => {
      void writeQueueManager.flush();
    };

    document.addEventListener('visibilitychange', handleFlush);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleFlush);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  // Service worker update toast event listener
  useEffect(() => {
    const onSwUpdate = (ev: Event) => {
      const custom = ev as CustomEvent<{ registration?: ServiceWorkerRegistration }>;
      if (custom.detail?.registration) {
        setSwUpdateReg(custom.detail.registration);
      }
    };
    window.addEventListener('linguamaster-sw-update', onSwUpdate);
    return () => window.removeEventListener('linguamaster-sw-update', onSwUpdate);
  }, []);

  // Intelligent idle prefetch of next likely workspace after hydration
  useEffect(() => {
    if (!hydrated || !state.profile.onboardingCompleted) return;
    const dueCount = state.revisions.filter((r) => isDueForReview(r)).length;
    const prefetch = () => {
      if (dueCount > 0) {
        void import('./components/VocabularyAndRevisionView');
      } else {
        void import('./components/LearnWorkspace');
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 1200);
    return () => window.clearTimeout(timer);
  }, [hydrated, state.profile.onboardingCompleted, state.revisions.length]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.profile.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.profile.theme]);

  useEffect(() => {
    if (hydrated) {
      saveAcademyState(state)
        .then((res) => {
          if (res.quotaExceeded) {
            setStorageWarning(
              'Browser local storage is nearly full. Export a backup JSON and clear unused offline packs if needed.'
            );
          } else {
            setStorageWarning(null);
          }
        })
        .catch(() => {
          setStorageWarning(
            'Unable to persist latest changes to local storage. Export a backup JSON to preserve progress.'
          );
        });
    }
  }, [state, hydrated]);

  const updateProfile = (updated: UserProfile) => {
    setState((prev) => ({ ...prev, profile: updated }));
  };

  const handleApplySwUpdate = () => {
    if (!swUpdateReg?.waiting) {
      window.location.reload();
      return;
    }
    let reloading = false;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!reloading) {
          reloading = true;
          window.location.reload();
        }
      });
    }
    swUpdateReg.waiting.postMessage({ type: 'SKIP_WAITING' });
    setSwUpdateReg(null);
  };

  const handleNavigate = (tab: MainTab, sub?: string, vocabQuery?: string) => {
    setMobileMoreOpen(false);
    if (tab === 'learn' && sub) setLearnSubTab(sub);
    if (tab === 'vocabulary') {
      if (sub === 'revision' || sub === 'flashcards' || sub === 'online' || sub === 'library') {
        setVocabInitialSubView(sub);
      } else {
        setVocabInitialSubView(undefined);
      }
    } else {
      setVocabInitialSubView(undefined);
    }
    if (vocabQuery !== undefined) setVocabInitialQuery(vocabQuery);
    if (tab === 'practice') {
      if (
        sub === 'placement' ||
        sub === 'vocab-drill' ||
        sub === 'vocab-match' ||
        sub === 'A1' ||
        sub === 'A2' ||
        sub === 'B1' ||
        sub === 'B2'
      ) {
        setPracticeInitMode(sub);
      } else {
        setPracticeInitMode('all');
      }
    } else {
      setPracticeInitMode('all');
    }
    setActiveTab(tab);
  };

  const handleTrackLastLesson = (bookmark: Omit<LastLessonBookmark, 'updatedAt'>) => {
    setState((prev) => {
      if (
        prev.profile.lastLesson?.tab === bookmark.tab &&
        prev.profile.lastLesson?.subTab === bookmark.subTab &&
        prev.profile.lastLesson?.itemId === bookmark.itemId
      ) {
        return prev;
      }
      return {
        ...prev,
        profile: {
          ...prev.profile,
          lastLesson: { ...bookmark, updatedAt: new Date().toISOString() },
        },
      };
    });
  };

  const logStudyStats = (minutes: number, exerciseOutcome?: { correct: boolean }) => {
    const today = getLocalDateKey();
    setState((prev) => {
      const existing = prev.dailyStats.find((d) => d.date === today);
      const updatedToday = existing
        ? {
            ...existing,
            minutesStudied: existing.minutesStudied + minutes,
            exercisesCompleted: existing.exercisesCompleted + (exerciseOutcome ? 1 : 0),
            correctCount: existing.correctCount + (exerciseOutcome?.correct ? 1 : 0),
            totalAttempts: existing.totalAttempts + (exerciseOutcome ? 1 : 0),
          }
        : {
            date: today,
            minutesStudied: minutes,
            exercisesCompleted: exerciseOutcome ? 1 : 0,
            correctCount: exerciseOutcome?.correct ? 1 : 0,
            totalAttempts: exerciseOutcome ? 1 : 0,
            wordsReviewed: 0,
          };

      const others = prev.dailyStats.filter((d) => d.date !== today);
      return {
        ...prev,
        dailyStats: [...others, updatedToday].slice(-30),
      };
    });
  };

  useEffect(() => {
    if (!focusRunning) return;
    const timer = window.setInterval(() => {
      setFocusSecondsLeft((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          logStudyStats(1);
          return 15 * 60;
        }
        const next = prev - 1;
        if (next % 60 === 0) {
          logStudyStats(1);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [focusRunning]);

  const handleCompleteLesson = (
    itemId: string,
    kind: 'lesson' | 'grammar' | 'reading' | 'writing'
  ) => {
    setState((prev) => {
      const langId = prev.profile.activeLanguageId;
      const cur = prev.profile.progressByLanguage[langId];
      const field =
        kind === 'grammar'
          ? 'completedGrammar'
          : kind === 'reading'
          ? 'completedReading'
          : kind === 'writing'
          ? 'completedWriting'
          : 'completedLessons';
      if (cur[field].includes(itemId)) return prev;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          progressByLanguage: {
            ...prev.profile.progressByLanguage,
            [langId]: {
              ...cur,
              [field]: [...cur[field], itemId],
            },
          },
        },
      };
    });
  };

  const handleRecordMistake = (mistake: Omit<MistakeRecord, 'id' | 'recordedAt'>) => {
    const newRecord: MistakeRecord = {
      ...mistake,
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recordedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      mistakes: [newRecord, ...prev.mistakes].slice(0, 100),
    }));
  };

  const handleAddToRevision = (entry: VocabularyEntry) => {
    const revId = `rev-${entry.id}`;
    setState((prev) => {
      if (prev.revisions.some((r) => r.id === revId)) return prev;
      const newRev = createInitialRevisionItem({
        id: revId,
        languageId: entry.languageId,
        word: entry.word,
        meaningEn: entry.meaningEn,
        meaningUr: entry.meaningUr,
        ipa: entry.ipa,
        example: entry.exampleSentence,
      });
      return { ...prev, revisions: deduplicateRevisions([newRev, ...prev.revisions]) };
    });
  };

  const handleReviewCard = (
    revisionId: string,
    quality: 1 | 2 | 3 | 4 | 5,
    responseMs: number
  ) => {
    const today = getLocalDateKey();
    setState((prev) => {
      const targetItem = prev.revisions.find((r) => r.id === revisionId);
      const nextRevs = prev.revisions.map((item) =>
        item.id === revisionId ? scheduleNextReview(item, quality, responseMs) : item
      );
      const updatedTarget = nextRevs.find((r) => r.id === revisionId);
      const historyEntry: RevisionHistoryEntry | null =
        targetItem && updatedTarget
          ? {
              id: `rh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              revisionId,
              languageId: targetItem.languageId,
              word: targetItem.word,
              quality,
              intervalDays: updatedTarget.intervalDays,
              responseMs,
              reviewedAt: new Date().toISOString(),
            }
          : null;

      const existingStat = prev.dailyStats.find((d) => d.date === today);
      const isPass = quality >= 3;
      const updatedStat = existingStat
        ? {
            ...existingStat,
            wordsReviewed: existingStat.wordsReviewed + 1,
            minutesStudied: existingStat.minutesStudied + 1,
            reviewCorrectCount: (existingStat.reviewCorrectCount ?? 0) + (isPass ? 1 : 0),
            reviewTotalCount: (existingStat.reviewTotalCount ?? 0) + 1,
          }
        : {
            date: today,
            minutesStudied: 1,
            exercisesCompleted: 0,
            correctCount: 0,
            totalAttempts: 0,
            wordsReviewed: 1,
            reviewCorrectCount: isPass ? 1 : 0,
            reviewTotalCount: 1,
          };
      return {
        ...prev,
        revisions: nextRevs,
        revisionHistory: historyEntry
          ? [historyEntry, ...prev.revisionHistory].slice(0, 200)
          : prev.revisionHistory,
        dailyStats: [...prev.dailyStats.filter((d) => d.date !== today), updatedStat],
      };
    });
  };

  const authSettingsValue = useMemo(
    () => ({
      profile: state.profile,
      updateProfile,
      packStatuses: state.packStatuses,
      customPacks: state.customPacks,
    }),
    [state.profile, state.packStatuses, state.customPacks]
  );

  const learningProgressValue = useMemo(
    () => ({
      revisions: state.revisions,
      revisionHistory: state.revisionHistory,
      mistakes: state.mistakes,
      dailyStats: state.dailyStats,
    }),
    [state.revisions, state.revisionHistory, state.mistakes, state.dailyStats]
  );

  const activeSessionValue = useMemo(
    () => ({
      activeTab,
      isOnline,
      focusSecondsLeft,
      focusRunning,
      setFocusRunning,
      resetFocusTimer: () => {
        setFocusRunning(false);
        setFocusSecondsLeft(15 * 60);
      },
    }),
    [activeTab, isOnline, focusSecondsLeft, focusRunning]
  );

  const dueCardsCount = useMemo(
    () => state.revisions.filter((r) => isDueForReview(r)).length,
    [state.revisions]
  );

  const appContent = !hydrated ? (
    <div className="min-h-dvh-safe bg-[#F8FAFC] dark:bg-[#0B1120] p-4 sm:p-8 flex items-center justify-center">
      <div className="w-full max-w-4xl">
        <SkeletonLoader label="Loading LinguaMaster offline academy..." />
      </div>
    </div>
  ) : !state.profile.onboardingCompleted ? (
    <Suspense
      fallback={
        <div className="min-h-dvh-safe bg-[#F8FAFC] dark:bg-[#0B1120] p-4 sm:p-8 flex items-center justify-center">
          <div className="w-full max-w-3xl">
            <SkeletonLoader label="Preparing academy onboarding..." />
          </div>
        </div>
      }
    >
      <OnboardingWizard
        profile={state.profile}
        onComplete={(updated) => {
          updateProfile(updated);
          setActiveTab('home');
        }}
        onRunPlacementTest={(updated) => {
          updateProfile(updated);
          setPracticeInitMode('placement');
          setActiveTab('practice');
        }}
      />
    </Suspense>
  ) : (
    <AuthAndSettingsContext.Provider value={authSettingsValue}>
      <LearningProgressContext.Provider value={learningProgressValue}>
        <ActiveSessionContext.Provider value={activeSessionValue}>
          <div className="min-h-dvh-safe flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] pb-20 md:pb-0">
            {/* Strict 3-Zone Top Navigation Bar */}
            <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#111827]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 no-print">
              <div className="h-1 w-full bg-gradient-to-r from-[#0F294A] via-[#0D9488] to-[#D97706]" />
              <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
                {/* Zone 1: Brand wordmark + emblem */}
                <button
                  type="button"
                  onClick={() => handleNavigate('home')}
                  className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-start min-h-[44px]"
                >
                  <LinguaMasterLogo className="w-8 h-8 shrink-0" />
                  <span className="text-lg font-semibold tracking-tight text-[#0F294A] dark:text-white whitespace-nowrap shrink-0">
                    LinguaMaster
                  </span>
                </button>

                {/* Zone 2: 5 concise single-line nav links (Desktop) */}
                <nav
                  aria-label="Primary navigation"
                  className="hidden md:flex items-center gap-6 text-sm font-medium"
                >
                  {[
                    { id: 'home' as const, label: 'Home' },
                    { id: 'learn' as const, label: 'Learn' },
                    { id: 'vocabulary' as const, label: 'Vocabulary' },
                    { id: 'practice' as const, label: 'Practice' },
                    { id: 'documents' as const, label: 'Document Lab' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={activeTab === item.id ? 'page' : undefined}
                      className={`py-2 min-h-[44px] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                        activeTab === item.id
                          ? 'border-[#0D9488] text-[#0F294A] dark:text-white'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </nav>

                {/* Zone 3: 1 primary action */}
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNavigate('profile')}
                    className="px-4 py-2 min-h-[44px] rounded-lg bg-[#0F294A] hover:bg-[#173B69] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                  >
                    Profile &amp; Export
                  </button>
                </div>
              </div>
            </header>

            {/* Workspace Utility Toolbar (below header) */}
            <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] no-print">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2">
                    <CountryFlag
                      languageId={state.profile.activeLanguageId}
                      className="w-6 h-4 rounded"
                    />
                    <select
                      aria-label="Active language"
                      value={state.profile.activeLanguageId}
                      onChange={(e) => {
                        setVocabInitialQuery('');
                        updateProfile({
                          ...state.profile,
                          activeLanguageId: e.target.value as LanguageId,
                        });
                      }}
                      className="px-2.5 py-1.5 min-h-[44px] md:min-h-[34px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                    >
                      {LANGUAGE_CATALOG.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.englishName} ({l.nativeName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateProfile({
                        ...state.profile,
                        explanationLang: state.profile.explanationLang === 'en' ? 'ur' : 'en',
                      })
                    }
                    className="px-2.5 py-1.5 min-h-[44px] md:min-h-[34px] rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Languages className="w-3.5 h-3.5 text-[#0D9488]" />
                    {state.profile.explanationLang === 'ur'
                      ? 'EN + اردو Active'
                      : 'Show Urdu (اردو)'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Focus Study Timer */}
                  <div className="flex items-center gap-1.5 px-2.5 py-1 min-h-[44px] md:min-h-[34px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 tabular-nums">
                    <Timer className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {String(Math.floor(focusSecondsLeft / 60)).padStart(2, '0')}:
                      {String(focusSecondsLeft % 60).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFocusRunning((r) => !r)}
                      aria-label={focusRunning ? 'Pause study timer' : 'Start study timer'}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                    >
                      {focusRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusRunning(false);
                        setFocusSecondsLeft(15 * 60);
                      }}
                      aria-label="Reset study timer"
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Quick Jump Command Modal Button */}
                  <button
                    type="button"
                    onClick={() => setQuickJumpOpen(true)}
                    className="px-2.5 py-1.5 min-h-[44px] md:min-h-[34px] rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Search className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>Quick Jump</span>
                    <span className="hidden sm:inline text-[10px] text-slate-400 font-mono">
                      Ctrl+K
                    </span>
                  </button>

                  {!isOnline && (
                    <span className="text-amber-700 dark:text-amber-400 font-medium flex items-center gap-1">
                      <WifiOff className="w-3.5 h-3.5" />
                      Offline Mode
                    </span>
                  )}
                  {!isInstalled && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isInstallable) {
                          install();
                        } else {
                          setInstallModalOpen(true);
                        }
                      }}
                      className="px-2.5 py-1.5 min-h-[44px] md:min-h-[34px] rounded-md border border-[#1D4ED8] text-[#1D4ED8] dark:text-blue-400 font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Install App
                    </button>
                  )}
                  <span className="hidden lg:inline text-[11px] font-medium text-slate-500 tabular-nums">
                    v{APP_VERSION}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateProfile({
                        ...state.profile,
                        theme: state.profile.theme === 'light' ? 'dark' : 'light',
                      })
                    }
                    aria-label="Toggle color theme"
                    className="p-2 min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-[34px] flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]"
                  >
                    {state.profile.theme === 'light' ? (
                      <Moon className="w-4 h-4" />
                    ) : (
                      <Sun className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Main Content Stage */}
            <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-4">
              {swUpdateReg && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-100 flex flex-wrap items-center justify-between gap-3 no-print"
                >
                  <div className="flex items-center gap-2 font-medium">
                    <RefreshCw className="w-4 h-4 text-[#0D9488] shrink-0" />
                    <span>A newer version of LinguaMaster is ready offline.</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplySwUpdate}
                      className="px-3 py-1.5 min-h-[44px] md:min-h-[34px] rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold"
                    >
                      Update Available — Reload
                    </button>
                    <button
                      type="button"
                      onClick={() => setSwUpdateReg(null)}
                      aria-label="Dismiss update notification"
                      className="p-2 min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-[34px] flex items-center justify-center rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/50"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {recoveryNotice && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{recoveryNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecoveryNotice(null)}
                    aria-label="Dismiss notice"
                    className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded hover:bg-amber-100 dark:hover:bg-amber-900/40"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {storageWarning && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{storageWarning}</span>
                </div>
              )}

              <ErrorBoundary onReset={() => setActiveTab('home')}>
                <Suspense fallback={<SkeletonLoader />}>
                  {activeTab === 'home' && (
                    <DashboardView
                      profile={state.profile}
                      revisions={state.revisions}
                      mistakes={state.mistakes}
                      dailyStats={state.dailyStats}
                      customPacks={state.customPacks}
                      onNavigate={handleNavigate}
                    />
                  )}

                  {activeTab === 'learn' && (
                    <LearnWorkspace
                      profile={state.profile}
                      initialSubTab={learnSubTab}
                      mistakes={state.mistakes}
                      onCompleteLesson={handleCompleteLesson}
                      onRecordMistake={handleRecordMistake}
                      onSaveDifficultWord={(word) => {
                        const langId = state.profile.activeLanguageId;
                        const byLang = state.profile.difficultWordsByLanguage ?? {};
                        const hasScoped = Object.keys(byLang).length > 0;
                        const existing =
                          byLang[langId] ??
                          (!hasScoped && langId === 'de' ? state.profile.difficultWords : []);
                        if (!existing.includes(word)) {
                          const nextForLang = [word, ...existing];
                          updateProfile({
                            ...state.profile,
                            difficultWords: nextForLang,
                            difficultWordsByLanguage: {
                              ...byLang,
                              [langId]: nextForLang,
                            },
                          });
                        }
                      }}
                      onLogStudyMinutes={(mins) => logStudyStats(mins)}
                      onTrackLastLesson={handleTrackLastLesson}
                      onAddPhraseToRevision={(phrase: SurvivalPhrase) =>
                        handleAddToRevision({
                          id: `phrase-${phrase.id}`,
                          languageId: phrase.languageId,
                          cefrLevel: 'A1',
                          partOfSpeech: 'phrase',
                          difficulty: 'Core',
                          similarityToEnglish: 'Medium',
                          word: phrase.phrase,
                          ipa: phrase.pronunciation,
                          pronunciation: phrase.pronunciation,
                          meaningEn: phrase.meaningEn,
                          meaningUr: phrase.meaningUr,
                          exampleSentence: phrase.contextTipEn,
                          exampleTranslationEn: phrase.meaningEn,
                          exampleTranslationUr: phrase.meaningUr,
                          topic: phrase.category,
                          frequencyRank: 1,
                          synonyms: [],
                          antonyms: [],
                          relatedWords: [],
                          commonMistakeEn: phrase.contextTipEn,
                          commonMistakeUr: '',
                        })
                      }
                    />
                  )}

                  {activeTab === 'vocabulary' && (
                    <VocabularyAndRevisionView
                      profile={state.profile}
                      revisions={state.revisions}
                      revisionHistory={state.revisionHistory}
                      mistakes={state.mistakes}
                      customPacks={state.customPacks}
                      initialSearchQuery={vocabInitialQuery}
                      initialSubView={vocabInitialSubView}
                      onToggleBookmark={(wordId) => {
                        const exists = state.profile.bookmarks.includes(wordId);
                        updateProfile({
                          ...state.profile,
                          bookmarks: exists
                            ? state.profile.bookmarks.filter((id) => id !== wordId)
                            : [...state.profile.bookmarks, wordId],
                        });
                      }}
                      onAddToCollection={(collectionId, wordId) => {
                        updateProfile({
                          ...state.profile,
                          collections: state.profile.collections.map((c) =>
                            c.id === collectionId && !c.wordIds.includes(wordId)
                              ? { ...c, wordIds: [...c.wordIds, wordId] }
                              : c
                          ),
                        });
                      }}
                      onCreateCollection={(name) => {
                        updateProfile({
                          ...state.profile,
                          collections: [
                            ...state.profile.collections,
                            { id: `col-${Date.now()}`, name, wordIds: [] },
                          ],
                        });
                      }}
                      onAddToRevision={handleAddToRevision}
                      onReviewCard={handleReviewCard}
                      onClearMistake={(mistakeId) =>
                        setState((prev) => ({
                          ...prev,
                          mistakes: prev.mistakes.filter((m) => m.id !== mistakeId),
                        }))
                      }
                      onRemoveDifficultWord={(word) => {
                        const langId = state.profile.activeLanguageId;
                        const byLang = state.profile.difficultWordsByLanguage ?? {};
                        const hasScoped = Object.keys(byLang).length > 0;
                        const existing =
                          byLang[langId] ?? (!hasScoped ? state.profile.difficultWords : []);
                        const nextForLang = existing.filter((w) => w !== word);
                        updateProfile({
                          ...state.profile,
                          difficultWords: nextForLang,
                          difficultWordsByLanguage: {
                            ...byLang,
                            [langId]: nextForLang,
                          },
                        });
                      }}
                      onMarkWordLearned={(wordId) => {
                        const existing = state.profile.learnedWordIds ?? [];
                        if (!existing.includes(wordId)) {
                          updateProfile({
                            ...state.profile,
                            learnedWordIds: [wordId, ...existing].slice(0, 5000),
                          });
                        }
                      }}
                      onSaveOnlineVocabEntry={(entry) => {
                        handleAddToRevision(entry);
                        setState((prev) => {
                          const packLabel = `Online Dictionary (${entry.languageId})`;
                          const existing = prev.customPacks.find((p) => p.packName === packLabel);
                          const learnedIds = prev.profile.learnedWordIds ?? [];
                          const nextLearned = learnedIds.includes(entry.id)
                            ? learnedIds
                            : [entry.id, ...learnedIds].slice(0, 5000);
                          const nextPacks = existing
                            ? existing.vocabulary.some(
                                (v) => v.word.toLowerCase() === entry.word.toLowerCase()
                              )
                              ? prev.customPacks
                              : prev.customPacks.map((p) =>
                                  p.packName === packLabel
                                    ? { ...p, vocabulary: [entry, ...p.vocabulary] }
                                    : p
                                )
                            : [
                                ...prev.customPacks,
                                {
                                  schemaVersion: 1,
                                  languageId: entry.languageId,
                                  packName: packLabel,
                                  version: '1.0.0',
                                  vocabulary: [entry],
                                } satisfies CustomCurriculumPack,
                              ];
                          return {
                            ...prev,
                            customPacks: nextPacks,
                            profile: { ...prev.profile, learnedWordIds: nextLearned },
                          };
                        });
                      }}
                    />
                  )}

                  {activeTab === 'practice' && (
                    <PracticeCenterView
                      profile={state.profile}
                      initialMode={practiceInitMode}
                      onPassExam={(level: CEFRLevel) => {
                        const langId = state.profile.activeLanguageId;
                        const cur = state.profile.progressByLanguage[langId];
                        if (!cur.passedExams.includes(level)) {
                          updateProfile({
                            ...state.profile,
                            progressByLanguage: {
                              ...state.profile.progressByLanguage,
                              [langId]: {
                                ...cur,
                                passedExams: [...cur.passedExams, level],
                                currentLevel: level,
                              },
                            },
                          });
                        }
                      }}
                      onCompletePlacement={(recommendedLevel: CEFRLevel) => {
                        const langId = state.profile.activeLanguageId;
                        const cur = state.profile.progressByLanguage[langId];
                        updateProfile({
                          ...state.profile,
                          progressByLanguage: {
                            ...state.profile.progressByLanguage,
                            [langId]: {
                              ...cur,
                              currentLevel: recommendedLevel,
                              placementCompleted: true,
                            },
                          },
                        });
                      }}
                      onRecordPracticeResult={(correct, mins) => logStudyStats(mins, { correct })}
                      onRecordMistake={handleRecordMistake}
                    />
                  )}

                  {activeTab === 'documents' && (
                    <DocumentLabView
                      profile={state.profile}
                      onSaveFlashcardToDeck={(entry) => {
                        handleAddToRevision(entry);
                        setState((prev) => {
                          const packLabel = `Document Lab (${entry.languageId})`;
                          const existing = prev.customPacks.find((p) => p.packName === packLabel);
                          if (existing) {
                            if (existing.vocabulary.some((v) => v.word === entry.word)) return prev;
                            return {
                              ...prev,
                              customPacks: prev.customPacks.map((p) =>
                                p.packName === packLabel
                                  ? { ...p, vocabulary: [entry, ...p.vocabulary] }
                                  : p
                              ),
                            };
                          }
                          const newPack: CustomCurriculumPack = {
                            schemaVersion: 1,
                            languageId: entry.languageId,
                            packName: packLabel,
                            version: '1.0.0',
                            vocabulary: [entry],
                          };
                          return { ...prev, customPacks: [...prev.customPacks, newPack] };
                        });
                      }}
                    />
                  )}

                  {activeTab === 'profile' && (
                    <ProfileAndExportView
                      profile={state.profile}
                      revisions={state.revisions}
                      revisionHistory={state.revisionHistory}
                      mistakes={state.mistakes}
                      dailyStats={state.dailyStats}
                      packStatuses={state.packStatuses}
                      customPacks={state.customPacks}
                      isInstallable={isInstallable}
                      isInstalled={isInstalled}
                      isIOS={isIOS}
                      isAndroid={isAndroid}
                      onInstallPwa={install}
                      onUpdateProfile={updateProfile}
                      onUpdatePackStatus={(languageId, status, progressPct) => {
                        setState((prev) => ({
                          ...prev,
                          packStatuses: {
                            ...prev.packStatuses,
                            [languageId]: {
                              ...prev.packStatuses[languageId],
                              status,
                              progressPct,
                              updatedAt: new Date().toISOString(),
                            } satisfies LanguagePackStatus,
                          },
                        }));
                      }}
                      onImportCustomPack={(pack) => {
                        setState((prev) => ({
                          ...prev,
                          customPacks: [...prev.customPacks, pack],
                        }));
                      }}
                      onRestoreBackup={(payload: AppBackupPayload) => {
                        setState((prev) => ({
                          schemaVersion: payload.schemaVersion ?? prev.schemaVersion,
                          profile: payload.profile,
                          revisions: deduplicateRevisions(payload.revisions ?? []),
                          revisionHistory: payload.revisionHistory ?? [],
                          mistakes: payload.mistakes ?? [],
                          dailyStats: payload.dailyStats ?? [],
                          packStatuses: payload.packStatuses ?? prev.packStatuses,
                          customPacks: payload.customPacks ?? [],
                        }));
                      }}
                      onBackupExported={() =>
                        updateProfile({
                          ...state.profile,
                          lastBackupAt: new Date().toISOString(),
                        })
                      }
                      onResetAllProgress={() => {
                        const fresh = createDefaultState();
                        setState({
                          ...fresh,
                          profile: { ...fresh.profile, onboardingCompleted: true },
                        });
                      }}
                      onReopenOnboarding={() =>
                        updateProfile({ ...state.profile, onboardingCompleted: false })
                      }
                    />
                  )}
                </Suspense>
              </ErrorBoundary>
            </main>

            <Footer />

            {/* Lazy-loaded QuickJumpModal & MobileInstallModal: 0 KB on initial boot when closed */}
            {quickJumpOpen && (
              <Suspense fallback={null}>
                <QuickJumpModal
                  open={quickJumpOpen}
                  activeLanguageId={state.profile.activeLanguageId}
                  customPacks={state.customPacks}
                  onClose={() => setQuickJumpOpen(false)}
                  onNavigate={handleNavigate}
                  onSwitchLanguage={(id) => {
                    setVocabInitialQuery('');
                    updateProfile({ ...state.profile, activeLanguageId: id });
                  }}
                  onAddToRevision={handleAddToRevision}
                />
              </Suspense>
            )}
            {installModalOpen && (
              <Suspense fallback={null}>
                <MobileInstallModal
                  open={installModalOpen}
                  onClose={() => setInstallModalOpen(false)}
                  isInstallable={isInstallable}
                  isInstalled={isInstalled}
                  isIOS={isIOS}
                  onInstallPwa={install}
                />
              </Suspense>
            )}

            {/* Mobile "More" Drawer Sheet */}
            {mobileMoreOpen && (
              <div
                className="md:hidden fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs flex items-end"
                role="dialog"
                aria-modal="true"
                aria-label="More navigation workspaces"
                onClick={() => setMobileMoreOpen(false)}
              >
                <div
                  className="w-full bg-white dark:bg-[#111827] border-t border-slate-200 dark:border-slate-800 rounded-t-2xl p-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] space-y-2 shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-500">
                      More Workspaces &amp; Tools
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileMoreOpen(false)}
                      aria-label="Close more menu"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleNavigate('practice')}
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-start flex items-center gap-2.5 text-sm font-medium ${
                        activeTab === 'practice'
                          ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0F294A] dark:text-white'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <Target className="w-4 h-4 text-[#0D9488] shrink-0" />
                      <span>Practice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('documents')}
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-start flex items-center gap-2.5 text-sm font-medium ${
                        activeTab === 'documents'
                          ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0F294A] dark:text-white'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <FileText className="w-4 h-4 text-[#0D9488] shrink-0" />
                      <span>Document Lab</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('profile')}
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-start flex items-center gap-2.5 text-sm font-medium ${
                        activeTab === 'profile'
                          ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0F294A] dark:text-white'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <User className="w-4 h-4 text-[#0D9488] shrink-0" />
                      <span>Profile &amp; Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMoreOpen(false);
                        setQuickJumpOpen(true);
                      }}
                      className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-start flex items-center gap-2.5 text-sm font-medium"
                    >
                      <Search className="w-4 h-4 text-[#0D9488] shrink-0" />
                      <span>Quick Jump</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Mobile-First Sticky Bottom Navigation (5 one-handed destinations) */}
            <nav
              aria-label="Mobile bottom navigation"
              className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 dark:bg-[#111827]/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 pb-[env(safe-area-inset-bottom)] no-print"
            >
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                aria-current={activeTab === 'home' ? 'page' : undefined}
                className={`min-h-[56px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  activeTab === 'home'
                    ? 'text-[#0D9488]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>Home</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('learn')}
                aria-current={activeTab === 'learn' ? 'page' : undefined}
                className={`min-h-[56px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  activeTab === 'learn'
                    ? 'text-[#0D9488]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>Learn</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('vocabulary', 'revision')}
                aria-current={
                  activeTab === 'vocabulary' && vocabInitialSubView === 'revision'
                    ? 'page'
                    : undefined
                }
                className={`relative min-h-[56px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  activeTab === 'vocabulary' && vocabInitialSubView === 'revision'
                    ? 'text-[#0D9488]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Repeat className="w-4 h-4" />
                <span>Revise</span>
                {dueCardsCount > 0 && (
                  <span className="absolute top-1.5 end-2 px-1 min-w-[16px] h-4 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {dueCardsCount > 99 ? '99+' : dueCardsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('vocabulary', 'library')}
                aria-current={
                  activeTab === 'vocabulary' && vocabInitialSubView !== 'revision'
                    ? 'page'
                    : undefined
                }
                className={`min-h-[56px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  activeTab === 'vocabulary' && vocabInitialSubView !== 'revision'
                    ? 'text-[#0D9488]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Vocab</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileMoreOpen((o) => !o)}
                aria-expanded={mobileMoreOpen}
                className={`min-h-[56px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  mobileMoreOpen ||
                  activeTab === 'practice' ||
                  activeTab === 'documents' ||
                  activeTab === 'profile'
                    ? 'text-[#0D9488]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Menu className="w-4 h-4" />
                <span>More</span>
              </button>
            </nav>
          </div>
        </ActiveSessionContext.Provider>
      </LearningProgressContext.Provider>
    </AuthAndSettingsContext.Provider>
  );

  return appContent;
}
