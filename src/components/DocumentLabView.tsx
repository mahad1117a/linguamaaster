import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cpu,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import { getLanguageMeta } from '../data/languages';
import type { LanguageId, UserProfile, VocabularyEntry } from '../types/academy';

interface ProviderAvailability {
  kind: 'rule-based' | 'local-ai' | 'public-ai';
  name: string;
  available: boolean;
  requiresExternalTransfer: boolean;
  requiresApiKey: false;
  capabilities: string[];
  reason: string;
  rateLimitNote?: string;
}

interface DocumentChunk {
  id: string;
  index: number;
  sourceRef: string;
  text: string;
  wordCount: number;
}

interface ExtractedDocument {
  metadata: {
    id: string;
    fileName: string;
    fileType: 'pdf' | 'docx' | 'xlsx' | 'pptx';
    sizeBytes: number;
    unitCount: number;
    unitLabel: string;
    wordCount: number;
    charCount: number;
    extractedAt: string;
    detectedLanguageHint: string;
  };
  cleanText: string;
  chunks: DocumentChunk[];
}

interface FlashcardSuggestion {
  id: string;
  term: string;
  meaningEn: string;
  meaningUr: string;
  contextSentence: string;
  sourceRef: string;
  partOfSpeech: string;
}

interface DocumentAnalysisOutput {
  provenance: 'rule-based' | 'local-ai' | 'public-ai';
  isAiGenerated: boolean;
  providerLabel: string;
  fallbackNotice?: string;
  summary: string[];
  keywords: { term: string; score: number; frequency: number }[];
  vocabulary: FlashcardSuggestion[];
  exercises: {
    id: string;
    type: 'cloze' | 'comprehension';
    question: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    sourceRef: string;
  }[];
}

interface DocumentAskOutput {
  provenance: 'rule-based' | 'local-ai' | 'public-ai';
  isAiGenerated: boolean;
  providerLabel: string;
  fallbackNotice?: string;
  answer: string;
  citations: { sourceRef: string; excerpt: string; relevance: number }[];
}

interface DocumentLabViewProps {
  profile: UserProfile;
  onSaveFlashcardToDeck: (entry: VocabularyEntry) => void;
}

