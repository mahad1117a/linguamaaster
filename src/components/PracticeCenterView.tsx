import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  getGrammarForLanguage,
  getPracticeForLanguage,
  getReadingForLanguage,
} from '../data/curriculumIndex';
import { getLanguageMeta } from '../data/languages';
import { useLanguageVocabulary } from '../data/vocabLoader';
import type {
  CEFRLevel,
  LanguageMetadata,
  MistakeRecord,
  PracticeMode,
  PracticeQuestion,
  UserProfile,
  VocabularyEntry,
} from '../types/academy';
import { speakText } from '../utils/speechEngine';

interface PracticeCenterViewProps {
  profile: UserProfile;
  initialMode?: 'all' | 'placement' | 'vocab-drill' | 'vocab-match' | CEFRLevel;
  onPassExam: (level: CEFRLevel) => void;
  onCompletePlacement: (recommendedLevel: CEFRLevel) => void;
  onRecordPracticeResult: (correct: boolean, minutes: number) => void;
  onRecordMistake: (mistake: Omit<MistakeRecord, 'id' | 'recordedAt'>) => void;
}

interface QuestionOutcome {
  questionId: string;
  skill: NonNullable<PracticeQuestion['skill']>;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  explanationEn: string;
  explanationUr: string;
  correct: boolean;
}

const MODE_LABELS: Record<PracticeMode, string> = {
  mcq: '1. Multiple Choice',
  matching: '2. Word Matching',
  translation: '3. Translation',
  'fill-blank': '4. Fill in Blanks',
  'sentence-order': '5. Sentence Ordering',
  listening: '6. Listening',
  reading: '7. Reading',
  spelling: '8. Spelling Test',
  'grammar-fix': '9. Grammar Correction',
  flashcards: '10. Flashcards',
  'true-false': '11. True / False',
  pronunciation: '12. Pronunciation',
  'word-id': '13. Word Identification',
  'similar-words': '14. Similar Words',
  'sentence-formation': '15. Sentence Formation',
};

