import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Code2,
  Copy,
  Download,
  FileArchive,
  HardDrive,
  Moon,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { APP_VERSION } from '../constants/version';
import type { KotlinSourceFile } from '../data/kotlinBlueprint';
import { LANGUAGE_CATALOG } from '../data/languages';
import { loadVocabularyPack, removeVocabularyPackFromCache } from '../data/vocabLoader';
import type {
  AppBackupPayload,
  CustomCurriculumPack,
  DailyLearningStat,
  LanguageId,
  LanguagePackStatus,
  MistakeRecord,
  RevisionHistoryEntry,
  RevisionItem,
  UserProfile,
} from '../types/academy';
import { getLocalDateKey } from '../utils/dateUtils';
import {
  createSignedBackupPayload,
  validateBackupPayloadWithChecksum,
  validateCustomPackJSON,
} from '../utils/indexedDbStore';
import { computeRevisionAccuracy } from '../utils/sm2';
import { calculateStudyStreak, summarizeLanguageMastery } from '../utils/studyMetrics';

interface ProfileAndExportViewProps {
  profile: UserProfile;
  revisions: RevisionItem[];
  revisionHistory?: RevisionHistoryEntry[];
  mistakes: MistakeRecord[];
  dailyStats: DailyLearningStat[];
  packStatuses: Record<LanguageId, LanguagePackStatus>;
  customPacks: CustomCurriculumPack[];
  onUpdateProfile: (updated: UserProfile) => void;
  onUpdatePackStatus: (languageId: LanguageId, status: LanguagePackStatus['status'], progressPct: number) => void;
  onImportCustomPack: (pack: CustomCurriculumPack) => void;
  onRestoreBackup: (payload: AppBackupPayload) => void;
  onBackupExported?: () => void;
  onResetAllProgress: () => void;
  onReopenOnboarding: () => void;
}

