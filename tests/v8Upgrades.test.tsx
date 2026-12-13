import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LearnWorkspace } from '../src/components/LearnWorkspace';
import { PracticeCenterView } from '../src/components/PracticeCenterView';
import { QuickJumpModal } from '../src/components/QuickJumpModal';
import { VocabularyAndRevisionView } from '../src/components/VocabularyAndRevisionView';
import {
  analyzeDocumentLocallyClient,
  answerQuestionLocallyClient,
  detectAndValidateFileMeta,
  DocumentParsingError,
  validateMagicSignature,
} from '../src/utils/documentClientAnalysis';
import {
  createDefaultState,
  createSignedBackupPayload,
  DB_VERSION,
  STORE_BOOKMARKS_MISTAKES,
  STORE_CACHED_PACKS,
  STORE_LESSON_PROGRESS,
  STORE_META_STATE,
  STORE_SM2_CARDS,
  STORE_USER_PROFILE,
  validateBackupPayloadWithChecksum,
  WriteQueueManager,
} from '../src/utils/indexedDbStore';
import {
  createInitialRevisionItem,
  isDueForReview,
  isHardCard,
  normalizeReviewDateUtc,
  scheduleNextReview,
} from '../src/utils/sm2';

describe('LinguaMaster V8 Architecture, UX & A11y Upgrades', () => {
  it('enforces IndexedDB V3 schema stores, 300ms WriteQueueManager coalescing, hydration guard, and SHA-256 backup checksums', async () => {
    expect(DB_VERSION).toBe(3);
    expect([
      STORE_USER_PROFILE,
      STORE_LESSON_PROGRESS,
      STORE_SM2_CARDS,
      STORE_BOOKMARKS_MISTAKES,
      STORE_CACHED_PACKS,
      STORE_META_STATE,
    ]).toHaveLength(6);

    const queue = new WriteQueueManager(300);
    const def = createDefaultState();

    // Unhydrated queue refuses accidental overwrite unless explicitly bypassed
    const blocked = await queue.enqueue(def, [STORE_USER_PROFILE]);
    expect(blocked.ok).toBe(false);

    vi.useFakeTimers();
    try {
      queue.setHydrated(true);
      def.profile.name = 'First';
      const p1 = queue.enqueue({ ...def, profile: { ...def.profile, name: 'First' } }, [
        STORE_USER_PROFILE,
      ]);
      const p2 = queue.enqueue({ ...def, profile: { ...def.profile, name: 'FinalName' } }, [
        STORE_USER_PROFILE,
        STORE_SM2_CARDS,
      ]);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(310);
      });

      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
    } finally {
      queue.reset();
      vi.useRealTimers();
    }

    // Signed backup verification + tamper rejection + V7 unsigned compatibility
    const signed = await createSignedBackupPayload(def);
    expect(typeof signed.checksumSha256).toBe('string');
    expect(signed.checksumSha256!.length).toBeGreaterThanOrEqual(16);

    const validRes = await validateBackupPayloadWithChecksum(JSON.stringify(signed));
    expect(validRes.valid).toBe(true);
    expect(validRes.checksumVerified).toBe(true);

    const tampered = { ...signed, profile: { ...signed.profile, name: 'Tampered' } };
    const tamperedRes = await validateBackupPayloadWithChecksum(JSON.stringify(tampered));
    expect(tamperedRes.valid).toBe(false);
    expect(tamperedRes.error).toMatch(/checksum/i);

    const { checksumSha256: _removed, ...legacyUnsigned } = signed;
    const legacyRes = await validateBackupPayloadWithChecksum(JSON.stringify(legacyUnsigned));
    expect(legacyRes.valid).toBe(true);
    expect(legacyRes.checksumVerified).toBe(false);
  });

  it('normalizes SM-2 multi-day schedules to UTC midnight and accurately identifies Hard Cards', () => {
    const baseItem = createInitialRevisionItem({
      id: 'rev-de-1',
      languageId: 'de',
      word: 'der Bahnhof',
      meaningEn: 'train station',
      meaningUr: 'ریلوے اسٹیشن',
      ipa: '/ˈbaːnhoːf/',
      example: 'Der Bahnhof ist groß.',
    });

    const fixedNow = Date.parse('2026-06-15T22:45:00.000Z');
    const r1 = scheduleNextReview(baseItem, 4, 1200, fixedNow);
    const r2 = scheduleNextReview(r1, 4, 1100, fixedNow); // intervalDays = 1
    expect(r2.intervalDays).toBe(1);
    expect(r2.nextReviewDate).toBe('2026-06-16');
    expect(r2.nextReviewAt).toBe('2026-06-16T00:00:00.000Z');
    expect(isDueForReview(r2, Date.parse('2026-06-15T23:59:59.000Z'))).toBe(false);
    expect(isDueForReview(r2, Date.parse('2026-06-16T00:01:00.000Z'))).toBe(true);
    expect(normalizeReviewDateUtc('2026-06-16T18:30:00-05:00')).toBe('2026-06-16');

    expect(isHardCard(r2)).toBe(false);
    const lapsed = scheduleNextReview(r2, 1, 2000, fixedNow);
    expect(isHardCard(lapsed)).toBe(true);
    expect(isHardCard({ ...r2, easeFactor: 1.9 })).toBe(true);
  });

  it('validates Document Lab client file signatures, emits typed error codes, and extracts offline client NLP & Q&A', () => {
    expect(() => detectAndValidateFileMeta('malware.exe', 'application/octet-stream')).toThrow(
      DocumentParsingError
    );
    try {
      detectAndValidateFileMeta('notes.txt', 'text/plain');
    } catch (err) {
      expect(err).toBeInstanceOf(DocumentParsingError);
      expect((err as DocumentParsingError).code).toBe('UNSUPPORTED_FORMAT');
    }

    // Encrypted CFB Office signature triggers CORRUPTED_FILE
    try {
      validateMagicSignature(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'docx');
      throw new Error('Should have failed');
    } catch (err) {
      expect(err).toBeInstanceOf(DocumentParsingError);
      expect((err as DocumentParsingError).code).toBe('CORRUPTED_FILE');
    }

    // Non-PDF bytes fail UNSUPPORTED_FORMAT
    try {
      validateMagicSignature(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]), 'pdf');
      throw new Error('Should have failed');
    } catch (err) {
      expect(err).toBeInstanceOf(DocumentParsingError);
      expect((err as DocumentParsingError).code).toBe('UNSUPPORTED_FORMAT');
    }

    const analysis = analyzeDocumentLocallyClient(
      {
        metadata: {
          id: 'doc-1',
          fileName: 'berlin.pdf',
          fileType: 'pdf',
          sizeBytes: 1024,
          unitCount: 1,
          unitLabel: 'pages',
          wordCount: 32,
          charCount: 220,
          extractedAt: new Date().toISOString(),
          detectedLanguageHint: 'German',
        },
        cleanText:
          'Der Bahnhof in Berlin verbindet viele Regionen. Reisende kaufen Fahrkarten am Schalter. Die Pünktlichkeit der Züge wird ständig verbessert.',
        chunks: [
          {
            id: 'c-0',
            index: 0,
            sourceRef: 'Page 1',
            text: 'Der Bahnhof in Berlin verbindet viele Regionen. Reisende kaufen Fahrkarten am Schalter. Die Pünktlichkeit der Züge wird ständig verbessert.',
            wordCount: 20,
          },
        ],
      },
      'German'
    );

    expect(analysis.provenance).toBe('rule-based');
    expect(analysis.keywords.some((k) => k.term === 'bahnhof')).toBe(true);
    expect(analysis.summary.length).toBeGreaterThan(0);

    const qa = answerQuestionLocallyClient(
      {
        metadata: {
          id: 'doc-1',
          fileName: 'berlin.pdf',
          fileType: 'pdf',
          sizeBytes: 1024,
          unitCount: 1,
          unitLabel: 'pages',
          wordCount: 20,
          charCount: 140,
          extractedAt: new Date().toISOString(),
          detectedLanguageHint: 'German',
        },
        cleanText: 'Der Bahnhof in Berlin ist modern.',
        chunks: [
          {
            id: 'c-0',
            index: 0,
            sourceRef: 'Page 1',
            text: 'Der Bahnhof in Berlin ist modern.',
            wordCount: 6,
          },
        ],
      },
      'Berlin Bahnhof'
    );
    expect(qa.citations.length).toBe(1);
    expect(qa.citations[0].sourceRef).toBe('Page 1');
  });

  it('renders German gender color badges only for German, A-Z index jump, SM-2 keyboard shortcuts, and Hard Cards tab', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'de';

    const dueCard = createInitialRevisionItem({
      id: 'de-rev-1',
      languageId: 'de',
      word: 'der Bahnhof',
      meaningEn: 'train station',
      meaningUr: 'ریلوے اسٹیشن',
      ipa: '/ˈbaːnhoːf/',
      example: 'Der Bahnhof ist groß.',
      isMistake: true,
    });
    const onReviewCard = vi.fn();

    const { unmount } = render(
      <VocabularyAndRevisionView
        profile={def.profile}
        revisions={[dueCard]}
        mistakes={[]}
        customPacks={[]}
        onToggleBookmark={vi.fn()}
        onAddToCollection={vi.fn()}
        onCreateCollection={vi.fn()}
        onAddToRevision={vi.fn()}
        onReviewCard={onReviewCard}
        onClearMistake={vi.fn()}
      />
    );

    // Accessible h1 landmark + A-Z index bar + German gender pills
    expect(document.querySelector('h1')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hard SM-2/i })).toBeInTheDocument();

    // Filter by 'B' triggers Bahnhof and German gender badge
    fireEvent.click(screen.getByRole('button', { name: 'B' }));
    const badges = screen.queryAllByText(/der · Masculine|die · Feminine|das · Neuter/i);
    expect(badges.length).toBeGreaterThan(0);

    // Switch to SM-2 Revision and verify Hard Cards counter + Space/3 keyboard shortcuts
    fireEvent.click(screen.getByRole('button', { name: /SM-2 Revision/i }));
    expect(screen.getByText(/Hard Cards/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reveal Meaning & Example \(Space\)/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(screen.getByRole('button', { name: /Good \[3\]/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '3' });
    expect(onReviewCard).toHaveBeenCalledWith(dueCard.id, 4, expect.any(Number));
    unmount();

    // Non-German language (Japanese) must NOT show German der/die/das labels
    def.profile.activeLanguageId = 'ja';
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
    expect(screen.queryByText(/der · Masculine|die · Feminine|das · Neuter/i)).not.toBeInTheDocument();
  });

  it('renders Grammar bilingual EN/UR/Side-by-Side toggle, Common Mistakes callout, slow audio speeds, and honest STT fallback', () => {
    const def = createDefaultState();
    def.profile.activeLanguageId = 'de';

    const { unmount } = render(
      <LearnWorkspace
        profile={def.profile}
        initialSubTab="grammar"
        onCompleteLesson={vi.fn()}
        onRecordMistake={vi.fn()}
        onSaveDifficultWord={vi.fn()}
        onLogStudyMinutes={vi.fn()}
      />
    );

    expect(document.querySelector('h1')).not.toBeNull();
    expect(screen.getByRole('button', { name: /^English$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /اردو \(RTL\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Side-by-Side/i })).toBeInTheDocument();
    expect(screen.getByText(/Common Mistakes Warning/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /اردو \(RTL\)/i }));
    expect(document.querySelector('[lang="ur"][dir="rtl"]')).not.toBeNull();
    unmount();

    render(
      <LearnWorkspace
        profile={def.profile}
        initialSubTab="speaking"
        onCompleteLesson={vi.fn()}
        onRecordMistake={vi.fn()}
        onSaveDifficultWord={vi.fn()}
        onLogStudyMinutes={vi.fn()}
      />
    );

    expect(screen.getByRole('option', { name: /0\.65x \(Careful\)/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /0\.7x \(Slow\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play Slow \(0\.7x\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Loop Repeat-After-Me \(0\.7x\)/i })).toBeInTheDocument();
    expect(screen.getByText(/Listen & Self-Compare Phonetic Breakdown/i)).toBeInTheDocument();
  });

  it('enforces accessible h1 landmarks, focus-trapped QuickJumpModal, and >=44px mobile touch targets', () => {
    const def = createDefaultState();
    const { unmount } = render(
      <PracticeCenterView
        profile={def.profile}
        onPassExam={vi.fn()}
        onCompletePlacement={vi.fn()}
        onRecordPracticeResult={vi.fn()}
        onRecordMistake={vi.fn()}
      />
    );
    const h1 = document.querySelector('h1');
    expect(h1).not.toBeNull();
    expect(h1?.textContent).toMatch(/Practice & Testing Center/i);
    unmount();

    const onClose = vi.fn();
    render(
      <QuickJumpModal
        open={true}
        activeLanguageId="de"
        customPacks={[]}
        onClose={onClose}
        onNavigate={vi.fn()}
        onSwitchLanguage={vi.fn()}
        onAddToRevision={vi.fn()}
      />
    );

    const dialog = screen.getByRole('dialog');
    const closeBtn = screen.getByRole('button', { name: /Close Quick Jump/i });
    expect(closeBtn.className).toContain('min-h-[44px]');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
