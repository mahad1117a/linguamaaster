import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  X,
} from 'lucide-react';
import { getLanguageMeta } from '../data/languages';
import type { LanguageId, UserProfile, VocabularyEntry } from '../types/academy';
import {
  analyzeDocumentLocallyClient,
  answerQuestionLocallyClient,
  detectAndValidateFileMeta,
  DocumentParsingError,
  validateMagicSignature,
  type ClientDocumentAnalysisOutput,
  type ClientDocumentAskOutput,
  type ClientExtractedDocument,
  type DocumentErrorCode,
  type DocumentWorkerStage,
} from '../utils/documentClientAnalysis';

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

type FlashcardSuggestion = ClientDocumentAnalysisOutput['vocabulary'][number];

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
  const [progressStage, setProgressStage] = useState<DocumentWorkerStage>('validating');
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');
  const [errorInfo, setErrorInfo] = useState<{ code?: DocumentErrorCode; message: string } | null>(
    null
  );
  const [extractedDoc, setExtractedDoc] = useState<ClientExtractedDocument | null>(null);
  const [analysis, setAnalysis] = useState<ClientDocumentAnalysisOutput | null>(null);
  const [savedCardIds, setSavedCardIds] = useState<string[]>([]);

  const [docTab, setDocTab] = useState<'summary' | 'flashcards' | 'exercises' | 'text' | 'qa'>('summary');
  const [inDocSearch, setInDocSearch] = useState('');
  const [exerciseAnswers, setExerciseAnswers] = useState<Record<string, string>>({});

  // Grounded Q&A
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<{ q: string; res: ClientDocumentAskOutput }[]>([]);

  const [csrfToken, setCsrfToken] = useState<string>('');
  const activeWorkerRef = useRef<Worker | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      activeWorkerRef.current?.terminate();
      activeAbortRef.current?.abort();
    };
  }, []);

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

  const parseFileWithWorker = async (
    file: File,
    signal: AbortSignal
  ): Promise<ClientExtractedDocument> => {
    setProgressStage('validating');
    setProgressPercent(10);
    setProgressMessage('Checking file format and magic-byte header...');

    const fileType = detectAndValidateFileMeta(file.name, file.type);
    const buffer = await file.arrayBuffer();
    if (signal.aborted) {
      throw new Error('Document parsing cancelled.');
    }
    const headerBytes = new Uint8Array(buffer.slice(0, 16));
    validateMagicSignature(headerBytes, fileType);

    if (typeof Worker === 'undefined') {
      throw new DocumentParsingError(
        'CORRUPTED_FILE',
        'Web Workers are unavailable in this environment for client extraction.'
      );
    }

    if (signal.aborted) {
      const abortErr = new Error('Document parsing cancelled by user.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    return new Promise<ClientExtractedDocument>((resolve, reject) => {
      const worker = new Worker(
        new URL('../workers/documentParser.worker.ts', import.meta.url),
        { type: 'module' }
      );
      activeWorkerRef.current = worker;

      const onAbort = () => {
        worker.terminate();
        activeWorkerRef.current = null;
        const abortErr = new Error('Document parsing cancelled by user.');
        abortErr.name = 'AbortError';
        reject(abortErr);
      };
      signal.addEventListener('abort', onAbort, { once: true });

      worker.onmessage = (
        ev: MessageEvent<
          | { type: 'PROGRESS'; stage: DocumentWorkerStage; percent: number; message: string }
          | { type: 'COMPLETE'; document: ClientExtractedDocument }
          | { type: 'ERROR'; code: DocumentErrorCode; message: string }
        >
      ) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'PROGRESS') {
          setProgressStage(msg.stage);
          setProgressPercent(msg.percent);
          setProgressMessage(msg.message);
        } else if (msg.type === 'COMPLETE') {
          signal.removeEventListener('abort', onAbort);
          worker.terminate();
          activeWorkerRef.current = null;
          resolve(msg.document);
        } else if (msg.type === 'ERROR') {
          signal.removeEventListener('abort', onAbort);
          worker.terminate();
          activeWorkerRef.current = null;
          reject(new DocumentParsingError(msg.code, msg.message));
        }
      };

      worker.onerror = () => {
        signal.removeEventListener('abort', onAbort);
        worker.terminate();
        activeWorkerRef.current = null;
        reject(
          new DocumentParsingError(
            'CORRUPTED_FILE',
            'Worker could not extract this file. Please verify it is uncorrupted.'
          )
        );
      };

      worker.postMessage(
        {
          type: 'PARSE_DOCUMENT',
          fileName: file.name,
          mimeType: file.type,
          buffer,
        },
        [buffer]
      );
    });
  };

  const handleCancelParsing = () => {
    activeAbortRef.current?.abort();
    activeWorkerRef.current?.terminate();
    activeWorkerRef.current = null;
    setUploading(false);
    setProgressPercent(0);
    setProgressMessage('');
    setErrorInfo({ message: 'Document processing was cancelled.' });
  };

  const uploadAndAnalyze = async (file: File, externalConfirmed: boolean) => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setUploading(true);
    setErrorInfo(null);
    setProgressStage('validating');
    setProgressPercent(8);
    setProgressMessage('Starting document pipeline...');

    let hasWorkerDoc = false;

    try {
      // Phase 1: Off-thread Web Worker extraction & client validation (0 KB initial bundle cost)
      let workerDoc: ClientExtractedDocument | null = null;
      try {
        workerDoc = await parseFileWithWorker(file, controller.signal);
      } catch (workerErr) {
        if (controller.signal.aborted) {
          throw workerErr;
        }
        // Fail immediately on explicit format/corruption/empty document taxonomy errors
        if (workerErr instanceof DocumentParsingError) {
          throw workerErr;
        }
      }

      if (workerDoc) {
        hasWorkerDoc = true;
        const localAnalysis = analyzeDocumentLocallyClient(workerDoc, lang.englishName);
        setExtractedDoc(workerDoc);
        setAnalysis(localAnalysis);
        setQaHistory([]);
        setSavedCardIds([]);
        setExerciseAnswers({});
        setDocTab('summary');
      }

      // If offline or local rule-based only and worker succeeded cleanly, optionally enhance on backend if reachable
      if (selectedProvider === 'rule-based' && workerDoc && (backendOffline || !navigator.onLine)) {
        return;
      }

      // Phase 2: Server-side analysis/session sync when backend is reachable or AI provider selected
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
        signal: controller.signal,
      });

      if (res.status === 401 || res.status === 403) {
        token = await refreshSession();
        res = await fetch('/api/documents/analyze', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': token },
          body: buildFormData(),
          signal: controller.signal,
        });
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        if (workerDoc && selectedProvider === 'rule-based') {
          // Keep offline worker extraction active cleanly
          return;
        }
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
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      if (err instanceof DocumentParsingError) {
        setErrorInfo({ code: err.code, message: err.message });
      } else if (err instanceof TypeError) {
        setBackendOffline(true);
        if (!hasWorkerDoc) {
          setErrorInfo({
            message:
              'Document server is currently offline or unreachable. Reconnect to use server AI providers; local Rule-Based extraction works in-browser.',
          });
        }
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Document processing error.',
        });
      }
    } finally {
      if (activeAbortRef.current === controller) {
        setUploading(false);
      }
    }
  };

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    const providerInfo = providers.find((p) => p.kind === selectedProvider);
    if (providerInfo?.requiresExternalTransfer) {
      setPendingExternalFile(file);
      return;
    }
    void uploadAndAnalyze(file, false);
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
    setErrorInfo(null);
    try {
      if (backendOffline || !navigator.onLine) {
        const localRes = answerQuestionLocallyClient(extractedDoc, currentQ);
        setQaHistory((prev) => [{ q: currentQ, res: localRes }, ...prev]);
        setQuestion('');
        return;
      }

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
      if (!res.ok || !data) {
        const localRes = answerQuestionLocallyClient(extractedDoc, currentQ);
        setQaHistory((prev) => [{ q: currentQ, res: localRes }, ...prev]);
        setQuestion('');
        return;
      }
      setQaHistory((prev) => [{ q: currentQ, res: data }, ...prev]);
      setQuestion('');
    } catch {
      const localRes = answerQuestionLocallyClient(extractedDoc, currentQ);
      setQaHistory((prev) => [{ q: currentQ, res: localRes }, ...prev]);
      setQuestion('');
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
    <section aria-label="Document Lab workspace" className="space-y-6">
      {/* Header & Keyless Provider Status */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#0D9488]" />
              Document Lab — Keyless Study Extraction &amp; Analysis
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Upload PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) study files. Extraction, summaries, keywords, flashcards, and search run in a dedicated background worker with <strong>zero API keys required</strong>.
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
                Remote AI server is offline. In-browser Web Worker extraction and Rule-Based NLP analysis remain available locally.
              </span>
            </div>
            <button
              type="button"
              onClick={checkProviderStatus}
              className="px-3.5 min-h-[44px] md:min-h-[34px] rounded-lg bg-amber-600 text-white font-medium"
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
              className={`p-3.5 min-h-[44px] rounded-xl border text-start transition-colors ${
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
            disabled={uploading}
            className="hidden"
            onChange={(e) => {
              handleFilePicked(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Upload className="w-7 h-7 text-[#0D9488] mx-auto" />
          <div className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
            {uploading
              ? 'Extracting & analyzing document in background worker...'
              : 'Click to upload .pdf, .docx, .xlsx, or .pptx (max 15 MB)'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Preserves exact page, section, sheet, and slide references · Processed in memory with zero disk storage
          </div>
        </label>

        {/* Streaming Worker Progress Bar + Cancel */}
        {uploading && (
          <div
            role="status"
            aria-live="polite"
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-medium text-slate-700 dark:text-slate-200 capitalize">
                Stage: {progressStage} — {progressMessage || 'Processing...'}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-semibold text-[#0D9488] tabular-nums">
                  {progressPercent}%
                </span>
                <button
                  type="button"
                  onClick={handleCancelParsing}
                  className="px-3 min-h-[44px] md:min-h-[32px] rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-medium flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#0D9488] transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(5, progressPercent))}%` }}
              />
            </div>
          </div>
        )}

        {errorInfo && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 space-y-1"
          >
            {errorInfo.code && (
              <div className="font-mono font-semibold uppercase tracking-wide text-[11px]">
                Error Code: {errorInfo.code}
              </div>
            )}
            <div>{errorInfo.message}</div>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal Before External AI Transfer */}
      {pendingExternalFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm external AI transfer"
          className="fixed inset-0 z-50 min-h-dvh-safe bg-black/50 flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 text-amber-600 font-semibold">
              <AlertTriangle className="w-5 h-5" />
              Confirm External Processing
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You selected an external AI provider. Document excerpts from <strong>{pendingExternalFile.name}</strong> will be sent outside this server. Alternatively, you can process everything locally with Rule-Based NLP.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const f = pendingExternalFile;
                  setPendingExternalFile(null);
                  setSelectedProvider('rule-based');
                  void uploadAndAnalyze(f, false);
                }}
                className="px-3.5 min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Use Local Rule-Based Only
              </button>
              <button
                type="button"
                onClick={() => {
                  const f = pendingExternalFile;
                  setPendingExternalFile(null);
                  void uploadAndAnalyze(f, true);
                }}
                className="px-4 min-h-[44px] rounded-lg bg-[#0F294A] text-white text-xs font-medium"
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
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0D9488]" />
                {extractedDoc.metadata.fileName}
              </h2>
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
              className="px-3.5 min-h-[44px] rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
                className={`px-3 min-h-[44px] md:min-h-[36px] rounded-md text-xs font-medium ${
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
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Key Points ({analysis.isAiGenerated ? 'AI Summary' : 'Extractive Local Summary'})
                </h3>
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
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Extracted Keywords
                </h3>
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
                        className={`px-3 min-h-[44px] md:min-h-[34px] rounded-lg text-xs font-medium flex items-center gap-1 ${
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
                    <div className="text-xs font-urdu text-slate-600 dark:text-slate-300" lang="ur" dir="rtl">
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
                            className={`px-3.5 min-h-[44px] md:min-h-[36px] rounded-lg border text-xs font-medium ${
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
                <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inDocSearch}
                  onChange={(e) => setInDocSearch(e.target.value)}
                  placeholder="Search inside extracted pages, sheets, or slides..."
                  className="w-full ps-10 pe-4 py-2 min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="space-y-3 max-h-[420px] overflow-y-auto pe-1">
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
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <button
                  type="submit"
                  disabled={asking}
                  className="px-4 min-h-[44px] rounded-xl bg-[#0F294A] text-white text-xs font-medium flex items-center gap-1.5"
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
    </section>
  );
};
