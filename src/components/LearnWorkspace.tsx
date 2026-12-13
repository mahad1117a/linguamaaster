import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Headphones,
  ListMusic,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import {
  getAlphabetForLanguage,
  getDialoguesForLanguage,
  getGrammarForLanguage,
  getReadingForLanguage,
  getSmartConnectionsForLanguage,
  getWritingForLanguage,
} from '../data/curriculumIndex';
import { getLanguageMeta } from '../data/languages';
import {
  getPhrasebookForLanguage,
  PHRASE_CATEGORIES,
  type PhraseCategory,
  type SurvivalPhrase,
} from '../data/phrasebookData';
import { useLanguageVocabulary } from '../data/vocabLoader';
import type {
  AlphabetCharacter,
  GrammarTopic,
  LastLessonBookmark,
  MistakeRecord,
  ReadingWordGloss,
  UserProfile,
  WordRelationshipType,
} from '../types/academy';
import {
  checkSpeechRecognitionSupport,
  inspectTTSCapability,
  pauseSpeaking,
  resumeSpeaking,
  speakText,
  stopSpeaking,
  type VoiceCapabilityReport,
} from '../utils/speechEngine';

interface LearnWorkspaceProps {
  profile: UserProfile;
  initialSubTab?: string;
  mistakes?: MistakeRecord[];
  onCompleteLesson: (lessonId: string, kind: 'lesson' | 'grammar' | 'reading' | 'writing') => void;
  onRecordMistake: (mistake: Omit<MistakeRecord, 'id' | 'recordedAt'>) => void;
  onSaveDifficultWord: (word: string) => void;
  onLogStudyMinutes: (minutes: number) => void;
  onTrackLastLesson?: (bookmark: Omit<LastLessonBookmark, 'updatedAt'>) => void;
  onAddPhraseToRevision?: (phrase: SurvivalPhrase) => void;
}

const CONNECTION_LABELS: Record<WordRelationshipType, string> = {
  cognate: '1. Cognates',
  'similar-spelling': '2. Similar Spelling',
  'similar-pronunciation': '3. Similar Pronunciation',
  'false-friend': '4. False Friends',
  'word-family': '5. Word Families & Roots',
  affix: '6. Prefixes & Suffixes',
  compound: '7. Compound Words',
  'synonym-antonym': '8. Synonyms & Antonyms',
  confused: '9. Commonly Confused',
  loanword: '10. Loanwords',
};

