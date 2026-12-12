import { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Download,
  FileText,
  Home,
  Languages,
  Layers,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sun,
  Target,
  Timer,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_VERSION } from './constants/version';
import { CountryFlag, LinguaMasterLogo } from './components/BrandAndFlags';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { OnboardingWizard } from './components/OnboardingWizard';
import { QuickJumpModal } from './components/QuickJumpModal';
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
  type PersistedAcademyState,
} from './utils/indexedDbStore';
import {
  createInitialRevisionItem,
  deduplicateRevisions,
  scheduleNextReview,
} from './utils/sm2';
import { useOnlineStatus, usePWAInstall } from './utils/usePWAInstall';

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

type MainTab = 'home' | 'learn' | 'vocabulary' | 'practice' | 'documents' | 'profile';

const DEVTOOLS_DIMENSION_THRESHOLD = 160;

export function isInspectionShortcut(e: KeyboardEvent): boolean {
  const key = (e.key ?? '').toLowerCase();
  const code = e.code ?? '';
  const matchesKey = (letter: string) => key === letter || code === `Key${letter.toUpperCase()}`;

  if (key === 'f12' || code === 'F12') {
    return true;
  }

  // Ctrl+Shift+I/J/C (Windows/Linux) or Cmd+Option+I/J/C (macOS)
  if (
    ((e.ctrlKey && e.shiftKey) || (e.metaKey && (e.altKey || e.shiftKey))) &&
    (matchesKey('i') || matchesKey('j') || matchesKey('c'))
  ) {
    return true;
  }

  // Ctrl+U / Cmd+Option+U (View Source)
  if ((e.ctrlKey && !e.altKey && matchesKey('u')) || (e.metaKey && e.altKey && matchesKey('u'))) {
    return true;
  }

  // Ctrl+S / Cmd+S (Save Page)
  if ((e.ctrlKey || e.metaKey) && !e.altKey && matchesKey('s')) {
    return true;
  }

  return false;
}

export function isDockedDevToolsOpen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.self !== window.top) {
      return false;
    }
  } catch {
    return false;
  }
  if (window.outerWidth <= 0 || window.outerHeight <= 0) {
    return false;
  }
  return (
    window.outerWidth - window.innerWidth > DEVTOOLS_DIMENSION_THRESHOLD ||
    window.outerHeight - window.innerHeight > DEVTOOLS_DIMENSION_THRESHOLD
  );
}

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
  const [devToolsOpen, setDevToolsOpen] = useState<boolean>(() => isDockedDevToolsOpen());

  // Built-in 15-minute Focus Study Timer
  const [focusSecondsLeft, setFocusSecondsLeft] = useState(15 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onSecurityKeyDown = (e: KeyboardEvent) => {
      if (isInspectionShortcut(e)) {
        e.preventDefault();
      }
    };

    const checkDevTools = () => {
      const detected = isDockedDevToolsOpen();
      setDevToolsOpen((prev) => (prev === detected ? prev : detected));
    };

    checkDevTools();
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onSecurityKeyDown, true);
    window.addEventListener('resize', checkDevTools);
    const intervalId = window.setInterval(checkDevTools, 1000);

    return () => {
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onSecurityKeyDown, true);
      window.removeEventListener('resize', checkDevTools);
      window.clearInterval(intervalId);
    };
  }, []);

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

  const handleNavigate = (tab: MainTab, sub?: string, vocabQuery?: string) => {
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

  const handleReviewCard = (revisionId: string, quality: 1 | 2 | 3 | 4 | 5, responseMs: number) => {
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

  const appContent = !hydrated ? (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex items-center justify-center text-sm text-slate-500">
      Loading LinguaMaster offline academy...
    </div>
  ) : !state.profile.onboardingCompleted ? (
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
  ) : (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] pb-14 md:pb-0">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#111827]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 no-print">
        <div className="h-1 w-full bg-gradient-to-r from-[#0F294A] via-[#0D9488] to-[#D97706]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark + emblem */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left"
          >
            <LinguaMasterLogo className="w-8 h-8 shrink-0" />
            <span className="text-lg font-semibold tracking-tight text-[#0F294A] dark:text-white whitespace-nowrap shrink-0">
              LinguaMaster
            </span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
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
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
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
              className="px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173B69] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              Profile &amp; Export
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Utility Toolbar (below header) */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <CountryFlag languageId={state.profile.activeLanguageId} className="w-6 h-4 rounded" />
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
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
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
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Languages className="w-3.5 h-3.5 text-[#0D9488]" />
              {state.profile.explanationLang === 'ur' ? 'EN + اردو Active' : 'Show Urdu (اردو)'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Focus Study Timer */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 tabular-nums">
              <Timer className="w-3.5 h-3.5 text-[#0D9488]" />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {String(Math.floor(focusSecondsLeft / 60)).padStart(2, '0')}:
                {String(focusSecondsLeft % 60).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => setFocusRunning((r) => !r)}
                aria-label={focusRunning ? 'Pause study timer' : 'Start study timer'}
                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                {focusRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusRunning(false);
                  setFocusSecondsLeft(15 * 60);
                }}
                aria-label="Reset study timer"
                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            {/* Quick Jump Command Modal Button */}
            <button
              type="button"
              onClick={() => setQuickJumpOpen(true)}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Quick Jump</span>
              <span className="hidden sm:inline text-[10px] text-slate-400 font-mono">Ctrl+K</span>
            </button>

            {!isOnline && (
              <span className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5" />
                Offline Mode
              </span>
            )}
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="px-2.5 py-1 rounded-md border border-[#1D4ED8] text-[#1D4ED8] dark:text-blue-400 font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
            )}
            <span className="hidden lg:inline text-[11px] font-medium text-slate-400 tabular-nums">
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
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]"
            >
              {state.profile.theme === 'light' ? (
                <Moon className="w-3.5 h-3.5" />
              ) : (
                <Sun className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-4">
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
              className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900/40"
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
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-500">
                Loading workspace module...
              </div>
            }
          >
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
                  byLang[langId] ?? (!hasScoped && langId === 'de' ? state.profile.difficultWords : []);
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

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white dark:bg-[#111827] border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 no-print">
        {[
          { id: 'home' as const, label: 'Home', icon: Home },
          { id: 'learn' as const, label: 'Learn', icon: BookOpen },
          { id: 'vocabulary' as const, label: 'Vocab', icon: Layers },
          { id: 'practice' as const, label: 'Practice', icon: Target },
          { id: 'documents' as const, label: 'Docs', icon: FileText },
        ].map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-[#0D9488]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <div
        data-testid="app-protection-wrapper"
        className={
          devToolsOpen
            ? 'blur-md pointer-events-none select-none opacity-15 transition-all duration-150'
            : undefined
        }
        aria-hidden={devToolsOpen || undefined}
      >
        {appContent}
      </div>

      {devToolsOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="security-lock-title"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-6 text-white select-none"
        >
          <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-slate-900/95 p-7 shadow-2xl text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h1 id="security-lock-title" className="text-lg font-semibold tracking-tight text-white">
              Inspection &amp; Developer Tools are disabled for this application
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Close browser Developer Tools or exit inspection mode to continue using
              LinguaMaster.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
