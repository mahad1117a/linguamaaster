import { beforeEach, describe, expect, it } from 'vitest';
import {
  createDefaultState,
  CURRENT_STATE_SCHEMA_VERSION,
  loadAcademyState,
  migrateAcademyState,
  validateBackupPayload,
  validateCustomPackJSON,
} from '../src/utils/indexedDbStore';

describe('Offline Storage Migrations, Recovery & Pack Validation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('migrates v1 state to v2 without losing existing learner progress or revisions', () => {
    const base = createDefaultState();
    const v1Raw = {
      profile: {
        ...base.profile,
        name: 'Ayesha',
        onboardingCompleted: true,
        progressByLanguage: {
          ...base.profile.progressByLanguage,
          de: {
            ...base.profile.progressByLanguage.de,
            currentLevel: 'B1',
            completedGrammar: ['de-g-articles'],
            passedExams: ['A1', 'A2'],
          },
        },
      },
      revisions: [
        {
          id: 'rev-1',
          languageId: 'de',
          word: 'lernen',
          meaningEn: 'to learn',
          meaningUr: 'سیکھنا',
          ipa: '/ˈlɛʁnən/',
          example: 'Ich lerne Deutsch.',
          easeFactor: 2.5,
          intervalDays: 3,
          repetitions: 3,
          lapses: 0,
          weakCount: 0,
          lastResponseMs: 1200,
          nextReviewAt: new Date().toISOString(),
        },
      ],
    };

    const migrated = migrateAcademyState(v1Raw);
    expect(migrated.schemaVersion).toBe(CURRENT_STATE_SCHEMA_VERSION);
    expect(migrated.profile.name).toBe('Ayesha');
    expect(migrated.profile.progressByLanguage.de.currentLevel).toBe('B1');
    expect(migrated.profile.progressByLanguage.de.completedGrammar).toContain('de-g-articles');
    expect(migrated.profile.progressByLanguage.de.passedExams).toEqual(['A1', 'A2']);
    expect(migrated.revisions).toHaveLength(1);
    expect(migrated.revisionHistory).toEqual([]);
  });

  it('recovers cleanly with a visible notice when localStorage contains corrupt JSON', async () => {
    localStorage.setItem('linguamaster_fallback_state_v1', '{corrupt-json');
    const result = await loadAcademyState();
    expect(result.recoveryNotice).toBeTruthy();
    expect(result.state.profile.name).toBe('Learner');
  });

  it('rejects malformed or script-like JSON pack uploads and accepts valid schema packs', () => {
    const bad = validateCustomPackJSON('<script>alert(1)</script>');
    expect(bad.valid).toBe(false);

    const missingVocab = validateCustomPackJSON(
      JSON.stringify({ schemaVersion: 1, languageId: 'de', packName: 'Bad', vocabulary: [] })
    );
    expect(missingVocab.valid).toBe(false);

    const good = validateCustomPackJSON(
      JSON.stringify({
        schemaVersion: 1,
        languageId: 'de',
        packName: 'Engineering Pack',
        version: '1.0.0',
        vocabulary: [
          {
            word: 'die Zeichnung',
            meaningEn: 'Drawing / Blueprint',
            meaningUr: 'نقشہ',
            cefrLevel: 'B1',
          },
        ],
      })
    );
    expect(good.valid).toBe(true);
    expect(good.pack?.vocabulary).toHaveLength(1);
  });

  it('validates and migrates exported backup JSON payloads', () => {
    const def = createDefaultState();
    const rawBackup = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-05-01T00:00:00Z',
      profile: { ...def.profile, name: 'Tariq', onboardingCompleted: true },
      revisions: [],
      mistakes: [],
      dailyStats: [],
      packStatuses: def.packStatuses,
      customPacks: [],
    });

    const res = validateBackupPayload(rawBackup);
    expect(res.valid).toBe(true);
    expect(res.payload?.schemaVersion).toBe(CURRENT_STATE_SCHEMA_VERSION);
    expect(res.payload?.profile.name).toBe('Tariq');
  });
});