export const DocumentLabView: React.FC<DocumentLabViewProps> = ({
  profile,
  onSaveFlashcardToDeck,
}) => {
  const lang = getLanguageMeta(profile.activeLanguageId);

  const [providers, setProviders] = useState<ProviderAvailability[]>([]);
  const [backendOffline, setBackendOffline] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<'rule-based' | 'local-ai' | 'public-ai'>('rule-based');
  const [pendingExternalFile, setPendingExternalFile] = useState<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [extractedDoc, setExtractedDoc] = useState<ExtractedDocument | null>(null);
  const [analysis, setAnalysis] = useState<DocumentAnalysisOutput | null>(null);
  const [savedCardIds, setSavedCardIds] = useState<string[]>([]);

  const [docTab, setDocTab] = useState<'summary' | 'flashcards' | 'exercises' | 'text' | 'qa'>('summary');
  const [inDocSearch, setInDocSearch] = useState('');
  const [exerciseAnswers, setExerciseAnswers] = useState<Record<string, string>>({});

  // Grounded Q&A
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<{ q: string; res: DocumentAskOutput }[]>([]);

  const [csrfToken, setCsrfToken] = useState<string>('');

  const refreshSession = async (): Promise<string> => {
    const resp = await fetch('/api/session', { credentials: 'same-origin' });
    if (!resp.ok) throw new Error('Session unavailable');
    const data = (await resp.json()) as { csrfToken?: string };
    const token = data.csrfToken || resp.headers.get('X-CSRF-Token') || '';
    setCsrfToken(token);
    return token;
  };

  const ensureCsrfToken = async (): Promise<string> => {
    if (csrfToken) return csrfToken;
    return refreshSession();
  };

  const checkProviderStatus = () => {
    fetch('/api/ai/status', { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error('Server unreachable');
        const headerToken = r.headers.get('X-CSRF-Token');
        if (headerToken) setCsrfToken(headerToken);
        return r.json();
      })
      .then((data: { providers?: ProviderAvailability[]; activeDefault?: 'rule-based' | 'local-ai' }) => {
        setBackendOffline(false);
        if (Array.isArray(data.providers)) setProviders(data.providers);
        if (data.activeDefault) setSelectedProvider(data.activeDefault);
      })
      .catch(() => {
        setBackendOffline(true);
      });
  };

  useEffect(() => {
    checkProviderStatus();
  }, []);

  const uploadAndAnalyze = async (file: File, externalConfirmed: boolean) => {
    setUploading(true);
    setErrorMsg(null);
    try {
      let token = await ensureCsrfToken();

      const buildFormData = () => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('targetLanguage', lang.englishName);
        fd.append('provider', selectedProvider);
        fd.append('externalTransferConfirmed', String(externalConfirmed));
        return fd;
      };

      let res = await fetch('/api/documents/analyze', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': token },
        body: buildFormData(),
      });

      if (res.status === 401 || res.status === 403) {
        token = await refreshSession();
        res = await fetch('/api/documents/analyze', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': token },
          body: buildFormData(),
        });
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Failed to analyze document.');
      }

      setBackendOffline(false);
      setExtractedDoc(data.document);
      setAnalysis(data.analysis);
      setQaHistory([]);
      setSavedCardIds([]);
      setExerciseAnswers({});
      setDocTab('summary');
    } catch (err) {
      if (err instanceof TypeError) {
        setBackendOffline(true);
        setErrorMsg(
          'Document server is currently offline or unreachable. Reconnect to parse new uploads; your saved academy lessons and SM-2 cards remain available offline.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Document processing error.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    const providerInfo = providers.find((p) => p.kind === selectedProvider);
    if (providerInfo?.requiresExternalTransfer) {
      setPendingExternalFile(file);
      return;
    }
    uploadAndAnalyze(file, false);
  };

  const handleDeleteDocument = async () => {
    if (!extractedDoc) return;
    try {
      const token = await ensureCsrfToken();
      await fetch(`/api/documents/${encodeURIComponent(extractedDoc.metadata.id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': token },
      });
    } catch {
      // Clear locally regardless
    }
    setExtractedDoc(null);
    setAnalysis(null);
    setQaHistory([]);
    setInDocSearch('');
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extractedDoc || !question.trim()) return;
    const currentQ = question.trim();
    setAsking(true);
    setErrorMsg(null);
    try {
      const providerInfo = providers.find((p) => p.kind === selectedProvider);
      let token = await ensureCsrfToken();
      const payload = JSON.stringify({
        documentId: extractedDoc.metadata.id,
        question: currentQ,
        targetLanguage: lang.englishName,
        provider: selectedProvider,
        externalTransferConfirmed: Boolean(providerInfo?.requiresExternalTransfer),
        fallbackDocument: extractedDoc,
      });

      let res = await fetch('/api/documents/ask', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': token,
        },
        body: payload,
      });

      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.clone().json().catch(() => null)) as { code?: string } | null;
        if (errBody?.code === 'SESSION_REQUIRED' || errBody?.code === 'CSRF_INVALID') {
          token = await refreshSession();
          res = await fetch('/api/documents/ask', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': token,
            },
            body: payload,
          });
        }
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || 'Question failed.');
      setQaHistory((prev) => [{ q: currentQ, res: data }, ...prev]);
      setQuestion('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not answer question.');
    } finally {
      setAsking(false);
    }
  };

  const matchingChunks = useMemo(() => {
    if (!extractedDoc) return [];
    const q = inDocSearch.trim().toLowerCase();
    if (!q) return extractedDoc.chunks;
    return extractedDoc.chunks.filter(
      (c) => c.text.toLowerCase().includes(q) || c.sourceRef.toLowerCase().includes(q)
    );
  }, [extractedDoc, inDocSearch]);

  const promoteCard = (card: FlashcardSuggestion) => {
    onSaveFlashcardToDeck({
      id: `doc-${extractedDoc?.metadata.id.slice(0, 6) ?? 'x'}-${card.id}`,
      languageId: lang.id as LanguageId,
      word: card.term,
      meaningEn: card.meaningEn,
      meaningUr: card.meaningUr,
      pronunciation: card.term,
      ipa: '—',
      partOfSpeech: card.partOfSpeech,
      cefrLevel: profile.progressByLanguage?.[lang.id]?.currentLevel ?? 'A1',
      topic: `Doc: ${extractedDoc?.metadata.fileName ?? 'Upload'}`,
      difficulty: 'Core',
      similarityToEnglish: 'Medium',
      frequencyRank: 900,
      exampleSentence: card.contextSentence || card.term,
      exampleTranslationEn: card.meaningEn,
      exampleTranslationUr: card.meaningUr,
      synonyms: [],
      antonyms: [],
      relatedWords: [],
      commonMistakeEn: `Extracted from ${card.sourceRef}`,
      commonMistakeUr: `${card.sourceRef} سے حاصل کردہ لفظ`,
    });
    setSavedCardIds((prev) => [...prev, card.id]);
  };

  return (
    <div className="space-y-6">
      {/* Header & Keyless Provider Status */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#0D9488]" />
              Document Lab — Keyless Study Extraction &amp; Analysis
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Upload PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) study files. Extraction, summaries, keywords, flashcards, and search work locally with <strong>zero API keys required</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            <ShieldCheck className="w-4 h-4" />
            No API Key Needed
          </div>
        </div>

        {backendOffline && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                Document parsing backend is currently unreachable. Core lessons, vocabulary, and SM-2 revision work offline; reconnect to parse new documents.
              </span>
            </div>
            <button
              type="button"
              onClick={checkProviderStatus}
              className="px-3 py-1 rounded bg-amber-600 text-white font-medium"
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Provider Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {providers.map((prov) => (
            <button
              key={prov.kind}
              type="button"
              disabled={!prov.available}
              onClick={() => setSelectedProvider(prov.kind)}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                selectedProvider === prov.kind
                  ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10'
                  : 'border-slate-200 dark:border-slate-800'
              } ${!prov.available ? 'opacity-60 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#0D9488]" />
                  {prov.name}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  {prov.available ? 'Available' : 'Unavailable'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {prov.reason}
              </p>
            </button>
          ))}
        </div>

        {/* Upload Dropzone */}
        <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0D9488] rounded-xl p-6 text-center cursor-pointer transition-colors">
          <input
            type="file"
            accept=".pdf,.docx,.xlsx,.pptx"
            className="hidden"
            onChange={(e) => {
              handleFilePicked(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Upload className="w-7 h-7 text-[#0D9488] mx-auto" />
          <div className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
            {uploading ? 'Extracting & analyzing document in memory...' : 'Click to upload .pdf, .docx, .xlsx, or .pptx (max 15 MB)'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Preserves exact page, section, sheet, and slide references · Processed in memory with zero disk storage
          </div>
        </label>

        {errorMsg && (
          <div className="p-3.5 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal Before External AI Transfer */}
      {pendingExternalFile && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 text-amber-600 font-semibold">
              <AlertTriangle className="w-5 h-5" />
              Confirm External Processing
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You selected an external AI provider. Document excerpts from <strong>{pendingExternalFile.name}</strong> will be sent outside this server. Alternatively, you can process everything locally with Rule-Based NLP.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const f = pendingExternalFile;
                  setPendingExternalFile(null);
                  setSelectedProvider('rule-based');
                  uploadAndAnalyze(f, false);
                }}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Use Local Rule-Based Only
              </button>
              <button
                type="button"
                onClick={() => {
                  const f = pendingExternalFile;
                  setPendingExternalFile(null);
                  uploadAndAnalyze(f, true);
                }}
                className="px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium"
              >
                Confirm &amp; Send
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extracted Document Workspace */}
      {extractedDoc && analysis && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          {/* Document Metadata & Honest Provenance Bar */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                <span>{extractedDoc.metadata.fileType.toUpperCase()}</span>
                <span>·</span>
                <span className="tabular-nums">
                  {extractedDoc.metadata.unitCount} {extractedDoc.metadata.unitLabel}
                </span>
                <span>·</span>
                <span className="tabular-nums">{extractedDoc.metadata.wordCount} words</span>
                <span>·</span>
                <span>Detected: {extractedDoc.metadata.detectedLanguageHint}</span>
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0D9488]" />
                {extractedDoc.metadata.fileName}
              </h3>
              <div className="mt-1.5 text-xs font-medium text-[#1D4ED8] dark:text-blue-400">
                Source: {analysis.providerLabel} ({analysis.isAiGenerated ? 'AI-Generated' : 'Locally Processed — No AI'})
              </div>
              {analysis.fallbackNotice && (
                <div className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                  Note: {analysis.fallbackNotice}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleDeleteDocument}
              className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Document
            </button>
          </div>

          {/* Sub-Tabs */}
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg w-fit">
            {[
              { id: 'summary' as const, label: 'Summary & Keywords' },
              { id: 'flashcards' as const, label: `Flashcards (${analysis.vocabulary.length})` },
              { id: 'exercises' as const, label: `Exercises (${analysis.exercises.length})` },
              { id: 'text' as const, label: `Search & Text (${extractedDoc.chunks.length})` },
              { id: 'qa' as const, label: 'Document Q&A' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDocTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                  docTab === t.id
                    ? 'bg-white dark:bg-slate-800 text-[#0F294A] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {docTab === 'summary' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Key Points ({analysis.isAiGenerated ? 'AI Summary' : 'Extractive Local Summary'})
                </h4>
                <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                  {analysis.summary.map((line, i) => (
                    <li
                      key={i}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Extracted Keywords
                </h4>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {analysis.keywords.map((kw) => (
                    <div key={kw.term} className="px-4 py-2.5 flex items-center justify-between">
                      <span className="font-medium text-slate-900 dark:text-white">{kw.term}</span>
                      <span className="text-slate-500 tabular-nums">
                        {kw.frequency}x · {kw.score}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {docTab === 'flashcards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {analysis.vocabulary.map((card) => {
                const isSaved = savedCardIds.includes(card.id);
                return (
                  <div
                    key={card.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-500">
                          {card.sourceRef} · {card.partOfSpeech}
                        </div>
                        <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                          {card.term}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => promoteCard(card)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 ${
                          isSaved
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700'
                            : 'bg-[#0F294A] text-white'
                        }`}
                      >
                        {isSaved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        {isSaved ? 'Saved to Deck' : 'Save to SM-2'}
                      </button>
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-300">{card.meaningEn}</div>
                    <div className="text-xs font-urdu text-slate-600 dark:text-slate-300" dir="rtl">
                      {card.meaningUr}
                    </div>
                    {card.contextSentence && (
                      <div className="text-xs text-slate-500 italic">{card.contextSentence}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {docTab === 'exercises' && (
            <div className="space-y-4">
              {analysis.exercises.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No multi-sentence cloze exercises could be derived from this document.
                </p>
              ) : (
                analysis.exercises.map((ex) => {
                  const chosen = exerciseAnswers[ex.id];
                  return (
                    <div
                      key={ex.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="text-xs text-slate-500">{ex.sourceRef}</div>
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {ex.question}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {ex.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setExerciseAnswers((prev) => ({ ...prev, [ex.id]: opt }))}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                              chosen === opt
                                ? opt === ex.correctAnswer
                                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700'
                                  : 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700'
                                : 'border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {chosen && (
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {chosen === ex.correctAnswer ? 'Correct! ' : `Answer: ${ex.correctAnswer}. `}
                          {ex.explanation}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {docTab === 'text' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inDocSearch}
                  onChange={(e) => setInDocSearch(e.target.value)}
                  placeholder="Search inside extracted pages, sheets, or slides..."
                  className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {matchingChunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="text-xs font-semibold text-[#0D9488]">{chunk.sourceRef}</div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {chunk.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {docTab === 'qa' && (
            <div className="space-y-4">
              <form onSubmit={handleAskQuestion} className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question grounded in this document..."
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <button
                  type="submit"
                  disabled={asking}
                  className="px-4 py-2.5 rounded-xl bg-[#0F294A] text-white text-xs font-medium flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  {asking ? 'Searching...' : 'Ask'}
                </button>
              </form>

              <div className="space-y-3">
                {qaHistory.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Q: {item.q}
                    </div>
                    <div className="text-xs text-[#1D4ED8] dark:text-blue-400">
                      {item.res.providerLabel} ({item.res.isAiGenerated ? 'AI-Generated' : 'Local Rule-Based Match'})
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{item.res.answer}</p>
                    {item.res.citations.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        {item.res.citations.map((c, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-400"
                          >
                            <strong className="text-slate-800 dark:text-slate-200">{c.sourceRef}:</strong>{' '}
                            {c.excerpt}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
