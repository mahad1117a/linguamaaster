import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Globe,
  Layers,
  Mic,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getLanguageMeta, LANGUAGE_CATALOG } from '../data/languages';
import { useLanguageVocabulary } from '../data/vocabLoader';
import type { CustomCurriculumPack, LanguageId, VocabularyEntry } from '../types/academy';
import { speakText } from '../utils/speechEngine';
import { CountryFlag } from './BrandAndFlags';

interface QuickJumpModalProps {
  open: boolean;
  activeLanguageId: LanguageId;
  customPacks: CustomCurriculumPack[];
  onClose: () => void;
  onNavigate: (
    tab: 'home' | 'learn' | 'vocabulary' | 'practice' | 'documents' | 'profile',
    subTab?: string,
    vocabQuery?: string
  ) => void;
  onSwitchLanguage: (id: LanguageId) => void;
  onAddToRevision: (entry: VocabularyEntry) => void;
}

export const QuickJumpModal: React.FC<QuickJumpModalProps> = ({
  open,
  activeLanguageId,
  customPacks,
  onClose,
  onNavigate,
  onSwitchLanguage,
  onAddToRevision,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lang = getLanguageMeta(activeLanguageId);
  const { vocabulary } = useLanguageVocabulary(activeLanguageId, customPacks);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const shortcuts = useMemo(
    () => [
      { id: 'sc-alpha', label: `${lang.englishName} Alphabet & Harakat`, hint: 'Learn · Script & Sounds', icon: BookOpen, go: () => onNavigate('learn', 'alphabet') },
      { id: 'sc-phrase', label: `${lang.englishName} Survival Phrasebook`, hint: 'Learn · Daily Travel & Office', icon: Globe, go: () => onNavigate('learn', 'phrasebook') },
      { id: 'sc-vocab', label: `Browse 2,300 ${lang.englishName} Words`, hint: 'Vocabulary Library', icon: Layers, go: () => onNavigate('vocabulary') },
      { id: 'sc-online', label: 'Online Dictionary Lookup (Free)', hint: 'Live Internet · No API Key', icon: Globe, go: () => onNavigate('vocabulary', undefined, '__online__') },
      { id: 'sc-quiz', label: '2,300-Word Live Quiz Generator', hint: 'Practice Center', icon: Mic, go: () => onNavigate('practice', 'vocab-drill') },
      { id: 'sc-match', label: 'Speed Word Match Game', hint: 'Practice Center', icon: Sparkles, go: () => onNavigate('practice', 'vocab-match') },
      { id: 'sc-docs', label: 'Document Lab (PDF, Word, Excel, PPT)', hint: 'Keyless Study Extraction', icon: FileText, go: () => onNavigate('documents') },
    ],
    [lang.englishName, onNavigate]
  );

  const filteredShortcuts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return shortcuts;
    return shortcuts.filter(
      (s) => s.label.toLowerCase().includes(q) || s.hint.toLowerCase().includes(q)
    );
  }, [shortcuts, query]);

  const matchingLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return LANGUAGE_CATALOG.filter(
      (l) =>
        l.englishName.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.id === q
    );
  }, [query]);

  const matchingWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: VocabularyEntry[] = [];
    for (const v of vocabulary) {
      if (
        v.word.toLowerCase().includes(q) ||
        v.meaningEn.toLowerCase().includes(q) ||
        v.meaningUr.toLowerCase().includes(q) ||
        v.pronunciation.toLowerCase().includes(q)
      ) {
        results.push(v);
        if (results.length >= 6) break;
      }
    }
    return results;
  }, [vocabulary, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 min-h-dvh-safe bg-slate-950/60 backdrop-blur-xs flex items-start justify-center p-4 sm:pt-16"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump and Instant Word Search"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#0D9488] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-4 h-4 text-[#0D9488] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Jump anywhere or search 2,300 ${lang.englishName} words (e.g. station, phrasebook, Arabic)...`}
            className="flex-1 min-h-[44px] bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Jump"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[70dvh] overflow-y-auto p-3 space-y-4">
          {matchingLanguages.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-semibold text-slate-500">
                Switch Language Track
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {matchingLanguages.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onSwitchLanguage(l.id);
                      onClose();
                    }}
                    className="p-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0D9488] flex items-center gap-2.5 text-start text-xs"
                  >
                    <CountryFlag languageId={l.id} className="w-7 h-5 rounded shrink-0" />
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {l.englishName} ({l.nativeName})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingWords.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-semibold text-[#0D9488]">
                Instant {lang.englishName} Word Matches
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {matchingWords.map((w) => (
                  <div key={w.id} className="p-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold text-sm text-slate-900 dark:text-white ${lang.rtl ? 'font-arabic' : ''}`}
                          dir={lang.rtl ? 'rtl' : 'ltr'}
                        >
                          {w.word}
                        </span>
                        <span className="text-xs text-slate-500">· {w.meaningEn}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {w.pronunciation} ·{' '}
                        <span className="font-urdu" lang="ur" dir="rtl">
                          {w.meaningUr}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakText(w.word, lang.speechLocale)}
                        aria-label={`Listen to ${w.word}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]"
                      >
                        <Volume2 className="w-4 h-4 text-[#0D9488]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onAddToRevision(w);
                          onNavigate('vocabulary', undefined, w.word);
                          onClose();
                        }}
                        className="px-3 min-h-[44px] rounded-lg bg-[#0F294A] text-white text-xs font-medium"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <div className="px-2 text-[11px] font-semibold text-slate-500">
              Quick Navigation
            </div>
            {filteredShortcuts.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  sc.go();
                  onClose();
                }}
                className="w-full px-3 py-2.5 min-h-[44px] rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 flex items-center justify-between gap-3 text-start transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <sc.icon className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {sc.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{sc.hint}</div>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
