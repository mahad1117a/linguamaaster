import 'dotenv/config';
import fs from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { AIService } from './server/ai/AIService.ts';
import type { ExtractedDocument, ProviderKind } from './server/ai/AIProvider.ts';
import { extractDocumentFromBuffer, sanitizeFileName } from './server/documents/extractor.ts';
import { validateStartupEnvironment } from './server/security/envCheck.ts';
import { parseValidatedFallbackDocument } from './server/security/fallbackSchema.ts';
import { generateCorrelationId, logSecurityEvent, redactSensitiveData } from './server/security/logger.ts';
import {
  BoundedMemoryRateLimitStore,
  ConcurrencyLimiter,
  parseTrustedProxySetting,
  type RateLimitDecision,
  type RateLimitLayerSpec,
} from './server/security/rateLimiter.ts';
import { sanitizeParsedJson } from './server/security/sanitizer.ts';
import {
  type AuthenticatedRequest,
  requireSessionAndCsrf,
  SessionManager,
} from './server/security/sessionAuth.ts';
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

const MAX_STORED_DOCUMENTS = 200;
const DOCUMENT_TTL_MS = 2 * 60 * 60 * 1000;
const SAFE_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{8,80}$/;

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

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

function getAllowedOrigins(
  req: Request,
  isProd: boolean,
  extraAllowedOrigins?: string[]
): Set<string> {
  const allowed = new Set<string>();
  const reqHost = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  if (reqHost && !/[\s/@\\]/.test(reqHost)) {
    try {
      const protocol = isProd || isHttpsRequest(req) ? 'https:' : 'http:';
      const selfOrigin = new URL(`${protocol}//${reqHost}`).origin.toLowerCase();
      if (!isProd || selfOrigin.startsWith('https://')) {
        allowed.add(selfOrigin);
      }
    } catch {
      // Ignore malformed Host header
    }
  }

  const configured = [
    ...(process.env.APP_URL ? [process.env.APP_URL] : []),
    ...(process.env.ALLOWED_ORIGINS?.split(',') ?? []),
    ...(extraAllowedOrigins ?? []),
  ];

  for (const raw of configured) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.username || parsed.password) continue;
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      if (isProd && parsed.protocol !== 'https:') continue;
      if (parsed.origin && parsed.origin !== 'null') {
        allowed.add(parsed.origin.toLowerCase());
      }
    } catch {
      // Ignore malformed origin strings
    }
  }
  return allowed;
}

function isTrustedOriginUrl(
  candidateUrl: URL,
  allowedOrigins: Set<string>,
  isProd: boolean
): boolean {
  if (candidateUrl.protocol !== 'https:' && candidateUrl.protocol !== 'http:') {
    return false;
  }
  if (isProd && candidateUrl.protocol !== 'https:') {
    return false;
  }
  if (!candidateUrl.origin || candidateUrl.origin === 'null') {
    return false;
  }
  const normalizedOrigin = candidateUrl.origin.toLowerCase();
  if (allowedOrigins.has(normalizedOrigin)) {
    return true;
  }
  // Allow loopback dev frontends (e.g. Vite 3000/5173) strictly in non-production environments
  if (!isProd && (candidateUrl.hostname === 'localhost' || candidateUrl.hostname === '127.0.0.1')) {
    return true;
  }
  return false;
}

function parseAllowedFrameAncestors(extra?: string[]): string[] {
  const base = ["'self'", 'https://aistudio.google.com'];
  const candidates = [
    ...(extra ?? []),
    ...(process.env.ALLOWED_FRAME_ANCESTORS?.split(',') ?? []),
  ];
  for (const raw of candidates) {
    const val = raw.trim();
    if (!val || val.includes('*') || val.includes(';')) continue;
    try {
      const u = new URL(val);
      if (u.protocol === 'https:' && !u.username && !u.password) {
        base.push(u.origin);
      }
    } catch {
      // ignore invalid origin
    }
  }
  return Array.from(new Set(base));
}

function applyRateLimitHeaders(res: Response, decision: RateLimitDecision): void {
  res.setHeader('RateLimit-Limit', String(decision.limit));
  res.setHeader('RateLimit-Remaining', String(decision.remaining));
  res.setHeader('RateLimit-Reset', String(Math.ceil(decision.resetAtMs / 1000)));
  if (!decision.allowed) {
    res.setHeader('Retry-After', String(decision.retryAfterSeconds));
  }
}

interface RequestWithId extends Request {
  requestId?: string;
}

