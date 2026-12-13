import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Award,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Compass,
  Download,
  ExternalLink,
  FolderPlus,
  Globe,
  History,
  Languages,
  Layers,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { getLanguageMeta } from '../data/languages';
import { useLanguageVocabulary } from '../data/vocabLoader';
import type {
  CEFRLevel,
  CustomCurriculumPack,
  LanguageId,
  LanguageMetadata,
  MistakeRecord,
  RevisionHistoryEntry,
  RevisionItem,
  UserProfile,
  VocabularyEntry,
} from '../types/academy';
import { getLocalDateKey } from '../utils/dateUtils';
import { classifyRevisionQueue, computeRevisionAccuracy, isHardCard } from '../utils/sm2';
import { speakText, stopSpeaking } from '../utils/speechEngine';
import { useVirtualList } from '../utils/useVirtualList';

interface VocabularyAndRevisionViewProps {
  profile: UserProfile;
  revisions: RevisionItem[];
  revisionHistory?: RevisionHistoryEntry[];
  mistakes: MistakeRecord[];
  customPacks: CustomCurriculumPack[];
  initialSearchQuery?: string;
  initialSubView?: 'library' | 'flashcards' | 'online' | 'revision';
  onToggleBookmark: (wordId: string) => void;
  onAddToCollection: (collectionId: string, wordId: string) => void;
  onCreateCollection: (name: string) => void;
  onAddToRevision: (entry: VocabularyEntry) => void;
  onReviewCard: (revisionId: string, quality: 1 | 2 | 3 | 4 | 5, responseMs: number) => void;
  onClearMistake: (mistakeId: string) => void;
  onRemoveDifficultWord?: (word: string) => void;
  onMarkWordLearned?: (wordId: string) => void;
  onSaveOnlineVocabEntry?: (entry: VocabularyEntry) => void;
}

interface OnlineLookupResponse {
  query: string;
  languageId: LanguageId;
  source: 'online-internet' | 'offline-local-fallback';
  onlineUsed: boolean;
  apiKeyRequired: false;
  providersConsulted: string[];
  fallbackNotice?: string;
  liveEntries: VocabularyEntry[];
  localMatches: VocabularyEntry[];
}

const CEFR_ACCENT_BAR: Record<CEFRLevel, string> = {
  A1: 'border-t-4 border-t-emerald-500',
  A2: 'border-t-4 border-t-sky-500',
  B1: 'border-t-4 border-t-amber-500',
  B2: 'border-t-4 border-t-indigo-500',
};

const CEFR_TEXT_COLOR: Record<CEFRLevel, string> = {
  A1: 'text-emerald-700 dark:text-emerald-400',
  A2: 'text-sky-700 dark:text-sky-400',
  B1: 'text-amber-700 dark:text-amber-400',
  B2: 'text-indigo-700 dark:text-indigo-400',
};

const AZ_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function getGrammarBadge(
  entry: VocabularyEntry,
  langId: LanguageId
): { label: string; className: string } | null {
  const g = (entry.gender ?? '').toLowerCase().trim();
  const wLower = entry.word.toLowerCase().trim();

  if (langId === 'de') {
    if (g === 'der' || g === 'masculine' || g === 'm' || wLower.startsWith('der ')) {
      return {
        label: 'der · Masculine',
        className: 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300',
      };
    }
    if (g === 'die' || g === 'feminine' || g === 'f' || wLower.startsWith('die ')) {
      return {
        label: 'die · Feminine',
        className: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300',
      };
    }
    if (g === 'das' || g === 'neuter' || g === 'n' || wLower.startsWith('das ')) {
      return {
        label: 'das · Neuter',
        className: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300',
      };
    }
    return null;
  }

  if (entry.gender && entry.gender.trim()) {
    return {
      label: entry.gender.trim(),
      className: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300',
    };
  }
  return null;
}

interface VocabEntryCardProps {
  entry: VocabularyEntry;
  lang: LanguageMetadata;
  isUrdu: boolean;
  bookmarked: boolean;
  inRevision: boolean;
  collections: UserProfile['collections'];
  onTrackViewed: (wordId: string) => void;
  onToggleBookmark: (wordId: string) => void;
  onAddToCollection: (collectionId: string, wordId: string) => void;
  onAddToRevision: (entry: VocabularyEntry) => void;
  onMarkWordLearned?: (wordId: string) => void;
  onSelectRelated: (word: string) => void;
}

const VocabEntryCard = React.memo<VocabEntryCardProps>(
  ({
    entry,
    lang,
    isUrdu,
    bookmarked,
    inRevision,
    collections,
    onTrackViewed,
    onToggleBookmark,
    onAddToCollection,
    onAddToRevision,
    onMarkWordLearned,
    onSelectRelated,
  }) => {
    const grammarBadge = getGrammarBadge(entry, lang.id);
    return (
      <div
        className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 ${CEFR_ACCENT_BAR[entry.cefrLevel]} rounded-2xl p-5 space-y-3`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
              <span className={`font-semibold ${CEFR_TEXT_COLOR[entry.cefrLevel]}`}>
                {entry.cefrLevel}
              </span>
              <span aria-hidden="true">·</span>
              <span>{entry.topic}</span>
              <span aria-hidden="true">·</span>
              <span>{entry.partOfSpeech}</span>
              {entry.frequencyRank ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">#{entry.frequencyRank}</span>
                </>
              ) : null}
              {grammarBadge && (
                <span className={`px-2 py-0.5 rounded font-semibold text-[11px] ${grammarBadge.className}`}>
                  {grammarBadge.label}
                </span>
              )}
            </div>
            <h3
              className={`text-xl font-semibold text-slate-900 dark:text-white mt-0.5 ${
                lang.rtl ? 'font-arabic' : ''
              }`}
              dir={lang.rtl ? 'rtl' : 'ltr'}
            >
              {entry.word}
            </h3>
            <div className="text-xs font-mono text-slate-500 mt-0.5">
              {entry.ipa ? `${entry.ipa} · ` : ''}
              {entry.pronunciation && entry.pronunciation !== entry.word
                ? `"${entry.pronunciation}"`
                : ''}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onTrackViewed(entry.id);
                speakText(entry.word, lang.speechLocale);
              }}
              className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] hover:bg-teal-50 dark:hover:bg-teal-950/30"
              title="Listen"
              aria-label={`Listen to ${entry.word}`}
            >
              <Volume2 className="w-4 h-4 text-[#0D9488]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onTrackViewed(entry.id);
                onToggleBookmark(entry.id);
              }}
              className={`min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] flex items-center justify-center rounded-lg border ${
                bookmarked
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-400'
              }`}
              title="Bookmark"
              aria-label={`Bookmark ${entry.word}`}
            >
              <Bookmark className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="text-sm text-slate-900 dark:text-slate-100 font-semibold">
          {entry.meaningEn}
        </div>
        <div
          className="text-sm text-teal-800 dark:text-teal-300 font-urdu"
          dir="rtl"
          lang="ur"
        >
          {entry.meaningUr}
        </div>

        {entry.pluralOrConjugation && (
          <div className="text-xs text-slate-500">
            Forms:{' '}
            <span className="text-slate-700 dark:text-slate-300">
              {entry.pluralOrConjugation}
            </span>
          </div>
        )}

        {entry.exampleSentence.trim().length > 0 && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 font-medium text-slate-900 dark:text-white">
              <span dir={lang.rtl ? 'rtl' : 'ltr'}>{entry.exampleSentence}</span>
              <button
                type="button"
                onClick={() => {
                  onTrackViewed(entry.id);
                  speakText(entry.exampleSentence, lang.speechLocale);
                }}
                className="min-h-[36px] px-2 text-[#0D9488] hover:underline shrink-0"
              >
                Play
              </button>
            </div>
            {entry.exampleTranslationEn && (
              <div className="text-slate-600 dark:text-slate-400">
                {entry.exampleTranslationEn}
              </div>
            )}
            {isUrdu && entry.exampleTranslationUr && (
              <div className="text-slate-600 dark:text-slate-300 font-urdu" dir="rtl" lang="ur">
                {entry.exampleTranslationUr}
              </div>
            )}
          </div>
        )}

        <div className="text-xs text-slate-500 space-y-1.5">
          {entry.commonMistakeEn && (
            <div>
              <strong className="text-slate-700 dark:text-slate-300">Tip: </strong>
              {entry.commonMistakeEn}
            </div>
          )}
          {entry.synonyms.length > 0 && <div>Synonyms: {entry.synonyms.join(', ')}</div>}
          {entry.relatedWords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span>Related:</span>
              {entry.relatedWords.map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => onSelectRelated(rel)}
                  className="min-h-[32px] px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-[11px] text-[#1D4ED8] dark:text-blue-400"
                >
                  {rel}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <select
            defaultValue=""
            aria-label={`Add ${entry.word} to collection`}
            onChange={(e) => {
              if (e.target.value) {
                onTrackViewed(entry.id);
                onAddToCollection(e.target.value, entry.id);
                e.target.value = '';
              }
            }}
            className="min-h-[44px] md:min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="">+ Add to collection</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              onTrackViewed(entry.id);
              onAddToRevision(entry);
              onMarkWordLearned?.(entry.id);
            }}
            className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
              inRevision
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-[#0F294A] hover:bg-[#173B69] text-white'
            }`}
          >
            {inRevision ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {inRevision ? 'In SM-2 Deck' : 'Add to SM-2'}
          </button>
        </div>
      </div>
    );
  }
);
VocabEntryCard.displayName = 'VocabEntryCard';

