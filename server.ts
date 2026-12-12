import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AIService } from './server/ai/AIService.ts';
import type { ExtractedDocument, ProviderKind } from './server/ai/AIProvider.ts';
import { extractDocumentFromBuffer, sanitizeFileName } from './server/documents/extractor.ts';
import { resolveTtsLangCode, synthesizeWebTtsAudio } from './server/tts/ttsService.ts';
import {
  isSupportedVocabLanguageId,
  OnlineVocabService,
} from './server/vocab/OnlineVocabService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_EXTENSIONS = new Map<string, 'pdf' | 'docx' | 'xlsx' | 'pptx'>([
  ['.pdf', 'pdf'],
  ['.docx', 'docx'],
  ['.xlsx', 'xlsx'],
  ['.pptx', 'pptx'],
]);

const ALLOWED_MIMES: Record<'pdf' | 'docx' | 'xlsx' | 'pptx', Set<string>> = {
  pdf: new Set(['application/pdf', 'application/x-pdf', 'application/octet-stream']),
  docx: new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ]),
  xlsx: new Set([
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/zip',
    'application/octet-stream',
  ]),
  pptx: new Set([
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'application/octet-stream',
  ]),
};

function hasValidMagicSignature(
  buffer: Buffer,
  fileType: 'pdf' | 'docx' | 'xlsx' | 'pptx'
): boolean {
  if (!buffer || buffer.length < 4) return false;
  if (fileType === 'pdf') {
    const header = buffer.subarray(0, 1024).toString('latin1');
    return header.includes('%PDF-');
  }
  const isZip = buffer[0] === 0x50 && buffer[1] === 0x4b; // PK
  const isEncryptedCFB =
    buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  return isZip || isEncryptedCFB;
}

export interface CreateAppOptions {
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const aiService = new AIService();
  const onlineVocabService = new OnlineVocabService();

  // Transient in-memory document store (no sensitive document content persisted on server disk or logs)
  const documentStore = new Map<string, { doc: ExtractedDocument; expiresAt: number }>();

  function pruneExpiredDocuments() {
    const now = Date.now();
    for (const [id, entry] of documentStore.entries()) {
      if (entry.expiresAt <= now) {
        documentStore.delete(id);
      }
    }
  }
  setInterval(pruneExpiredDocuments, 10 * 60 * 1000).unref();