function deterministicPermute<T>(items: T[], seedKey: string): T[] {
  const arr = [...items];
  if (arr.length <= 1) return arr;
  let seed = 0;
  for (let i = 0; i < seedKey.length; i++) {
    seed = (seed * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  // Rotate once if identical to original order
  if (arr.length > 1 && arr.every((v, idx) => v === items[idx])) {
    const first = arr.shift()!;
    arr.push(first);
  }
  return arr;
}

function inferSkill(q: PracticeQuestion): NonNullable<PracticeQuestion['skill']> {
  if (q.skill) return q.skill;
  if (q.mode === 'listening') return 'Listening';
  if (q.mode === 'reading') return 'Reading';
  if (q.mode === 'pronunciation') return 'Speaking';
  if (q.mode === 'grammar-fix' || q.mode === 'sentence-order' || q.mode === 'fill-blank') return 'Grammar';
  if (q.mode === 'translation' || q.mode === 'spelling' || q.mode === 'sentence-formation') return 'Writing';
  return 'Vocabulary';
}

const SPECIAL_INPUT_CHARS: Partial<Record<string, string[]>> = {
  de: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'],
  fr: ['é', 'è', 'ê', 'à', 'ç', 'ô', 'ù', 'î'],
  es: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿'],
  it: ['à', 'è', 'é', 'ì', 'ò', 'ù'],
  pt: ['ã', 'õ', 'ç', 'á', 'é', 'ê', 'ó', 'ú'],
  tr: ['ç', 'ğ', 'ı', 'İ', 'ö', 'ş', 'ü'],
  sv: ['å', 'ä', 'ö', 'Å', 'Ä', 'Ö'],
  no: ['æ', 'ø', 'å', 'Æ', 'Ø', 'Å'],
  pl: ['ą', 'ć', 'ę', 'ł', 'ń', 'ó', 'ś', 'ź', 'ż'],
};

function pickDistractors(
  item: VocabularyEntry,
  pool: VocabularyEntry[],
  seed: string
): string[] {
  const seen = new Set<string>([item.meaningEn.trim().toLowerCase()]);
  const out: string[] = [];
  for (const cand of deterministicPermute(pool, seed)) {
    const m = cand.meaningEn.trim();
    const norm = m.toLowerCase();
    if (m && !seen.has(norm)) {
      seen.add(norm);
      out.push(m);
    }
    if (out.length >= 3) break;
  }
  return out;
}

function buildLevelSupplement(
  level: CEFRLevel,
  lang: LanguageMetadata,
  vocabPack: VocabularyEntry[],
  needed: number
): PracticeQuestion[] {
  if (needed <= 0) return [];
  const isolated = vocabPack.filter((v) => v.languageId === lang.id && v.word && v.meaningEn);
  const levelPool = isolated.filter((v) => v.cefrLevel === level);
  const source = levelPool.length >= needed ? levelPool : isolated;
  const chosen = deterministicPermute(source, `cefr-${lang.id}-${level}`).slice(0, needed);
  return chosen.map((item, idx) => {
    const opts = deterministicPermute(
      [item.meaningEn, ...pickDistractors(item, isolated, `cefr-d-${item.id}`)],
      `cefr-o-${item.id}-${idx}`
    );
    return {
      id: `cefr-gen-${lang.id}-${level}-${idx}`,
      languageId: lang.id,
      mode: idx % 2 === 0 ? 'mcq' : 'word-id',
      cefrLevel: level,
      skill: 'Vocabulary',
      topic: item.topic || `${level} Core`,
      difficulty: level === 'B2' ? 'Challenge' : 'Standard',
      promptEn: `[CEFR ${level}] Select the English meaning of "${item.word}" (${item.pronunciation || item.ipa}):`,
      promptUr: `[${level}] "${item.word}" کا درست انگریزی مطلب منتخب کریں:`,
      options: opts,
      correctAnswer: item.meaningEn,
      explanationEn: `${item.word} (${item.ipa}) means "${item.meaningEn}". Example: ${item.exampleSentence}`,
      explanationUr: `${item.word} کا مطلب "${item.meaningUr}" ہے۔`,
    };
  });
}

function buildModeQuestions(
  mode: PracticeMode,
  lang: LanguageMetadata,
  vocabPack: VocabularyEntry[]
): PracticeQuestion[] {
  const isolated = vocabPack.filter((v) => v.languageId === lang.id && v.word && v.meaningEn);
  if (isolated.length < 4) return [];
  const sample = deterministicPermute(isolated, `mode-${lang.id}-${mode}`).slice(0, 6);

  if (mode === 'matching') {
    const rounds: PracticeQuestion[] = [];
    for (let i = 0; i + 3 < isolated.length && rounds.length < 3; i += 4) {
      const slice = deterministicPermute(isolated, `m-${lang.id}-${i}`).slice(0, 4);
      const unique: VocabularyEntry[] = [];
      const seen = new Set<string>();
      for (const s of slice) {
        const k = s.meaningEn.trim().toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          unique.push(s);
        }
      }
      if (unique.length < 3) continue;
      rounds.push({
        id: `mgen-${lang.id}-match-${rounds.length}`,
        languageId: lang.id,
        mode: 'matching',
        cefrLevel: unique[0].cefrLevel,
        skill: 'Vocabulary',
        topic: 'Word Matching',
        promptEn: `Match each ${lang.englishName} word with its English meaning:`,
        promptUr: `${lang.englishName} الفاظ کو ان کے معنی سے ملائیں:`,
        pairs: unique.map((u) => ({ left: u.word, right: u.meaningEn })),
        correctAnswer: unique.map((u) => `${u.word} = ${u.meaningEn}`).join(' | '),
        explanationEn: unique.map((u) => `${u.word}: ${u.meaningEn}`).join(' · '),
        explanationUr: unique.map((u) => `${u.word}: ${u.meaningUr}`).join(' · '),
      });
    }
    return rounds;
  }

  if (mode === 'flashcards') {
    return sample.map((item, idx) => ({
      id: `mgen-${lang.id}-flash-${idx}`,
      languageId: lang.id,
      mode: 'flashcards',
      cefrLevel: item.cefrLevel,
      skill: 'Vocabulary',
      topic: item.topic,
      promptEn: `Flip card to check the ${lang.englishName} word and pronunciation:`,
      promptUr: `کارڈ پلٹ کر ${lang.englishName} لفظ کا مطلب دیکھیں:`,
      targetText: `${item.word} (${item.ipa})`,
      audioText: item.word,
      correctAnswer: `${item.meaningEn} — ${item.meaningUr}`,
      explanationEn: item.exampleSentence
        ? `${item.exampleSentence} (${item.exampleTranslationEn})`
        : `${item.word} = ${item.meaningEn}`,
      explanationUr: item.exampleTranslationUr || item.meaningUr,
    }));
  }

  if (mode === 'pronunciation') {
    return sample.map((item, idx) => ({
      id: `mgen-${lang.id}-pron-${idx}`,
      languageId: lang.id,
      mode: 'pronunciation',
      cefrLevel: item.cefrLevel,
      skill: 'Speaking',
      topic: 'Pronunciation',
      promptEn: `Listen to "${item.word}" (${item.ipa}), speak it aloud, then verify:`,
      promptUr: `"${item.word}" سنیں، بلند آواز سے دہرائیں اور تصدیق کریں:`,
      audioText: item.word,
      correctAnswer: `${item.word} (${item.pronunciation || item.ipa})`,
      explanationEn: `Phonetic guide: ${item.pronunciation || item.ipa}. Meaning: ${item.meaningEn}`,
      explanationUr: `تلفظ: ${item.pronunciation || item.ipa} · مطلب: ${item.meaningUr}`,
    }));
  }

  if (mode === 'true-false') {
    return sample.map((item, idx) => {
      const truth = idx % 2 === 0;
      const alt = pickDistractors(item, isolated, `tf-${item.id}`)[0] || item.meaningEn;
      const shownMeaning = truth ? item.meaningEn : alt;
      return {
        id: `mgen-${lang.id}-tf-${idx}`,
        languageId: lang.id,
        mode: 'true-false',
        cefrLevel: item.cefrLevel,
        skill: 'Vocabulary',
        topic: item.topic,
        promptEn: `True or False: "${item.word}" means "${shownMeaning}".`,
        promptUr: `درست یا غلط: "${item.word}" کا مطلب "${shownMeaning}" ہے۔`,
        options: ['True', 'False'],
        correctAnswer: truth ? 'True' : 'False',
        explanationEn: `"${item.word}" actually means "${item.meaningEn}".`,
        explanationUr: `"${item.word}" کا درست مطلب "${item.meaningUr}" ہے۔`,
      };
    });
  }

  if (mode === 'translation') {
    return sample.map((item, idx) => ({
      id: `mgen-${lang.id}-tr-${idx}`,
      languageId: lang.id,
      mode: 'translation',
      cefrLevel: item.cefrLevel,
      skill: 'Writing',
      topic: item.topic,
      promptEn: `Type the English meaning for ${lang.englishName} "${item.word}" (${item.pronunciation || item.ipa}):`,
      promptUr: `${lang.englishName} لفظ "${item.word}" کا انگریزی ترجمہ لکھیں:`,
      audioText: item.word,
      correctAnswer: item.meaningEn,
      explanationEn: `${item.word} = ${item.meaningEn}. Urdu: ${item.meaningUr}`,
      explanationUr: `${item.word} کا اردو مطلب: ${item.meaningUr}`,
    }));
  }

  if (mode === 'spelling' || mode === 'sentence-formation') {
    const latinWords = isolated.filter((v) => /^[A-Za-zÀ-ž\s'-]+$/.test(v.word));
    const pool = latinWords.length >= 4 ? latinWords : sample;
    const chosen = deterministicPermute(pool, `sp-${lang.id}-${mode}`).slice(0, 5);
    return chosen.map((item, idx) => ({
      id: `mgen-${lang.id}-${mode}-${idx}`,
      languageId: lang.id,
      mode,
      cefrLevel: item.cefrLevel,
      skill: 'Writing',
      topic: item.topic,
      promptEn:
        mode === 'spelling'
          ? `Listen and type the exact ${lang.englishName} spelling for "${item.meaningEn}":`
          : `Write the ${lang.englishName} word/phrase for "${item.meaningEn}" (${item.pronunciation}):`,
      promptUr: `"${item.meaningUr}" کے لیے ${lang.englishName} املا لکھیں:`,
      audioText: item.word,
      correctAnswer: item.word,
      explanationEn: `Correct ${lang.englishName} spelling: ${item.word} (${item.ipa}).`,
      explanationUr: `درست املا: ${item.word}`,
    }));
  }

  if (mode === 'sentence-order') {
    const withSentences = isolated.filter((v) => {
      const toks = v.exampleSentence?.trim().split(/\s+/) ?? [];
      return toks.length >= 3 && toks.length <= 7;
    });
    if (withSentences.length > 0) {
      return withSentences.slice(0, 5).map((item, idx) => {
        const tokens = item.exampleSentence.trim().split(/\s+/);
        return {
          id: `mgen-${lang.id}-order-${idx}`,
          languageId: lang.id,
          mode: 'sentence-order',
          cefrLevel: item.cefrLevel,
          skill: 'Grammar',
          topic: item.topic,
          promptEn: `Arrange the words to say: "${item.exampleTranslationEn}"`,
          promptUr: `الفاظ کو درست ترتیب میں لگائیں: "${item.exampleTranslationUr}"`,
          orderedTokens: tokens,
          correctAnswer: tokens.join(' '),
          explanationEn: `${item.exampleSentence} — ${item.exampleTranslationEn}`,
          explanationUr: item.exampleTranslationUr,
        };
      });
    }
  }

  if (mode === 'grammar-fix') {
    const grammar = getGrammarForLanguage(lang.id);
    if (grammar.length > 0) {
      return grammar.slice(0, 5).map((g, idx) => {
        const q = g.quiz[0];
        return {
          id: `mgen-${lang.id}-gfix-${idx}`,
          languageId: lang.id,
          mode: 'grammar-fix',
          cefrLevel: g.cefrLevel,
          skill: 'Grammar',
          topic: g.title,
          promptEn: q?.promptEn ?? `Grammar check (${g.title}): choose the correct pattern.`,
          promptUr: q?.promptUr ?? `${g.title}: درست قاعدہ منتخب کریں۔`,
          options: q?.options ?? [g.examples[0]?.positive ?? g.title, g.commonMistakesEn],
          correctAnswer: q?.correctAnswer ?? g.examples[0]?.positive ?? g.title,
          explanationEn: q?.explanationEn ?? g.explanationEn,
          explanationUr: q?.explanationUr ?? g.explanationUr,
        };
      });
    }
  }

  if (mode === 'reading') {
    const readings = getReadingForLanguage(lang.id);
    if (readings.length > 0) {
      return readings.slice(0, 4).map((r, idx) => {
        const q = r.questions[0];
        return {
          id: `mgen-${lang.id}-read-${idx}`,
          languageId: lang.id,
          mode: 'reading',
          cefrLevel: r.cefrLevel,
          skill: 'Reading',
          topic: r.category,
          promptEn: `Read: "${r.text}" — ${q?.promptEn ?? 'What is the passage about?'}`,
          promptUr: q?.promptUr ?? 'عبارت پڑھ کر درست جواب منتخب کریں:',
          options: q?.options ?? [r.title],
          correctAnswer: q?.correctAnswer ?? r.title,
          explanationEn: q?.explanationEn ?? r.translationEn,
          explanationUr: q?.explanationUr ?? r.translationUr,
        };
      });
    }
  }

  // Fallback for fill-blank, listening, word-id, similar-words, mcq, etc.
  return sample.map((item, idx) => {
    const opts = deterministicPermute(
      [item.meaningEn, ...pickDistractors(item, isolated, `gen-${mode}-${item.id}`)],
      `geno-${item.id}-${idx}`
    );
    const hasBlank =
      mode === 'fill-blank' &&
      item.exampleSentence &&
      item.exampleSentence.includes(item.word);
    return {
      id: `mgen-${lang.id}-${mode}-${idx}`,
      languageId: lang.id,
      mode,
      cefrLevel: item.cefrLevel,
      skill: mode === 'listening' ? 'Listening' : 'Vocabulary',
      topic: item.topic,
      promptEn: hasBlank
        ? `Complete the sentence: "${item.exampleSentence.replace(item.word, '______')}" (${item.exampleTranslationEn})`
        : mode === 'listening'
        ? `Play audio and choose the meaning of this ${lang.englishName} word:`
        : mode === 'similar-words'
        ? `Distinguish "${item.word}" (${item.partOfSpeech}) from related meanings:`
        : `Choose the accurate English meaning for "${item.word}" (${item.ipa}):`,
      promptUr: `"${item.word}" کا درست مطلب منتخب کریں:`,
      audioText: item.word,
      options: opts,
      correctAnswer: item.meaningEn,
      explanationEn: `${item.word} (${item.ipa}) = ${item.meaningEn}.`,
      explanationUr: `${item.word}: ${item.meaningUr}`,
    };
  });
}

export const PracticeCenterView: React.FC<PracticeCenterViewProps> = ({
  profile,
  initialMode = 'all',
  onPassExam,
  onCompletePlacement,
  onRecordPracticeResult,
  onRecordMistake,
}) => {
  const lang = getLanguageMeta(profile.activeLanguageId);
  const isUrdu = profile.explanationLang === 'ur';
  const bank = useMemo(() => getPracticeForLanguage(lang.id), [lang.id]);
  const { vocabulary: vocabPack } = useLanguageVocabulary(lang.id);

  const sessionStorageKey = `lm_practice_session_v2_${lang.id}`;

  const [scope, setScope] = useState<
    'all' | PracticeMode | 'placement' | 'vocab-drill' | 'vocab-match' | CEFRLevel
  >(initialMode);
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | 'Easy' | 'Standard' | 'Challenge'>('ALL');
  const [drillCefr, setDrillCefr] = useState<'ALL' | CEFRLevel>('ALL');
  const [drillTopic, setDrillTopic] = useState<string>('ALL');
  const [drillKind, setDrillKind] = useState<'reading' | 'listening'>('reading');
  const [drillRound, setDrillRound] = useState(1);
  const [randomized, setRandomized] = useState(false);
  const [timedMode, setTimedMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(45);

  const [questionIdx, setQuestionIdx] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [orderedIndices, setOrderedIndices] = useState<number[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [pendingLeft, setPendingLeft] = useState<string | null>(null);
  const [flashRevealed, setFlashRevealed] = useState(false);
  const [pronAudioAck, setPronAudioAck] = useState(false);

  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [outcomes, setOutcomes] = useState<QuestionOutcome[]>([]);
  const [showReport, setShowReport] = useState(false);
  const [lastCompletedScope, setLastCompletedScope] = useState<typeof scope>('all');

  // Restore active practice session if available and reset filters on language change
  useEffect(() => {
    setTopicFilter('ALL');
    setDifficultyFilter('ALL');
    setDrillCefr('ALL');
    setDrillTopic('ALL');
    setShowReport(false);
    resetQuestionState();

    if (
      initialMode === 'placement' ||
      initialMode === 'vocab-drill' ||
      initialMode === 'vocab-match' ||
      initialMode === 'A1' ||
      initialMode === 'A2' ||
      initialMode === 'B1' ||
      initialMode === 'B2'
    ) {
      setScope(initialMode);
      setQuestionIdx(0);
      setOutcomes([]);
      return;
    }
    try {
      const saved = sessionStorage.getItem(sessionStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          scope?: typeof scope;
          questionIdx?: number;
          outcomes?: QuestionOutcome[];
        };
        setScope(parsed.scope ?? 'all');
        setQuestionIdx(typeof parsed.questionIdx === 'number' ? parsed.questionIdx : 0);
        setOutcomes(Array.isArray(parsed.outcomes) ? parsed.outcomes : []);
      } else {
        setScope('all');
        setQuestionIdx(0);
        setOutcomes([]);
      }
    } catch {
      setScope('all');
      setQuestionIdx(0);
      setOutcomes([]);
    }
  }, [sessionStorageKey, initialMode]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        sessionStorageKey,
        JSON.stringify({ scope, questionIdx, outcomes })
      );
    } catch {
      // Ignore storage failures
    }
  }, [sessionStorageKey, scope, questionIdx, outcomes]);

  const availableTopics = useMemo(
    () => Array.from(new Set(bank.map((q) => q.topic).filter((t): t is string => Boolean(t)))),
    [bank]
  );

  const vocabDrillTopics = useMemo(
    () => Array.from(new Set(vocabPack.map((v) => v.topic).filter(Boolean))).slice(0, 24),
    [vocabPack]
  );

  const vocabDrillQuestions: PracticeQuestion[] = useMemo(() => {
    const isolated = vocabPack.filter((v) => v.languageId === lang.id && v.word && v.meaningEn);
    if (isolated.length === 0) return [];
    let pool = isolated;
    if (drillCefr !== 'ALL') {
      const filtered = pool.filter((v) => v.cefrLevel === drillCefr);
      if (filtered.length >= 4) pool = filtered;
    }
    if (drillTopic !== 'ALL') {
      const filtered = pool.filter((v) => v.topic === drillTopic);
      if (filtered.length >= 4) pool = filtered;
    }
    const permuted = deterministicPermute(
      pool,
      `drill-${lang.id}-${drillCefr}-${drillTopic}-r${drillRound}`
    );
    const chosen = permuted.slice(0, Math.min(15, permuted.length));

    return chosen.map((item, idx) => {
      const usedMeanings = new Set<string>([item.meaningEn.toLowerCase()]);
      const distractors: string[] = [];
      const distractorPool = deterministicPermute(
        isolated,
        `dist-${lang.id}-${item.id}-r${drillRound}-${idx}`
      );
      for (const candidate of distractorPool) {
        const norm = candidate.meaningEn.trim().toLowerCase();
        if (!usedMeanings.has(norm) && candidate.meaningEn.trim().length > 0) {
          usedMeanings.add(norm);
          distractors.push(candidate.meaningEn);
        }
        if (distractors.length >= 3) break;
      }
      const options = deterministicPermute(
        [item.meaningEn, ...distractors],
        `opts-${item.id}-r${drillRound}`
      );

      return {
        id: `vdrill-${lang.id}-${item.id}-r${drillRound}`,
        languageId: lang.id,
        mode: drillKind === 'listening' ? 'listening' : 'mcq',
        cefrLevel: item.cefrLevel,
        skill: drillKind === 'listening' ? 'Listening' : 'Vocabulary',
        topic: item.topic,
        difficulty: 'Standard',
        promptEn:
          drillKind === 'listening'
            ? `Listen to the ${lang.englishName} audio and choose the correct English meaning:`
            : `What does "${item.word}" mean in English?`,
        promptUr:
          drillKind === 'listening'
            ? `آڈیو سنیں اور "${item.word}" کا درست انگریزی مطلب منتخب کریں:`
            : `"${item.word}" (${item.pronunciation}) کا درست مطلب کیا ہے؟`,
        audioText: item.word,
        options,
        correctAnswer: item.meaningEn,
        explanationEn: `${item.word} (${item.pronunciation || item.ipa}) = ${item.meaningEn}. Urdu: ${item.meaningUr}.`,
        explanationUr: `${item.word} کا اردو مطلب: ${item.meaningUr}`,
      };
    });
  }, [vocabPack, lang.id, lang.englishName, drillCefr, drillTopic, drillKind, drillRound]);

  const vocabMatchQuestions: PracticeQuestion[] = useMemo(() => {
    const isolated = vocabPack.filter((v) => v.languageId === lang.id && v.word && v.meaningEn);
    if (isolated.length < 5) return [];
    let pool = isolated;
    if (drillCefr !== 'ALL') {
      const filtered = pool.filter((v) => v.cefrLevel === drillCefr);
      if (filtered.length >= 5) pool = filtered;
    }
    if (drillTopic !== 'ALL') {
      const filtered = pool.filter((v) => v.topic === drillTopic);
      if (filtered.length >= 5) pool = filtered;
    }
    const permuted = deterministicPermute(
      pool,
      `match-game-${lang.id}-${drillCefr}-${drillTopic}-r${drillRound}`
    );
    const rounds: PracticeQuestion[] = [];
    for (let i = 0; i + 4 < permuted.length && rounds.length < 5; i += 5) {
      const slice = permuted.slice(i, i + 5);
      // Ensure unique English meanings in each matching board
      const seenMeanings = new Set<string>();
      const uniqueSlice = slice.filter((entry) => {
        const key = entry.meaningEn.trim().toLowerCase();
        if (seenMeanings.has(key)) return false;
        seenMeanings.add(key);
        return true;
      });
      if (uniqueSlice.length < 4) continue;
      rounds.push({
        id: `vmatch-${lang.id}-r${drillRound}-${rounds.length + 1}`,
        languageId: lang.id,
        mode: 'matching',
        cefrLevel: uniqueSlice[0].cefrLevel,
        skill: 'Vocabulary',
        topic: drillTopic === 'ALL' ? 'Speed Word Match' : drillTopic,
        difficulty: 'Standard',
        promptEn: `Speed Match Round ${rounds.length + 1}: Pair each ${lang.englishName} word with its English meaning.`,
        promptUr: `${lang.englishName} الفاظ کو ان کے انگریزی معنی سے ملائیں:`,
        pairs: uniqueSlice.map((e) => ({ left: e.word, right: e.meaningEn })),
        correctAnswer: uniqueSlice.map((e) => `${e.word} = ${e.meaningEn}`).join(' | '),
        explanationEn: uniqueSlice.map((e) => `${e.word}: ${e.meaningEn}`).join(' · '),
        explanationUr: uniqueSlice.map((e) => `${e.word}: ${e.meaningUr}`).join(' · '),
      });
    }
    return rounds;
  }, [vocabPack, lang.id, lang.englishName, drillCefr, drillTopic, drillRound]);

  const activeQuestions: PracticeQuestion[] = useMemo(() => {
    if (scope === 'vocab-drill') {
      return vocabDrillQuestions.length > 0 ? vocabDrillQuestions : bank;
    }
    if (scope === 'vocab-match') {
      return vocabMatchQuestions.length > 0 ? vocabMatchQuestions : bank;
    }

    let list = bank;
    if (scope === 'A1' || scope === 'A2' || scope === 'B1' || scope === 'B2') {
      const levelFiltered = bank.filter((q) => q.cefrLevel === scope);
      const supplement =
        levelFiltered.length < 8
          ? buildLevelSupplement(scope, lang, vocabPack, 8 - levelFiltered.length)
          : [];
      const combined = [...levelFiltered, ...supplement];
      list = combined.length > 0 ? combined : bank;
    } else if (scope !== 'all' && scope !== 'placement') {
      const modeFiltered = bank.filter((q) => q.mode === scope);
      if (modeFiltered.length > 0) {
        list = modeFiltered;
      } else {
        const generated = buildModeQuestions(scope, lang, vocabPack);
        list = generated.length > 0 ? generated : bank;
      }
    }

    if (topicFilter !== 'ALL') {
      const tf = list.filter((q) => q.topic === topicFilter);
      if (tf.length > 0) list = tf;
    }
    if (difficultyFilter !== 'ALL') {
      const df = list.filter((q) => (q.difficulty ?? 'Standard') === difficultyFilter);
      if (df.length > 0) list = df;
    }

    if (randomized) {
      return deterministicPermute(list, `${lang.id}-${scope}-${topicFilter}-${difficultyFilter}`);
    }
    return list;
  }, [
    bank,
    vocabPack,
    vocabDrillQuestions,
    vocabMatchQuestions,
    scope,
    topicFilter,
    difficultyFilter,
    randomized,
    lang,
  ]);

  const currentQ = activeQuestions[questionIdx] ?? activeQuestions[0];

  // Timed Mode Countdown
  useEffect(() => {
    if (!timedMode || submitted || showReport || !currentQ) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timedMode, submitted, showReport, currentQ]);

  const resetQuestionState = () => {
    setTextInput('');
    setSelectedOption(null);
    setOrderedIndices([]);
    setMatchedPairs({});
    setPendingLeft(null);
    setFlashRevealed(false);
    setPronAudioAck(false);
    setSubmitted(false);
    setIsCorrect(false);
    setSecondsLeft(45);
  };

  const resetSession = (nextScope: typeof scope) => {
    setScope(nextScope);
    setQuestionIdx(0);
    setOutcomes([]);
    setShowReport(false);
    resetQuestionState();
  };

  const shuffledRightValues = useMemo(() => {
    if (!currentQ?.pairs) return [];
    return deterministicPermute(
      currentQ.pairs.map((p) => p.right),
      `match-${currentQ.id}`
    );
  }, [currentQ]);

  const shuffledTokens = useMemo(() => {
    if (!currentQ?.orderedTokens) return [];
    return deterministicPermute(currentQ.orderedTokens, `order-${currentQ.id}`);
  }, [currentQ]);

  const canSubmit = useMemo(() => {
    if (!currentQ) return false;
    if (currentQ.mode === 'matching' && currentQ.pairs) {
      return Object.keys(matchedPairs).length === currentQ.pairs.length;
    }
    if (currentQ.mode === 'sentence-order' && currentQ.orderedTokens) {
      return orderedIndices.length === currentQ.orderedTokens.length;
    }
    if (
      currentQ.mode === 'translation' ||
      currentQ.mode === 'spelling' ||
      currentQ.mode === 'sentence-formation'
    ) {
      return textInput.trim().length > 0;
    }
    if (currentQ.mode === 'flashcards') {
      return flashRevealed;
    }
    if (currentQ.mode === 'pronunciation') {
      return pronAudioAck || selectedOption !== null;
    }
    return selectedOption !== null;
  }, [
    currentQ,
    matchedPairs,
    orderedIndices,
    textInput,
    flashRevealed,
    pronAudioAck,
    selectedOption,
  ]);

  const evaluateAnswer = () => {
    if (!currentQ || !canSubmit) return;
    let passed = false;
    let userResponse = '';

    if (currentQ.mode === 'matching' && currentQ.pairs) {
      passed = currentQ.pairs.every((p) => matchedPairs[p.left] === p.right);
      userResponse = currentQ.pairs
        .map((p) => `${p.left}→${matchedPairs[p.left] ?? '?'}`)
        .join(', ');
    } else if (currentQ.mode === 'sentence-order' && currentQ.orderedTokens) {
      userResponse = orderedIndices.map((idx) => shuffledTokens[idx]).join(' ');
      passed = userResponse.trim().toLowerCase() === currentQ.correctAnswer.trim().toLowerCase();
    } else if (
      currentQ.mode === 'translation' ||
      currentQ.mode === 'spelling' ||
      currentQ.mode === 'sentence-formation'
    ) {
      userResponse = textInput.trim();
      const normUser = userResponse.toLowerCase().replace(/[.!?]/g, '');
      const normTarget = currentQ.correctAnswer.toLowerCase().replace(/[.!?]/g, '');
      passed =
        normUser === normTarget ||
        (currentQ.mode === 'spelling' && normUser === normTarget.replace(/ß/g, 'ss'));
    } else if (currentQ.mode === 'flashcards' || currentQ.mode === 'pronunciation') {
      passed = true;
      userResponse = 'Self-verified';
    } else {
      userResponse = selectedOption ?? '';
      passed = userResponse === currentQ.correctAnswer;
    }

    setIsCorrect(passed);
    setSubmitted(true);
    const outcome: QuestionOutcome = {
      questionId: currentQ.id,
      skill: inferSkill(currentQ),
      prompt: currentQ.promptEn,
      userAnswer: userResponse || '(Blank)',
      correctAnswer: currentQ.correctAnswer,
      explanationEn: currentQ.explanationEn,
      explanationUr: currentQ.explanationUr,
      correct: passed,
    };
    setOutcomes((prev) => [...prev, outcome]);
    onRecordPracticeResult(passed, 2);

    if (!passed) {
      onRecordMistake({
        languageId: lang.id,
        source: `Practice (${MODE_LABELS[currentQ.mode]})`,
        prompt: currentQ.promptEn,
        userAnswer: userResponse || '(Blank)',
        correctAnswer: currentQ.correctAnswer,
        explanationEn: currentQ.explanationEn,
        explanationUr: currentQ.explanationUr,
      });
    }
  };

  const nextQuestion = () => {
    if (questionIdx + 1 < activeQuestions.length) {
      setQuestionIdx((i) => i + 1);
      resetQuestionState();
    } else {
      const total = outcomes.length;
      const correct = outcomes.filter((o) => o.correct).length;
      const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
      if (scope === 'A1' || scope === 'A2' || scope === 'B1' || scope === 'B2') {
        if (pct >= 60) onPassExam(scope);
      }
      if (scope === 'placement') {
        const rec: CEFRLevel = pct >= 80 ? 'B1' : pct >= 55 ? 'A2' : 'A1';
        onCompletePlacement(rec);
      }
      setLastCompletedScope(scope);
      setShowReport(true);
      resetQuestionState();
      try {
        sessionStorage.removeItem(sessionStorageKey);
      } catch {
        // Ignore
      }
    }
  };

  // Keyboard shortcuts: 1-4 picks option, Enter submits or advances
  useEffect(() => {
    if (showReport || !currentQ) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!submitted && currentQ.options && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (currentQ.options[idx]) {
          e.preventDefault();
          setSelectedOption(currentQ.options[idx]);
        }
      } else if (e.key === 'Enter') {
        if (!submitted && canSubmit) {
          e.preventDefault();
          evaluateAnswer();
        } else if (submitted) {
          e.preventDefault();
          nextQuestion();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const sessionCorrect = outcomes.filter((o) => o.correct).length;
  const sessionTotal = outcomes.length;
  const progressPct =
    activeQuestions.length > 0
      ? Math.round(((questionIdx + (submitted ? 1 : 0)) / activeQuestions.length) * 100)
      : 0;

  const skillBreakdown = useMemo(() => {
    const map: Record<string, { correct: number; total: number }> = {};
    for (const o of outcomes) {
      if (!map[o.skill]) map[o.skill] = { correct: 0, total: 0 };
      map[o.skill].total += 1;
      if (o.correct) map[o.skill].correct += 1;
    }
    return Object.entries(map);
  }, [outcomes]);

  const incorrectOutcomes = outcomes.filter((o) => !o.correct);
  const reportPct = sessionTotal > 0 ? Math.round((sessionCorrect / sessionTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Scope & 15-Mode Selector */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#0D9488] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              Practice &amp; Testing Center — {lang.englishName}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              All 15 exercise formats, live {vocabPack.length.toLocaleString()}-word quiz generator, placement check, and CEFR exams.
            </p>
          </div>
          <div className="text-sm font-bold text-[#0D9488] tabular-nums">
            Score: {sessionCorrect} / {sessionTotal}
          </div>
        </div>

        {/* Exams, 2,300-Word Quiz & Placement Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => resetSession('all')}
            className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium border ${
              scope === 'all'
                ? 'bg-[#0F294A] text-white border-[#0F294A]'
                : 'border-slate-200 dark:border-slate-700 hover:border-teal-400'
            }`}
          >
            Full Mixed Practice
          </button>
          <button
            type="button"
            onClick={() => resetSession('vocab-drill')}
            className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 ${
              scope === 'vocab-drill'
                ? 'bg-gradient-to-r from-[#0D9488] to-[#1D4ED8] text-white border-transparent'
                : 'border-teal-300 dark:border-teal-800 text-[#0D9488] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {vocabPack.length.toLocaleString()}-Word Vocab Quiz
          </button>
          <button
            type="button"
            onClick={() => resetSession('vocab-match')}
            className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 ${
              scope === 'vocab-match'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            Speed Word Match
          </button>
          <button
            type="button"
            onClick={() => resetSession('placement')}
            className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium border ${
              scope === 'placement'
                ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                : 'border-slate-200 dark:border-slate-700 hover:border-blue-400'
            }`}
          >
            Placement Test
          </button>
          {lang.availableLevels.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => resetSession(lvl)}
              className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium border ${
                scope === lvl
                  ? 'bg-[#0D9488] text-white border-[#0D9488]'
                  : 'border-slate-200 dark:border-slate-700 hover:border-teal-400'
              }`}
            >
              {lvl} Exam
            </button>
          ))}
        </div>

        {/* Dynamic Controls for 2,300-Word Vocabulary Quiz & Speed Match */}
        {(scope === 'vocab-drill' || scope === 'vocab-match') && (
          <div className="p-3.5 rounded-xl bg-gradient-to-r from-teal-50 via-sky-50 to-indigo-50 dark:from-teal-950/30 dark:via-slate-900 dark:to-indigo-950/30 border border-teal-200 dark:border-teal-800/70 flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-semibold text-teal-800 dark:text-teal-300">
              {scope === 'vocab-match'
                ? `Speed Word Match Options (${vocabPack.length.toLocaleString()} ${lang.englishName} words):`
                : `Live Quiz Options (${vocabPack.length.toLocaleString()} ${lang.englishName} words):`}
            </span>
            <select
              aria-label="Quiz CEFR level"
              value={drillCefr}
              onChange={(e) => {
                setDrillCefr(e.target.value as 'ALL' | CEFRLevel);
                setQuestionIdx(0);
                setOutcomes([]);
                setShowReport(false);
                resetQuestionState();
              }}
              className="px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">All Levels (A1–B2)</option>
              <option value="A1">A1 Foundation</option>
              <option value="A2">A2 Elementary</option>
              <option value="B1">B1 Intermediate</option>
              <option value="B2">B2 Upper-Intermediate</option>
            </select>
            <select
              aria-label="Quiz topic"
              value={drillTopic}
              onChange={(e) => {
                setDrillTopic(e.target.value);
                setQuestionIdx(0);
                setOutcomes([]);
                setShowReport(false);
                resetQuestionState();
              }}
              className="px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">All Vocabulary Topics</option>
              {vocabDrillTopics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {scope === 'vocab-drill' && (
              <button
                type="button"
                onClick={() => {
                  setDrillKind((k) => (k === 'reading' ? 'listening' : 'reading'));
                  setQuestionIdx(0);
                  resetQuestionState();
                }}
                className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 font-medium"
              >
                Mode: {drillKind === 'listening' ? 'Audio Listening Quiz' : 'Reading MCQ'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDrillRound((r) => r + 1);
                setQuestionIdx(0);
                setOutcomes([]);
                setShowReport(false);
                resetQuestionState();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white font-medium flex items-center gap-1"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {scope === 'vocab-match'
                ? `New Match Set (#${drillRound})`
                : `New 15-Word Round (#${drillRound})`}
            </button>
          </div>
        )}

        {/* Topic, Difficulty, Shuffle & Timed Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          {availableTopics.length > 0 && (
            <select
              aria-label="Filter by topic"
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setQuestionIdx(0);
                setShowReport(false);
                resetQuestionState();
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">All Topics</option>
              {availableTopics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by difficulty"
            value={difficultyFilter}
            onChange={(e) => {
              setDifficultyFilter(e.target.value as 'ALL' | 'Easy' | 'Standard' | 'Challenge');
              setQuestionIdx(0);
              setShowReport(false);
              resetQuestionState();
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="ALL">All Difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Standard">Standard</option>
            <option value="Challenge">Challenge</option>
          </select>

          <button
            type="button"
            onClick={() => setRandomized((r) => !r)}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${
              randomized
                ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488]'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            Random Order: {randomized ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => {
              setTimedMode((t) => !t);
              setSecondsLeft(45);
            }}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${
              timedMode
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Timed Mode: {timedMode ? '45s / Q' : 'Off'}
          </button>
        </div>

        {/* 15 Exercise Modes Strip (Active Across All 15 Languages) */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(Object.keys(MODE_LABELS) as PracticeMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => resetSession(mode)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium border whitespace-nowrap ${
                scope === mode
                  ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488]'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-teal-400'
              }`}
            >
              {MODE_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      {/* END-OF-TEST REPORT SCREEN */}
      {showReport ? (
        <div className="max-w-3xl mx-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs font-medium text-[#0D9488]">
                Session Report · {lang.englishName} ({String(lastCompletedScope).toUpperCase()})
              </div>
              <h3 className="text-2xl font-semibold text-slate-900 dark:text-white mt-1">
                Final Score: {sessionCorrect} / {sessionTotal} ({reportPct}%)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {lastCompletedScope === 'placement'
                  ? `Recommended Level: ${reportPct >= 80 ? 'CEFR B1' : reportPct >= 55 ? 'CEFR A2' : 'CEFR A1'}`
                  : reportPct >= 60
                  ? 'Passed practice threshold (60%+). Practice assessment only — not an official CEFR certificate.'
                  : 'Below 60% threshold — review your missed answers below and retry.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetSession(scope)}
              className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Start New Session
            </button>
          </div>

          {/* Skill-Wise Breakdown */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Skill-Wise Breakdown
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {skillBreakdown.map(([skill, stats]) => {
                const pct = Math.round((stats.correct / stats.total) * 100);
                return (
                  <div
                    key={skill}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">{skill}</span>
                      <span className="tabular-nums text-slate-500">
                        {stats.correct}/{stats.total} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0D9488]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review Incorrect Answers */}
          {incorrectOutcomes.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Review Incorrect Answers ({incorrectOutcomes.length})
              </h4>
              <div className="space-y-2.5">
                {incorrectOutcomes.map((item, idx) => (
                  <div
                    key={`${item.questionId}-${idx}`}
                    className="p-4 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 text-xs space-y-1"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">{item.prompt}</div>
                    <div>
                      <span className="text-rose-600">Your answer: {item.userAnswer}</span>
                      {' · '}
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Correct: {item.correctAnswer}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{item.explanationEn}</div>
                    {isUrdu && (
                      <div className="font-urdu text-slate-700 dark:text-slate-200" dir="rtl">
                        {item.explanationUr}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Active Exercise Card */
        currentQ && (
          <div className="max-w-3xl mx-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#1D4ED8] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                <span>
                  {MODE_LABELS[currentQ.mode]} · CEFR {currentQ.cefrLevel} · {inferSkill(currentQ)} ·{' '}
                  {currentQ.difficulty ?? 'Standard'}
                </span>
                <div className="flex items-center gap-3">
                  {timedMode && (
                    <span
                      className={`font-semibold ${
                        secondsLeft <= 10 ? 'text-rose-600' : 'text-amber-600'
                      }`}
                    >
                      {secondsLeft}s remaining
                    </span>
                  )}
                  <span>
                    Question {questionIdx + 1} of {activeQuestions.length}
                  </span>
                </div>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0D9488] to-[#1D4ED8] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {currentQ.promptEn}
              </h3>
              {isUrdu && (
                <p className="text-sm font-urdu text-slate-600 dark:text-slate-300" dir="rtl">
                  {currentQ.promptUr}
                </p>
              )}
            </div>

            {currentQ.audioText && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    speakText(currentQ.audioText!, lang.speechLocale);
                    setPronAudioAck(true);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-medium flex items-center gap-2"
                >
                  <Volume2 className="w-4 h-4" />
                  Play Audio Clip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    speakText(currentQ.audioText!, lang.speechLocale, { rate: 0.7 });
                    setPronAudioAck(true);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Slow (0.7x)
                </button>
              </div>
            )}

            {/* Mode-Specific Interactive Controls */}
            {currentQ.mode === 'matching' && currentQ.pairs && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  {currentQ.pairs.map((p) => (
                    <button
                      key={p.left}
                      type="button"
                      disabled={submitted}
                      onClick={() => {
                        if (matchedPairs[p.left]) {
                          setMatchedPairs((prev) => {
                            const next = { ...prev };
                            delete next[p.left];
                            return next;
                          });
                        } else {
                          setPendingLeft(p.left);
                        }
                      }}
                      className={`w-full p-3 rounded-xl border text-left text-sm ${
                        pendingLeft === p.left
                          ? 'border-[#0D9488] bg-[#0D9488]/10'
                          : matchedPairs[p.left]
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {p.left}
                      {matchedPairs[p.left] && (
                        <span className="block text-xs text-emerald-600">
                          → {matchedPairs[p.left]} (click to clear)
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {shuffledRightValues.map((rightVal) => {
                    const alreadyUsed = Object.values(matchedPairs).includes(rightVal);
                    return (
                      <button
                        key={rightVal}
                        type="button"
                        disabled={submitted || alreadyUsed}
                        onClick={() => {
                          if (pendingLeft && !alreadyUsed) {
                            setMatchedPairs((prev) => ({ ...prev, [pendingLeft]: rightVal }));
                            setPendingLeft(null);
                          }
                        }}
                        className={`w-full p-3 rounded-xl border text-left text-sm transition-colors ${
                          alreadyUsed
                            ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 cursor-not-allowed'
                            : 'border-slate-200 dark:border-slate-700 hover:border-[#0D9488]'
                        }`}
                      >
                        {rightVal}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {currentQ.mode === 'sentence-order' && currentQ.orderedTokens && (
              <div className="space-y-4">
                <div className="min-h-[52px] p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                  {orderedIndices.length === 0 ? (
                    <span className="text-xs text-slate-400">Tap words below in order...</span>
                  ) : (
                    orderedIndices.map((tokIdx, pos) => (
                      <button
                        key={`${tokIdx}-${pos}`}
                        type="button"
                        disabled={submitted}
                        onClick={() =>
                          setOrderedIndices((prev) => prev.filter((_, p) => p !== pos))
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-medium"
                      >
                        {shuffledTokens[tokIdx]}
                      </button>
                    ))
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {shuffledTokens.map((tok, i) => {
                    const used = orderedIndices.includes(i);
                    return (
                      <button
                        key={`${tok}-${i}`}
                        type="button"
                        disabled={submitted || used}
                        onClick={() => setOrderedIndices((prev) => [...prev, i])}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                          used
                            ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 cursor-not-allowed'
                            : 'border-slate-200 dark:border-slate-700 hover:border-[#0D9488]'
                        }`}
                      >
                        {tok}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(currentQ.mode === 'translation' ||
              currentQ.mode === 'spelling' ||
              currentQ.mode === 'sentence-formation') && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={textInput}
                  disabled={submitted}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={`Type your ${lang.englishName} answer...`}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
                {SPECIAL_INPUT_CHARS[lang.id] && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500">Insert special letter:</span>
                    {SPECIAL_INPUT_CHARS[lang.id]!.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        disabled={submitted}
                        onClick={() => setTextInput((t) => t + ch)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {currentQ.mode === 'flashcards' && (
              <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                <div className="text-2xl font-semibold text-slate-900 dark:text-white">
                  {currentQ.targetText}
                </div>
                {flashRevealed ? (
                  <div className="text-base text-[#0D9488] font-medium">{currentQ.correctAnswer}</div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setFlashRevealed(true)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                  >
                    Flip Flashcard
                  </button>
                )}
              </div>
            )}

            {currentQ.options && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQ.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={submitted}
                    onClick={() => setSelectedOption(opt)}
                    className={`p-3.5 rounded-xl border text-left text-sm transition-colors ${
                      selectedOption === opt
                        ? 'border-[#0D9488] bg-[#0D9488]/10 font-medium'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}

            {submitted && (
              <div
                className={`p-4 rounded-xl border text-sm space-y-1 ${
                  isCorrect
                    ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                    : 'border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="font-semibold flex items-center gap-2">
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Correct!
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" />
                      Correct Answer: {currentQ.correctAnswer}
                    </>
                  )}
                </div>
                <p className="text-xs opacity-90">{currentQ.explanationEn}</p>
                {isUrdu && (
                  <p className="text-xs font-urdu opacity-90" dir="rtl">
                    {currentQ.explanationUr}
                  </p>
                )}
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={resetQuestionState}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Question
              </button>

              {!submitted ? (
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={evaluateAnswer}
                  className="px-5 py-2 rounded-lg bg-[#0F294A] disabled:opacity-40 text-white text-xs font-medium"
                >
                  Check Answer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={nextQuestion}
                  className="px-5 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-medium flex items-center gap-1.5"
                >
                  {questionIdx + 1 < activeQuestions.length ? 'Next Question' : 'Finish & View Report'}
                  <Award className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
};