export const LearnWorkspace: React.FC<LearnWorkspaceProps> = ({
  profile,
  initialSubTab = 'alphabet',
  mistakes = [],
  onCompleteLesson,
  onRecordMistake,
  onSaveDifficultWord,
  onLogStudyMinutes,
  onTrackLastLesson,
  onAddPhraseToRevision,
}) => {
  const [subTab, setSubTab] = useState<string>(initialSubTab);
  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  const lang = getLanguageMeta(profile.activeLanguageId);
  const isUrdu = profile.explanationLang === 'ur';
  const progress = profile.progressByLanguage?.[lang.id];

  // Audio controls state
  const [playbackRate, setPlaybackRate] = useState<number>(0.95);
  const [voiceReport, setVoiceReport] = useState<VoiceCapabilityReport>(() =>
    inspectTTSCapability(lang.speechLocale)
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    const updateVoices = () => setVoiceReport(inspectTTSCapability(lang.speechLocale));
    updateVoices();
    const synth =
      typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
    let fallbackTimer: number | undefined;
    if (synth) {
      if (typeof synth.addEventListener === 'function') {
        synth.addEventListener('voiceschanged', updateVoices);
      } else {
        synth.onvoiceschanged = updateVoices;
      }
      // Safari sometimes resolves getVoices() slightly after mount without firing immediately
      fallbackTimer = window.setTimeout(updateVoices, 350);
    }
    return () => {
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      if (synth) {
        if (typeof synth.removeEventListener === 'function') {
          synth.removeEventListener('voiceschanged', updateVoices);
        } else if (synth.onvoiceschanged === updateVoices) {
          synth.onvoiceschanged = null;
        }
      }
      stopSpeaking();
    };
  }, [lang.speechLocale]);

  const playAudio = (
    text: string,
    slow = false,
    onDone?: () => void,
    preserveTanween = false
  ) => {
    setIsSpeaking(true);
    speakText(text, lang.speechLocale, {
      rate: slow ? 0.7 : playbackRate,
      voiceName: voiceReport.activeVoiceName,
      preserveTanween,
      onEnd: () => {
        setIsSpeaking(false);
        onDone?.();
      },
    });
  };

  const getCharWordAudio = (ch: AlphabetCharacter) =>
    ch.audioText ?? ch.exampleWord.split('/')[0]?.replace(/\s*\([^)]*\)/g, '').trim() ?? ch.exampleWord;

  const getCharLetterAudio = (ch: AlphabetCharacter) =>
    ch.letterAudioText ?? ch.char.split('/')[0]?.split(' ')[0]?.trim() ?? ch.char;

  // --- Alphabet & Pronunciation State ---
  const alphabet = useMemo(() => getAlphabetForLanguage(lang.id), [lang.id]);
  const [selectedCharIdx, setSelectedCharIdx] = useState(0);
  const [selectedHarakaIdx, setSelectedHarakaIdx] = useState(0);
  const [alphabetQuizMode, setAlphabetQuizMode] = useState(false);
  const [alphaQuizTarget, setAlphaQuizTarget] = useState<AlphabetCharacter | null>(null);
  const [alphaQuizOptions, setAlphaQuizOptions] = useState<AlphabetCharacter[]>([]);
  const [alphaQuizFeedback, setAlphaQuizFeedback] = useState<string | null>(null);
  const [alphabetCompleted, setAlphabetCompleted] = useState(false);

  const ARABIC_HARAKAT = [
    { id: 'fatha', mark: '\u064E', label: 'Fatha (ـَ)', sound: 'a', noteEn: 'Short "a" vowel above letter', noteUr: 'حرف کے اوپر ہلکی "ا" کی آواز' },
    { id: 'kasra', mark: '\u0650', label: 'Kasra (ـِ)', sound: 'i', noteEn: 'Short "i / e" vowel below letter', noteUr: 'حرف کے نیچے "اِ" کی آواز' },
    { id: 'damma', mark: '\u064F', label: 'Damma (ـُ)', sound: 'u', noteEn: 'Short "u / oo" vowel above letter', noteUr: 'حرف کے اوپر گول "اُ" کی آواز' },
    { id: 'sukun', mark: '\u0652', label: 'Sukun (ـْ)', sound: '—', noteEn: 'Consonant stop (no following vowel)', noteUr: 'بغیر حرکت کے ساکن آواز' },
    { id: 'shadda', mark: '\u0651\u064E', label: 'Shadda (ـَّ)', sound: 'double + a', noteEn: 'Geminated / doubled consonant + a', noteUr: 'حرف کو دوگنا زور سے پڑھنا' },
    { id: 'tanwin-an', mark: '\u064B', label: 'Tanwin (ـً)', sound: '-an', noteEn: 'Noun ending "-an" sound', noteUr: 'لفظ کے آخر میں "اً" کی آواز' },
    { id: 'tanwin-un', mark: '\u064C', label: 'Tanwin (ـٌ)', sound: '-un', noteEn: 'Noun ending "-un" sound', noteUr: 'لفظ کے آخر میں "اٌ" کی آواز' },
  ] as const;
  const ARABIC_NON_CONNECTORS = new Set(['ا', 'د', 'ذ', 'ر', 'ز', 'و', 'ء']);

  useEffect(() => {
    setSelectedCharIdx(0);
    setSelectedHarakaIdx(0);
    setAlphabetQuizMode(false);
    setAlphaQuizTarget(null);
    setAlphaQuizOptions([]);
    setAlphaQuizFeedback(null);
  }, [lang.id]);

  const activeChar = alphabet[selectedCharIdx] ?? alphabet[0];

  const startAlphabetQuiz = () => {
    if (alphabet.length === 0) return;
    const pick = alphabet[Math.floor(Math.random() * alphabet.length)];
    const distractors = alphabet.filter((item) => item.id !== pick.id);
    for (let i = distractors.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [distractors[i], distractors[j]] = [distractors[j], distractors[i]];
    }
    const options = [pick, ...distractors.slice(0, Math.min(5, distractors.length))];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    setAlphaQuizTarget(pick);
    setAlphaQuizOptions(options);
    setAlphabetQuizMode(true);
    setAlphaQuizFeedback(null);
    playAudio(getCharLetterAudio(pick));
  };

  // --- Smart Connections State ---
  const connections = useMemo(() => getSmartConnectionsForLanguage(lang.id), [lang.id]);
  const [connFilter, setConnFilter] = useState<WordRelationshipType | 'all'>('all');
  const filteredConnections =
    connFilter === 'all' ? connections : connections.filter((c) => c.type === connFilter);

  // --- Grammar Academy State ---
  const grammarTopics = useMemo(() => getGrammarForLanguage(lang.id), [lang.id]);
  const [grammarIdx, setGrammarIdx] = useState(0);
  const [grammarAnswer, setGrammarAnswer] = useState<Record<string, string>>({});
  const [grammarViewMode, setGrammarViewMode] = useState<'en' | 'ur' | 'side-by-side'>(() =>
    profile.explanationLang === 'ur' ? 'side-by-side' : 'en'
  );
  const activeGrammar: GrammarTopic | undefined = grammarTopics[grammarIdx] ?? grammarTopics[0];

  useEffect(() => {
    setGrammarViewMode(profile.explanationLang === 'ur' ? 'side-by-side' : 'en');
  }, [profile.explanationLang]);

  useEffect(() => {
    setGrammarIdx(0);
    setGrammarAnswer({});
  }, [lang.id]);

  // --- Reading, Dialogues & Writing Academy State ---
  const passages = useMemo(() => getReadingForLanguage(lang.id), [lang.id]);
  const dialogues = useMemo(() => getDialoguesForLanguage(lang.id), [lang.id]);
  const [readingView, setReadingView] = useState<'passages' | 'dialogues'>('passages');
  const [dialogueIdx, setDialogueIdx] = useState(0);
  const [passageIdx, setPassageIdx] = useState(0);
  const [selectedGloss, setSelectedGloss] = useState<{
    word: string;
    gloss: ReadingWordGloss;
  } | null>(null);
  const [readingAnswer, setReadingAnswer] = useState<string | null>(null);
  const [showPassageTranslation, setShowPassageTranslation] = useState(false);
  const activePassage = passages[passageIdx] ?? passages[0];
  const activeDialogue = dialogues[dialogueIdx] ?? dialogues[0];

  const writingPrompts = useMemo(() => getWritingForLanguage(lang.id), [lang.id]);
  const [writingIdx, setWritingIdx] = useState(0);
  const [writingInput, setWritingInput] = useState('');
  const [writingCheckResult, setWritingCheckResult] = useState<{
    matched: string[];
    missing: string[];
  } | null>(null);
  const activeWriting = writingPrompts[writingIdx] ?? writingPrompts[0];

  useEffect(() => {
    setPassageIdx(0);
    setDialogueIdx(0);
    setReadingView('passages');
    setSelectedGloss(null);
    setReadingAnswer(null);
    setWritingIdx(0);
    setWritingInput('');
    setWritingCheckResult(null);
  }, [lang.id]);

  // Emit resume bookmark when navigating inside LearnWorkspace
  useEffect(() => {
    if (!onTrackLastLesson) return;
    if (subTab === 'alphabet' && activeChar) {
      onTrackLastLesson({
        tab: 'learn',
        subTab: 'alphabet',
        itemId: activeChar.id,
        title: `${lang.englishName} Alphabet (${activeChar.char})`,
      });
    } else if (subTab === 'grammar' && activeGrammar) {
      onTrackLastLesson({
        tab: 'learn',
        subTab: 'grammar',
        itemId: activeGrammar.id,
        title: activeGrammar.title,
      });
    } else if (subTab === 'reading' && activePassage) {
      onTrackLastLesson({
        tab: 'learn',
        subTab: 'reading',
        itemId: activePassage.id,
        title: activePassage.title,
      });
    } else if (subTab === 'writing' && activeWriting) {
      onTrackLastLesson({
        tab: 'learn',
        subTab: 'writing',
        itemId: activeWriting.id,
        title: activeWriting.title,
      });
    } else if (subTab === 'connections') {
      onTrackLastLesson({
        tab: 'learn',
        subTab: 'connections',
        title: `${lang.englishName} Smart Connections`,
      });
    } else if (subTab === 'speaking') {
      onTrackLastLesson({
        tab: 'learn',
        subTab: 'speaking',
        title: `${lang.englishName} Speaking Lab`,
      });
    } else if (subTab === 'phrasebook') {
      onTrackLastLesson({
        tab: 'learn',
        subTab: 'phrasebook',
        title: `${lang.englishName} Survival Phrasebook`,
      });
    }
  }, [subTab, lang.englishName, activeChar, activeGrammar, activePassage, activeWriting, onTrackLastLesson]);

  // --- Survival Phrasebook & Dialogue Playback State ---
  const phrasebook = useMemo(() => getPhrasebookForLanguage(lang.id), [lang.id]);
  const [phraseCategory, setPhraseCategory] = useState<'ALL' | PhraseCategory>('ALL');
  const [savedPhraseIds, setSavedPhraseIds] = useState<Set<string>>(() => new Set());
  const [dialoguePlayIdx, setDialoguePlayIdx] = useState<number | null>(null);
  const dialogueCancelRef = useRef(false);

  const filteredPhrases = useMemo(
    () =>
      phraseCategory === 'ALL'
        ? phrasebook
        : phrasebook.filter((p) => p.category === phraseCategory),
    [phrasebook, phraseCategory]
  );

  // --- Speaking & Listening Lab State ---
  const { vocabulary: langVocab } = useLanguageVocabulary(lang.id);
  const [speakingPhraseIdx, setSpeakingPhraseIdx] = useState(0);

  useEffect(() => {
    setConnFilter('all');
    setPhraseCategory('ALL');
    setDialoguePlayIdx(null);
    dialogueCancelRef.current = true;
    setSpeakingPhraseIdx(0);
    setRecordedUrl(null);
    setMicError(null);
    setSelfRating(null);
    setRecognizedText(null);
    setPlaylistActive(false);
    setRepeatLoopActive(false);
    setAudioDrillIdx(0);
    setAudioDrillAnswer(null);
    stopSpeaking();
  }, [lang.id]);

  const speakingPhrases =
    lang.id === 'de'
      ? [
          { text: 'Guten Tag, mein Name ist Tariq.', syllables: 'Gu·ten Tag, mein Na·me ist Ta·riq', ipa: '/ˈɡuːtn̩ taːk/' },
          { text: 'Ich möchte einen Termin vereinbaren.', syllables: 'Ich möch·te ei·nen Ter·min ver·ein·ba·ren', ipa: '/ˈmœçtə ... tɛʁˈmiːn/' },
          { text: 'Entschuldigung, wo ist der Bahnhof?', syllables: 'Ent·schul·di·gung, wo ist der Bahn·hof?', ipa: '/ɛntˈʃʊldɪɡʊŋ/' },
        ]
      : [
          ...phrasebook.slice(0, 4).map((p) => ({
            text: p.phrase,
            syllables: p.pronunciation,
            ipa: p.meaningEn,
          })),
          ...langVocab.slice(0, 2).map((v) => ({
            text: v.exampleSentence || v.word,
            syllables: v.word,
            ipa: v.ipa,
          })),
        ];
  const activeSpeakingPhrase = speakingPhrases[speakingPhraseIdx] ?? speakingPhrases[0];
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [selfRating, setSelfRating] = useState<number | null>(null);
  const [recognizedText, setRecognizedText] = useState<string | null>(null);
  const [sttFallbackGuide, setSttFallbackGuide] = useState<boolean>(false);
  const [playlistActive, setPlaylistActive] = useState(false);
  const [repeatLoopActive, setRepeatLoopActive] = useState(false);
  const [loopSpeakingEnabled, setLoopSpeakingEnabled] = useState(false);
  const loopSpeakingRef = useRef(false);
  const [audioDrillIdx, setAudioDrillIdx] = useState(0);
  const [audioDrillAnswer, setAudioDrillAnswer] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecSupport = useMemo(() => checkSpeechRecognitionSupport(), []);

  const listeningMistakes = useMemo(
    () =>
      mistakes.filter(
        (m) =>
          m.languageId === lang.id &&
          (m.source.toLowerCase().includes('listening') || m.source.toLowerCase().includes('audio'))
      ),
    [mistakes, lang.id]
  );

  const audioDrillTarget = langVocab[audioDrillIdx % Math.max(1, langVocab.length)];
  const audioDrillOptions = useMemo(() => {
    if (!audioDrillTarget) return [];
    const seen = new Set<string>([audioDrillTarget.meaningEn.toLowerCase()]);
    const others: string[] = [];
    for (const v of langVocab) {
      if (v.id === audioDrillTarget.id) continue;
      const norm = v.meaningEn.toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        others.push(v.meaningEn);
      }
      if (others.length >= 3) break;
    }
    return [audioDrillTarget.meaningEn, ...others].sort();
  }, [langVocab, audioDrillTarget]);

  const startRecording = async () => {
    setMicError(null);
    setRecordedUrl(null);
    setRecognizedText(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError('Microphone access was denied or unavailable on this device.');
    }
  };

  const stopRecording = () => {
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      // Ignore stop errors if recorder already inactive
    }
    setIsRecording(false);
  };

  const runBrowserRecognition = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        start: () => void;
      };
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = lang.speechLocale;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
        setRecognizedText(transcript || '(No speech captured)');
      };
      rec.onerror = () => {
        setSttFallbackGuide(true);
        setRecognizedText(
          'Browser speech recognition could not complete (may require online service). Switched to Listen & Self-Compare phonetic guide.'
        );
      };
      rec.start();
    } catch {
      setSttFallbackGuide(true);
      setRecognizedText(
        'Browser speech recognition could not start. Use Listen & Self-Compare phonetic guide.'
      );
    }
  };

  const playPlaylistFrom = (startIndex: number) => {
    const item = speakingPhrases[startIndex];
    if (!item) {
      setPlaylistActive(false);
      return;
    }
    setSpeakingPhraseIdx(startIndex);
    setPlaylistActive(true);
    playAudio(item.text, false, () => {
      if (startIndex + 1 < speakingPhrases.length) {
        window.setTimeout(() => playPlaylistFrom(startIndex + 1), 600);
      } else {
        setPlaylistActive(false);
      }
    });
  };

  const toggleRepeatLoop = () => {
    if (!activeSpeakingPhrase) return;
    if (loopSpeakingEnabled || repeatLoopActive) {
      loopSpeakingRef.current = false;
      setLoopSpeakingEnabled(false);
      setRepeatLoopActive(false);
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    loopSpeakingRef.current = true;
    setLoopSpeakingEnabled(true);
    setRepeatLoopActive(true);
    const runLoop = () => {
      if (!loopSpeakingRef.current) {
        setRepeatLoopActive(false);
        return;
      }
      playAudio(activeSpeakingPhrase.text, true, () => {
        if (loopSpeakingRef.current) {
          window.setTimeout(runLoop, 700);
        } else {
          setRepeatLoopActive(false);
        }
      });
    };
    runLoop();
  };

  const checkWriting = () => {
    if (!activeWriting) return;
    const lower = writingInput.toLowerCase();
    const matched = activeWriting.expectedKeywords.filter((k) => lower.includes(k));
    const missing = activeWriting.expectedKeywords.filter((k) => !lower.includes(k));
    setWritingCheckResult({ matched, missing });
    if (missing.length === 0) {
      onCompleteLesson(activeWriting.id, 'writing');
      onLogStudyMinutes(5);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="sr-only">
        {lang.englishName} Learning Workspace — Alphabet, Grammar, Reading, Writing, Speaking &amp; Phrasebook
      </h1>

      {/* Sub-navigation & Audio Bar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
          {[
            { id: 'alphabet', label: 'Alphabet & Sounds' },
            { id: 'phrasebook', label: 'Survival Phrasebook' },
            { id: 'connections', label: 'Smart Connections' },
            { id: 'grammar', label: 'Grammar Academy' },
            { id: 'reading', label: 'Reading & Dialogues' },
            { id: 'writing', label: 'Writing Academy' },
            { id: 'speaking', label: 'Audio & Speaking Lab' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                subTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-[#0F294A] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <label className="flex items-center gap-2 shrink-0">
            <span>Speed:</span>
            <select
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              className="min-h-[44px] md:min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
            >
              <option value={0.65}>0.65x (Careful)</option>
              <option value={0.7}>0.7x (Slow)</option>
              <option value={0.85}>0.85x</option>
              <option value={0.95}>0.95x (Natural)</option>
              <option value={1.0}>1.0x (Standard)</option>
              <option value={1.15}>1.15x</option>
            </select>
          </label>
          <div
            aria-hidden={!isSpeaking}
            className={`flex items-center justify-end gap-1 h-7 min-w-[92px] shrink-0 transition-opacity duration-150 ${
              isSpeaking ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={pauseSpeaking}
              disabled={!isSpeaking}
              tabIndex={isSpeaking ? 0 : -1}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-transform active:scale-95"
              title="Pause TTS"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resumeSpeaking}
              disabled={!isSpeaking}
              tabIndex={isSpeaking ? 0 : -1}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-transform active:scale-95"
              title="Resume TTS"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setIsSpeaking(false);
                setPlaylistActive(false);
              }}
              disabled={!isSpeaking}
              tabIndex={isSpeaking ? 0 : -1}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-transform active:scale-95"
              title="Stop TTS"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Honest TTS Voice Status */}
      <div className="min-h-[20px] text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 px-1">
        <Volume2 className="w-3.5 h-3.5 shrink-0 text-[#0D9488]" />
        <span>
          Audio ({lang.speechLocale}): {voiceReport.statusMessage}
        </span>
      </div>

      {/* 1. ALPHABET & PRONUNCIATION FOUNDATION */}
      {subTab === 'alphabet' && activeChar && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">
                  {lang.englishName} Writing System
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tap any character to hear its sound and inspect articulation.
                </p>
              </div>
              <button
                type="button"
                onClick={startAlphabetQuiz}
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-transform active:scale-95"
              >
                Alphabet Test
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {alphabet.map((item, idx) => {
                const isTileSelected = selectedCharIdx === idx && !alphabetQuizMode;
                const isTilePlaying = isTileSelected && isSpeaking;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAlphabetQuizMode(false);
                      setSelectedCharIdx(idx);
                      playAudio(getCharLetterAudio(item));
                    }}
                    className={`relative min-h-[78px] p-3 rounded-xl border text-center flex flex-col items-center justify-center transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] ${
                      isTileSelected
                        ? 'border-transparent ring-2 ring-inset ring-[#0D9488] bg-[#0D9488]/10 text-[#0F294A] dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-2 right-2 w-2 h-2 rounded-full bg-[#0D9488] transition-opacity duration-150 ${
                        isTilePlaying ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    <div
                      className={`text-xl font-semibold leading-none ${lang.rtl ? 'font-arabic' : ''}`}
                      dir={lang.rtl ? 'rtl' : 'ltr'}
                    >
                      {item.char}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate w-full mt-1.5">
                      {item.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 min-h-[540px] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#0D9488] rounded-2xl p-6 space-y-6">
            {alphabetQuizMode && alphaQuizTarget ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Interactive Alphabet Recognition Test
                  </h3>
                  <button
                    type="button"
                    onClick={() => setAlphabetQuizMode(false)}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Exit test
                  </button>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Listen to the pronunciation and select the matching letter or character:
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => playAudio(getCharLetterAudio(alphaQuizTarget))}
                    className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-sm font-medium flex items-center gap-2"
                  >
                    <Volume2 className="w-4 h-4" />
                    Replay Sound
                  </button>
                  <button
                    type="button"
                    onClick={() => playAudio(getCharLetterAudio(alphaQuizTarget), true)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Slow (0.7x)
                  </button>
                  <button
                    type="button"
                    onClick={startAlphabetQuiz}
                    className="px-3 py-2 rounded-lg border border-[#0D9488] text-[#0D9488] text-xs font-medium"
                  >
                    Next Character
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(alphaQuizOptions.length > 0 ? alphaQuizOptions : alphabet.slice(0, 6)).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === alphaQuizTarget.id) {
                          setAlphaQuizFeedback(`Correct! ${opt.char} (${opt.name}) → ${opt.exampleWord}`);
                          setAlphabetCompleted(true);
                          onCompleteLesson(`alpha-${lang.id}`, 'lesson');
                        } else {
                          setAlphaQuizFeedback(
                            `Not quite — you tapped ${opt.char}. Hint: ${alphaQuizTarget.pronunciation}`
                          );
                        }
                      }}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-center"
                    >
                      <div className="text-2xl font-semibold">{opt.char}</div>
                      <div className="text-xs text-slate-500 mt-1">{opt.name}</div>
                    </button>
                  ))}
                </div>

                {alphaQuizFeedback && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
                    {alphaQuizFeedback}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 min-h-[104px] border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-5">
                    <div
                      className={`w-20 h-20 shrink-0 rounded-2xl bg-gradient-to-br from-[#0F294A] to-[#0D9488] text-white flex items-center justify-center text-3xl font-semibold shadow-sm ${
                        lang.rtl ? 'font-arabic' : ''
                      }`}
                      dir={lang.rtl ? 'rtl' : 'ltr'}
                    >
                      {activeChar.char}
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {activeChar.category} · IPA <span className="font-mono">{activeChar.ipa}</span>
                        {lang.id === 'ar' && (
                          <>
                            {' · '}
                            <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                              {ARABIC_NON_CONNECTORS.has(activeChar.char)
                                ? 'Right-joining only (Non-connector)'
                                : 'Joins both sides'}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
                        {activeChar.name}
                      </h3>
                      <div className="text-sm text-[#0D9488] font-medium mt-0.5">
                        Sound guide: {activeChar.pronunciation}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => playAudio(getCharLetterAudio(activeChar))}
                      className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-medium flex items-center gap-1.5 transition-[background-color,transform] active:scale-[0.97]"
                    >
                      <Volume2 className="w-4 h-4 shrink-0" />
                      Letter Sound
                    </button>
                    <button
                      type="button"
                      onClick={() => playAudio(getCharLetterAudio(activeChar), true)}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium transition-transform active:scale-[0.97]"
                    >
                      Slow (0.7x)
                    </button>
                  </div>
                </div>

                {activeChar.arabicForms && (
                  <div className="grid grid-cols-4 gap-3 text-center">
                    {(
                      [
                        ['Isolated', activeChar.arabicForms.isolated],
                        ['Initial', activeChar.arabicForms.initial],
                        ['Medial', activeChar.arabicForms.medial],
                        ['Final', activeChar.arabicForms.final],
                      ] as const
                    ).map(([label, glyph]) => (
                      <div
                        key={label}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50"
                      >
                        <div className="text-xs text-slate-500">{label}</div>
                        <div className="text-2xl font-arabic mt-1 text-[#0F294A] dark:text-teal-300" dir="rtl">
                          {glyph}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {lang.id === 'ar' && (() => {
                  const baseGlyph = activeChar.char.trim();
                  const haraka = ARABIC_HARAKAT[selectedHarakaIdx] ?? ARABIC_HARAKAT[0];
                  const combinedSyllable = `${baseGlyph}${haraka.mark}`;
                  return (
                    <div className="p-4 rounded-xl bg-gradient-to-br from-teal-50 via-sky-50 to-indigo-50 dark:from-teal-950/30 dark:via-slate-900 dark:to-indigo-950/30 border border-teal-200 dark:border-teal-800/70 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                            Arabic Harakat &amp; Tashkeel Syllable Builder
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            Combine {activeChar.name} with vowel marks to hear how its sound changes:
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className="text-3xl font-arabic px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-[#0F294A] dark:text-white"
                            dir="rtl"
                          >
                            {combinedSyllable}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              playAudio(combinedSyllable, false, undefined, haraka.id.startsWith('tanwin'))
                            }
                            className="px-3 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173B69] text-white text-xs font-medium flex items-center gap-1.5"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            Speak Syllable
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {ARABIC_HARAKAT.map((h, idx) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              setSelectedHarakaIdx(idx);
                              playAudio(`${baseGlyph}${h.mark}`, false, undefined, h.id.startsWith('tanwin'));
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              selectedHarakaIdx === idx
                                ? 'bg-[#0D9488] text-white border-[#0D9488]'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-400'
                            }`}
                          >
                            {h.label}
                          </button>
                        ))}
                      </div>

                      <div className="text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Sound value: <strong className="text-[#0D9488]">{haraka.sound}</strong> · {haraka.noteEn}
                        </span>
                        {isUrdu && (
                          <span className="font-urdu" dir="rtl">
                            {haraka.noteUr}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-4 text-sm">
                  <div className="min-h-[68px]">
                    <div className="font-semibold text-slate-900 dark:text-white">Explanation</div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      {activeChar.explanationEn}
                    </p>
                    {isUrdu && (
                      <p className="mt-1.5 text-slate-700 dark:text-slate-200 font-urdu" dir="rtl">
                        {activeChar.explanationUr}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div className="min-h-[88px] p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Mouth &amp; Tongue Position
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {activeChar.mouthGuideEn}
                      </p>
                      {isUrdu && (
                        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 font-urdu" dir="rtl">
                          {activeChar.mouthGuideUr}
                        </p>
                      )}
                    </div>
                    <div className="min-h-[88px] p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Common Mistake to Avoid
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {activeChar.commonMistakeEn}
                      </p>
                      {isUrdu && (
                        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 font-urdu" dir="rtl">
                          {activeChar.commonMistakeUr}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="min-h-[76px] p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">Example Word</div>
                      <div className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                        {activeChar.exampleWord} — {activeChar.exampleMeaningEn}
                      </div>
                      {isUrdu && (
                        <div className="text-sm text-slate-600 dark:text-slate-300 font-urdu" dir="rtl">
                          {activeChar.exampleMeaningUr}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => playAudio(getCharWordAudio(activeChar))}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium shrink-0 transition-transform active:scale-[0.97]"
                    >
                      Hear Word
                    </button>
                  </div>
                </div>

                {/* Manual Previous / Next / Complete Navigation (Never auto-advances) */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={selectedCharIdx === 0}
                    onClick={() => setSelectedCharIdx((i) => Math.max(0, i - 1))}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous Letter
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAlphabetCompleted(true);
                        onCompleteLesson(`alpha-${lang.id}`, 'lesson');
                        onLogStudyMinutes(4);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-[#0D9488] text-[#0D9488] text-xs font-medium flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {alphabetCompleted || Boolean(progress?.completedLessons?.includes(`alpha-${lang.id}`))
                        ? 'Lesson Completed'
                        : 'Mark Lesson Complete'}
                    </button>
                    <button
                      type="button"
                      disabled={selectedCharIdx >= alphabet.length - 1}
                      onClick={() => setSelectedCharIdx((i) => Math.min(alphabet.length - 1, i + 1))}
                      className="px-3.5 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium disabled:opacity-40 flex items-center gap-1.5"
                    >
                      Next Letter
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2. SMART VOCABULARY CONNECTIONS */}
      {subTab === 'connections' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Smart Vocabulary Connections — {lang.englishName}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Accelerate memory using verified linguistic relationships—cognates, false friends, word families, affixes, and compounds—without misleading false pairings.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setConnFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  connFilter === 'all'
                    ? 'bg-[#0F294A] text-white border-[#0F294A]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                All 10 Connection Types
              </button>
              {(Object.keys(CONNECTION_LABELS) as WordRelationshipType[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setConnFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    connFilter === key
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {CONNECTION_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          {filteredConnections.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
              No Smart Vocabulary Connections match this category filter in {lang.englishName}. Switch to &ldquo;All Types&rdquo; to view all connections.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredConnections.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#0D9488] font-medium">
                        {CONNECTION_LABELS[entry.type]} · {entry.wordType}
                      </div>
                      <h3 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                        {entry.targetWord} ↔ {entry.englishAnchor}
                      </h3>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">
                        {entry.ipa} · &ldquo;{entry.pronunciation}&rdquo;
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => playAudio(entry.targetWord)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]"
                      title="Play pronunciation"
                    >
                      <Volume2 className="w-4 h-4 text-[#0D9488]" />
                    </button>
                  </div>

                  <div className="text-sm text-slate-700 dark:text-slate-200">
                    <span className="font-medium">Meaning:</span> {entry.meaningEn}
                    {entry.genderOrPlural && (
                      <span className="text-slate-500"> · {entry.genderOrPlural}</span>
                    )}
                  </div>
                  {isUrdu && (
                    <div className="text-sm text-slate-700 dark:text-slate-200 font-urdu" dir="rtl">
                      {entry.meaningUr}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                    <div className="font-medium text-slate-900 dark:text-white flex items-center justify-between gap-2">
                      <span>{entry.exampleSentence}</span>
                      <button
                        type="button"
                        onClick={() => playAudio(entry.exampleSentence)}
                        className="text-[#0D9488] hover:underline shrink-0"
                      >
                        Listen
                      </button>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">{entry.exampleTranslationEn}</div>
                    {isUrdu && (
                      <div className="text-slate-600 dark:text-slate-300 font-urdu" dir="rtl">
                        {entry.exampleTranslationUr}
                      </div>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Key Difference: </span>
                      {entry.differenceNoteEn}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Memory Tip: </span>
                      {entry.memoryTipEn}
                    </div>
                    {isUrdu && (
                      <div className="font-urdu text-slate-700 dark:text-slate-300" dir="rtl">
                        {entry.differenceNoteUr}
                      </div>
                    )}
                    {entry.relatedWords.length > 0 && (
                      <div className="pt-1 text-slate-500">
                        Related: {entry.relatedWords.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. COMPLETE GRAMMAR ACADEMY */}
      {subTab === 'grammar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              {lang.englishName} Grammar Curriculum
            </h2>
            {grammarTopics.length === 0 ? (
              <p className="text-xs text-slate-500">
                Grammar modules for {lang.englishName} can also be expanded anytime via Pack Manager.
              </p>
            ) : (
              <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                {grammarTopics.map((topic, idx) => {
                  const done = Boolean(progress?.completedGrammar?.includes(topic.id));
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => setGrammarIdx(idx)}
                      className={`w-full p-3.5 rounded-xl border text-left transition-colors ${
                        grammarIdx === idx
                          ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs text-slate-500 flex items-center justify-between">
                        <span>
                          {topic.cefrLevel} · Topic {topic.order}
                        </span>
                        {done && <span className="text-emerald-600 font-medium">Completed</span>}
                      </div>
                      <div className="font-medium text-sm text-slate-900 dark:text-white mt-0.5">
                        {topic.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeGrammar && (
            <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
              {/* 1. Header & 2. Bilingual Explanation Toggle */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#0D9488]/10 text-[#0D9488] text-xs font-semibold">
                    CEFR {activeGrammar.cefrLevel} · Lesson {activeGrammar.order}
                  </span>
                  <h3 className="text-2xl font-semibold text-slate-900 dark:text-white mt-1.5">
                    {activeGrammar.title}
                  </h3>
                  {grammarViewMode !== 'en' && (
                    <div
                      className="text-base text-slate-700 dark:text-slate-200 font-urdu mt-1"
                      dir="rtl"
                      lang="ur"
                    >
                      {activeGrammar.titleUr}
                    </div>
                  )}
                </div>

                {/* Bilingual Explanation Toggle */}
                <div
                  role="group"
                  aria-label="Grammar explanation language mode"
                  className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg text-xs"
                >
                  {[
                    { id: 'en' as const, label: 'English' },
                    { id: 'ur' as const, label: 'اردو (RTL)' },
                    { id: 'side-by-side' as const, label: 'Side-by-Side' },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setGrammarViewMode(mode.id)}
                      className={`min-h-[44px] md:min-h-[32px] px-2.5 py-1 rounded-md font-medium transition-colors ${
                        grammarViewMode === mode.id
                          ? 'bg-[#0F294A] text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Core Rule Box & Structure Formula */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-sm">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Core Rule &amp; Structure Formula
                </div>
                <div
                  className={
                    grammarViewMode === 'side-by-side'
                      ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                      : 'space-y-2'
                  }
                >
                  {grammarViewMode !== 'ur' && (
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeGrammar.explanationEn}
                    </p>
                  )}
                  {grammarViewMode !== 'en' && (
                    <p
                      className="text-slate-700 dark:text-slate-200 font-urdu leading-relaxed"
                      dir="rtl"
                      lang="ur"
                    >
                      {activeGrammar.explanationUr}
                    </p>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 font-mono text-xs text-[#0D9488]">
                  Formula / Pattern: {activeGrammar.structurePattern}
                </div>
              </div>

              {activeGrammar.tables.map((tbl) => (
                <div key={tbl.title} className="space-y-2">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{tbl.title}</div>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-start text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                        <tr>
                          {tbl.headers.map((h) => (
                            <th key={h} className="px-4 py-2.5 font-semibold text-start">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {tbl.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-4 py-2.5 text-slate-700 dark:text-slate-200">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              {/* 4. Contextual Examples with Audio & Word-by-Word Tap */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Contextual Examples (Positive, Negative &amp; Question Forms)
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Tap any individual word to hear it clearly
                  </span>
                </div>
                {activeGrammar.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1" dir={lang.rtl ? 'rtl' : 'ltr'}>
                        <strong className="text-emerald-700 dark:text-emerald-400 me-1">
                          Positive:
                        </strong>
                        {ex.positive.split(/\s+/).map((tok, tIdx) => (
                          <button
                            key={tIdx}
                            type="button"
                            onClick={() => playAudio(tok)}
                            className="px-1 py-0.5 rounded hover:bg-[#0D9488]/10 hover:text-[#0D9488] transition-colors"
                            title={`Hear "${tok}"`}
                          >
                            {tok}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => playAudio(ex.positive)}
                          className="min-h-[36px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs text-[#0D9488] hover:border-[#0D9488]"
                        >
                          Listen
                        </button>
                        <button
                          type="button"
                          onClick={() => playAudio(ex.positive, true)}
                          className="min-h-[36px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                        >
                          Slow (0.7x)
                        </button>
                      </div>
                    </div>
                    <div>
                      <strong className="text-rose-700 dark:text-rose-400">Negative:</strong>{' '}
                      <span dir={lang.rtl ? 'rtl' : 'ltr'}>{ex.negative}</span>
                    </div>
                    <div>
                      <strong className="text-[#1D4ED8] dark:text-blue-400">Question:</strong>{' '}
                      <span dir={lang.rtl ? 'rtl' : 'ltr'}>{ex.question}</span>
                    </div>
                    {grammarViewMode !== 'ur' && (
                      <div className="text-xs text-slate-500 pt-1">{ex.translationEn}</div>
                    )}
                    {grammarViewMode !== 'en' && (
                      <div
                        className="text-xs text-slate-600 dark:text-slate-300 font-urdu"
                        dir="rtl"
                        lang="ur"
                      >
                        {ex.translationUr}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* 5. Exceptions & Common Mistakes Warning Callout */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Exceptions &amp; Edge Cases
                  </div>
                  {grammarViewMode !== 'ur' && (
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{activeGrammar.exceptionsEn}</p>
                  )}
                  {grammarViewMode !== 'en' && (
                    <p
                      className="mt-1 font-urdu text-slate-700 dark:text-slate-300"
                      dir="rtl"
                      lang="ur"
                    >
                      {activeGrammar.exceptionsUr}
                    </p>
                  )}
                </div>
                <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20">
                  <div className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Common Mistakes Warning
                  </div>
                  {grammarViewMode !== 'ur' && (
                    <p className="mt-1 text-amber-900/80 dark:text-amber-200/90">
                      {activeGrammar.commonMistakesEn}
                    </p>
                  )}
                  {grammarViewMode !== 'en' && (
                    <p
                      className="mt-1 font-urdu text-amber-900 dark:text-amber-200"
                      dir="rtl"
                      lang="ur"
                    >
                      {activeGrammar.commonMistakesUr}
                    </p>
                  )}
                </div>
              </div>

              {/* 6. Interactive Practice Mini-Quiz */}
              {activeGrammar.quiz.map((q) => {
                const chosen = grammarAnswer[q.id];
                const isCorrect = chosen === q.correctAnswer;
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Lesson Check: {q.promptEn}
                    </div>
                    {grammarViewMode !== 'en' && (
                      <div
                        className="text-xs font-urdu text-slate-600 dark:text-slate-300"
                        dir="rtl"
                        lang="ur"
                      >
                        {q.promptUr}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {(q.options ?? q.orderedTokens ?? []).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setGrammarAnswer((prev) => ({ ...prev, [q.id]: opt }));
                            if (opt === q.correctAnswer) {
                              onCompleteLesson(activeGrammar.id, 'grammar');
                              onLogStudyMinutes(5);
                            } else {
                              onRecordMistake({
                                languageId: lang.id,
                                source: `Grammar: ${activeGrammar.title}`,
                                prompt: q.promptEn,
                                userAnswer: opt,
                                correctAnswer: q.correctAnswer,
                                explanationEn: q.explanationEn,
                                explanationUr: q.explanationUr,
                              });
                            }
                          }}
                          className={`min-h-[44px] md:min-h-[36px] px-3.5 py-2 rounded-lg border text-xs font-medium ${
                            chosen === opt
                              ? opt === q.correctAnswer
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {chosen && (
                      <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        <div>
                          <span className="font-semibold">
                            {isCorrect ? 'Correct: ' : `Answer: ${q.correctAnswer} — `}
                          </span>
                          {q.explanationEn}
                        </div>
                        {grammarViewMode !== 'en' && q.explanationUr && (
                          <div className="font-urdu" dir="rtl" lang="ur">
                            {q.explanationUr}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. READING ACADEMY & REAL-LIFE DIALOGUES */}
      {subTab === 'reading' && (
        <div className="space-y-4">
          {dialogues.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReadingView('passages')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border ${
                  readingView === 'passages'
                    ? 'bg-[#0F294A] text-white border-[#0F294A]'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                Reading Passages ({passages.length})
              </button>
              <button
                type="button"
                onClick={() => setReadingView('dialogues')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 ${
                  readingView === 'dialogues'
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Real-Life Dialogues ({dialogues.length})
              </button>
            </div>
          )}

          {readingView === 'dialogues' && activeDialogue ? (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#0D9488] font-medium">
                    CEFR {activeDialogue.cefrLevel} · {activeDialogue.situation}
                  </div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                    {activeDialogue.title}
                  </h2>
                  {isUrdu && (
                    <div className="text-sm font-urdu text-slate-600 dark:text-slate-300" dir="rtl">
                      {activeDialogue.titleUr}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {dialoguePlayIdx === null ? (
                    <button
                      type="button"
                      onClick={() => {
                        dialogueCancelRef.current = false;
                        const playStep = (idx: number) => {
                          if (dialogueCancelRef.current) {
                            setDialoguePlayIdx(null);
                            return;
                          }
                          const ln = activeDialogue.lines[idx];
                          if (!ln) {
                            setDialoguePlayIdx(null);
                            onLogStudyMinutes(2);
                            return;
                          }
                          setDialoguePlayIdx(idx);
                          playAudio(ln.text, false, () => {
                            if (!dialogueCancelRef.current) {
                              window.setTimeout(() => playStep(idx + 1), 450);
                            }
                          });
                        };
                        playStep(0);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Play Full Dialogue
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        dialogueCancelRef.current = true;
                        stopSpeaking();
                        setIsSpeaking(false);
                        setDialoguePlayIdx(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Stop Dialogue
                    </button>
                  )}
                  {dialogues.map((d, idx) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        dialogueCancelRef.current = true;
                        stopSpeaking();
                        setDialoguePlayIdx(null);
                        setDialogueIdx(idx);
                      }}
                      className={`px-3 py-1 rounded text-xs border ${
                        dialogueIdx === idx
                          ? 'bg-[#0F294A] text-white border-[#0F294A]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d.situation}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {activeDialogue.lines.map((line, i) => (
                  <div
                    key={i}
                    className={`p-4 rounded-xl border space-y-1.5 transition-colors ${
                      dialoguePlayIdx === i
                        ? 'bg-teal-50/70 dark:bg-teal-950/30 border-[#0D9488]'
                        : 'bg-[#F8FAFC] dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0D9488]">{line.speaker}</span>
                      <button
                        type="button"
                        onClick={() => playAudio(line.text)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#0D9488]" />
                        Play Line
                      </button>
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {line.text}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {line.translationEn}
                    </div>
                    {isUrdu && (
                      <div className="text-xs font-urdu text-slate-600 dark:text-slate-300" dir="rtl">
                        {line.translationUr}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                {!activePassage ? (
                  <p className="text-sm text-slate-500">
                    No reading passages loaded for {lang.englishName} yet.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500">
                          CEFR {activePassage.cefrLevel} · {activePassage.category}
                        </div>
                        <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                          {activePassage.title}
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {passages.length > 1 &&
                          passages.map((p, idx) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setPassageIdx(idx);
                                setSelectedGloss(null);
                                setReadingAnswer(null);
                              }}
                              className={`px-2.5 py-1 rounded text-xs border ${
                                passageIdx === idx
                                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {p.cefrLevel}
                            </button>
                          ))}
                        <button
                          type="button"
                          onClick={() => playAudio(activePassage.text)}
                          className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-medium flex items-center gap-1.5"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Read Aloud
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tap any underlined vocabulary word below to see its English &amp; Urdu meaning, IPA, and grammar role.
                    </p>

                    <div
                      className={`p-5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-base leading-8 ${
                        lang.rtl ? 'font-arabic text-xl' : ''
                      }`}
                      dir={lang.rtl ? 'rtl' : 'ltr'}
                    >
                      {activePassage.text.split(/(\s+)/).map((token, idx) => {
                        const clean = token.replace(/[.,!?؛،]/g, '');
                        const gloss = activePassage.glossedWords[clean];
                        if (!gloss) return <span key={idx}>{token}</span>;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setSelectedGloss({ word: clean, gloss });
                              playAudio(clean);
                            }}
                            className="underline decoration-[#0D9488] decoration-2 underline-offset-4 font-medium text-[#0F294A] dark:text-[#5EEAD4] hover:bg-[#0D9488]/10 rounded px-0.5"
                          >
                            {token}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPassageTranslation((v) => !v)}
                      className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline"
                    >
                      {showPassageTranslation
                        ? 'Hide Full Translation'
                        : 'Show Full English & Urdu Translation'}
                    </button>

                    {showPassageTranslation && (
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm space-y-2">
                        <p className="text-slate-700 dark:text-slate-300">{activePassage.translationEn}</p>
                        <p className="text-slate-700 dark:text-slate-200 font-urdu" dir="rtl">
                          {activePassage.translationUr}
                        </p>
                      </div>
                    )}

                    {activePassage.questions.map((q) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          Comprehension: {q.promptEn}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {q.options?.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                setReadingAnswer(opt);
                                if (opt === q.correctAnswer) {
                                  onCompleteLesson(activePassage.id, 'reading');
                                  onLogStudyMinutes(4);
                                }
                              }}
                              className={`px-3.5 py-2 rounded-lg border text-xs font-medium ${
                                readingAnswer === opt
                                  ? opt === q.correctAnswer
                                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700'
                                    : 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                        {readingAnswer && (
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            {q.explanationEn}
                          </div>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </div>

              <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#0D9488]" />
                  Word Inspector
                </h3>
                {selectedGloss ? (
                  <div className="space-y-3 text-sm">
                    <div className="text-2xl font-semibold text-[#0F294A] dark:text-white">
                      {selectedGloss.word}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      {selectedGloss.gloss.ipa} · {selectedGloss.gloss.pos}
                    </div>
                    <div>
                      <span className="font-medium">English: </span>
                      {selectedGloss.gloss.meaningEn}
                    </div>
                    <div className="font-urdu" dir="rtl">
                      {selectedGloss.gloss.meaningUr}
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300">
                      Grammar note: {selectedGloss.gloss.grammarNote}
                    </div>
                    <button
                      type="button"
                      onClick={() => playAudio(selectedGloss.word)}
                      className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center justify-center gap-2"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Replay Pronunciation
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tap any underlined word in the reading passage to inspect its meaning, pronunciation, and grammatical role.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. WRITING ACADEMY */}
      {subTab === 'writing' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          {!activeWriting ? (
            <p className="text-sm text-slate-500">
              No writing prompts loaded for {lang.englishName} yet.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">
                    CEFR {activeWriting.cefrLevel} · {activeWriting.kind}
                  </div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                    {activeWriting.title}
                  </h2>
                </div>
                {writingPrompts.length > 1 && (
                  <div className="flex gap-2">
                    {writingPrompts.map((w, idx) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setWritingIdx(idx);
                          setWritingInput('');
                          setWritingCheckResult(null);
                        }}
                        className={`px-3 py-1 rounded text-xs border ${
                          writingIdx === idx
                            ? 'bg-[#0F294A] text-white border-[#0F294A]'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {w.cefrLevel}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300">{activeWriting.promptEn}</p>
              {isUrdu && (
                <p className="text-sm font-urdu text-slate-700 dark:text-slate-200" dir="rtl">
                  {activeWriting.promptUr}
                </p>
              )}

              <textarea
                rows={4}
                value={writingInput}
                onChange={(e) => setWritingInput(e.target.value)}
                dir={lang.rtl ? 'rtl' : 'ltr'}
                placeholder={activeWriting.starterText ?? 'Write your response here...'}
                className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={checkWriting}
                  className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium"
                >
                  Check with Predefined Key
                </button>
                <button
                  type="button"
                  onClick={() => setWritingInput(activeWriting.sampleSolution)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Show Model Solution
                </button>
              </div>

              {writingCheckResult && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                  <div>
                    <strong className="text-emerald-700 dark:text-emerald-400">Matched Elements: </strong>
                    {writingCheckResult.matched.length > 0
                      ? writingCheckResult.matched.join(', ')
                      : 'None yet'}
                  </div>
                  {writingCheckResult.missing.length > 0 && (
                    <div>
                      <strong className="text-amber-700 dark:text-amber-400">
                        Suggested Keywords to Include:{' '}
                      </strong>
                      {writingCheckResult.missing.join(', ')}
                    </div>
                  )}
                  <div className="text-slate-600 dark:text-slate-400">
                    Tip: {activeWriting.rubricNotesEn}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 6. AUDIO & SPEAKING LABORATORY */}
      {subTab === 'speaking' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Headphones className="w-5 h-5 text-[#0D9488]" />
                    Speaking &amp; Pronunciation Lab
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Listen to native pronunciation, loop Repeat-After-Me, record your voice, and compare side-by-side.
                  </p>
                </div>
                {speakingPhrases.length > 1 && (
                  <div className="flex gap-1.5">
                    {speakingPhrases.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSpeakingPhraseIdx(idx);
                          setSelfRating(null);
                        }}
                        className={`px-2.5 py-1 rounded text-xs border ${
                          speakingPhraseIdx === idx
                            ? 'bg-[#0F294A] text-white border-[#0F294A]'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        #{idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div
                  className="text-xl font-semibold text-slate-900 dark:text-white flex flex-wrap gap-1.5"
                  dir={lang.rtl ? 'rtl' : 'ltr'}
                >
                  {activeSpeakingPhrase.text.split(/\s+/).map((token, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => playAudio(token)}
                      className="px-1.5 py-0.5 rounded hover:bg-[#0D9488]/10 hover:text-[#0D9488] transition-colors"
                      title={`Tap to hear "${token}"`}
                    >
                      {token}
                    </button>
                  ))}
                </div>
                <div className="text-xs text-[#0D9488]">
                  Syllable breakdown: {activeSpeakingPhrase.syllables}
                </div>
                <div className="text-xs font-mono text-slate-500">IPA: {activeSpeakingPhrase.ipa}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => playAudio(activeSpeakingPhrase.text)}
                  className="min-h-[44px] md:min-h-[38px] px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-medium flex items-center gap-2"
                >
                  <Volume2 className="w-4 h-4" />
                  Play Native Reference
                </button>
                <button
                  type="button"
                  onClick={() => playAudio(activeSpeakingPhrase.text, true)}
                  className="min-h-[44px] md:min-h-[38px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Play Slow (0.7x)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    playlistActive
                      ? (stopSpeaking(), setPlaylistActive(false))
                      : playPlaylistFrom(0)
                  }
                  className="min-h-[44px] md:min-h-[38px] px-3.5 py-2 min-w-[146px] justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 transition-transform active:scale-[0.97]"
                >
                  <ListMusic className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400 shrink-0" />
                  <span>{playlistActive ? 'Stop Playlist' : 'Listening Playlist'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleRepeatLoop}
                  className={`min-h-[44px] md:min-h-[38px] px-3.5 py-2 min-w-[186px] justify-center rounded-lg border text-xs font-medium transition-transform active:scale-[0.97] ${
                    loopSpeakingEnabled
                      ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488]'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {loopSpeakingEnabled ? 'Stop Loop Repeat' : 'Loop Repeat-After-Me (0.7x)'}
                </button>
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="min-h-[44px] md:min-h-[38px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium flex items-center gap-2"
                  >
                    <Mic className="w-4 h-4" />
                    Record Yourself
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="min-h-[44px] md:min-h-[38px] px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium flex items-center gap-2"
                  >
                    <Square className="w-4 h-4" />
                    Stop Recording
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSaveDifficultWord(activeSpeakingPhrase.text)}
                  className="min-h-[44px] md:min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Save Difficult Phrase
                </button>
              </div>

              {micError && (
                <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{micError}</span>
                </div>
              )}

              {recordedUrl && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Your Recorded Pronunciation (Compare with Reference)
                  </div>
                  <audio controls src={recordedUrl} className="w-full h-9" />
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Speech Recognition &amp; Self-Assessment
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {speechRecSupport.note}
              </p>
              {speechRecSupport.supported && !sttFallbackGuide ? (
                <button
                  type="button"
                  onClick={runBrowserRecognition}
                  className="min-h-[44px] md:min-h-[38px] px-4 py-2 rounded-lg border border-[#1D4ED8] text-[#1D4ED8] dark:text-blue-400 text-xs font-medium"
                >
                  Test Browser Speech Recognition
                </button>
              ) : (
                <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-900 space-y-2 text-xs">
                  <div className="font-semibold text-[#0F294A] dark:text-teal-200">
                    Listen &amp; Self-Compare Phonetic Breakdown
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Tap any syllable or word below, play the slow reference audio, then rate your clarity honestly.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeSpeakingPhrase.syllables.split(/\s+|·/).filter(Boolean).map((syl, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        onClick={() => playAudio(syl, true)}
                        className="min-h-[36px] px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 font-medium text-slate-800 dark:text-slate-100"
                      >
                        {syl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {recognizedText && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  Recognized transcript: <strong>{recognizedText}</strong>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Honest Self-Assessment (How clear did your recording match?)
                </div>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      onClick={() => {
                        setSelfRating(rating);
                        onLogStudyMinutes(2);
                      }}
                      className={`min-w-[44px] min-h-[44px] rounded-lg border text-xs font-semibold tabular-nums ${
                        selfRating === rating
                          ? 'bg-[#0D9488] text-white border-[#0D9488]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {rating}
                    </button>
                  ))}
                </div>
                {selfRating && (
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" />
                    Recorded self-rating {selfRating}/5. Keep repeating tricky syllables slowly!
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Audio Vocabulary Practice & Listening Mistake Review */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {audioDrillTarget && (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Audio Vocabulary Practice
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setAudioDrillIdx((i) => i + 1);
                      setAudioDrillAnswer(null);
                    }}
                    className="text-xs text-[#0D9488] hover:underline"
                  >
                    Next Word
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playAudio(audioDrillTarget.word)}
                    className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <Volume2 className="w-4 h-4" />
                    Play Target Word
                  </button>
                  <button
                    type="button"
                    onClick={() => playAudio(audioDrillTarget.word, true)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    Slow (0.7x)
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {audioDrillOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setAudioDrillAnswer(opt);
                        if (opt !== audioDrillTarget.meaningEn) {
                          onRecordMistake({
                            languageId: lang.id,
                            source: 'Listening Audio Drill',
                            prompt: `Identify audio for "${audioDrillTarget.word}"`,
                            userAnswer: opt,
                            correctAnswer: audioDrillTarget.meaningEn,
                            explanationEn: `${audioDrillTarget.word} (${audioDrillTarget.ipa}) means "${audioDrillTarget.meaningEn}".`,
                            explanationUr: audioDrillTarget.meaningUr,
                          });
                        } else {
                          onLogStudyMinutes(2);
                        }
                      }}
                      className={`p-2.5 rounded-lg border text-xs font-medium text-left ${
                        audioDrillAnswer === opt
                          ? opt === audioDrillTarget.meaningEn
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700'
                            : 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {audioDrillAnswer && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Word: <strong>{audioDrillTarget.word}</strong> — {audioDrillTarget.meaningEn}
                  </div>
                )}
              </div>
            )}

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Listening Mistake Review ({listeningMistakes.length})
              </h3>
              {listeningMistakes.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Missed listening or audio drills are automatically queued here for focused replay.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                  {listeningMistakes.slice(0, 6).map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white">{m.prompt}</div>
                        <div className="text-slate-500">
                          Correct: <strong className="text-emerald-600">{m.correctAnswer}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => playAudio(m.correctAnswer, true)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 shrink-0"
                      >
                        Replay
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. SURVIVAL PHRASEBOOK */}
      {subTab === 'phrasebook' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#0D9488] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Everyday Survival Phrasebook — {lang.englishName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  High-frequency travel, cafe, shopping, work, and emergency expressions with audio and bilingual translations.
                </p>
              </div>
              <span className="text-xs font-medium text-[#0D9488] tabular-nums">
                {filteredPhrases.length} phrases ready
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPhraseCategory('ALL')}
                className={`px-3 py-1.5 rounded-lg border font-medium ${
                  phraseCategory === 'ALL'
                    ? 'bg-[#0F294A] text-white border-[#0F294A]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                All Situations ({phrasebook.length})
              </button>
              {PHRASE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPhraseCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg border font-medium ${
                    phraseCategory === cat
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPhrases.map((p) => {
              const saved = savedPhraseIds.has(p.id);
              return (
                <div
                  key={p.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-[#0D9488]">
                      {p.category} · {lang.englishName}
                    </div>
                    <div
                      className={`text-lg font-semibold text-slate-900 dark:text-white flex flex-wrap gap-1 ${
                        lang.rtl ? 'font-arabic text-xl' : ''
                      }`}
                      dir={lang.rtl ? 'rtl' : 'ltr'}
                    >
                      {p.phrase.split(/\s+/).map((tok, tIdx) => (
                        <button
                          key={tIdx}
                          type="button"
                          onClick={() => playAudio(tok)}
                          className="px-0.5 rounded hover:bg-[#0D9488]/10 hover:text-[#0D9488] transition-colors"
                          title={`Hear "${tok}"`}
                        >
                          {tok}
                        </button>
                      ))}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      Pronunciation: {p.pronunciation}
                    </div>
                    <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {p.meaningEn}
                    </div>
                    {isUrdu && (
                      <div
                        className="text-sm font-urdu text-teal-800 dark:text-teal-300"
                        dir="rtl"
                        lang="ur"
                      >
                        {p.meaningUr}
                      </div>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tip: {p.contextTipEn}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playAudio(p.phrase);
                        onLogStudyMinutes(1);
                      }}
                      className="min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Listen
                    </button>
                    <button
                      type="button"
                      onClick={() => playAudio(p.phrase, true)}
                      className="min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                    >
                      Slow (0.7x)
                    </button>
                    {onAddPhraseToRevision && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddPhraseToRevision(p);
                          setSavedPhraseIds((prev) => new Set(prev).add(p.id));
                        }}
                        className={`ms-auto min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 ${
                          saved
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]'
                        }`}
                      >
                        {saved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        {saved ? 'In SM-2' : 'Add to SM-2'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