  // Security headers (preserve iframe embed compatibility for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    next();
  });

  // Origin / CORS validation for /api routes (no wildcard CORS)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      try {
        const parsed = new URL(origin);
        const host = req.headers.host;
        const appUrlHost = process.env.APP_URL ? new URL(process.env.APP_URL).host : null;
        const allowed =
          parsed.host === host ||
          (appUrlHost && parsed.host === appUrlHost) ||
          parsed.hostname === 'localhost' ||
          parsed.hostname === '127.0.0.1';
        if (!allowed) {
          res.status(403).json({ error: 'Cross-origin request blocked by server policy.' });
          return;
        }
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      } catch {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Sliding-window rate limiter on /api/documents/*
  const rateLimitMax = options.rateLimitMax ?? 40;
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 60_000;
  const ipRequests = new Map<string, number[]>();

  app.use('/api/documents', (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'local';
    const now = Date.now();
    const cutoff = now - rateLimitWindowMs;
    const recent = (ipRequests.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= rateLimitMax) {
      res.status(429).json({
        error: 'Too many document requests. Please wait a moment before trying again.',
      });
      return;
    }
    recent.push(now);
    ipRequests.set(ip, recent);
    next();
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 15 * 1024 * 1024, // 15 MB limit
      files: 1,
    },
  });

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, apiKeyRequired: false });
  });

  app.get('/api/ai/status', async (_req, res) => {
    try {
      const status = await aiService.getStatus();
      res.json(status);
    } catch {
      res.status(500).json({
        error: 'Failed to check provider availability.',
      });
    }
  });

  const vocabIpRequests = new Map<string, number[]>();
  app.get('/api/vocab/status', (_req, res) => {
    res.json({
      apiKeyRequired: false,
      catalogReference: 'https://github.com/public-apis/public-apis',
      providers: [
        'Free Dictionary API (public-apis: Dictionaries)',
        'MyMemory Translated API (public-apis: Translation)',
        'Wiktionary REST API (public-apis: Open Knowledge)',
        'REST Countries API (public-apis: Geocoding & Open Data)',
      ],
      offlinePackFallback: true,
    });
  });

  app.get('/api/public-apis/catalog', (_req, res) => {
    res.json({
      source: 'https://github.com/public-apis/public-apis',
      title: 'A collective list of free APIs (Public APIs)',
      apiKeyRequired: false,
      apis: onlineVocabService.getCatalog(),
    });
  });

  app.get('/api/public-apis/ping', async (req, res) => {
    try {
      const provider = typeof req.query.provider === 'string' ? req.query.provider : 'free-dict';
      const result = await onlineVocabService.pingProvider(provider);
      res.json(result);
    } catch {
      res.status(500).json({ ok: false, error: 'Ping check failed.' });
    }
  });

  app.get('/api/tts', async (req, res) => {
    try {
      const text = typeof req.query.text === 'string' ? req.query.text.trim() : '';
      const lang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'ar';
      const rateRaw = typeof req.query.rate === 'string' ? Number(req.query.rate) : 1;
      const rate = Number.isFinite(rateRaw) ? Math.min(1.5, Math.max(0.5, rateRaw)) : 1;

      if (!text || text.length > 300) {
        res.status(400).json({ error: 'Please provide TTS text (1–300 characters).' });
        return;
      }
      if (!resolveTtsLangCode(lang)) {
        res.status(400).json({ error: 'Unsupported TTS language code.' });
        return;
      }

      const audio = await synthesizeWebTtsAudio(text, lang, rate);
      if (!audio) {
        res.status(503).json({ error: 'Web TTS audio stream temporarily unavailable.' });
        return;
      }

      res.setHeader('Content-Type', audio.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(audio.buffer);
    } catch {
      res.status(500).json({ error: 'TTS audio generation failed cleanly.' });
    }
  });

  app.get('/api/vocab/countries', async (req, res) => {
    try {
      const langIdRaw = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'ar';
      if (!isSupportedVocabLanguageId(langIdRaw)) {
        res.status(400).json({ error: 'Unsupported languageId for country information.' });
        return;
      }
      const countries = await onlineVocabService.getLanguageCountries(langIdRaw);
      res.json({
        languageId: langIdRaw,
        apiKeyRequired: false,
        source: 'REST Countries Public API (public-apis)',
        countries,
      });
    } catch {
      res.status(500).json({ error: 'Failed to fetch country cultural information.' });
    }
  });

  app.post('/api/vocab/translate-sentence', async (req, res) => {
    try {
      const body = req.body as {
        text?: unknown;
        from?: unknown;
        to?: unknown;
      };
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      const from = typeof body?.from === 'string' ? body.from.trim() : 'en';
      const to = typeof body?.to === 'string' ? body.to.trim() : 'ar';

      if (!text || text.length > 400) {
        res.status(400).json({ error: 'Please enter a sentence or phrase (1–400 characters).' });
        return;
      }
      const result = await onlineVocabService.translateSentence(text, from, to);
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Sentence translation failed.' });
    }
  });

  app.post('/api/vocab/lookup', async (req, res) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || 'local';
      const now = Date.now();
      const recent = (vocabIpRequests.get(ip) ?? []).filter((ts) => ts > now - rateLimitWindowMs);
      if (recent.length >= rateLimitMax) {
        res.status(429).json({
          error: 'Too many dictionary lookups. Please wait a moment before trying again.',
        });
        return;
      }
      recent.push(now);
      vocabIpRequests.set(ip, recent);

      const body = req.body as {
        query?: unknown;
        languageId?: unknown;
        direction?: unknown;
      };
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      const languageIdRaw = typeof body?.languageId === 'string' ? body.languageId.trim() : 'ar';
      if (!query || query.length > 120) {
        res.status(400).json({ error: 'Please provide a search word or phrase (1–120 characters).' });
        return;
      }
      if (!isSupportedVocabLanguageId(languageIdRaw)) {
        res.status(400).json({ error: 'Unsupported languageId for online dictionary lookup.' });
        return;
      }
      const direction =
        body?.direction === 'to-target' || body?.direction === 'to-english'
          ? body.direction
          : 'auto';

      const result = await onlineVocabService.lookup(query, languageIdRaw, direction);
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Online dictionary lookup failed cleanly.' });
    }
  });

  app.post('/api/documents/analyze', (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({ error: 'File exceeds the 15 MB upload limit.' });
            return;
          }
          res.status(400).json({ error: `Upload error: ${err.message}` });
          return;
        }
        next(err);
        return;
      }
      next();
    });
  }, async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please select a .pdf, .docx, .xlsx, or .pptx file to analyze.' });
        return;
      }

      const safeName = sanitizeFileName(req.file.originalname);
      const ext = path.extname(safeName).toLowerCase();
      const fileType = ALLOWED_EXTENSIONS.get(ext);
      if (!fileType) {
        res.status(400).json({
          error: 'Unsupported file format. Accepted formats: .pdf, .docx, .xlsx, .pptx.',
        });
        return;
      }

      const mime = (req.file.mimetype || '').toLowerCase();
      if (mime && !ALLOWED_MIMES[fileType].has(mime)) {
        res.status(400).json({
          error: `Unsupported MIME type "${mime}" for .${fileType} upload.`,
        });
        return;
      }

      if (!hasValidMagicSignature(req.file.buffer, fileType)) {
        res.status(400).json({
          error: `The uploaded file content does not match a valid .${fileType} binary signature.`,
        });
        return;
      }

      const targetLanguage =
        typeof req.body?.targetLanguage === 'string' && req.body.targetLanguage.trim()
          ? req.body.targetLanguage.trim().slice(0, 40)
          : 'German';

      const rawProvider = req.body?.provider;
      const requestedProvider: ProviderKind | 'auto' =
        rawProvider === 'local-ai' ||
        rawProvider === 'public-ai' ||
        rawProvider === 'rule-based' ||
        rawProvider === 'auto'
          ? rawProvider
          : 'rule-based';

      const externalTransferConfirmed =
        req.body?.externalTransferConfirmed === 'true' ||
        req.body?.externalTransferConfirmed === true;

      const extracted = await extractDocumentFromBuffer(req.file.buffer, safeName, fileType);

      if (!extracted.cleanText) {
        res.status(422).json({
          error:
            'No extractable text was found in this file. Scanned image-only PDFs without embedded text require OCR.',
        });
        return;
      }

      // Store in transient memory for follow-up Q&A (expires in 2 hours)
      documentStore.set(extracted.metadata.id, {
        doc: extracted,
        expiresAt: Date.now() + 2 * 60 * 60 * 1000,
      });

      const analysis = await aiService.analyzeDocument(extracted, targetLanguage, {
        requestedProvider,
        externalTransferConfirmed,
      });

      res.json({
        document: extracted,
        analysis,
      });
    } catch (err) {
      const safeMessage =
        err instanceof Error &&
        /password|encrypted|invalid|corrupt|slides|missing/i.test(err.message)
          ? err.message
          : 'Document extraction failed. Please verify the file is valid and unencrypted.';
      res.status(422).json({ error: safeMessage });
    }
  });

  app.post('/api/documents/ask', async (req, res) => {
    try {
      const body = req.body as {
        documentId?: unknown;
        question?: unknown;
        targetLanguage?: unknown;
        provider?: unknown;
        externalTransferConfirmed?: unknown;
        fallbackDocument?: ExtractedDocument;
      };

      const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 500) : '';
      if (!question) {
        res.status(400).json({ error: 'Please provide a question to ask about the document.' });
        return;
      }

      const docId = typeof body?.documentId === 'string' ? body.documentId : '';
      let doc = docId ? documentStore.get(docId)?.doc : undefined;

      // Allow client-supplied extracted document if server memory expired
      if (
        !doc &&
        body?.fallbackDocument &&
        typeof body.fallbackDocument === 'object' &&
        Array.isArray(body.fallbackDocument.chunks) &&
        body.fallbackDocument.metadata &&
        typeof body.fallbackDocument.metadata.fileName === 'string'
      ) {
        doc = body.fallbackDocument;
      }

      if (!doc) {
        res.status(404).json({
          error: 'Document session not found or deleted. Please re-upload the document.',
        });
        return;
      }

      const targetLanguage =
        typeof body?.targetLanguage === 'string' && body.targetLanguage.trim()
          ? body.targetLanguage.trim().slice(0, 40)
          : 'German';

      const requestedProvider: ProviderKind | 'auto' =
        body?.provider === 'local-ai' ||
        body?.provider === 'public-ai' ||
        body?.provider === 'rule-based' ||
        body?.provider === 'auto'
          ? body.provider
          : 'rule-based';

      const externalTransferConfirmed = body?.externalTransferConfirmed === true;

      const result = await aiService.answerQuestion(doc, question, targetLanguage, {
        requestedProvider,
        externalTransferConfirmed,
      });

      res.json(result);
    } catch {
      res.status(500).json({
        error: 'Question answering failed.',
      });
    }
  });

  app.delete('/api/documents/:id', (req, res) => {
    const id = req.params.id;
    const existed = documentStore.delete(id);
    res.json({ deleted: existed });
  });

  // JSON error handler hiding stack traces in production
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const isProd = process.env.NODE_ENV === 'production';
    const message =
      !isProd && err instanceof Error ? err.message : 'An unexpected server error occurred.';
    res.status(500).json({ error: message });
  });

  return app;
}

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LinguaMaster server running on http://0.0.0.0:${PORT}`);
  });
}

const isDirectRun =
  typeof process.argv[1] === 'string' && path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  startServer();
}
