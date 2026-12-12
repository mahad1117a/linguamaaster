// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  getAlphabetForLanguage,
  getCurriculumCompleteness,
  getDialoguesForLanguage,
  getGrammarForLanguage,
  getPracticeForLanguage,
  getReadingForLanguage,
  getSmartConnectionsForLanguage,
  getVocabularyForLanguage,
  getWritingForLanguage,
} from '../src/data/curriculumIndex';
import { APP_VERSION } from '../src/constants/version';
import { buildAndroidApkWrapperFiles } from '../src/data/androidApkWrapper';
import { KOTLIN_BLUEPRINT_FILES } from '../src/data/kotlinBlueprint';
import { LANGUAGE_CATALOG } from '../src/data/languages';
import { getPhrasebookForLanguage, PHRASE_CATEGORIES } from '../src/data/phrasebookData';
import { mergeIsolatedVocabulary } from '../src/data/vocabLoader';
import type { VocabularyEntry } from '../src/types/academy';

describe('Curriculum Completeness, Linguistic Accuracy & Kotlin Export Integrity', () => {
  it('provides full A1-B2 Academy metadata, 13+ grammar topics, and complete curricula for all 15 supported languages', () => {
    expect(LANGUAGE_CATALOG).toHaveLength(15);
    for (const lang of LANGUAGE_CATALOG) {
      expect(lang.curriculumScope).toBe('deep-a1-b2');
      expect(lang.availableLevels).toEqual(['A1', 'A2', 'B1', 'B2']);

      const alpha = getAlphabetForLanguage(lang.id);
      const vocab = getVocabularyForLanguage(lang.id);
      const grammar = getGrammarForLanguage(lang.id);
      const reading = getReadingForLanguage(lang.id);
      const dialogues = getDialoguesForLanguage(lang.id);
      const writing = getWritingForLanguage(lang.id);
      const connections = getSmartConnectionsForLanguage(lang.id);
      const practice = getPracticeForLanguage(lang.id);
      const comp = getCurriculumCompleteness(lang.id);

      expect(alpha.length).toBeGreaterThan(0);
      expect(vocab.length).toBeGreaterThan(0);
      expect(comp.vocabularyCount).toBeGreaterThanOrEqual(2000);
      expect(grammar.length).toBeGreaterThanOrEqual(13);
      expect(reading.length).toBeGreaterThanOrEqual(4);
      expect(dialogues.length).toBeGreaterThanOrEqual(4);
      expect(writing.length).toBeGreaterThanOrEqual(4);
      expect(connections.length).toBeGreaterThanOrEqual(6);
      expect(practice.length).toBeGreaterThanOrEqual(15);
      for (const lvl of ['A1', 'A2', 'B1', 'B2'] as const) {
        expect(practice.some((q) => q.cefrLevel === lvl)).toBe(true);
      }
      expect(comp.totalItems).toBeGreaterThanOrEqual(2000);
    }
  });

  it('ships complete, accurate alphabets and clean TTS fields for every language', () => {
    expect(getAlphabetForLanguage('de').length).toBeGreaterThanOrEqual(35);
    expect(getAlphabetForLanguage('fr').length).toBeGreaterThanOrEqual(30);
    expect(getAlphabetForLanguage('ar').length).toBeGreaterThanOrEqual(30);
    expect(getAlphabetForLanguage('ru').length).toBe(33);
    expect(getAlphabetForLanguage('tr').length).toBe(29);
    expect(getAlphabetForLanguage('sv').length).toBe(29);
    expect(getAlphabetForLanguage('no').length).toBe(29);
    expect(getAlphabetForLanguage('pl').length).toBeGreaterThanOrEqual(32);
    expect(getAlphabetForLanguage('ja').length).toBeGreaterThanOrEqual(60);
    expect(getAlphabetForLanguage('ko').length).toBeGreaterThanOrEqual(29);

    for (const lang of LANGUAGE_CATALOG) {
      for (const ch of getAlphabetForLanguage(lang.id)) {
        expect(ch.id.startsWith(`${lang.id}-`)).toBe(true);
        expect(ch.char.trim().length).toBeGreaterThan(0);
        expect(ch.ipa.trim().length).toBeGreaterThan(0);
        expect(ch.audioText ?? ch.exampleWord).not.toContain('/');
        if (ch.letterAudioText) {
          expect(ch.letterAudioText).not.toContain('/');
        }
      }
    }

    const ar = getAlphabetForLanguage('ar');
    expect(ar[0].letterAudioText).toBe('أَلِف');
    expect(ar[1].letterAudioText).toBe('بَاء');
    expect(ar.every((ch) => ch.letterAudioText && ch.letterAudioText !== ch.exampleWord)).toBe(true);
  });

  it('provides 2,000+ isolated vocabulary entries per language on disk with zero cross-language leakage', () => {
    const publicVocabDir = path.resolve(process.cwd(), 'public/vocab');
    const scriptValidators: Partial<Record<string, RegExp>> = {
      ar: /[\u0600-\u06FF]/,
      ru: /[\u0400-\u04FF]/,
      ja: /[\u3040-\u30FF\u4E00-\u9FFF]/,
      ko: /[\uAC00-\uD7AF\u1100-\u11FF]/,
      zh: /[\u4E00-\u9FFF]/,
    };

    for (const lang of LANGUAGE_CATALOG) {
      const packPath = path.join(publicVocabDir, `${lang.id}.json`);
      expect(fs.existsSync(packPath)).toBe(true);
      const raw = JSON.parse(fs.readFileSync(packPath, 'utf-8')) as {
        schemaVersion: number;
        languageId: string;
        count: number;
        vocabulary: VocabularyEntry[];
      };

      expect(raw.schemaVersion).toBe(3);
      expect(raw.languageId).toBe(lang.id);
      expect(raw.vocabulary.length).toBe(2300);
      expect(raw.count).toBe(raw.vocabulary.length);

      const scriptRegex = scriptValidators[lang.id];
      const levelSet = new Set<string>();
      for (const entry of raw.vocabulary) {
        expect(entry.languageId).toBe(lang.id);
        expect(entry.word.trim().length).toBeGreaterThan(0);
        expect(entry.meaningEn.trim().length).toBeGreaterThan(0);
        expect(entry.meaningUr.trim().length).toBeGreaterThan(0);
        expect(entry.ipa.trim().length).toBeGreaterThan(0);
        expect(entry.exampleSentence.trim().length).toBeGreaterThan(0);
        expect(entry.meaningUr).not.toContain('انگریزی مفہوم:');
        levelSet.add(entry.cefrLevel);
        if (scriptRegex) {
          expect(scriptRegex.test(entry.word)).toBe(true);
        }
      }
      expect(levelSet.has('A1')).toBe(true);
      expect(levelSet.has('A2')).toBe(true);
      expect(levelSet.has('B1')).toBe(true);
      expect(levelSet.has('B2')).toBe(true);

      if (lang.id === 'ar') {
        const canWord = raw.vocabulary.find((v) => v.meaningEn === 'can');
        const doWord = raw.vocabulary.find((v) => v.meaningEn === 'do');
        expect(canWord?.word).not.toBe('علبة');
        expect(doWord?.word).not.toBe('لا');
      }
    }
  });

  it('strictly rejects mismatched foreign entries when merging language vocabulary', () => {
    const frenchPackWithContaminant: VocabularyEntry[] = [
      {
        id: 'fr-legit-1',
        languageId: 'fr',
        word: 'bibliothèque',
        meaningEn: 'library',
        meaningUr: 'کتب خانہ',
        pronunciation: 'biblio-tek',
        ipa: '/bi.bli.ɔ.tɛk/',
        partOfSpeech: 'Noun',
        cefrLevel: 'A1',
        topic: 'Education',
        difficulty: 'Core',
        similarityToEnglish: 'High',
        frequencyRank: 100,
        exampleSentence: 'Je vais à la bibliothèque.',
        exampleTranslationEn: 'I am going to the library.',
        exampleTranslationUr: 'میں کتب خانے جا رہا ہوں۔',
        synonyms: [],
        antonyms: [],
        relatedWords: [],
        commonMistakeEn: '',
        commonMistakeUr: '',
      },
      {
        id: 'de-leak-1',
        languageId: 'de',
        word: 'Krankenhaus',
        meaningEn: 'hospital',
        meaningUr: 'ہسپتال',
        pronunciation: 'krahn-ken-hows',
        ipa: '/ˈkʁaŋkn̩haʊs/',
        partOfSpeech: 'Noun',
        cefrLevel: 'A1',
        topic: 'Health',
        difficulty: 'Core',
        similarityToEnglish: 'Low',
        frequencyRank: 101,
        exampleSentence: '',
        exampleTranslationEn: '',
        exampleTranslationUr: '',
        synonyms: [],
        antonyms: [],
        relatedWords: [],
        commonMistakeEn: '',
        commonMistakeUr: '',
      },
    ];

    const merged = mergeIsolatedVocabulary('fr', [], frenchPackWithContaminant);
    expect(merged.every((e) => e.languageId === 'fr')).toBe(true);
    expect(merged.some((e) => e.word === 'bibliothèque')).toBe(true);
    expect(merged.some((e) => e.word === 'Krankenhaus')).toBe(false);
  });

  it('contains expanded German A1–B2 grammar, reading passages, dialogues, writing prompts, and no spacing typo', () => {
    const grammar = getGrammarForLanguage('de');
    const reading = getReadingForLanguage('de');
    const dialogues = getDialoguesForLanguage('de');
    const writing = getWritingForLanguage('de');

    expect(grammar.length).toBeGreaterThanOrEqual(13);
    expect(reading.length).toBeGreaterThanOrEqual(4);
    expect(dialogues.length).toBeGreaterThanOrEqual(4);
    expect(writing.length).toBeGreaterThanOrEqual(4);

    // Ensure "Ich heißeTariq" typo stays fixed
    const berlinPassage = reading.find((r) => r.id === 'de-r-a1-1');
    expect(berlinPassage?.text).toContain('Ich heiße Tariq');
    expect(berlinPassage?.text).not.toContain('heißeTariq');
  });

  it('packages valid Kotlin Android Studio Gradle, Room (23 entities), Repository, ViewModel, and SM2 files in ZIP', async () => {
    const zip = new JSZip();
    for (const file of KOTLIN_BLUEPRINT_FILES) {
      zip.file(file.path, file.content);
    }
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const loaded = await JSZip.loadAsync(buf);
    const paths = Object.keys(loaded.files);

    expect(paths).toContain('settings.gradle.kts');
    expect(paths).toContain('core-database/src/main/java/com/linguamaster/core/database/Entities.kt');
    expect(paths).toContain('core-learning/src/main/java/com/linguamaster/core/learning/AcademyRepository.kt');
    expect(paths).toContain('feature-dashboard/src/main/java/com/linguamaster/feature/dashboard/DashboardViewModel.kt');
    expect(paths).toContain('core-learning/src/main/java/com/linguamaster/core/learning/SM2Scheduler.kt');

    const entitiesKt = await loaded
      .file('core-database/src/main/java/com/linguamaster/core/database/Entities.kt')
      ?.async('string');
    const entityCount = (entitiesKt?.match(/@Entity\(/g) || []).length;
    expect(entityCount).toBe(23);
  });

  it('aligns app version 4.0.1 and provides isolated Survival Phrasebook entries across all 15 languages', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8')) as {
      version: string;
    };
    expect(pkg.version).toBe('4.0.1');
    expect(APP_VERSION).toBe('4.0.1');

    for (const lang of LANGUAGE_CATALOG) {
      const phrases = getPhrasebookForLanguage(lang.id);
      expect(phrases.length).toBeGreaterThanOrEqual(6);
      for (const cat of PHRASE_CATEGORIES) {
        expect(phrases.some((p) => p.category === cat)).toBe(true);
      }
      for (const p of phrases) {
        expect(p.languageId).toBe(lang.id);
        expect(p.phrase.trim().length).toBeGreaterThan(0);
        expect(p.meaningEn.trim().length).toBeGreaterThan(0);
        expect(p.meaningUr.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('ships valid PWA PNG icons, compliant Web App Manifest, and Android APK Wrapper ZIP files', async () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const iconFile of [
      'pwa-192x192.png',
      'pwa-512x512.png',
      'pwa-maskable-512x512.png',
      'apple-touch-icon.png',
    ]) {
      const iconPath = path.join(publicDir, iconFile);
      expect(fs.existsSync(iconPath)).toBe(true);
      const buf = fs.readFileSync(iconPath);
      expect(buf.subarray(0, 4).equals(Buffer.from([137, 80, 78, 71]))).toBe(true);
    }

    const manifest = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'manifest.webmanifest'), 'utf-8')
    ) as {
      id: string;
      short_name: string;
      display: string;
      icons: { src: string; sizes: string; purpose: string }[];
    };
    expect(manifest.id).toBe('/');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);

    const wrapperFiles = buildAndroidApkWrapperFiles('https://linguamaster.example.com');
    const paths = wrapperFiles.map((f) => f.path);
    expect(paths).toContain('app/build.gradle.kts');
    expect(paths).toContain('app/src/main/AndroidManifest.xml');
    expect(paths).toContain('app/src/main/java/com/linguamaster/apk/MainActivity.kt');
    expect(paths).toContain('.github/workflows/build-apk.yml');
    const gradle = wrapperFiles.find((f) => f.path === 'app/build.gradle.kts');
    expect(gradle?.content).toContain('https://linguamaster.example.com');
  });
});