export const ProfileAndExportView: React.FC<ProfileAndExportViewProps> = ({
  profile,
  revisions,
  revisionHistory = [],
  mistakes,
  dailyStats,
  packStatuses,
  customPacks,
  onUpdateProfile,
  onUpdatePackStatus,
  onImportCustomPack,
  onRestoreBackup,
  onBackupExported,
  onResetAllProgress,
  onReopenOnboarding,
}) => {
  const [subTab, setSubTab] = useState<'progress' | 'packs' | 'kotlin' | 'backup'>('progress');
  const [kotlinFiles, setKotlinFiles] = useState<KotlinSourceFile[]>([]);
  const [selectedKtIdx, setSelectedKtIdx] = useState(0);
  const [copiedKt, setCopiedKt] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<AppBackupPayload | null>(null);
  const [restoreChecksumNote, setRestoreChecksumNote] = useState<string | null>(null);
  const [busyPackId, setBusyPackId] = useState<LanguageId | null>(null);

  useEffect(() => {
    if (subTab === 'kotlin' && kotlinFiles.length === 0) {
      import('../data/kotlinBlueprint')
        .then((mod) => setKotlinFiles(mod.KOTLIN_BLUEPRINT_FILES))
        .catch(() => {});
    }
  }, [subTab, kotlinFiles.length]);

  const handleDownloadPack = async (languageId: LanguageId, englishName: string) => {
    setBusyPackId(languageId);
    setStatusNote(`Downloading ${englishName} offline dictionary pack...`);
    try {
      const entries = await loadVocabularyPack(languageId, true);
      if (entries.length > 0) {
        onUpdatePackStatus(languageId, 'downloaded', 100);
        setStatusNote(
          `${englishName} pack cached offline (${entries.length.toLocaleString()} isolated words stored in IndexedDB).`
        );
      } else {
        setStatusNote(
          `Unable to download ${englishName} pack right now. Verify connectivity and retry.`
        );
      }
    } finally {
      setBusyPackId(null);
    }
  };

  const handleRemovePack = async (languageId: LanguageId, englishName: string) => {
    setBusyPackId(languageId);
    try {
      await removeVocabularyPackFromCache(languageId);
      onUpdatePackStatus(languageId, 'not-downloaded', 0);
      setStatusNote(`Removed offline vocabulary cache for ${englishName}. Learning progress was preserved.`);
    } finally {
      setBusyPackId(null);
    }
  };

  const activeProgress = profile.progressByLanguage[profile.activeLanguageId];
  const totalMinutes = dailyStats.reduce((sum, d) => sum + d.minutesStudied, 0);
  const totalExercises = dailyStats.reduce((sum, d) => sum + d.exercisesCompleted, 0);
  const totalCorrect = dailyStats.reduce((sum, d) => sum + d.correctCount, 0);
  const totalAttempts = dailyStats.reduce((sum, d) => sum + d.totalAttempts, 0);
  const accuracyPct = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
  const revAcc = computeRevisionAccuracy(revisionHistory, profile.activeLanguageId);
  const streakDays = calculateStudyStreak(dailyStats);
  const languageMatrix = summarizeLanguageMastery(profile, revisions);

  const achievements = [
    {
      id: 'ach-first-lesson',
      title: 'First Lesson Completed',
      unlocked: activeProgress.completedLessons.length > 0 || activeProgress.completedGrammar.length > 0,
    },
    {
      id: 'ach-vocab-milestone',
      title: '10+ Words Added to SM-2 Memory',
      unlocked: revisions.length >= 10,
    },
    {
      id: 'ach-grammar',
      title: 'First Grammar Module Completed',
      unlocked: activeProgress.completedGrammar.length > 0,
    },
    {
      id: 'ach-streak',
      title: '7-Day Learning Activity',
      unlocked: dailyStats.length >= 7,
    },
    {
      id: 'ach-exam',
      title: 'CEFR Level Assessment Passed',
      unlocked: activeProgress.passedExams.length > 0,
    },
  ];

  const totalCachedKb = Object.values(packStatuses)
    .filter((p) => p.status === 'downloaded')
    .reduce((acc, p) => acc + p.sizeKb, 0);

  const handleExportBackup = async () => {
    const payload = await createSignedBackupPayload({
      profile,
      revisions,
      revisionHistory,
      mistakes,
      dailyStats,
      packStatuses,
      customPacks,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linguamaster-backup-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onBackupExported?.();
    setStatusNote('Backup JSON exported with SHA-256 integrity checksum.');
  };

  const handleImportPackFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateCustomPackJSON(text);
      if (!result.valid || !result.pack) {
        setStatusNote(result.error ?? 'Invalid curriculum pack.');
        return;
      }
      onImportCustomPack(result.pack);
      setStatusNote(
        `Imported "${result.pack.packName}" (${result.pack.vocabulary.length} entries) safely without affecting existing progress.`
      );
    } catch {
      setStatusNote('Unable to read the selected curriculum pack file.');
    }
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = await validateBackupPayloadWithChecksum(text);
      if (!res.valid || !res.payload) {
        setStatusNote(res.error ?? 'Invalid backup file.');
        return;
      }
      setRestoreChecksumNote(
        res.checksumVerified
          ? 'SHA-256 integrity checksum verified.'
          : 'Legacy V7 backup validated (migrated cleanly to V8 schema).'
      );
      setPendingRestore(res.payload);
    } catch {
      setStatusNote('Unable to read the selected backup JSON file.');
    }
  };

  const handleDownloadApkWrapper = async () => {
    const { downloadAndroidApkWrapperZip } = await import('./MobileInstallModal');
    const origin =
      typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
        ? window.location.origin
        : 'https://ais-pre-y6pj3sct6jgf5i2a5yms4b-991338881939.asia-southeast1.run.app';
    await downloadAndroidApkWrapperZip(origin);
  };

  const handleDownloadKotlinZip = async () => {
    const [{ default: JSZip }, { KOTLIN_BLUEPRINT_FILES }] = await Promise.all([
      import('jszip'),
      import('../data/kotlinBlueprint'),
    ]);
    const zip = new JSZip();
    for (const file of KOTLIN_BLUEPRINT_FILES) {
      zip.file(file.path, file.content);
    }
    zip.file(
      'README.md',
      `# LinguaMaster v${APP_VERSION} Android Studio Kotlin Project Blueprint\n\nOpen this folder in Android Studio Ladybug+ (JDK 17, Compile SDK 35).\nIncludes multi-module Gradle setup, Room 23-entity database, Repository & ViewModel starter architecture, OfflineSpeechManager, SM2Scheduler, and Jetpack Compose Material 3 UI.\n`
    );
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'LinguaMaster-Android-Kotlin-Blueprint.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeKtFile = kotlinFiles[selectedKtIdx] ?? kotlinFiles[0];

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
          {[
            { id: 'progress' as const, label: 'Profile & Progress' },
            { id: 'packs' as const, label: 'Offline Language Packs' },
            { id: 'kotlin' as const, label: 'Android & APK Export' },
            { id: 'backup' as const, label: 'Backup & Privacy' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                subTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-[#0F294A] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[44px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
        >
          <Printer className="w-3.5 h-3.5" />
          Print / Save PDF Report
        </button>
      </div>

      {statusNote && (
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 no-print">
          {statusNote}
        </div>
      )}

      {/* 1. PROFILE, SETTINGS & ACHIEVEMENTS */}
      {subTab === 'progress' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 no-print">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Learner Preferences
            </h2>
            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Display Name</label>
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => onUpdateProfile({ ...profile, name: e.target.value })}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Explanation Language</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ ...profile, explanationLang: 'en' })}
                    className={`min-h-[44px] py-2 rounded-lg border text-xs font-medium ${
                      profile.explanationLang === 'en'
                        ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488]'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ ...profile, explanationLang: 'ur' })}
                    className={`min-h-[44px] py-2 rounded-lg border text-xs font-medium ${
                      profile.explanationLang === 'ur'
                        ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488]'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    English + Urdu (اردو)
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Daily Goal (minutes)</label>
                <select
                  value={profile.dailyGoalMinutes}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      dailyGoalMinutes: Number(e.target.value) as UserProfile['dailyGoalMinutes'],
                    })
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {[10, 20, 30, 45, 60].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes / day
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-600 dark:text-slate-300">Appearance Mode</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      theme: profile.theme === 'light' ? 'dark' : 'light',
                    })
                  }
                  className="min-h-[44px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
                >
                  {profile.theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                  {profile.theme === 'light' ? 'Switch to Dark' : 'Switch to Light'}
                </button>
              </div>
              <button
                type="button"
                onClick={onReopenOnboarding}
                className="w-full min-h-[44px] py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Re-run Onboarding Wizard
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500">Study Streak</div>
                <div className="text-xl font-semibold tabular-nums mt-1 text-amber-600">{streakDays}d</div>
              </div>
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500">Total Study</div>
                <div className="text-xl font-semibold tabular-nums mt-1">{totalMinutes} min</div>
              </div>
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500">Exercises Done</div>
                <div className="text-xl font-semibold tabular-nums mt-1">{totalExercises}</div>
              </div>
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500">Quiz Accuracy</div>
                <div className="text-xl font-semibold tabular-nums mt-1">{accuracyPct}%</div>
              </div>
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500">SM-2 Accuracy</div>
                <div className="text-xl font-semibold tabular-nums mt-1">{revAcc.accuracyPct}%</div>
              </div>
            </div>

            {/* Printable Progress Summary */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  LinguaMaster Study Summary — {profile.name}
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">Version {APP_VERSION}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Active Language:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {profile.activeLanguageId.toUpperCase()} ({activeProgress.currentLevel})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Alphabet/Lessons:</span>{' '}
                  <strong className="tabular-nums">{activeProgress.completedLessons.length}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Grammar Completed:</span>{' '}
                  <strong className="tabular-nums">{activeProgress.completedGrammar.length}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Reading Done:</span>{' '}
                  <strong className="tabular-nums">{activeProgress.completedReading.length}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Writing Done:</span>{' '}
                  <strong className="tabular-nums">{activeProgress.completedWriting.length}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Passed Practice Exams:</span>{' '}
                  <strong>
                    {activeProgress.passedExams.length > 0
                      ? activeProgress.passedExams.join(', ')
                      : 'None yet'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0D9488]" />
                Achievements
              </h3>
              <div className="space-y-2.5">
                {achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm"
                  >
                    <span className={ach.unlocked ? 'font-medium text-slate-900 dark:text-white' : 'text-slate-500'}>
                      {ach.title}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        ach.unlocked ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    >
                      {ach.unlocked ? 'Unlocked' : 'In Progress'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 15-Language Readiness Matrix */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  15-Language Mastery Matrix
                </h3>
                <span className="text-xs text-slate-500">Isolated per-track progress</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {languageMatrix.map((row) => (
                  <div
                    key={row.languageId}
                    className={`p-3 rounded-xl border ${
                      row.languageId === profile.activeLanguageId
                        ? 'border-[#0D9488] bg-[#0D9488]/5'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {row.englishName} ({row.currentLevel})
                    </div>
                    <div className="text-slate-500 tabular-nums mt-0.5">
                      {row.completedTotal} lessons · {row.passedExams} exams · {row.revCount} SM-2
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. OFFLINE LANGUAGE PACK MANAGER */}
      {subTab === 'packs' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-[#0D9488]" />
                Offline Language Pack Manager
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Local cache usage: {totalCachedKb} KB · Updating or removing packs never deletes your learner progress.
              </p>
            </div>

            <label className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              Import Validated JSON Pack
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  handleImportPackFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
            {LANGUAGE_CATALOG.map((lang) => {
              const pack = packStatuses[lang.id];
              return (
                <div
                  key={lang.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {lang.englishName} ({lang.nativeName})
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                      v{pack.version} · {pack.sizeKb} KB · Status: {pack.status} ({pack.progressPct}%)
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {pack.status === 'not-downloaded' && (
                      <button
                        type="button"
                        disabled={busyPackId === lang.id}
                        onClick={() => handleDownloadPack(lang.id, lang.englishName)}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[#0D9488] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {busyPackId === lang.id ? 'Downloading...' : 'Download'}
                      </button>
                    )}
                    {pack.status === 'downloaded' && (
                      <>
                        <button
                          type="button"
                          disabled={busyPackId === lang.id}
                          onClick={() => onUpdatePackStatus(lang.id, 'paused', 60)}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          Pause Update
                        </button>
                        <button
                          type="button"
                          disabled={busyPackId === lang.id}
                          onClick={() => handleRemovePack(lang.id, lang.englishName)}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 text-xs"
                        >
                          Remove
                        </button>
                      </>
                    )}
                    {pack.status === 'paused' && (
                      <button
                        type="button"
                        disabled={busyPackId === lang.id}
                        onClick={() => handleDownloadPack(lang.id, lang.englishName)}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[#1D4ED8] disabled:opacity-50 text-white text-xs flex items-center gap-1"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {busyPackId === lang.id ? 'Resuming...' : 'Resume'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. ANDROID KOTLIN ARCHITECTURE EXPORT */}
      {subTab === 'kotlin' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Code2 className="w-5 h-5 text-[#0D9488]" />
                Android APK Wrapper &amp; Kotlin Architecture Bundle
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Download the ready-to-compile Android WebView APK Wrapper (includes Gradle + GitHub Actions workflow to build <code>app-debug.apk</code> in the cloud) or the 23-entity Room + Jetpack Compose Kotlin blueprint.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadApkWrapper}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <FileArchive className="w-4 h-4" />
                Download APK Wrapper (.zip)
              </button>
              <button
                type="button"
                onClick={handleDownloadKotlinZip}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Download Kotlin Project (.zip)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 space-y-2 max-h-[420px] overflow-y-auto pe-1">
              {kotlinFiles.map((file, idx) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    setSelectedKtIdx(idx);
                    setCopiedKt(false);
                  }}
                  className={`w-full min-h-[44px] p-3 rounded-xl border text-start transition-colors ${
                    selectedKtIdx === idx
                      ? 'border-[#0D9488] bg-[#0D9488]/10'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {file.path}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{file.module}</div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                  {activeKtFile ? activeKtFile.path : 'Loading Kotlin blueprint...'}
                </span>
                {activeKtFile && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeKtFile.content)?.catch(() => {});
                      setCopiedKt(true);
                    }}
                    className="min-h-[44px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                  >
                    {copiedKt ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKt ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
              <pre className="p-4 text-xs font-mono overflow-x-auto max-h-[420px] bg-slate-950 text-slate-100 leading-relaxed">
                {activeKtFile ? activeKtFile.content : '// Loading Kotlin files...'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* 4. BACKUP & PRIVACY */}
      {subTab === 'backup' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Privacy, Security &amp; Local Backup
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              All learning progress, bookmarks, and revision schedules remain strictly in your device&apos;s local IndexedDB storage with zero mandatory accounts or hidden tracking.
            </p>
            <p className="text-xs text-slate-500 mt-2">
              Last backup exported:{' '}
              <strong>
                {profile.lastBackupAt
                  ? new Date(profile.lastBackupAt).toLocaleString()
                  : 'Never exported yet'}
              </strong>
            </p>
          </div>

          {pendingRestore && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                Confirm Backup Restore
              </div>
              <p className="text-slate-700 dark:text-slate-300">
                Restoring backup for <strong>{pendingRestore.profile.name}</strong> (Schema v
                {pendingRestore.schemaVersion}, {pendingRestore.revisions.length} SM-2 cards,{' '}
                {pendingRestore.dailyStats.length} study days) will replace your current local progress.
                {restoreChecksumNote ? ` (${restoreChecksumNote})` : ''}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onRestoreBackup(pendingRestore);
                    setPendingRestore(null);
                    setRestoreChecksumNote(null);
                    setStatusNote('Learner profile and revision history restored.');
                  }}
                  className="min-h-[44px] px-4 py-1.5 rounded-lg bg-[#0F294A] text-white font-medium"
                >
                  Confirm Restore Backup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingRestore(null);
                    setRestoreChecksumNote(null);
                  }}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExportBackup}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Export Backup JSON
            </button>

            <label className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer flex items-center gap-2">
              <Upload className="w-4 h-4" />
              Restore from Backup JSON
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  handleRestoreFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 text-xs font-medium flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Delete All Progress
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllProgress();
                    setConfirmReset(false);
                    setStatusNote('All local progress has been reset.');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium"
                >
                  Confirm Delete All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