export interface CreateAppOptions {
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  sessionCreateLimitMax?: number;
  globalExpensiveLimitMax?: number;
  sessionSecret?: string;
  csrfSecret?: string;
  sessionTtlMs?: number;
  documentTtlMs?: number;
  maxConcurrentExtractions?: number;
  trustProxy?: boolean | number | string | string[];
  allowedFrameAncestors?: string[];
  allowedOrigins?: string[];
  nodeEnv?: string;
  extractionTimeoutMs?: number;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const isProd = (options.nodeEnv ?? process.env.NODE_ENV) === 'production';

  // Safe default: DO NOT blindly trust X-Forwarded-For unless explicitly configured via TRUSTED_PROXIES
  const trustProxy =
    options.trustProxy !== undefined
      ? options.trustProxy
      : parseTrustedProxySetting(process.env.TRUSTED_PROXIES);
  app.set('trust proxy', trustProxy);
  app.disable('x-powered-by');

  const aiService = new AIService();
  const onlineVocabService = new OnlineVocabService();
  const sessionManager = new SessionManager({
    secret: options.sessionSecret,
    csrfSecret: options.csrfSecret,
    ttlMs: options.sessionTtlMs,
  });
  const docTtlMs = options.documentTtlMs ?? DOCUMENT_TTL_MS;

  const rateLimitStore = new BoundedMemoryRateLimitStore(5000);
  const extractionConcurrency = new ConcurrencyLimiter(
    options.maxConcurrentExtractions ?? 4
  );
  const baseLimitMax = options.rateLimitMax ?? 40;
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 60_000;
  const sessionCreateLimitMax = options.sessionCreateLimitMax ?? 15;
  const globalExpensiveLimitMax =
    options.globalExpensiveLimitMax ?? Math.max(baseLimitMax * 4, 120);
  const extractionTimeoutMs = options.extractionTimeoutMs;

  // Transient in-memory document store bound to session owner
  const documentStore = new Map<
    string,
    { doc: ExtractedDocument; ownerSessionId: string; expiresAt: number }
  >();

  function pruneExpiredDocuments() {
    const now = Date.now();
    for (const [id, entry] of documentStore.entries()) {
      if (entry.expiresAt <= now) {
        documentStore.delete(id);
      }
    }
    rateLimitStore.prune(rateLimitWindowMs, now);
  }
  setInterval(pruneExpiredDocuments, 10 * 60 * 1000).unref();

  // Request correlation ID
  app.use((req: RequestWithId, res, next) => {
    const incoming = req.headers['x-request-id'];
    const reqId = generateCorrelationId(typeof incoming === 'string' ? incoming : undefined);
    req.requestId = reqId;
    res.setHeader('X-Request-Id', reqId);
    next();
  });

  const frameAncestors = parseAllowedFrameAncestors(options.allowedFrameAncestors);