export const VocabularyAndRevisionView: React.FC<VocabularyAndRevisionViewProps> = ({
  profile,
  revisions,
  revisionHistory = [],
  mistakes,
  customPacks,
  initialSearchQuery = '',
  initialSubView,
  onToggleBookmark,
  onAddToCollection,
  onCreateCollection,
  onAddToRevision,
  onReviewCard,
  onClearMistake,
  onRemoveDifficultWord,
  onMarkWordLearned,
  onSaveOnlineVocabEntry,
}) => {
  const lang = getLanguageMeta(profile.activeLanguageId);
  const isUrdu = profile.explanationLang === 'ur';
  const [viewMode, setViewMode] = useState<
    'library' | 'flashcards' | 'online' | 'revision' | 'weak' | 'mistakes'
  >(initialSubView ?? 'library');

  // Filters, Virtualization & Pagination
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const deferredSearch = useDeferredValue(searchQuery);
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [quickFilter, setQuickFilter] = useState<
    'all' | 'bookmarked' | 'learned' | 'difficult' | 'recent' | 'low-ease'
  >('all');
  const [alphaJumpFilter, setAlphaJumpFilter] = useState<string | null>(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'frequency' | 'alphabetical' | 'cefr'>('frequency');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [challengeRevealed, setChallengeRevealed] = useState(false);
  const [pageSize, setPageSize] = useState<number>(40);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isDesktopGrid, setIsDesktopGrid] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [sessionReviewedCount, setSessionReviewedCount] = useState(0);
  const [sessionPassedCount, setSessionPassedCount] = useState(0);

  // Quick Flashcards state
  const [flashIdx, setFlashIdx] = useState(0);
  const [flashFlipped, setFlashFlipped] = useState(false);
  const [flashSeed, setFlashSeed] = useState(0);

  // Live Internet Lookup state (Free · No API Key)
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineDirection, setOnlineDirection] = useState<'auto' | 'to-target' | 'to-english'>('auto');
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineResult, setOnlineResult] = useState<OnlineLookupResponse | null>(null);
  const [savedOnlineIds, setSavedOnlineIds] = useState<Set<string>>(() => new Set());

  // Public APIs Hub state (Curated from github.com/public-apis/public-apis)
  const [apiSubTab, setApiSubTab] = useState<'dict' | 'translator' | 'countries' | 'catalog'>('dict');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  // Sentence translator state (MyMemory Public API)
  const [sentenceInput, setSentenceInput] = useState('');
  const [sentenceFrom, setSentenceFrom] = useState<'en' | 'target' | 'ur'>('en');
  const [sentenceTo, setSentenceTo] = useState<'en' | 'target' | 'ur'>('target');
  const [sentenceLoading, setSentenceLoading] = useState(false);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [sentenceResult, setSentenceResult] = useState<{
    sourceText: string;
    fromLang: string;
    toLang: string;
    translatedText: string;
    matchScore: number;
    provider: string;
    matches: Array<{ id: string; segment: string; translation: string; quality: number; createdBy: string }>;
  } | null>(null);

  // Country cultural immersion state (REST Countries Public API)
  const [countriesList, setCountriesList] = useState<Array<{
    name: string;
    officialName: string;
    nativeName?: string;
    code: string;
    flagEmoji: string;
    capital: string;
    region: string;
    subregion: string;
    population: number;
    currencies: string[];
    languages: string[];
  }>>([]);
  const [countriesLoading, setCountriesLoading] = useState(false);
  const [countriesFilter, setCountriesFilter] = useState('');

  // Public APIs Catalog & Health Ping (from public-apis/public-apis)
  const [apiCatalog, setApiCatalog] = useState<Array<{
    id: string;
    name: string;
    category: string;
    description: string;
    auth: string;
    cors: string;
    https: string;
    githubReference: string;
    docsUrl: string;
    sampleEndpoint: string;
    integratedFeatures: string[];
  }>>([]);
  const [pingStatus, setPingStatus] = useState<Record<string, { loading: boolean; latencyMs?: number; status?: number; ok?: boolean; message?: string }>>({});

  const {
    vocabulary: allVocab,
    loadingPack,
    packLoaded,
    packError,
    reloadPack,
  } = useLanguageVocabulary(lang.id, customPacks);

  const [flipped, setFlipped] = useState(false);
  const cardStartTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    stopSpeaking();
    setPlayingAudioId(null);
    setCountriesList([]);
    setCountriesFilter('');
    setSentenceResult(null);
    setSentenceError(null);

    if (initialSearchQuery === '__online__') {
      setSearchQuery('');
      setViewMode('online');
      return;
    }
    setSearchQuery(initialSearchQuery || '');
    setLevelFilter('ALL');
    setTopicFilter('ALL');
    setQuickFilter('all');
    setAlphaJumpFilter(null);
    setChallengeRevealed(false);
    setFlipped(false);
    setCurrentPage(1);
    setFlashIdx(0);
    setFlashFlipped(false);
    setOnlineResult(null);
    setOnlineError(null);
    setSessionReviewedCount(0);
    setSessionPassedCount(0);
    if (initialSearchQuery) {
      setViewMode('library');
    } else if (initialSubView) {
      setViewMode(initialSubView);
    }
  }, [lang.id, initialSearchQuery, initialSubView]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsDesktopGrid(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setCurrentPage(1);
    setFlashIdx(0);
    setFlashFlipped(false);
  }, [deferredSearch, levelFilter, topicFilter, quickFilter, alphaJumpFilter, sortBy, pageSize]);

  const trackViewedWord = (wordId: string) => {
    setRecentlyViewedIds((prev) => [wordId, ...prev.filter((id) => id !== wordId)].slice(0, 40));
  };

  const topics = useMemo(
    () => Array.from(new Set(allVocab.map((v) => v.topic))),
    [allVocab]
  );

  const cefrCounts = useMemo(() => {
    const counts: Record<CEFRLevel, number> = { A1: 0, A2: 0, B1: 0, B2: 0 };
    for (const v of allVocab) {
      if (v.languageId === lang.id && counts[v.cefrLevel] !== undefined) {
        counts[v.cefrLevel]++;
      }
    }
    return counts;
  }, [allVocab, lang.id]);

  // Daily Word Challenge seeded deterministically by local calendar day
  const dailyWord = useMemo(() => {
    if (allVocab.length === 0) return null;
    const key = getLocalDateKey();
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) % 997;
    }
    return allVocab[hash % allVocab.length];
  }, [allVocab]);

  const allVocabIdSet = useMemo(() => new Set(allVocab.map((v) => v.id)), [allVocab]);
  const belongsToActiveLang = (wordId: string, activeLangId: LanguageId) =>
    allVocabIdSet.has(wordId) ||
    wordId.startsWith(`${activeLangId}-`) ||
    wordId.startsWith(`${activeLangId}_`);

  const langBookmarksSet = useMemo(
    () =>
      new Set(
        profile.bookmarks.filter(
          (id) =>
            allVocabIdSet.has(id) || id.startsWith(`${lang.id}-`) || id.startsWith(`${lang.id}_`)
        )
      ),
    [profile.bookmarks, allVocabIdSet, lang.id]
  );

  const learnedSet = useMemo(
    () =>
      new Set(
        (profile.learnedWordIds ?? []).filter(
          (id) =>
            allVocabIdSet.has(id) || id.startsWith(`${lang.id}-`) || id.startsWith(`${lang.id}_`)
        )
      ),
    [profile.learnedWordIds, allVocabIdSet, lang.id]
  );

  const difficultWordsForLang = useMemo(() => {
    const byLang = profile.difficultWordsByLanguage ?? {};
    const hasScopedMap = Object.keys(byLang).length > 0;
    if (Array.isArray(byLang[lang.id])) {
      return byLang[lang.id] ?? [];
    }
    if (!hasScopedMap && lang.id === 'de') {
      return profile.difficultWords;
    }
    return [];
  }, [profile.difficultWordsByLanguage, profile.difficultWords, lang.id]);

  const difficultLowerSet = useMemo(
    () => new Set(difficultWordsForLang.map((w) => w.toLowerCase())),
    [difficultWordsForLang]
  );

  const lowEaseWordSet = useMemo(() => {
    const set = new Set<string>();
    for (const r of revisions) {
      if (r.languageId === lang.id && isHardCard(r)) {
        set.add(r.word.toLowerCase());
      }
    }
    return set;
  }, [revisions, lang.id]);

  const recentSet = useMemo(() => new Set(recentlyViewedIds), [recentlyViewedIds]);

  const filteredVocab = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const list = allVocab.filter((v) => {
      if (v.languageId !== lang.id) return false;
      if (levelFilter !== 'ALL' && v.cefrLevel !== levelFilter) return false;
      if (topicFilter !== 'ALL' && v.topic !== topicFilter) return false;
      if (quickFilter === 'bookmarked' && !belongsToActiveLang(v.id, lang.id)) return false;
      if (quickFilter === 'bookmarked' && !langBookmarksSet.has(v.id)) return false;
      if (quickFilter === 'learned' && !learnedSet.has(v.id)) return false;
      if (quickFilter === 'difficult' && !difficultLowerSet.has(v.word.toLowerCase())) return false;
      if (quickFilter === 'recent' && !recentSet.has(v.id)) return false;
      if (quickFilter === 'low-ease' && !lowEaseWordSet.has(v.word.toLowerCase())) return false;
      if (alphaJumpFilter) {
        const strippedWord = v.word
          .replace(/^(der|die|das|el|la|le|un|une|het|de)\s+/i, '')
          .trim()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase();
        const firstCh = strippedWord.charAt(0);
        if (alphaJumpFilter === '#') {
          if (/^[A-Z]$/.test(firstCh)) return false;
        } else if (firstCh !== alphaJumpFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        v.word.toLowerCase().includes(q) ||
        v.pronunciation.toLowerCase().includes(q) ||
        v.meaningEn.toLowerCase().includes(q) ||
        v.meaningUr.toLowerCase().includes(q) ||
        v.topic.toLowerCase().includes(q) ||
        v.relatedWords.some((r) => r.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'alphabetical') {
      return [...list].sort((a, b) => a.word.localeCompare(b.word));
    }
    if (sortBy === 'cefr') {
      const rank: Record<CEFRLevel, number> = { A1: 1, A2: 2, B1: 3, B2: 4 };
      return [...list].sort((a, b) => rank[a.cefrLevel] - rank[b.cefrLevel]);
    }
    return list;
  }, [
    allVocab,
    lang.id,
    deferredSearch,
    levelFilter,
    topicFilter,
    quickFilter,
    alphaJumpFilter,
    sortBy,
    langBookmarksSet,
    learnedSet,
    difficultLowerSet,
    recentSet,
    lowEaseWordSet,
    allVocabIdSet,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredVocab.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const displayedVocab = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredVocab.slice(start, start + pageSize);
  }, [filteredVocab, safePage, pageSize]);

  const revisionIdsSet = useMemo(() => new Set(revisions.map((r) => r.id)), [revisions]);
  const virtualGrid = useVirtualList({
    itemCount: displayedVocab.length,
    estimatedRowHeight: 330,
    containerHeight: 740,
    overscan: 3,
    columns: isDesktopGrid ? 2 : 1,
  });
  const visibleVocabSlice = useMemo(
    () => displayedVocab.slice(virtualGrid.startIndex, virtualGrid.endIndex),
    [displayedVocab, virtualGrid.startIndex, virtualGrid.endIndex]
  );

  // Flashcard deck derived from current filteredVocab
  const flashDeck = useMemo(() => {
    if (flashSeed === 0) return filteredVocab;
    const copy = [...filteredVocab];
    let s = flashSeed * 1664525 + 1013904223;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [filteredVocab, flashSeed]);

  const activeFlashCard = flashDeck[flashIdx % Math.max(1, flashDeck.length)] ?? null;

  useEffect(() => {
    if (viewMode !== 'flashcards' || !activeFlashCard || flashDeck.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ') {
        e.preventDefault();
        setFlashFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFlashIdx((i) => (i + 1) % flashDeck.length);
        setFlashFlipped(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFlashIdx((i) => (i - 1 + flashDeck.length) % flashDeck.length);
        setFlashFlipped(false);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        speakText(activeFlashCard.word, lang.speechLocale);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, activeFlashCard, flashDeck.length, lang.speechLocale]);

  const handleSeedCoreWords = () => {
    const existingIds = new Set(revisions.map((r) => r.id));
    const candidates = allVocab
      .filter((v) => v.languageId === lang.id && !existingIds.has(`rev-${v.id}`))
      .slice(0, 10);
    candidates.forEach((entry) => onAddToRevision(entry));
  };

  // SM-2 Revision Queue split into Overdue vs Today vs Upcoming
  const langRevisions = useMemo(
    () => revisions.filter((r) => r.languageId === lang.id),
    [revisions, lang.id]
  );

  const overdueCards = useMemo(
    () => langRevisions.filter((r) => classifyRevisionQueue(r) === 'overdue'),
    [langRevisions]
  );
  const todayDueCards = useMemo(
    () => langRevisions.filter((r) => classifyRevisionQueue(r) === 'today'),
    [langRevisions]
  );
  const dueCards = useMemo(() => [...overdueCards, ...todayDueCards], [overdueCards, todayDueCards]);
  const weakCards = useMemo(
    () => langRevisions.filter((r) => r.weakCount > 0 || r.lapses > 0),
    [langRevisions]
  );
  const hardCards = useMemo(
    () => langRevisions.filter((r) => isHardCard(r)),
    [langRevisions]
  );

  const revisionAccuracy = useMemo(
    () => computeRevisionAccuracy(revisionHistory, lang.id),
    [revisionHistory, lang.id]
  );

  const todayKey = getLocalDateKey();
  const reviewedTodayCount = useMemo(
    () =>
      revisionHistory.filter(
        (h) => h.languageId === lang.id && getLocalDateKey(new Date(h.reviewedAt)) === todayKey
      ).length,
    [revisionHistory, lang.id, todayKey]
  );

  const activeRevisionCard =
    viewMode === 'weak' ? weakCards[0] : dueCards[0] ?? (sessionReviewedCount > 0 ? null : langRevisions[0]);

  const handleRate = (quality: 1 | 2 | 3 | 4 | 5) => {
    if (!activeRevisionCard) return;
    const elapsed = Math.max(300, Date.now() - cardStartTimeRef.current);
    onReviewCard(activeRevisionCard.id, quality, elapsed);
    setSessionReviewedCount((c) => c + 1);
    if (quality >= 3) {
      setSessionPassedCount((p) => p + 1);
    }
    setFlipped(false);
    cardStartTimeRef.current = Date.now();
  };

  // Keyboard shortcuts for SM-2 Revision & Weak Words (Space to flip, 1-4 to rate)
  useEffect(() => {
    if ((viewMode !== 'revision' && viewMode !== 'weak') || !activeRevisionCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped) {
        if (e.key === '1') {
          e.preventDefault();
          handleRate(1);
        } else if (e.key === '2') {
          e.preventDefault();
          handleRate(3);
        } else if (e.key === '3') {
          e.preventDefault();
          handleRate(4);
        } else if (e.key === '4') {
          e.preventDefault();
          handleRate(5);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleRunOnlineLookup = async (customQuery?: string) => {
    const q = (customQuery ?? onlineQuery).trim();
    if (!q) return;
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const resp = await fetch('/api/vocab/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          languageId: lang.id,
          direction: onlineDirection,
        }),
      });
      if (!resp.ok) {
        const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
        setOnlineError(errBody.error || 'Unable to query online dictionary right now.');
        return;
      }
      const data = (await resp.json()) as OnlineLookupResponse;
      setOnlineResult(data);
    } catch {
      setOnlineError('Network unreachable. Browse the 2,300+ offline dictionary entries instead.');
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleSaveOnlineEntry = (entry: VocabularyEntry) => {
    if (onSaveOnlineVocabEntry) {
      onSaveOnlineVocabEntry(entry);
    } else {
      onAddToRevision(entry);
      onMarkWordLearned?.(entry.id);
    }
    setSavedOnlineIds((prev) => new Set(prev).add(entry.id));
  };

  const handlePlayAudio = (id: string, url?: string, fallbackWord?: string) => {
    setPlayingAudioId(id);
    speakText(fallbackWord || '', lang.speechLocale, {
      audioUrl: url,
      onEnd: () => {
        setPlayingAudioId((prev) => (prev === id ? null : prev));
      },
    });
  };

  const handleTranslateSentence = async () => {
    const text = sentenceInput.trim();
    if (!text) return;
    setSentenceLoading(true);
    setSentenceError(null);
    try {
      const targetLangCode = lang.id === 'zh' ? 'zh-CN' : lang.id;
      const fromCode = sentenceFrom === 'target' ? targetLangCode : sentenceFrom;
      const toCode = sentenceTo === 'target' ? targetLangCode : sentenceTo;
      const resp = await fetch('/api/vocab/translate-sentence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, from: fromCode, to: toCode }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) {
        setSentenceError((data as { error?: string } | null)?.error || 'Sentence translation could not be completed at this time.');
        return;
      }
      setSentenceResult(data);
    } catch {
      setSentenceError('Network error connecting to MyMemory translation API.');
    } finally {
      setSentenceLoading(false);
    }
  };

  const handleLoadCountries = async () => {
    setCountriesLoading(true);
    try {
      const resp = await fetch(`/api/vocab/countries?lang=${encodeURIComponent(lang.id)}`);
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data && Array.isArray(data.countries)) {
          setCountriesList(data.countries);
        }
      }
    } catch {
      // ignore
    } finally {
      setCountriesLoading(false);
    }
  };

  const handleLoadCatalog = async () => {
    if (apiCatalog.length > 0) return;
    try {
      const resp = await fetch('/api/public-apis/catalog');
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data && Array.isArray(data.apis)) {
          setApiCatalog(data.apis);
        }
      }
    } catch {
      // ignore
    }
  };

  const handlePingProvider = async (providerId: string) => {
    setPingStatus((prev) => ({ ...prev, [providerId]: { loading: true } }));
    try {
      const resp = await fetch(`/api/public-apis/ping?provider=${encodeURIComponent(providerId)}`);
      const data = await resp.json().catch(() => null);
      if (!data) {
        setPingStatus((prev) => ({
          ...prev,
          [providerId]: { loading: false, ok: false, message: 'Unexpected server response' },
        }));
        return;
      }
      setPingStatus((prev) => ({
        ...prev,
        [providerId]: {
          loading: false,
          latencyMs: data.latencyMs,
          status: data.status,
          ok: Boolean(data.ok),
          message: data.message,
        },
      }));
    } catch {
      setPingStatus((prev) => ({
        ...prev,
        [providerId]: {
          loading: false,
          ok: false,
          message: 'Connection failed',
        },
      }));
    }
  };

  useEffect(() => {
    if (viewMode === 'online') {
      if (apiSubTab === 'countries' && countriesList.length === 0) {
        void handleLoadCountries();
      } else if (apiSubTab === 'catalog') {
        void handleLoadCatalog();
      }
    }
  }, [viewMode, apiSubTab, lang.id, countriesList.length]);

  const handleExportCsv = () => {
    const rows = [
      ['Word', 'Pronunciation', 'IPA', 'CEFR', 'Topic', 'English Meaning', 'Urdu Meaning'],
      ...filteredVocab.slice(0, 2500).map((v) => [
        v.word,
        v.pronunciation,
        v.ipa,
        v.cefrLevel,
        v.topic,
        v.meaningEn,
        v.meaningUr,
      ]),
    ];
    const escapeCsvCell = (raw: unknown): string => {
      const str = String(raw ?? '');
      const neutralized = /^[\t\r ]*[=+\-@]/.test(str) ? `'${str}` : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linguamaster-${lang.id}-${levelFilter.toLowerCase()}-vocabulary.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const langMistakes = mistakes.filter((m) => m.languageId === lang.id);

  return (
    <div className="space-y-6">
      <h1 className="sr-only">
        {lang.englishName} Vocabulary Library and SM-2 Spaced Revision
      </h1>

      {/* Mode Bar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
          {[
            { id: 'library' as const, label: `Vocabulary Library (${allVocab.length})` },
            { id: 'flashcards' as const, label: 'Flashcards' },
            { id: 'online' as const, label: 'Online Lookup (Free)' },
            { id: 'revision' as const, label: `SM-2 Revision (${dueCards.length} due)` },
            {
              id: 'weak' as const,
              label: `Weak & Difficult (${weakCards.length + difficultWordsForLang.length})`,
            },
            { id: 'mistakes' as const, label: `Mistake Review (${langMistakes.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setViewMode(tab.id);
                setFlipped(false);
                cardStartTimeRef.current = Date.now();
              }}
              className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === tab.id
                  ? 'bg-[#0F294A] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {lang.englishName} ({lang.nativeName}) ·{' '}
            {loadingPack
              ? 'Loading 2,300-word pack...'
              : packLoaded
              ? `${allVocab.length.toLocaleString()} isolated words`
              : `${allVocab.length} words loaded (offline pack)`}
          </span>
          {!packLoaded && !loadingPack && (
            <button
              type="button"
              onClick={reloadPack}
              className="px-2.5 py-1 rounded-md bg-amber-500 text-white font-medium hover:bg-amber-600 whitespace-nowrap shrink-0"
            >
              Load 2,300 Words
            </button>
          )}
        </div>
      </div>

      {packError && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{packError}</span>
          </div>
          <button
            type="button"
            onClick={reloadPack}
            className="px-3 py-1 rounded-lg bg-amber-600 text-white font-medium"
          >
            Retry Download
          </button>
        </div>
      )}

      {/* VOCABULARY LIBRARY */}
      {viewMode === 'library' && (
        <div className="space-y-5">
          {/* Vibrant Daily Word Challenge Banner */}
          {dailyWord && (
            <div className="bg-gradient-to-r from-[#0F294A] via-[#13426B] to-[#0D9488] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Daily Word Challenge · {todayKey}
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`text-2xl font-semibold text-white ${
                      lang.rtl ? 'font-arabic' : ''
                    }`}
                    dir={lang.rtl ? 'rtl' : 'ltr'}
                  >
                    {dailyWord.word}
                  </span>
                  <span className="text-xs font-mono text-teal-100">
                    {dailyWord.ipa || dailyWord.pronunciation}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakText(dailyWord.word, lang.speechLocale)}
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
                    title="Listen to daily word"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                {challengeRevealed && (
                  <div className="text-xs text-teal-50 pt-1">
                    <strong>{dailyWord.meaningEn}</strong>
                    {isUrdu && <span className="ml-2 font-urdu">({dailyWord.meaningUr})</span>}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChallengeRevealed((r) => !r)}
                  className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  {challengeRevealed ? 'Hide Meaning' : 'Reveal Meaning'}
                </button>
                <button
                  type="button"
                  onClick={() => onAddToRevision(dailyWord)}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Practice in SM-2
                </button>
              </div>
            </div>
          )}

          {/* Filter & Search Console */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search word, English, Urdu, or topic..."
                  aria-label="Search vocabulary"
                  className="w-full min-h-[44px] md:min-h-[38px] ps-10 pe-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>

              <select
                aria-label="Filter by CEFR level"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as 'ALL' | CEFRLevel)}
                className="md:col-span-2 min-h-[44px] md:min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="ALL">All Levels ({allVocab.length})</option>
                <option value="A1">CEFR A1 ({cefrCounts.A1})</option>
                <option value="A2">CEFR A2 ({cefrCounts.A2})</option>
                <option value="B1">CEFR B1 ({cefrCounts.B1})</option>
                <option value="B2">CEFR B2 ({cefrCounts.B2})</option>
              </select>

              <select
                aria-label="Filter by topic"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="md:col-span-3 min-h-[44px] md:min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="ALL">All Topics ({topics.length})</option>
                {topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'frequency' | 'alphabetical' | 'cefr')}
                aria-label="Sort vocabulary"
                className="md:col-span-2 min-h-[44px] md:min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="frequency">Most Common</option>
                <option value="alphabetical">A–Z Order</option>
                <option value="cefr">CEFR A1→B2</option>
              </select>
            </div>

            {/* Color-coded CEFR Quick Tabs & Library Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {[
                  { id: 'all' as const, label: `All Entries (${filteredVocab.length})` },
                  { id: 'bookmarked' as const, label: `Bookmarked (${langBookmarksSet.size})` },
                  { id: 'learned' as const, label: `Recently Learned (${learnedSet.size})` },
                  { id: 'difficult' as const, label: `Saved Difficult (${difficultWordsForLang.length})` },
                  { id: 'low-ease' as const, label: `Hard SM-2 (${lowEaseWordSet.size})` },
                  { id: 'recent' as const, label: `Recently Viewed (${recentlyViewedIds.length})` },
                ].map((qf) => (
                  <button
                    key={qf.id}
                    type="button"
                    onClick={() => setQuickFilter(qf.id)}
                    className={`min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 ${
                      quickFilter === qf.id
                        ? 'border-[#0D9488] bg-[#0D9488] text-white'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    {qf.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('flashcards')}
                  className="min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Study as Flashcards
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#0D9488]" />
                  Export CSV
                </button>
              </div>
            </div>

            {/* A-Z Quick-Jump Index Bar */}
            <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <span className="text-slate-500 me-1 font-medium">A–Z Jump:</span>
              <button
                type="button"
                onClick={() => setAlphaJumpFilter(null)}
                className={`min-h-[32px] px-2 rounded border font-medium ${
                  alphaJumpFilter === null
                    ? 'bg-[#0F294A] text-white border-[#0F294A]'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                All
              </button>
              {AZ_LETTERS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setAlphaJumpFilter((prev) => (prev === ch ? null : ch))}
                  className={`min-h-[32px] min-w-[26px] px-1.5 rounded border font-medium ${
                    alphaJumpFilter === ch
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-[#0D9488]'
                  }`}
                >
                  {ch}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAlphaJumpFilter((prev) => (prev === '#' ? null : '#'))}
                className={`min-h-[32px] min-w-[26px] px-1.5 rounded border font-medium ${
                  alphaJumpFilter === '#'
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-[#0D9488]'
                }`}
                title="Non-Latin script characters"
              >
                #
              </button>
            </div>

            {/* Personal Collections Quick Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-500">
                <span>Collections:</span>
                {profile.collections.map((c) => (
                  <span key={c.id} className="text-slate-700 dark:text-slate-300 font-medium">
                    {c.name} ({c.wordIds.length})
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="New collection..."
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newCollectionName.trim()) {
                      onCreateCollection(newCollectionName.trim());
                      setNewCollectionName('');
                    }
                  }}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] flex items-center gap-1"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {filteredVocab.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-500">
                No vocabulary entries match the current search or filter.
              </p>
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setOnlineQuery(searchQuery.trim());
                    setViewMode('online');
                    void handleRunOnlineLookup(searchQuery.trim());
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-medium inline-flex items-center gap-2"
                >
                  <Globe className="w-4 h-4" />
                  Look up &ldquo;{searchQuery.trim()}&rdquo; on Internet (Free · No API Key)
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top Pagination & Batch Size Controls */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="text-slate-600 dark:text-slate-300 tabular-nums font-medium">
                  Showing {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, filteredVocab.length)} of{' '}
                  {filteredVocab.length.toLocaleString()} {lang.englishName} words
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Words per page"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value={40}>40 per page</option>
                    <option value={100}>100 per page (Virtualized)</option>
                    <option value={250}>250 per page (Virtualized)</option>
                    <option value={2500}>All Loaded (Virtualized)</option>
                  </select>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:border-[#0D9488]"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="px-2 tabular-nums text-slate-700 dark:text-slate-200 font-medium">
                      Page {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="min-h-[44px] min-w-[44px] md:min-h-[34px] md:min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:border-[#0D9488]"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div
                ref={virtualGrid.containerRef}
                onScroll={virtualGrid.onScroll}
                className={
                  virtualGrid.isVirtualized
                    ? 'max-h-[740px] overflow-y-auto pe-1 rounded-2xl'
                    : undefined
                }
              >
                {virtualGrid.topSpacerPx > 0 && (
                  <div style={{ height: virtualGrid.topSpacerPx }} aria-hidden="true" />
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleVocabSlice.map((entry) => (
                    <VocabEntryCard
                      key={entry.id}
                      entry={entry}
                      lang={lang}
                      isUrdu={isUrdu}
                      bookmarked={langBookmarksSet.has(entry.id)}
                      inRevision={revisionIdsSet.has(`rev-${entry.id}`)}
                      collections={profile.collections}
                      onTrackViewed={trackViewedWord}
                      onToggleBookmark={onToggleBookmark}
                      onAddToCollection={onAddToCollection}
                      onAddToRevision={onAddToRevision}
                      onMarkWordLearned={onMarkWordLearned}
                      onSelectRelated={setSearchQuery}
                    />
                  ))}
                </div>
                {virtualGrid.bottomSpacerPx > 0 && (
                  <div style={{ height: virtualGrid.bottomSpacerPx }} aria-hidden="true" />
                )}
              </div>

              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Page {safePage} of {totalPages} · {filteredVocab.length.toLocaleString()}{' '}
                    {lang.englishName} words
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs font-medium"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173B69] disabled:opacity-40 text-white text-xs font-medium transition-colors"
                    >
                      Next {pageSize} Words
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* QUICK FLASHCARDS DECK */}
      {viewMode === 'flashcards' && (
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Interactive Flashcard Deck ({lang.englishName})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Card {(flashIdx % Math.max(1, flashDeck.length)) + 1} of{' '}
                  {flashDeck.length.toLocaleString()} · Filter: {levelFilter} · {topicFilter}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFlashSeed((s) => s + 1);
                    setFlashIdx(0);
                    setFlashFlipped(false);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:border-indigo-500"
                >
                  <Shuffle className="w-3.5 h-3.5 text-indigo-600" />
                  Shuffle Deck
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('library')}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Back to List
                </button>
              </div>
            </div>

            {!activeFlashCard ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No vocabulary cards match your current filter.
              </p>
            ) : (
              <div className="space-y-5">
                <div
                  onClick={() => setFlashFlipped((f) => !f)}
                  className={`cursor-pointer p-8 rounded-2xl bg-gradient-to-br from-[#F8FAFC] to-teal-50/50 dark:from-slate-900 dark:to-slate-900/90 border border-slate-200 dark:border-slate-800 ${CEFR_ACCENT_BAR[activeFlashCard.cefrLevel]} text-center space-y-4 transition-colors`}
                >
                  <div className="text-xs text-slate-500 tabular-nums">
                    {activeFlashCard.cefrLevel} · {activeFlashCard.topic} · #
                    {activeFlashCard.frequencyRank}
                  </div>
                  <div
                    className={`text-4xl font-semibold text-slate-900 dark:text-white ${
                      lang.rtl ? 'font-arabic' : ''
                    }`}
                    dir={lang.rtl ? 'rtl' : 'ltr'}
                  >
                    {activeFlashCard.word}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {activeFlashCard.ipa}{' '}
                    {activeFlashCard.pronunciation && activeFlashCard.pronunciation !== activeFlashCard.word
                      ? `· "${activeFlashCard.pronunciation}"`
                      : ''}
                  </div>

                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakText(activeFlashCard.word, lang.speechLocale);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Listen
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakText(activeFlashCard.word, lang.speechLocale, { rate: 0.7 });
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                    >
                      Slow (0.7x)
                    </button>
                  </div>

                  {flashFlipped ? (
                    <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xl font-semibold text-[#0D9488]">
                        {activeFlashCard.meaningEn}
                      </div>
                      <div
                        className="text-lg font-urdu text-slate-800 dark:text-slate-200"
                        dir="rtl"
                      >
                        {activeFlashCard.meaningUr}
                      </div>
                      {activeFlashCard.exampleSentence && (
                        <div className="text-xs text-slate-500 pt-1">
                          {activeFlashCard.exampleSentence}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 pt-2">
                      Click card or press Reveal to view English &amp; Urdu meanings
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setFlashIdx((i) => (i - 1 + flashDeck.length) % flashDeck.length);
                      setFlashFlipped(false);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFlashFlipped((f) => !f)}
                      className="px-4 py-2.5 rounded-xl bg-[#0F294A] text-white text-xs font-medium"
                    >
                      {flashFlipped ? 'Hide Answer' : 'Reveal Meaning'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAddToRevision(activeFlashCard);
                        onMarkWordLearned?.(activeFlashCard.id);
                        setFlashIdx((i) => (i + 1) % flashDeck.length);
                        setFlashFlipped(false);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      Save &amp; Next
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setFlashIdx((i) => (i + 1) % flashDeck.length);
                      setFlashFlipped(false);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE INTERNET DICTIONARY & PUBLIC APIS HUB (NO API KEY REQUIRED) */}
      {viewMode === 'online' && (
        <div className="space-y-6 max-w-5xl mx-auto">
          {/* Hero Banner with Public APIs Attribution */}
          <div className="bg-gradient-to-r from-slate-900 via-[#0F294A] to-teal-900 text-white rounded-2xl p-6 sm:p-7 space-y-4 shadow-sm border border-teal-500/30">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    Public APIs (github.com/public-apis/public-apis)
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-white/10 text-slate-200">
                    100% Free · Zero API Keys Needed
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold flex items-center gap-2.5 pt-1">
                  <Globe className="w-6 h-6 text-teal-300" />
                  Live Internet Dictionary &amp; Translator ({lang.englishName})
                </h2>
                <p className="text-xs sm:text-sm text-teal-100 max-w-2xl leading-relaxed">
                  Real-time access to open dictionary definitions, studio human audio, human translation memory, and cultural geography powered entirely by keyless community APIs from the GitHub Public APIs catalog.
                </p>
              </div>

              <a
                href="https://github.com/public-apis/public-apis"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium border border-white/20 transition-colors"
                title="View GitHub Public APIs Directory"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                public-apis Catalog
              </a>
            </div>

            {/* Sub-tab Navigation */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
              {[
                { id: 'dict' as const, label: 'Live Dictionary & Audio', icon: Search, badge: 'Free Dict + Wiktionary' },
                { id: 'translator' as const, label: 'Sentence Translator', icon: Languages, badge: 'MyMemory API' },
                { id: 'countries' as const, label: `${lang.englishName} Speaking Countries`, icon: Compass, badge: 'REST Countries API' },
                { id: 'catalog' as const, label: 'Public APIs Health & Catalog', icon: Activity, badge: '4 Free APIs' },
              ].map((sub) => {
                const Icon = sub.icon;
                const active = apiSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setApiSubTab(sub.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                      active
                        ? 'bg-amber-400 text-slate-950 shadow-md font-bold'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{sub.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-normal ${
                        active ? 'bg-amber-500/40 text-slate-950' : 'bg-black/20 text-teal-200'
                      }`}
                    >
                      {sub.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SUB-TAB 1: LIVE DICTIONARY & STUDIO AUDIO */}
          {apiSubTab === 'dict' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRunOnlineLookup();
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3"
                >
                  <input
                    type="text"
                    value={onlineQuery}
                    onChange={(e) => setOnlineQuery(e.target.value)}
                    placeholder={`Type any English, Urdu, or ${lang.englishName} word or phrase (e.g. hello, کتاب, Schule)...`}
                    className="sm:col-span-6 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                  <select
                    value={onlineDirection}
                    onChange={(e) =>
                      setOnlineDirection(e.target.value as 'auto' | 'to-target' | 'to-english')
                    }
                    aria-label="Lookup translation direction"
                    className="sm:col-span-3 px-3 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium"
                  >
                    <option value="auto">Auto Detect Direction</option>
                    <option value="to-target">English → {lang.englishName}</option>
                    <option value="to-english">{lang.englishName} → English &amp; Urdu</option>
                  </select>
                  <button
                    type="submit"
                    disabled={onlineLoading || !onlineQuery.trim()}
                    className="sm:col-span-3 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    <Search className="w-4 h-4" />
                    {onlineLoading ? 'Searching...' : 'Search Net Free'}
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>
                    Consults <strong>Free Dictionary API</strong> (audio &amp; IPA) + <strong>Wiktionary</strong> (definitions) + <strong>MyMemory</strong> (Urdu/English pairs).
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    ● Keyless &amp; Instant
                  </span>
                </div>
              </div>

              {onlineError && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span>{onlineError}</span>
                </div>
              )}

              {onlineResult && (
                <div className="space-y-4">
                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                      {onlineResult.onlineUsed ? (
                        <Globe className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <WifiOff className="w-4 h-4 text-amber-600" />
                      )}
                      <span>
                        {onlineResult.onlineUsed
                          ? `Live Result via Public APIs (${onlineResult.providersConsulted.join(' + ')})`
                          : onlineResult.fallbackNotice || 'Offline 2,300-word pack fallback'}
                      </span>
                    </div>
                    <span className="text-slate-500 font-medium">Free Public APIs · No Token Required</span>
                  </div>

                  {onlineResult.liveEntries.map((entry) => {
                    const isSaved =
                      savedOnlineIds.has(entry.id) || allVocab.some((v) => v.word === entry.word);
                    const isPlaying = playingAudioId === entry.id;

                    return (
                      <div
                        key={entry.id}
                        className="bg-white dark:bg-[#111827] border border-teal-300 dark:border-teal-800 border-t-4 border-t-[#0D9488] rounded-2xl p-6 sm:p-7 space-y-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-teal-100 dark:bg-teal-950/60 text-[#0D9488]">
                                {entry.partOfSpeech || 'Vocabulary'}
                              </span>
                              <span className="text-xs text-slate-500">
                                {entry.sourceProvider || 'Public APIs Catalog'}
                              </span>
                            </div>
                            <h3
                              className={`text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1.5 ${
                                lang.rtl ? 'font-arabic' : ''
                              }`}
                              dir={lang.rtl ? 'rtl' : 'ltr'}
                            >
                              {entry.word}
                            </h3>
                            {entry.ipa && (
                              <div className="text-xs font-mono text-slate-500 mt-1">
                                IPA: [{entry.ipa}]
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {entry.audioUrl ? (
                              <button
                                type="button"
                                onClick={() => handlePlayAudio(entry.id, entry.audioUrl, entry.word)}
                                className={`px-3 py-2 min-w-[162px] justify-center rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.97] ${
                                  isPlaying
                                    ? 'bg-emerald-600 text-white border-transparent shadow-[0_0_0_2px_rgba(52,211,153,0.9)]'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100'
                                }`}
                                title="Play native human audio from Free Dictionary API"
                              >
                                <Play className="w-3.5 h-3.5 shrink-0" />
                                <span>{isPlaying ? 'Playing Audio...' : 'Studio Human Audio'}</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => speakText(entry.word, lang.speechLocale)}
                              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-xs font-medium flex items-center gap-1.5"
                              title="Speech Synthesis"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-[#0D9488]" />
                              <span>Listen (TTS)</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSaveOnlineEntry(entry)}
                              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                                isSaved
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[#0F294A] hover:bg-[#173B69] text-white'
                              }`}
                            >
                              {isSaved ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                              {isSaved ? 'Saved to Library & SM-2' : 'Save to Library & SM-2'}
                            </button>
                          </div>
                        </div>

                        {/* Meanings */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                            <div className="text-[11px] text-slate-500 font-medium">English Meaning</div>
                            <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                              {entry.meaningEn}
                            </div>
                          </div>
                          <div
                            className="p-3.5 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-900"
                            dir="rtl"
                          >
                            <div className="text-[11px] text-teal-800 dark:text-teal-300 font-medium">
                              اردو مفہوم (Urdu Meaning)
                            </div>
                            <div className="text-base font-urdu font-medium text-teal-950 dark:text-teal-100 mt-0.5">
                              {entry.meaningUr}
                            </div>
                          </div>
                        </div>

                        {/* Examples */}
                        {(entry.exampleSentence || entry.exampleTranslationEn) && (
                          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                            <div className="text-[11px] text-[#0D9488] font-semibold">Usage Context &amp; Sentence</div>
                            {entry.exampleSentence && (
                              <div
                                className={`text-sm font-medium text-slate-900 dark:text-white ${
                                  lang.rtl ? 'font-arabic' : ''
                                }`}
                                dir={lang.rtl ? 'rtl' : 'ltr'}
                              >
                                {entry.exampleSentence}
                              </div>
                            )}
                            {entry.exampleTranslationEn && (
                              <div className="text-slate-600 dark:text-slate-400">
                                {entry.exampleTranslationEn}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Synonyms & Antonyms */}
                        {((entry.synonyms && entry.synonyms.length > 0) ||
                          (entry.antonyms && entry.antonyms.length > 0)) && (
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                            {entry.synonyms && entry.synonyms.length > 0 && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-500 font-medium">Synonyms:</span>
                                {entry.synonyms.map((s) => (
                                  <span
                                    key={s}
                                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                                  >
                                    {s}
                                  </span>
                                ))}
                              </div>
                            )}
                            {entry.antonyms && entry.antonyms.length > 0 && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-500 font-medium">Antonyms:</span>
                                {entry.antonyms.map((a) => (
                                  <span
                                    key={a}
                                    className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                                  >
                                    {a}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Offline pack local matches */}
                  {onlineResult.localMatches.length > 0 && (
                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center justify-between">
                        <span>Offline {lang.englishName} 2,300-Word Pack Matches</span>
                        <span className="text-xs font-normal text-slate-500">
                          {onlineResult.localMatches.length} matches found
                        </span>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {onlineResult.localMatches.map((m) => (
                          <div
                            key={m.id}
                            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40"
                          >
                            <div>
                              <div
                                className={`font-semibold text-slate-900 dark:text-white ${
                                  lang.rtl ? 'font-arabic' : ''
                                }`}
                                dir={lang.rtl ? 'rtl' : 'ltr'}
                              >
                                {m.word}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {m.meaningEn} · <span className="font-urdu">{m.meaningUr}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => speakText(m.word, lang.speechLocale)}
                              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]"
                              title="Listen"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-[#0D9488]" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 2: SENTENCE TRANSLATOR (MYMEMORY API) */}
          {apiSubTab === 'translator' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Languages className="w-5 h-5 text-[#0D9488]" />
                    Sentence Translation &amp; Memory Pairs (MyMemory Public API)
                  </h3>
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    Collaborative Translation Memory · 100+ Languages
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      From Language
                    </label>
                    <select
                      value={sentenceFrom}
                      onChange={(e) => setSentenceFrom(e.target.value as 'en' | 'target' | 'ur')}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium"
                    >
                      <option value="en">English</option>
                      <option value="target">{lang.englishName} ({lang.nativeName})</option>
                      <option value="ur">اردو (Urdu)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      To Language
                    </label>
                    <select
                      value={sentenceTo}
                      onChange={(e) => setSentenceTo(e.target.value as 'en' | 'target' | 'ur')}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium"
                    >
                      <option value="target">{lang.englishName} ({lang.nativeName})</option>
                      <option value="en">English</option>
                      <option value="ur">اردو (Urdu)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <textarea
                    rows={3}
                    value={sentenceInput}
                    onChange={(e) => setSentenceInput(e.target.value)}
                    placeholder={`Enter any phrase or sentence to translate (e.g. "Where is the nearest hospital?", "أين أقرب مستشفى؟", "Guten Morgen, wie geht es Ihnen?")...`}
                    className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {['Where is the train station?', 'Could you please help me?', 'Thank you very much!'].map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSentenceInput(preset)}
                          className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={sentenceLoading || !sentenceInput.trim()}
                    onClick={() => void handleTranslateSentence()}
                    className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-2 transition-colors"
                  >
                    <Languages className="w-4 h-4" />
                    {sentenceLoading ? 'Translating...' : 'Translate Sentence Free'}
                  </button>
                </div>
              </div>

              {sentenceError && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span>{sentenceError}</span>
                </div>
              )}

              {sentenceResult && (
                <div className="bg-white dark:bg-[#111827] border border-teal-300 dark:border-teal-800 rounded-2xl p-6 sm:p-7 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0D9488] flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      {sentenceResult.provider}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold">
                      {sentenceResult.matchScore}% Match Score
                    </span>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-xs text-slate-500 font-medium">Original Query:</div>
                    <div className="text-base text-slate-700 dark:text-slate-300 font-medium">
                      {sentenceResult.sourceText}
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-[#0D9488] font-semibold">Translation:</div>
                      <div
                        className={`text-2xl font-bold text-slate-900 dark:text-white mt-1 ${
                          sentenceTo === 'target' && lang.rtl ? 'font-arabic' : sentenceTo === 'ur' ? 'font-urdu' : ''
                        }`}
                        dir={sentenceTo === 'ur' || (sentenceTo === 'target' && lang.rtl) ? 'rtl' : 'ltr'}
                      >
                        {sentenceResult.translatedText}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          speakText(
                            sentenceResult.translatedText,
                            sentenceTo === 'target'
                              ? lang.speechLocale
                              : sentenceTo === 'ur'
                              ? 'ur-PK'
                              : 'en-US'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-xs font-medium flex items-center gap-1.5"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#0D9488]" />
                        Listen to Sentence
                      </button>
                    </div>
                  </div>

                  {sentenceResult.matches.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Community Translation Memory Matches ({sentenceResult.matches.length}):
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {sentenceResult.matches.map((m) => (
                          <div
                            key={m.id}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1 bg-slate-50/50 dark:bg-slate-900/40"
                          >
                            <div className="font-medium text-slate-900 dark:text-white">
                              {m.translation}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span>By: {m.createdBy}</span>
                              <span className="font-semibold text-teal-600">{m.quality}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 3: COUNTRY CULTURAL IMMERSION (REST COUNTRIES API) */}
          {apiSubTab === 'countries' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Compass className="w-5 h-5 text-[#0D9488]" />
                      Sovereign Regions &amp; Countries Speaking {lang.englishName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live demographic and geographic data fetched from the keyless <strong>REST Countries API</strong> (public-apis catalog).
                    </p>
                  </div>
                  <input
                    type="text"
                    value={countriesFilter}
                    onChange={(e) => setCountriesFilter(e.target.value)}
                    placeholder="Filter country or capital..."
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-[#0D9488]"
                  />
                </div>

                {countriesLoading && countriesList.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500 animate-pulse">
                    Connecting to REST Countries Public API...
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {countriesList
                      .filter((c) => {
                        const q = countriesFilter.toLowerCase().trim();
                        if (!q) return true;
                        return (
                          c.name.toLowerCase().includes(q) ||
                          c.officialName.toLowerCase().includes(q) ||
                          c.capital.toLowerCase().includes(q) ||
                          (c.nativeName && c.nativeName.toLowerCase().includes(q))
                        );
                      })
                      .map((c) => (
                        <div
                          key={c.code}
                          className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm space-y-3 hover:border-teal-400 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-3xl leading-none">{c.flagEmoji}</div>
                              <h4 className="font-bold text-base text-slate-900 dark:text-white mt-1.5">
                                {c.name}
                              </h4>
                              {c.nativeName && (
                                <div
                                  className={`text-xs text-[#0D9488] font-medium ${
                                    lang.rtl ? 'font-arabic' : ''
                                  }`}
                                  dir={lang.rtl ? 'rtl' : 'ltr'}
                                >
                                  {c.nativeName}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => speakText(c.nativeName || c.name, lang.speechLocale)}
                              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0D9488]"
                              title="Listen to native country name"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-slate-500">
                                <MapPin className="w-3.5 h-3.5 text-rose-500" /> Capital:
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {c.capital}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-slate-500">
                                <Users className="w-3.5 h-3.5 text-sky-500" /> Population:
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {c.population.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-slate-500">
                                <Coins className="w-3.5 h-3.5 text-amber-500" /> Currency:
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[140px]">
                                {c.currencies.join(', ') || 'Local currency'}
                              </span>
                            </div>
                          </div>

                          <div className="pt-2 text-[11px] text-slate-500 flex items-center justify-between">
                            <span>{c.region} · {c.subregion}</span>
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                              {c.code}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 4: PUBLIC APIS CATALOG & HEALTH MONITOR */}
          {apiSubTab === 'catalog' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-emerald-600" />
                      Curated Free APIs from github.com/public-apis/public-apis
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      LinguaMaster integrates these 4 public APIs with zero API keys and 100% free community access.
                    </p>
                  </div>
                  <a
                    href="https://github.com/public-apis/public-apis"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Visit GitHub Repository
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(apiCatalog.length > 0
                    ? apiCatalog.map((item) => ({
                        id: item.id,
                        name: item.name,
                        category: item.category,
                        desc: item.description,
                        auth: item.auth,
                      }))
                    : [
                        {
                          id: 'free-dict',
                          name: 'Free Dictionary API',
                          category: 'Dictionaries',
                          desc: 'Definitions, parts of speech, phonetic spellings, usage examples, and human audio recordings.',
                          auth: 'None (Free)',
                        },
                        {
                          id: 'mymemory',
                          name: 'MyMemory Translated API',
                          category: 'Translation',
                          desc: "The world's largest translation memory pairs across 100+ languages including English and Urdu.",
                          auth: 'None (Free)',
                        },
                        {
                          id: 'wiktionary',
                          name: 'Wiktionary REST API',
                          category: 'Open Knowledge',
                          desc: 'Multilingual lexicographical data and grammatical categories maintained by Wikimedia Foundation.',
                          auth: 'None (Free)',
                        },
                        {
                          id: 'rest-countries',
                          name: 'REST Countries Public API',
                          category: 'Geocoding & Open Data',
                          desc: 'Sovereign country data, flags, native names, capitals, and currencies where target languages are spoken.',
                          auth: 'None (Free)',
                        },
                      ]
                  ).map((api) => {
                    const ping = pingStatus[api.id];
                    return (
                      <div
                        key={api.id}
                        className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-wide">
                              {api.category}
                            </span>
                            <h4 className="font-bold text-slate-900 dark:text-white text-base">
                              {api.name}
                            </h4>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                            Auth: {api.auth}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {api.desc}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => void handlePingProvider(api.id)}
                            disabled={ping?.loading}
                            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#0D9488] text-xs font-medium flex items-center gap-1.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                          >
                            <Activity className="w-3.5 h-3.5 text-[#0D9488]" />
                            {ping?.loading ? 'Pinging API...' : 'Ping Live API'}
                          </button>

                          {ping && !ping.loading && (
                            <span
                              className={`text-xs font-semibold flex items-center gap-1.5 ${
                                ping.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  ping.ok ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                              {ping.latencyMs ? `${ping.latencyMs} ms · 200 OK` : ping.message}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SM-2 REVISION & WEAK WORDS */}
      {(viewMode === 'revision' || viewMode === 'weak') && (
        <div className="space-y-6 max-w-3xl mx-auto">
          {/* Revision Queue & Accuracy Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-rose-500 rounded-xl p-4">
              <div className="text-xs text-slate-500">Overdue Queue</div>
              <div className="text-xl font-semibold text-rose-600 tabular-nums mt-0.5">
                {overdueCards.length}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#0D9488] rounded-xl p-4">
              <div className="text-xs text-slate-500">Due Today</div>
              <div className="text-xl font-semibold text-[#0D9488] tabular-nums mt-0.5">
                {todayDueCards.length}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-amber-500 rounded-xl p-4">
              <div className="text-xs text-slate-500">Hard Cards</div>
              <div className="text-xl font-semibold text-amber-600 tabular-nums mt-0.5">
                {hardCards.length}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-sky-500 rounded-xl p-4">
              <div className="text-xs text-slate-500">Reviewed Today</div>
              <div className="text-xl font-semibold tabular-nums mt-0.5">{reviewedTodayCount}</div>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-indigo-500 rounded-xl p-4">
              <div className="text-xs text-slate-500">Revision Accuracy</div>
              <div className="text-xl font-semibold tabular-nums mt-0.5">
                {revisionAccuracy.accuracyPct}%
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-[#0D9488]" />
                  {viewMode === 'weak' ? 'My Weak Words Review' : 'SM-2 Spaced Revision'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {viewMode === 'weak'
                    ? `${weakCards.length} weak SM-2 cards · ${difficultWordsForLang.length} saved difficult phrases`
                    : `${dueCards.length} due now (${overdueCards.length} overdue, ${hardCards.length} hard) · ${langRevisions.length} total in ${lang.englishName} deck`}
                </p>
              </div>
              {viewMode === 'revision' && allVocab.length > 0 && (
                <button
                  type="button"
                  onClick={handleSeedCoreWords}
                  className="min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-lg border border-[#0D9488] text-[#0D9488] hover:bg-[#0D9488] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add 10 Core Words to SM-2
                </button>
              )}
            </div>

            {!activeRevisionCard ? (
              dueCards.length === 0 && sessionReviewedCount > 0 ? (
                <div className="p-6 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800 text-center space-y-3">
                  <Award className="w-8 h-8 text-emerald-600 mx-auto" />
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Revision Session Complete!
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 tabular-nums">
                    Reviewed <strong>{sessionReviewedCount}</strong> card
                    {sessionReviewedCount === 1 ? '' : 's'} with{' '}
                    <strong>{Math.round((sessionPassedCount / sessionReviewedCount) * 100)}%</strong>{' '}
                    recall accuracy.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSessionReviewedCount(0);
                        setSessionPassedCount(0);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold"
                    >
                      Practice Full Deck
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('library')}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium"
                    >
                      Browse Vocabulary Library
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {viewMode === 'weak'
                      ? 'No weak SM-2 cards flagged yet! Missed items from quizzes or Document Lab appear here automatically.'
                      : 'No cards in your SM-2 deck yet. Add words from the Vocabulary Library or Document Lab!'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {viewMode === 'revision' && allVocab.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSeedCoreWords}
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Seed 10 Starter Words
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setViewMode('library')}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium"
                    >
                      Browse Vocabulary Library
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                  <div className="text-xs text-slate-500 tabular-nums">
                    Queue: {classifyRevisionQueue(activeRevisionCard).toUpperCase()} · Interval:{' '}
                    {activeRevisionCard.intervalDays}d · Ease: {activeRevisionCard.easeFactor} · Weak
                    count: {activeRevisionCard.weakCount}
                  </div>
                  <div
                    className={`text-3xl font-semibold text-slate-900 dark:text-white ${
                      lang.rtl ? 'font-arabic' : ''
                    }`}
                    dir={lang.rtl ? 'rtl' : 'ltr'}
                  >
                    {activeRevisionCard.word}
                  </div>
                  <div className="text-xs font-mono text-slate-500">{activeRevisionCard.ipa}</div>
                  <button
                    type="button"
                    onClick={() => speakText(activeRevisionCard.word, lang.speechLocale)}
                    className="mx-auto min-h-[44px] px-4 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0D9488]" />
                    Listen
                  </button>

                  {flipped && (
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-lg font-medium text-[#0D9488]">
                        {activeRevisionCard.meaningEn}
                      </div>
                      <div
                        className="text-base font-urdu text-slate-700 dark:text-slate-200"
                        dir="rtl"
                        lang="ur"
                      >
                        {activeRevisionCard.meaningUr}
                      </div>
                      {activeRevisionCard.example && (
                        <div className="text-xs text-slate-500 pt-1">
                          {activeRevisionCard.example}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!flipped ? (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#0F294A] text-white text-sm font-medium"
                  >
                    Reveal Meaning &amp; Example (Space)
                  </button>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleRate(1)}
                      className="min-h-[48px] py-2.5 px-3 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium"
                    >
                      Forgot [1]
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(3)}
                      className="min-h-[48px] py-2.5 px-3 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-medium"
                    >
                      Hard [2]
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(4)}
                      className="min-h-[48px] py-2.5 px-3 rounded-xl border border-[#0D9488] text-[#0D9488] text-xs font-medium"
                    >
                      Good [3]
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(5)}
                      className="min-h-[48px] py-2.5 px-3 rounded-xl bg-[#0D9488] text-white text-xs font-medium"
                    >
                      Easy [4]
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Saved Difficult Words & Phrases (strictly scoped to active language) */}
          {viewMode === 'weak' && difficultWordsForLang.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Saved Difficult Words &amp; Phrases ({lang.englishName})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {difficultWordsForLang.map((phrase) => (
                  <div key={phrase} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-900 dark:text-white">{phrase}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakText(phrase, lang.speechLocale, { rate: 0.7 })}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#0D9488]" />
                        Slow
                      </button>
                      {onRemoveDifficultWord && (
                        <button
                          type="button"
                          onClick={() => onRemoveDifficultWord(phrase)}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600"
                          title="Remove from difficult list"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Revision History */}
          {viewMode === 'revision' && revisionHistory.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#0D9488]" />
                Recent Revision Log ({lang.englishName})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {revisionHistory
                  .filter((h) => h.languageId === lang.id)
                  .slice(0, 8)
                  .map((entry) => (
                    <div key={entry.id} className="py-2 flex items-center justify-between">
                      <span className="font-medium text-slate-900 dark:text-white">
                        {entry.word}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        Rating {entry.quality}/5 · Next {entry.intervalDays}d ·{' '}
                        {(entry.responseMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MISTAKE REVIEW */}
      {viewMode === 'mistakes' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-rose-500" />
            Mistake Log &amp; Targeted Revision
          </h2>
          {langMistakes.length === 0 ? (
            <p className="text-sm text-slate-500">
              No logged mistakes for {lang.englishName} yet. Any wrong answers in quizzes or
              grammar checks are saved here for review.
            </p>
          ) : (
            <div className="space-y-3">
              {langMistakes.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-4 text-sm"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500">{m.source}</div>
                    <div className="font-medium text-slate-900 dark:text-white">{m.prompt}</div>
                    <div className="text-xs">
                      <span className="text-rose-600">Your answer: {m.userAnswer}</span>
                      {' · '}
                      <span className="text-emerald-600 font-medium">
                        Correct: {m.correctAnswer}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {m.explanationEn}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onClearMistake(m.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Mark Reviewed
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
