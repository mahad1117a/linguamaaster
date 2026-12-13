import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { DashboardView } from '../src/components/DashboardView';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { Footer } from '../src/components/Footer';
import { LearnWorkspace } from '../src/components/LearnWorkspace';
import { MobileInstallModal } from '../src/components/MobileInstallModal';
import { OnboardingWizard } from '../src/components/OnboardingWizard';
import { PracticeCenterView } from '../src/components/PracticeCenterView';
import { ProfileAndExportView } from '../src/components/ProfileAndExportView';
import { QuickJumpModal } from '../src/components/QuickJumpModal';
import { VocabularyAndRevisionView } from '../src/components/VocabularyAndRevisionView';
import { getLocalDateKey } from '../src/utils/dateUtils';
import { createDefaultState } from '../src/utils/indexedDbStore';
import {
  inspectTTSCapability,
  normalizeArabicTtsText,
  selectBestVoice,
  speakText,
} from '../src/utils/speechEngine';
import { calculateStudyStreak } from '../src/utils/studyMetrics';

describe('LinguaMaster UI Workspaces & Interactive Flows', () => {
  it('completes OnboardingWizard steps including bilingual Urdu option', () => {
    const def = createDefaultState();
    const onComplete = vi.fn();
    render(
      <OnboardingWizard
        profile={def.profile}
        onComplete={onComplete}
        onRunPlacementTest={vi.fn()}
      />
    );

    expect(screen.getByText(/Step 1 of 6/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Bilal/i), { target: { value: 'Hamza' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    expect(screen.getByText(/Choose your explanation language/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Urdu \+ English Bilingual/i));

    // Advance steps 2 -> 6
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    }
    fireEvent.click(screen.getByRole('button', { name: /Open My Academy/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].name).toBe('Hamza');
    expect(onComplete.mock.calls[0][0].explanationLang).toBe('ur');
  });

  it('renders RTL Urdu text on Dashboard when explanationLang is ur and supports Arabic language selection', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'ar';
    def.profile.explanationLang = 'ur';
    def.profile.onboardingCompleted = true;

    render(
      <DashboardView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        dailyStats={[]}
        customPacks={[]}
        onNavigate={vi.fn()}
      />
    );

    const urduDesc = document.querySelector('[dir="rtl"]');
    expect(urduDesc).not.toBeNull();
    expect(screen.getAllByText(/Arabic \(العربية\)/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/CEFR A1 · Foundation/i)).toBeInTheDocument();
    expect(screen.getByText(/CEFR B2 · Upper-Intermediate/i)).toBeInTheDocument();
    // Single-language Home isolation: other languages must NOT appear on Home
    expect(screen.queryByText(/All 15 Supported Languages/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/French · Français/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Japanese · 日本語/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/German · Deutsch/i)).not.toBeInTheDocument();
  });

  it('filters vocabulary, displays saved difficult words, and lets users remove them', () => {
    const def = createDefaultState();
    def.profile.difficultWords = ['Entschuldigung, wo ist der Bahnhof?'];
    const onRemoveDifficult = vi.fn();

    render(
      <VocabularyAndRevisionView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        customPacks={[]}
        onToggleBookmark={vi.fn()}
        onAddToCollection={vi.fn()}
        onCreateCollection={vi.fn()}
        onAddToRevision={vi.fn()}
        onReviewCard={vi.fn()}
        onClearMistake={vi.fn()}
        onRemoveDifficultWord={onRemoveDifficult}
      />
    );

    // Search filter narrows results
    fireEvent.change(screen.getByPlaceholderText(/Search word/i), { target: { value: 'Bahnhof' } });
    expect(screen.getAllByText(/Bahnhof/i).length).toBeGreaterThan(0);

    // Switch to Weak & Difficult tab
    fireEvent.click(screen.getByRole('button', { name: /Weak & Difficult/i }));
    expect(screen.getByText(/Entschuldigung, wo ist der Bahnhof\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTitle(/Remove from difficult list/i));
    expect(onRemoveDifficult).toHaveBeenCalledWith('Entschuldigung, wo ist der Bahnhof?');
  });

  it('strictly isolates difficult words and bookmarks per active language', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'fr';
    def.profile.difficultWordsByLanguage = {
      de: ['Entschuldigung, wo ist der Bahnhof?'],
    };
    def.profile.bookmarks = ['de-v-bahnhof'];

    render(
      <VocabularyAndRevisionView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        customPacks={[]}
        onToggleBookmark={vi.fn()}
        onAddToCollection={vi.fn()}
        onCreateCollection={vi.fn()}
        onAddToRevision={vi.fn()}
        onReviewCard={vi.fn()}
        onClearMistake={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Bookmarked \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Saved Difficult \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Weak & Difficult \(0\)/i })).toBeInTheDocument();
    expect(screen.queryByText(/Bahnhof/i)).not.toBeInTheDocument();
  });

  it('ensures LearnWorkspace Alphabet Test always renders a solveable option even for late-alphabet targets', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'ja';
    const onCompleteLesson = vi.fn();
    // Force Math.random to select near end of 70-character Japanese alphabet
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.9);

    try {
      render(
        <LearnWorkspace
          profile={def.profile}
          initialSubTab="alphabet"
          onCompleteLesson={onCompleteLesson}
          onRecordMistake={vi.fn()}
          onSaveDifficultWord={vi.fn()}
          onLogStudyMinutes={vi.fn()}
        />
      );

      expect(screen.getByRole('button', { name: /Letter Sound/i })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Alphabet Test/i }));
      expect(screen.getByText(/Interactive Alphabet Recognition Test/i)).toBeInTheDocument();

      // One of the 6 option buttons must match the chosen target and trigger Correct!
      const optionButtons = screen
        .getAllByRole('button')
        .filter((b) => b.className.includes('text-center') && b.className.includes('p-4'));
      expect(optionButtons.length).toBe(6);

      let foundCorrect = false;
      for (const btn of optionButtons) {
        fireEvent.click(btn);
        if (screen.queryByText(/Correct!/i)) {
          foundCorrect = true;
          break;
        }
      }
      expect(foundCorrect).toBe(true);
      expect(onCompleteLesson).toHaveBeenCalledWith('alpha-ja', 'lesson');
    } finally {
      randomSpy.mockRestore();
    }
  });

  it('speaks the Arabic letter sound (not the example word) when tapping an Arabic alphabet tile', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'ar';
    const spokenTexts: string[] = [];

    const origSynth = window.speechSynthesis;
    const origUtterance = globalThis.SpeechSynthesisUtterance;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        speak: vi.fn((utt: { text: string }) => spokenTexts.push(utt.text)),
        pause: vi.fn(),
        resume: vi.fn(),
        getVoices: () => [{ name: 'Arabic Test', lang: 'ar-SA', localService: true }],
        onvoiceschanged: null,
      },
    });
    globalThis.SpeechSynthesisUtterance = class {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      constructor(t: string) {
        this.text = t;
      }
    } as unknown as typeof SpeechSynthesisUtterance;

    try {
      render(
        <LearnWorkspace
          profile={def.profile}
          initialSubTab="alphabet"
          onCompleteLesson={vi.fn()}
          onRecordMistake={vi.fn()}
          onSaveDifficultWord={vi.fn()}
          onLogStudyMinutes={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Baa \(باء\)/i }));
      expect(spokenTexts[spokenTexts.length - 1]).toBe('بَا');

      fireEvent.click(screen.getByRole('button', { name: /Hear Word/i }));
      expect(spokenTexts[spokenTexts.length - 1]).toBe('بَيْت');
    } finally {
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: origSynth,
      });
      globalThis.SpeechSynthesisUtterance = origUtterance;
    }
  });

  it('disables blank submissions in PracticeCenterView and logs mistakes when wrong', () => {
    const def = createDefaultState();
    const onRecordMistake = vi.fn();
    const onRecordPracticeResult = vi.fn();

    render(
      <PracticeCenterView
        profile={def.profile}
        onPassExam={vi.fn()}
        onCompletePlacement={vi.fn()}
        onRecordPracticeResult={onRecordPracticeResult}
        onRecordMistake={onRecordMistake}
      />
    );

    const checkBtn = screen.getByRole('button', { name: /Check Answer/i });
    expect(checkBtn).toBeDisabled();

    // Pick wrong answer on first MCQ ("das Gift")
    fireEvent.click(screen.getByRole('button', { name: /Present \/ Birthday gift/i }));
    expect(checkBtn).not.toBeDisabled();
    fireEvent.click(checkBtn);

    expect(onRecordPracticeResult).toHaveBeenCalledWith(false, 2);
    expect(onRecordMistake).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Correct Answer: Poison/i)).toBeInTheDocument();
  });

  it('prompts for explicit confirmation before restoring a backup JSON in ProfileAndExportView', async () => {
    const def = createDefaultState();
    const onRestoreBackup = vi.fn();

    render(
      <ProfileAndExportView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        dailyStats={[]}
        packStatuses={def.packStatuses}
        customPacks={[]}
        onUpdateProfile={vi.fn()}
        onUpdatePackStatus={vi.fn()}
        onImportCustomPack={vi.fn()}
        onRestoreBackup={onRestoreBackup}
        onResetAllProgress={vi.fn()}
        onReopenOnboarding={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Backup & Privacy/i }));
    const backupJson = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-05-01T00:00:00Z',
      profile: { ...def.profile, name: 'Zainab' },
      revisions: [],
      mistakes: [],
      dailyStats: [],
      packStatuses: def.packStatuses,
      customPacks: [],
    });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([backupJson], 'backup.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => backupJson });
    fireEvent.change(input, { target: { files: [file] } });

    // Confirmation dialog appears first, NOT immediate overwrite
    expect(await screen.findByText(/Confirm Backup Restore/i)).toBeInTheDocument();
    expect(onRestoreBackup).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Restore Backup/i }));
    expect(onRestoreBackup).toHaveBeenCalledTimes(1);
  });

  it('supports Flashcards, CSV export, and keyless Online Lookup tabs in VocabularyAndRevisionView', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'ar';

    render(
      <VocabularyAndRevisionView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        customPacks={[]}
        onToggleBookmark={vi.fn()}
        onAddToCollection={vi.fn()}
        onCreateCollection={vi.fn()}
        onAddToRevision={vi.fn()}
        onReviewCard={vi.fn()}
        onClearMistake={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Export CSV/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Flashcards$/i }));
    expect(screen.getByRole('button', { name: /Shuffle Deck/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reveal Meaning/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Online Lookup \(Free\)/i }));
    expect(screen.getByText(/Live Internet Dictionary & Translator/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Search Net Free/i })).toBeInTheDocument();
  });

  it('allows interactive Arabic Harakat syllable combination and switches PracticeCenterView to vocab-drill mode', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'ar';
    const spokenTexts: string[] = [];

    const origSynth = window.speechSynthesis;
    const origUtterance = globalThis.SpeechSynthesisUtterance;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        speak: vi.fn((utt: { text: string }) => spokenTexts.push(utt.text)),
        pause: vi.fn(),
        resume: vi.fn(),
        getVoices: () => [{ name: 'Arabic Test', lang: 'ar-SA', localService: true }],
        onvoiceschanged: null,
      },
    });
    globalThis.SpeechSynthesisUtterance = class {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      constructor(t: string) {
        this.text = t;
      }
    } as unknown as typeof SpeechSynthesisUtterance;

    try {
      render(
        <LearnWorkspace
          profile={def.profile}
          initialSubTab="alphabet"
          onCompleteLesson={vi.fn()}
          onRecordMistake={vi.fn()}
          onSaveDifficultWord={vi.fn()}
          onLogStudyMinutes={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Baa \(باء\)/i }));
      fireEvent.click(screen.getByRole('button', { name: /Kasra \(ـِ\)/i }));
      expect(spokenTexts[spokenTexts.length - 1]).toBe('ب\u0650');
    } finally {
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: origSynth,
      });
      globalThis.SpeechSynthesisUtterance = origUtterance;
    }

    render(
      <PracticeCenterView
        profile={def.profile}
        onPassExam={vi.fn()}
        onCompletePlacement={vi.fn()}
        onRecordPracticeResult={vi.fn()}
        onRecordMistake={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Vocab Quiz/i }));
    expect(screen.getByText(/Live Quiz Options/i)).toBeInTheDocument();
  });

  it('computes real Study Streaks, renders Dashboard Checklist, Phrasebook, Speed Word Match, and QuickJumpModal (v4.0.1)', () => {
    const today = getLocalDateKey(new Date('2026-05-10T12:00:00'));
    const yesterday = getLocalDateKey(new Date('2026-05-09T12:00:00'));
    const twoDaysAgo = getLocalDateKey(new Date('2026-05-08T12:00:00'));
    const streak = calculateStudyStreak(
      [
        { date: today, minutesStudied: 15, exercisesCompleted: 2, correctCount: 2, totalAttempts: 2, wordsReviewed: 3 },
        { date: yesterday, minutesStudied: 20, exercisesCompleted: 3, correctCount: 3, totalAttempts: 3, wordsReviewed: 2 },
        { date: twoDaysAgo, minutesStudied: 10, exercisesCompleted: 1, correctCount: 1, totalAttempts: 1, wordsReviewed: 0 },
      ],
      today
    );
    expect(streak).toBe(3);

    const def = createDefaultState();
    def.profile.onboardingCompleted = true;
    render(
      <DashboardView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        dailyStats={[]}
        customPacks={[]}
        onNavigate={vi.fn()}
      />
    );
    expect(screen.getByText(/Today's Guided Study Checklist/i)).toBeInTheDocument();
    expect(screen.getByText(/Speed Word Match Game/i)).toBeInTheDocument();

    // Survival Phrasebook tab inside LearnWorkspace
    render(
      <LearnWorkspace
        profile={def.profile}
        initialSubTab="phrasebook"
        onCompleteLesson={vi.fn()}
        onRecordMistake={vi.fn()}
        onSaveDifficultWord={vi.fn()}
        onLogStudyMinutes={vi.fn()}
      />
    );
    expect(screen.getByText(/Everyday Survival Phrasebook/i)).toBeInTheDocument();

    // Speed Word Match mode in PracticeCenterView
    render(
      <PracticeCenterView
        profile={def.profile}
        initialMode="vocab-match"
        onPassExam={vi.fn()}
        onCompletePlacement={vi.fn()}
        onRecordPracticeResult={vi.fn()}
        onRecordMistake={vi.fn()}
      />
    );
    expect(screen.getByText(/Speed Word Match Options/i)).toBeInTheDocument();

    // QuickJumpModal search & close
    const onSwitchLang = vi.fn();
    render(
      <QuickJumpModal
        open={true}
        activeLanguageId="de"
        customPacks={[]}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onSwitchLanguage={onSwitchLang}
        onAddToRevision={vi.fn()}
      />
    );
    fireEvent.change(screen.getByPlaceholderText(/Jump anywhere or search/i), {
      target: { value: 'Japanese' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Japanese \(日本語\)/i }));
    expect(onSwitchLang).toHaveBeenCalledWith('ja');
  });

  it('isolates selected language on Home and unlocks 15-mode practice & A1-B2 exams for non-German languages', () => {
    const def = createDefaultState();
    def.profile.onboardingCompleted = true;
    def.profile.activeLanguageId = 'fr';

    const { unmount } = render(
      <DashboardView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        dailyStats={[]}
        customPacks={[]}
        onNavigate={vi.fn()}
      />
    );

    expect(screen.getAllByText(/French \(Français\)/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Arabic · العربية/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Spanish · Español/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/German · Deutsch/i)).not.toBeInTheDocument();
    unmount();

    render(
      <PracticeCenterView
        profile={def.profile}
        onPassExam={vi.fn()}
        onCompletePlacement={vi.fn()}
        onRecordPracticeResult={vi.fn()}
        onRecordMistake={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /A1 Exam/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /A2 Exam/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /B1 Exam/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /B2 Exam/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /10\. Flashcards/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /15\. Sentence Formation/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /B2 Exam/i }));
    expect(screen.getByText(/CEFR B2/i)).toBeInTheDocument();
  });

  it('renders MobileInstallModal and Profile Install Android App tab with direct install and zero APK/Kotlin source code downloads', () => {
    const onInstallPwa = vi.fn().mockResolvedValue(true);
    const { unmount } = render(
      <MobileInstallModal
        open={true}
        onClose={vi.fn()}
        isInstallable={true}
        isInstalled={false}
        isIOS={false}
        onInstallPwa={onInstallPwa}
      />
    );

    expect(screen.getByText(/Install LinguaMaster App/i)).toBeInTheDocument();
    expect(screen.queryByText(/Download APK Wrapper Project/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/PWABuilder/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Install App on This Device/i }));
    expect(onInstallPwa).toHaveBeenCalledTimes(1);
    unmount();

    const def = createDefaultState();
    render(
      <ProfileAndExportView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        dailyStats={[]}
        packStatuses={def.packStatuses}
        customPacks={[]}
        isInstallable={true}
        isInstalled={false}
        onInstallPwa={onInstallPwa}
        onUpdateProfile={vi.fn()}
        onUpdatePackStatus={vi.fn()}
        onImportCustomPack={vi.fn()}
        onRestoreBackup={vi.fn()}
        onResetAllProgress={vi.fn()}
        onReopenOnboarding={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Install Android App/i }));
    const installBtn = screen.getByRole('button', { name: /Install App on Android/i });
    expect(installBtn).toBeInTheDocument();
    fireEvent.click(installBtn);
    expect(onInstallPwa).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /Download APK Wrapper/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download Kotlin Project/i })).not.toBeInTheDocument();
  });

  it('catches runtime render errors in ErrorBoundary and omits removed backup reminder / pack badge on Dashboard', () => {
    const def = createDefaultState();
    def.profile.onboardingCompleted = true;
    def.profile.lastBackupAt = undefined;
    def.dailyStats = [
      {
        date: getLocalDateKey(),
        minutesStudied: 15,
        exercisesCompleted: 2,
        correctCount: 2,
        totalAttempts: 2,
        wordsReviewed: 3,
      },
    ];

    render(
      <DashboardView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        dailyStats={def.dailyStats}
        customPacks={[]}
        onNavigate={vi.fn()}
      />
    );
    expect(screen.queryByText(/Back up JSON/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cached Offline/i)).not.toBeInTheDocument();

    const Thrower = ({ shouldThrow }: { shouldThrow: boolean }) => {
      if (shouldThrow) throw new Error('Simulated crash');
      return <div>Recovered Content</div>;
    };

    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReset = vi.fn();
    try {
      const { rerender } = render(
        <ErrorBoundary onReset={onReset}>
          <Thrower shouldThrow={true} />
        </ErrorBoundary>
      );
      expect(screen.getByText(/Workspace Recovered Cleanly/i)).toBeInTheDocument();
      expect(screen.getByText(/Simulated crash/i)).toBeInTheDocument();

      rerender(
        <ErrorBoundary onReset={onReset}>
          <Thrower shouldThrow={false} />
        </ErrorBoundary>
      );
      fireEvent.click(screen.getByRole('button', { name: /Reload Workspace/i }));
      expect(onReset).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Recovered Content/i)).toBeInTheDocument();
    } finally {
      consoleErr.mockRestore();
    }

    render(<Footer />);
    expect(screen.getByText(/Created by Mahad Hussain/i)).toBeInTheDocument();
    const mailLink = screen.getByRole('link', { name: /mahad59632@gmail\.com/i });
    expect(mailLink).toHaveAttribute('href', 'mailto:mahad59632@gmail.com');
  });

  it('normalizes isolated Arabic letters, strips trailing tanween, filters generic voices, and uses 3-tier Audio TTS fallback', async () => {
    expect(normalizeArabicTtsText('ب')).toBe('بَا');
    expect(normalizeArabicTtsText('ت')).toBe('تَا');
    expect(normalizeArabicTtsText('بَاء')).toBe('بَا');
    expect(normalizeArabicTtsText('تَاء')).toBe('تَا');
    expect(normalizeArabicTtsText('ثَاء')).toBe('ثَا');
    expect(normalizeArabicTtsText('حَاء')).toBe('حَا');
    expect(normalizeArabicTtsText('قَلَمٌ')).toBe('قَلَم');
    expect(normalizeArabicTtsText('بً', { preserveTanween: true })).toBe('بً');

    // Generic fallback voices are rejected as low quality for Arabic
    const genericRes = selectBestVoice(
      [{ name: 'eSpeak Arabic', lang: 'ar', localService: true } as SpeechSynthesisVoice],
      'ar-SA'
    );
    expect(genericRes.isHighQuality).toBe(false);

    const hqRes = selectBestVoice(
      [
        {
          name: 'Microsoft Hamed Online (Natural) - Arabic (Saudi Arabia)',
          lang: 'ar-SA',
          localService: false,
        } as SpeechSynthesisVoice,
      ],
      'ar-SA'
    );
    expect(hqRes.isHighQuality).toBe(true);

    // Privacy disclosure explains Google Translate TTS fallback when no local high-quality Arabic voice is installed
    const report = inspectTTSCapability('ar-SA');
    expect(report.statusMessage).toMatch(/Google Translate TTS/i);

    // 3-tier priority: human audioUrl -> neural speechSynthesis -> private POST /api/tts Audio stream
    const createdUrls: string[] = [];
    const origAudio = globalThis.Audio;
    const origFetch = globalThis.fetch;
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    const origSynth = window.speechSynthesis;

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(new Uint8Array(256).fill(1), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      })
    );
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    URL.createObjectURL = vi.fn(() => 'blob:mock-tts-audio-1');
    URL.revokeObjectURL = vi.fn();

    globalThis.Audio = class {
      src: string;
      playbackRate = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(url: string) {
        this.src = url;
        createdUrls.push(url);
      }
      play() {
        return Promise.resolve();
      }
      pause() {}
    } as unknown as typeof Audio;

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        speak: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        getVoices: () => [{ name: 'eSpeak Arabic', lang: 'ar', localService: true }],
      },
    });

    try {
      // Tier 1: Human audio URL takes priority
      speakText('قَلَمٌ', 'ar-SA', {
        audioUrl: 'https://upload.wikimedia.org/example.ogg',
      });
      expect(createdUrls[0]).toBe('https://upload.wikimedia.org/example.ogg');

      // Tier 3: With no high-quality Arabic voice, posts normalized phonetic text to POST /api/tts
      speakText('ب', 'ar-SA');
      await new Promise((r) => setTimeout(r, 20));
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/tts',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'بَا', lang: 'ar', rate: 0.95 }),
        })
      );
      expect(createdUrls[1]).toBe('blob:mock-tts-audio-1');
    } finally {
      globalThis.Audio = origAudio;
      globalThis.fetch = origFetch;
      URL.createObjectURL = origCreateObjectUrl;
      URL.revokeObjectURL = origRevokeObjectUrl;
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: origSynth,
      });
    }
  });

  it('allows normal browser inspection/right-click and safely escapes XSS-like strings in learner & vocabulary UI', async () => {
    const xssPayload = '<img src=x onerror=alert(1)>';
    const def = createDefaultState();
    def.profile.onboardingCompleted = true;
    def.profile.name = xssPayload;

    const { unmount } = render(<App />);

    // Wait for main app hydration; context menu & F12 must NOT be blocked
    await screen.findByText(/Quick Jump/i).catch(() => null);

    const ctxEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.dispatchEvent(ctxEvent);
    expect(ctxEvent.defaultPrevented).toBe(false);

    const f12Event = new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true });
    window.dispatchEvent(f12Event);
    expect(f12Event.defaultPrevented).toBe(false);

    expect(
      screen.queryByText(/Inspection & Developer Tools are disabled for this application/i)
    ).not.toBeInTheDocument();
    unmount();

    // XSS payload in Dashboard / Vocabulary search renders safely as plain text with zero injected img/script DOM elements
    render(
      <DashboardView
        profile={def.profile}
        revisions={[]}
        mistakes={[]}
        dailyStats={[]}
        customPacks={[]}
        onNavigate={vi.fn()}
      />
    );
    expect(screen.getByText(new RegExp(xssPayload.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('keeps German pronunciation layout static during audio playback (zero CLS) and blocks unsafe audio URLs', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'de';

    const origAudio = globalThis.Audio;
    const origSynth = window.speechSynthesis;
    const attemptedAudioUrls: string[] = [];

    globalThis.Audio = class {
      src: string;
      playbackRate = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(url: string) {
        this.src = url;
        attemptedAudioUrls.push(url);
      }
      play() {
        return Promise.resolve();
      }
      pause() {}
    } as unknown as typeof Audio;

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        speak: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        getVoices: () => [],
      },
    });

    try {
      render(
        <LearnWorkspace
          profile={def.profile}
          initialSubTab="alphabet"
          onCompleteLesson={vi.fn()}
          onRecordMistake={vi.fn()}
          onSaveDifficultWord={vi.fn()}
          onLogStudyMinutes={vi.fn()}
        />
      );

      // Pause/Resume/Stop controls are pre-mounted with reserved space & opacity-0 before audio starts
      const pauseBtn = screen.getByTitle('Pause TTS');
      const transportWrapper = pauseBtn.parentElement!;
      expect(transportWrapper.className).toContain('min-w-[92px]');
      expect(transportWrapper.className).toContain('opacity-0');
      expect(transportWrapper.className).toContain('invisible');

      // Tap a German pronunciation card -> transport wrapper becomes visible without changing container size
      const umlautBtn = screen.getAllByRole('button', { name: /Umlaut/i })[0];
      expect(umlautBtn.className).toContain('min-h-[78px]');
      fireEvent.click(umlautBtn);

      expect(transportWrapper.className).toContain('opacity-100');
      expect(transportWrapper.className).toContain('visible');
      expect(umlautBtn.className).toContain('ring-2');

      // Unsafe javascript: audioUrl is blocked by speechEngine and never passed to Audio()
      speakText('Hallo', 'de-DE', { audioUrl: 'javascript:alert(1)' });
      expect(attemptedAudioUrls.some((u) => u.startsWith('javascript:'))).toBe(false);
    } finally {
      globalThis.Audio = origAudio;
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: origSynth,
      });
    }
  });
});