  // Tightened Security headers via Helmet (no wildcard google.com/googleusercontent.com frame-ancestors)
  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'same-origin' },
      hsts: isProd ? { maxAge: 31_536_000, includeSubDomains: true } : false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: isProd ? ["'self'"] : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
          // React inline styles (e.g. progress bars/dynamic layout) require 'unsafe-inline' style-src; scripts stay strictly 'self' in prod
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: [
            "'self'",
            'data:',
            'blob:',
            'https://flagcdn.com',
            'https://upload.wikimedia.org',
          ],
          mediaSrc: [
            "'self'",
            'blob:',
            'data:',
            'https://api.dictionaryapi.dev',
            'https://upload.wikimedia.org',
            'https://ssl.gstatic.com',
          ],
          workerSrc: ["'self'", 'blob:'],
          connectSrc: isProd ? ["'self'"] : ["'self'", 'ws:', 'wss:'],
          objectSrc: ["'none'"],
          frameSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors,
        },
      },
    })
  );

  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'microphone=(self), geolocation=(), camera=(), payment=(), usb=()'
    );
    next();
  });

  // Strict exact-origin CORS & Referer validation for /api routes (no wildcard CORS, supports credentials)
  app.use('/api', (req: RequestWithId, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = getAllowedOrigins(req, isProd, options.allowedOrigins);
    if (origin) {
      try {
        const parsed = new URL(origin);
        if (!isTrustedOriginUrl(parsed, allowedOrigins, isProd)) {
          logSecurityEvent('warn', 'CSRF_VIOLATION', req.requestId ?? 'unknown', {
            reason: 'UNTRUSTED_ORIGIN',
            origin,
            path: req.path,
          });
          res.status(403).json({ error: 'Cross-origin request blocked by server policy.' });
          return;
        }
        res.setHeader('Access-Control-Allow-Origin', parsed.origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, X-CSRF-Token, X-Request-Id'
        );
        res.setHeader(
          'Access-Control-Expose-Headers',
          'X-CSRF-Token, X-Request-Id, Retry-After'
        );
      } catch {
        logSecurityEvent('warn', 'CSRF_VIOLATION', req.requestId ?? 'unknown', {
          reason: 'MALFORMED_ORIGIN',
          path: req.path,
        });
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    } else if (
      (req.method === 'POST' || req.method === 'DELETE' || req.method === 'PUT' || req.method === 'PATCH') &&
      typeof req.headers.referer === 'string' &&
      req.headers.referer.trim().length > 0
    ) {
      // Fallback Referer check on mutating requests when Origin is omitted
      try {
        const refUrl = new URL(req.headers.referer);
        if (!isTrustedOriginUrl(refUrl, allowedOrigins, isProd)) {
          logSecurityEvent('warn', 'CSRF_VIOLATION', req.requestId ?? 'unknown', {
            reason: 'UNTRUSTED_REFERER',
            path: req.path,
          });
          res.status(403).json({ error: 'Cross-origin referer blocked by server policy.' });
          return;
        }
      } catch {
        logSecurityEvent('warn', 'CSRF_VIOLATION', req.requestId ?? 'unknown', {
          reason: 'MALFORMED_REFERER',
          path: req.path,
        });
        res.status(403).json({ error: 'Invalid request referer.' });
        return;
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Strict Content-Type validation for POST endpoints
  app.use('/api', (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const contentType = (req.headers['content-type'] || '').toLowerCase();
    if (req.path === '/documents/analyze') {
      if (!contentType.includes('multipart/form-data')) {
        res.status(415).json({
          error: 'Unsupported Content-Type. Expected multipart/form-data for document upload.',
        });
        return;
      }
      next();
      return;
    }
    if (req.path === '/session' || req.path === '/session/revoke') {
      // Allow empty body or application/json for POST /api/session minting & revocation
      if (contentType && !contentType.includes('application/json')) {
        res.status(415).json({
          error: 'Unsupported Content-Type. Expected application/json.',
        });
        return;
      }
      next();
      return;
    }
    if (!contentType.includes('application/json')) {
      res.status(415).json({
        error: 'Unsupported Content-Type. Expected application/json.',
      });
      return;
    }
    next();
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 15 * 1024 * 1024, // 15 MB limit
      files: 1,
      fields: 10,
      fieldSize: 8 * 1024,
    },
  });

  app.use(express.json({ limit: '512kb' }));

  // Strip prototype-pollution vectors (__proto__, constructor, prototype) and excess JSON depth
  app.use('/api', (req: RequestWithId, res, next) => {
    if (req.body && typeof req.body === 'object') {
      try {
        req.body = sanitizeParsedJson(req.body);
      } catch {
        logSecurityEvent('warn', 'INPUT_VALIDATION_FAILED', req.requestId ?? 'unknown', {
          reason: 'JSON_MAX_DEPTH_EXCEEDED',
          path: req.path,
        });
        res.status(400).json({ error: 'JSON payload exceeds maximum safe nesting depth.' });
        return;
      }
    }
    next();
  });

  function getClientIp(req: Request): string {
    return req.ip || req.socket.remoteAddress || 'local';
  }

  function enforceIpOnlyRateLimit(
    req: Request,
    res: Response,
    routeKey: string,
    maxRequests: number,
    message: string
  ): boolean {
    const ip = getClientIp(req);
    const decision = rateLimitStore.consume(
      `${routeKey}:ip:${ip}`,
      maxRequests,
      rateLimitWindowMs
    );
    applyRateLimitHeaders(res, decision);
    if (!decision.allowed) {
      logSecurityEvent(
        'warn',
        'RATE_LIMIT_EXCEEDED',
        (req as RequestWithId).requestId ?? 'unknown',
        { routeKey, retryAfterSeconds: decision.retryAfterSeconds }
      );
      res.status(429).json({
        error: message,
        retryAfterSeconds: decision.retryAfterSeconds,
      });
      return false;
    }
    return true;
  }

  function enforceLayeredRouteRateLimit(
    req: Request,
    res: Response,
    routeKey: string,
    maxRequests: number,
    message: string,
    extraOptions: { includeGlobalExpensive?: boolean; ipMultiplier?: number } = {}
  ): boolean {
    const ip = getClientIp(req);
    const session =
      (req as AuthenticatedRequest).sessionContext ??
      sessionManager.readSessionFromRequest(req);

    // Layer 1: Independent IP-based bucket (prevents session rotation bypass)
    const ipLimit = Math.max(maxRequests, maxRequests * (extraOptions.ipMultiplier ?? 1));
    const layers: RateLimitLayerSpec[] = [
      {
        layer: 'ip',
        key: `${routeKey}:ip:${ip}`,
        limit: ipLimit,
        windowMs: rateLimitWindowMs,
      },
    ];

    // Layer 2: Session-based bucket (when session exists)
    if (session) {
      layers.push({
        layer: 'session',
        key: `${routeKey}:sid:${session.sessionId}`,
        limit: maxRequests,
        windowMs: rateLimitWindowMs,
      });
    }

    // Layer 3: Global expensive-operation ceiling across all clients
    if (extraOptions.includeGlobalExpensive) {
      layers.push({
        layer: 'global-expensive',
        key: 'global:expensive',
        limit: globalExpensiveLimitMax,
        windowMs: rateLimitWindowMs,
      });
    }

    const result = rateLimitStore.consumeLayered(layers);
    applyRateLimitHeaders(res, result.decision);
    if (!result.allowed) {
      logSecurityEvent(
        'warn',
        'RATE_LIMIT_EXCEEDED',
        (req as RequestWithId).requestId ?? 'unknown',
        { routeKey, retryAfterSeconds: result.decision.retryAfterSeconds }
      );
      res.status(429).json({
        error: message,
        retryAfterSeconds: result.decision.retryAfterSeconds,
      });
      return false;
    }
    return true;
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, apiKeyRequired: false });
  });

  function resolveHostedApkPath(): { filePath: string; sizeBytes: number } | null {
    const candidates = [
      path.join(__dirname, 'public', 'downloads', 'LinguaMaster.apk'),
      path.join(__dirname, 'dist', 'downloads', 'LinguaMaster.apk'),
    ];
    for (const candidate of candidates) {
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size >= 1024) {
          const fd = fs.openSync(candidate, 'r');
          try {
            const header = Buffer.alloc(2);
            fs.readSync(fd, header, 0, 2, 0);
            if (header[0] === 0x50 && header[1] === 0x4b) {
              return { filePath: candidate, sizeBytes: stat.size };
            }
          } finally {
            fs.closeSync(fd);
          }
        }
      } catch {
        // file not present
      }
    }
    return null;
  }

  app.get('/api/android-apk-status', (_req, res) => {
    const hosted = resolveHostedApkPath();
    res.json({
      available: Boolean(hosted),
      downloadUrl: '/downloads/LinguaMaster.apk',
      fileName: 'LinguaMaster-v4.0.1.apk',
      sizeBytes: hosted?.sizeBytes ?? 0,
    });
  });

  app.get('/downloads/LinguaMaster.apk', (_req, res) => {
    const hosted = resolveHostedApkPath();
    if (!hosted) {
      res.status(404).json({ error: 'Standalone APK binary is not hosted on this server.' });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="LinguaMaster-v4.0.1.apk"');
    res.sendFile(hosted.filePath);
  });

  // Issues or validates signed anonymous session cookie + CSRF token with IP creation cap
  app.get('/api/session', (req, res) => {
    const existing = sessionManager.readSessionFromRequest(req);
    if (!existing) {
      if (
        !enforceIpOnlyRateLimit(
          req,
          res,
          'session-create',
          sessionCreateLimitMax,
          'Too many new session creations from this address. Please retry shortly.'
        )
      ) {
        return;
      }
    } else {
      if (
        !enforceIpOnlyRateLimit(
          req,
          res,
          'session-refresh',
          Math.max(sessionCreateLimitMax * 4, 60),
          'Too many session validation requests. Please retry shortly.'
        )
      ) {
        return;
      }
    }
    const active = sessionManager.issueSessionCookies(req, res, existing ?? undefined);
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({
      sessionActive: true,
      csrfToken: active.csrfToken,
      expiresAt: active.expiresAt,
    });
  });

  app.post('/api/session', (req: RequestWithId, res) => {
    if (
      !enforceIpOnlyRateLimit(
        req,
        res,
        'session-create',
        sessionCreateLimitMax,
        'Too many session creation or rotation requests from this address. Please retry shortly.'
      )
    ) {
      return;
    }
    const { previousSessionId, active } = sessionManager.rotateSession(req, res);
    if (previousSessionId) {
      logSecurityEvent('info', 'SESSION_ROTATED', req.requestId ?? 'unknown', {
        rotated: true,
      });
    }
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({
      sessionActive: true,
      csrfToken: active.csrfToken,
      expiresAt: active.expiresAt,
    });
  });

  app.post('/api/session/revoke', (req: RequestWithId, res) => {
    const existing = sessionManager.readSessionFromRequest(req);
    if (existing) {
      if (!sessionManager.verifyCsrf(req, existing)) {
        logSecurityEvent('warn', 'CSRF_VIOLATION', req.requestId ?? 'unknown', {
          path: '/api/session/revoke',
          reason: 'CSRF_INVALID',
        });
        res.status(403).json({
          error: 'Missing or invalid CSRF protection token.',
          code: 'CSRF_INVALID',
        });
        return;
      }
      sessionManager.revokeSession(existing.sessionId, existing.expiresAt);
      for (const [docId, entry] of documentStore.entries()) {
        if (entry.ownerSessionId === existing.sessionId) {
          documentStore.delete(docId);
        }
      }
      logSecurityEvent('info', 'SESSION_REVOKED', req.requestId ?? 'unknown', {
        revoked: true,
      });
    }
    sessionManager.clearSessionCookies(req, res);
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({ revoked: Boolean(existing) });
  });

  app.get('/api/ai/status', async (req, res) => {
    try {
      const existing = sessionManager.readSessionFromRequest(req);
      if (!existing) {
        if (
          !enforceIpOnlyRateLimit(
            req,
            res,
            'session-create',
            sessionCreateLimitMax,
            'Too many session initialization requests from this address. Please retry shortly.'
          )
        ) {
          return;
        }
      } else {
        if (
          !enforceIpOnlyRateLimit(
            req,
            res,
            'ai-status',
            Math.max(baseLimitMax * 2, 60),
            'Too many AI status checks. Please retry shortly.'
          )
        ) {
          return;
        }
      }
      sessionManager.issueSessionCookies(req, res, existing ?? undefined);
      const status = await aiService.getStatus();
      res.setHeader('Cache-Control', 'no-store, private');
      res.json(status);
    } catch {
      res.status(500).json({
        error: 'Failed to check provider availability.',
      });
    }
  });

  const ALLOWED_TRANSLATE_CODE = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;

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
    if (
      !enforceLayeredRouteRateLimit(
        req,
        res,
        'public-ping',
        Math.max(baseLimitMax, 30),
        'Too many connectivity checks. Please wait a moment.'
      )
    ) {
      return;
    }
    try {
      const provider = typeof req.query.provider === 'string' ? req.query.provider : 'free-dict';
      const result = await onlineVocabService.pingProvider(provider);
      res.json(result);
    } catch {
      res.status(500).json({ ok: false, error: 'Ping check failed.' });
    }
  });

  async function handleTtsSynthesis(
    req: Request,
    res: Response,
    params: { rawText: unknown; rawLang: unknown; rawRate: unknown }
  ) {
    try {
      if (
        !enforceLayeredRouteRateLimit(
          req,
          res,
          'tts',
          Math.max(baseLimitMax * 2, 80),
          'Too many audio synthesis requests. Please wait a moment.'
        )
      ) {
        return;
      }

      const text = typeof params.rawText === 'string' ? params.rawText.trim() : '';
      const lang =
        typeof params.rawLang === 'string' && params.rawLang.trim()
          ? params.rawLang.trim()
          : 'ar';
      const parsedRate =
        typeof params.rawRate === 'number'
          ? params.rawRate
          : typeof params.rawRate === 'string'
          ? Number(params.rawRate)
          : 1;
      const rate = Number.isFinite(parsedRate) ? Math.min(1.5, Math.max(0.5, parsedRate)) : 1;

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
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Pragma', 'no-cache');
      res.send(audio.buffer);
    } catch {
      res.status(500).json({ error: 'TTS audio generation failed cleanly.' });
    }
  }

  // Preferred POST endpoint for personalized speech (keeps spoken text out of URLs/logs/shared caches)
  app.post('/api/tts', async (req, res) => {
    const body = (req.body ?? {}) as { text?: unknown; lang?: unknown; rate?: unknown };
    await handleTtsSynthesis(req, res, {
      rawText: body.text,
      rawLang: body.lang,
      rawRate: body.rate,
    });
  });

  app.get('/api/tts', async (req, res) => {
    await handleTtsSynthesis(req, res, {
      rawText: req.query.text,
      rawLang: req.query.lang,
      rawRate: req.query.rate,
    });
  });

  app.get('/api/vocab/countries', async (req, res) => {
    if (
      !enforceLayeredRouteRateLimit(
        req,
        res,
        'countries',
        Math.max(baseLimitMax * 2, 60),
        'Too many country cultural requests. Please wait a moment.'
      )
    ) {
      return;
    }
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
      if (
        !enforceLayeredRouteRateLimit(
          req,
          res,
          'translate',
          baseLimitMax,
          'Too many translation requests. Please wait a moment before trying again.'
        )
      ) {
        return;
      }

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
      if (!ALLOWED_TRANSLATE_CODE.test(from) || !ALLOWED_TRANSLATE_CODE.test(to)) {
        res.status(400).json({ error: 'Invalid source or target language code.' });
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
      if (
        !enforceLayeredRouteRateLimit(
          req,
          res,
          'vocab-lookup',
          baseLimitMax,
          'Too many dictionary lookups. Please wait a moment before trying again.'
        )
      ) {
        return;
      }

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

  const sessionAndCsrfGuard = requireSessionAndCsrf(sessionManager, (req, reason) => {
    logSecurityEvent(
      'warn',
      reason === 'CSRF_INVALID' ? 'CSRF_VIOLATION' : 'AUTH_FAILURE',
      (req as RequestWithId).requestId ?? 'unknown',
      { path: req.path, reason }
    );
  });

  app.post(
    '/api/documents/analyze',
    sessionAndCsrfGuard,
    (req, res, next) => {
      if (
        !enforceLayeredRouteRateLimit(
          req,
          res,
          'doc-analyze',
          options.rateLimitMax ?? 15,
          'Too many document upload/analysis requests. Please wait a moment before trying again.',
          { includeGlobalExpensive: true, ipMultiplier: 2 }
        )
      ) {
        return;
      }
      next();
    },
    (req, res, next) => {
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
    },
    async (req: AuthenticatedRequest, res) => {
      const releaseSlot = extractionConcurrency.tryAcquire();
      if (!releaseSlot) {
        res.setHeader('Retry-After', '5');
        res.status(503).json({
          error: 'Document processing queue is busy. Please retry in a few seconds.',
        });
        return;
      }

      const abortController = new AbortController();
      const onDisconnect = () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      };
      res.on('close', onDisconnect);

      try {
        if (!req.file) {
          res
            .status(400)
            .json({ error: 'Please select a .pdf, .docx, .xlsx, or .pptx file to analyze.' });
          return;
        }

        const safeName = sanitizeFileName(req.file.originalname);
        const ext = path.extname(safeName).toLowerCase();
        const fileType = ALLOWED_EXTENSIONS.get(ext);
        if (!fileType) {
          logSecurityEvent('warn', 'UPLOAD_REJECTED', (req as RequestWithId).requestId ?? 'unknown', {
            reason: 'UNSUPPORTED_EXTENSION',
            ext,
          });
          res.status(400).json({
            error: 'Unsupported file format. Accepted formats: .pdf, .docx, .xlsx, .pptx.',
          });
          return;
        }

        const mime = (req.file.mimetype || '').toLowerCase();
        if (mime && !ALLOWED_MIMES[fileType].has(mime)) {
          logSecurityEvent('warn', 'UPLOAD_REJECTED', (req as RequestWithId).requestId ?? 'unknown', {
            reason: 'MIME_MISMATCH',
            fileType,
          });
          res.status(400).json({
            error: `Unsupported MIME type "${mime}" for .${fileType} upload.`,
          });
          return;
        }

        if (!hasValidMagicSignature(req.file.buffer, fileType)) {
          logSecurityEvent('warn', 'UPLOAD_REJECTED', (req as RequestWithId).requestId ?? 'unknown', {
            reason: 'MAGIC_SIGNATURE_MISMATCH',
            fileType,
          });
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

        const extracted = await extractDocumentFromBuffer(req.file.buffer, safeName, fileType, {
          timeoutMs: extractionTimeoutMs,
          signal: abortController.signal,
        });

        if (!extracted.cleanText) {
          res.status(422).json({
            error:
              'No extractable text was found in this file. Scanned image-only PDFs without embedded text require OCR.',
          });
          return;
        }

        // Enforce store cap cleanly to avoid memory exhaustion
        if (documentStore.size >= MAX_STORED_DOCUMENTS) {
          pruneExpiredDocuments();
          if (documentStore.size >= MAX_STORED_DOCUMENTS) {
            const oldestKey = documentStore.keys().next().value;
            if (oldestKey) documentStore.delete(oldestKey);
          }
        }

        // Bind uploaded document strictly to the uploader's session ID
        documentStore.set(extracted.metadata.id, {
          doc: extracted,
          ownerSessionId: req.sessionContext!.sessionId,
          expiresAt: Date.now() + docTtlMs,
        });

        const analysis = await aiService.analyzeDocument(extracted, targetLanguage, {
          requestedProvider,
          externalTransferConfirmed,
        });

        if (!res.writableEnded) {
          res.setHeader('Cache-Control', 'no-store, private');
          res.json({
            document: extracted,
            analysis,
          });
        }
      } catch (err) {
        if (!res.writableEnded) {
          const msg = err instanceof Error ? err.message : '';
          if (/xxe|doctype|entity|macro|executable|expansion|entries|25 mb/i.test(msg)) {
            logSecurityEvent(
              'warn',
              /xxe|doctype|entity/i.test(msg) ? 'XXE_BLOCKED' : 'ARCHIVE_BOMB_BLOCKED',
              (req as RequestWithId).requestId ?? 'unknown',
              { reason: msg.slice(0, 120) }
            );
          }
          const safeMessage =
            err instanceof Error &&
            /password|encrypted|invalid|corrupt|slides|missing|limit|timed out|cancelled|stopped|worksheets|suspicious|macro|executable|xxe|doctype/i.test(
              err.message
            )
              ? err.message
              : 'Document extraction failed. Please verify the file is valid and unencrypted.';
          res.status(422).json({ error: safeMessage });
        }
      } finally {
        res.off('close', onDisconnect);
        releaseSlot();
      }
    }
  );

  app.post('/api/documents/ask', sessionAndCsrfGuard, async (req: AuthenticatedRequest, res) => {
    try {
      if (
        !enforceLayeredRouteRateLimit(
          req,
          res,
          'doc-ask',
          options.rateLimitMax ?? 30,
          'Too many document question requests. Please wait a moment before trying again.',
          { includeGlobalExpensive: true, ipMultiplier: 2 }
        )
      ) {
        return;
      }

      const body = req.body as {
        documentId?: unknown;
        question?: unknown;
        targetLanguage?: unknown;
        provider?: unknown;
        externalTransferConfirmed?: unknown;
        fallbackDocument?: unknown;
      };

      const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 500) : '';
      if (!question) {
        res.status(400).json({ error: 'Please provide a question to ask about the document.' });
        return;
      }

      const docId = typeof body?.documentId === 'string' ? body.documentId.trim() : '';
      if (docId && !SAFE_DOC_ID_REGEX.test(docId)) {
        res.status(400).json({ error: 'Invalid document identifier format.' });
        return;
      }

      let doc: ExtractedDocument | undefined;
      const storedEntry = docId ? documentStore.get(docId) : undefined;

      if (storedEntry) {
        if (storedEntry.expiresAt <= Date.now()) {
          documentStore.delete(docId);
        } else if (storedEntry.ownerSessionId !== req.sessionContext!.sessionId) {
          logSecurityEvent(
            'warn',
            'AUTHORIZATION_DENIED',
            (req as RequestWithId).requestId ?? 'unknown',
            { path: req.path, resource: 'document', action: 'ask' }
          );
          res.status(403).json({
            error: 'Access denied: this document belongs to another session.',
          });
          return;
        } else {
          doc = storedEntry.doc;
        }
      }

      // If not found (or expired) in server memory, allow strictly schema-validated fallbackDocument
      if (!doc && body?.fallbackDocument !== undefined) {
        const validatedFallback = parseValidatedFallbackDocument(body.fallbackDocument);
        if (!validatedFallback) {
          res.status(400).json({
            error: 'Malformed or oversized fallbackDocument payload rejected.',
          });
          return;
        }
        doc = validatedFallback;
      }

      if (!doc) {
        res.status(404).json({
          error: 'Document session not found, expired, or deleted. Please re-upload the document.',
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

      res.setHeader('Cache-Control', 'no-store, private');
      res.json(result);
    } catch {
      res.status(500).json({
        error: 'Question answering failed.',
      });
    }
  });

  app.delete('/api/documents/:id', sessionAndCsrfGuard, (req: AuthenticatedRequest, res) => {
    if (
      !enforceLayeredRouteRateLimit(
        req,
        res,
        'doc-delete',
        baseLimitMax,
        'Too many document delete requests. Please wait a moment.'
      )
    ) {
      return;
    }

    const id = req.params.id;
    if (!SAFE_DOC_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid document identifier.', deleted: false });
      return;
    }

    const entry = documentStore.get(id);
    if (!entry) {
      res.json({ deleted: false });
      return;
    }

    if (entry.ownerSessionId !== req.sessionContext!.sessionId) {
      logSecurityEvent(
        'warn',
        'AUTHORIZATION_DENIED',
        (req as RequestWithId).requestId ?? 'unknown',
        { path: req.path, resource: 'document', action: 'delete' }
      );
      res.status(403).json({
        error: 'Access denied: cannot delete a document owned by another session.',
        deleted: false,
      });
      return;
    }

    const existed = documentStore.delete(id);
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({ deleted: existed });
  });

  // Safe JSON error handler (no stack traces or secrets returned; logs only sanitized error metadata)
  app.use((err: unknown, req: RequestWithId, res: Response, _next: NextFunction) => {
    const reqId = req.requestId ?? 'unknown';
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.', requestId: reqId });
      return;
    }
    const errMsg = err instanceof Error ? err.message : 'Unexpected server error';
    const safeErrMsg = String(redactSensitiveData(errMsg));
    console.error(`[server-error] requestId=${reqId} path=${req.path} msg=${safeErrMsg}`);
    res.status(500).json({
      error: !isProd && err instanceof Error ? safeErrMsg : 'An unexpected server error occurred.',
      requestId: reqId,
    });
  });

  return app;
}

async function startServer() {
  const { report: envReport } = validateStartupEnvironment(process.env);
  const PORT = envReport.port;
  for (const warning of envReport.warnings) {
    console.warn(`[env-warning] ${warning}`);
  }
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
    // Compress compressible static & JSON responses via Brotli/Gzip without extra runtime dependencies
    app.use((req: Request, res: Response, next: NextFunction) => {
      const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
      if (req.method !== 'GET' || req.path.startsWith('/api/tts')) {
        next();
        return;
      }
      const useBrotli = /\bbr\b/i.test(acceptEncoding);
      const useGzip = !useBrotli && /\bgzip\b/i.test(acceptEncoding);
      if (!useBrotli && !useGzip) {
        next();
        return;
      }

      const origEnd = res.end.bind(res);
      const origWrite = res.write.bind(res);
      const chunks: Buffer[] = [];
      let bypassed = false;

      const shouldCompress = () => {
        if (res.getHeader('Content-Encoding')) return false;
        const ct = String(res.getHeader('Content-Type') ?? '');
        return /text|javascript|json|svg|xml|wasm|manifest/i.test(ct);
      };

      res.write = ((chunk: unknown, encodingOrCb?: unknown, cb?: unknown) => {
        if (!bypassed) {
          if (chunks.length === 0 && !shouldCompress()) {
            bypassed = true;
            return origWrite(chunk as never, encodingOrCb as never, cb as never);
          }
          if (chunk) {
            chunks.push(
              Buffer.isBuffer(chunk)
                ? chunk
                : Buffer.from(String(chunk), typeof encodingOrCb === 'string' ? (encodingOrCb as BufferEncoding) : 'utf8')
            );
          }
          if (typeof encodingOrCb === 'function') (encodingOrCb as () => void)();
          else if (typeof cb === 'function') (cb as () => void)();
          return true;
        }
        return origWrite(chunk as never, encodingOrCb as never, cb as never);
      }) as typeof res.write;

      res.end = ((chunk?: unknown, encodingOrCb?: unknown, cb?: unknown) => {
        const callback =
          typeof encodingOrCb === 'function'
            ? (encodingOrCb as () => void)
            : typeof cb === 'function'
            ? (cb as () => void)
            : undefined;
        if (bypassed || (!shouldCompress() && chunks.length === 0)) {
          return origEnd(chunk as never, encodingOrCb as never, cb as never);
        }
        if (chunk) {
          chunks.push(
            Buffer.isBuffer(chunk)
              ? chunk
              : Buffer.from(String(chunk), typeof encodingOrCb === 'string' ? (encodingOrCb as BufferEncoding) : 'utf8')
          );
        }
        const combined = Buffer.concat(chunks);
        if (combined.byteLength < 512) {
          return origEnd(combined, callback);
        }
        try {
          const compressed = useBrotli
            ? zlib.brotliCompressSync(combined, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
            : zlib.gzipSync(combined, { level: 6 });
          res.removeHeader('Content-Length');
          res.setHeader('Content-Encoding', useBrotli ? 'br' : 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          return origEnd(compressed, callback);
        } catch {
          return origEnd(combined, callback);
        }
      }) as typeof res.end;

      next();
    });

    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
      })
    );
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}data${path.sep}packs${path.sep}`) || filePath.includes(`${path.sep}vocab${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LinguaMaster server running on http://0.0.0.0:${PORT}`);
  });
}

const isDirectRun = (() => {
  if (typeof process.argv[1] !== 'string') return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return path.resolve(process.argv[1]) === __filename;
  }
})();

if (isDirectRun) {
  startServer().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
