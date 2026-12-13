import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SESSION_COOKIE_NAME = 'lm_sid';
const CSRF_COOKIE_NAME = 'lm_csrf';
const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface SessionContext {
  sessionId: string;
  csrfToken: string;
  expiresAt: number;
}

export interface SessionManagerOptions {
  secret?: string;
  csrfSecret?: string;
  ttlMs?: number;
}

function parseCookies(cookieHeader: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!cookieHeader) return cookies;

  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    try {
      cookies.set(key, decodeURIComponent(rawVal));
    } catch {
      cookies.set(key, rawVal);
    }
  }
  return cookies;
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export class SessionManager {
  private readonly secretKey: Buffer;
  private readonly csrfKey: Buffer;
  private readonly ttlMs: number;
  private readonly revokedSessionIds = new Map<string, number>();
  private static readonly MAX_REVOKED_ENTRIES = 10_000;

  constructor(options: SessionManagerOptions = {}) {
    const envSecret = options.secret?.trim() ?? process.env.SESSION_SECRET?.trim();
    if (envSecret && envSecret.length >= 16) {
      this.secretKey = crypto.createHash('sha256').update(envSecret, 'utf8').digest();
    } else {
      // Ephemeral per-process CSPRNG secret when SESSION_SECRET is unset
      this.secretKey = crypto.randomBytes(32);
    }

    const envCsrfSecret = options.csrfSecret?.trim() ?? process.env.CSRF_SECRET?.trim();
    if (envCsrfSecret && envCsrfSecret.length >= 16 && envCsrfSecret !== envSecret) {
      this.csrfKey = crypto.createHash('sha256').update(envCsrfSecret, 'utf8').digest();
    } else {
      this.csrfKey = crypto
        .createHmac('sha256', this.secretKey)
        .update('linguamaster:csrf-subkey:v1', 'utf8')
        .digest();
    }

    this.ttlMs = options.ttlMs ?? DEFAULT_SESSION_TTL_MS;
  }

  private pruneRevoked(now = Date.now()): void {
    for (const [sid, exp] of this.revokedSessionIds.entries()) {
      if (exp <= now) {
        this.revokedSessionIds.delete(sid);
      }
    }
    while (this.revokedSessionIds.size > SessionManager.MAX_REVOKED_ENTRIES) {
      const oldest = this.revokedSessionIds.keys().next().value;
      if (!oldest) break;
      this.revokedSessionIds.delete(oldest);
    }
  }

  revokeSession(sessionId: string, expiresAt = Date.now() + this.ttlMs): void {
    if (!sessionId) return;
    this.revokedSessionIds.set(sessionId, expiresAt);
    if (this.revokedSessionIds.size > SessionManager.MAX_REVOKED_ENTRIES) {
      this.pruneRevoked();
    }
  }

  isRevoked(sessionId: string, now = Date.now()): boolean {
    const exp = this.revokedSessionIds.get(sessionId);
    if (exp === undefined) return false;
    if (exp <= now) {
      this.revokedSessionIds.delete(sessionId);
      return false;
    }
    return true;
  }

  private signPayload(encodedPayload: string): string {
    return crypto
      .createHmac('sha256', this.secretKey)
      .update(encodedPayload, 'utf8')
      .digest('base64url');
  }

  deriveCsrfToken(sessionId: string): string {
    return crypto
      .createHmac('sha256', this.csrfKey)
      .update(`csrf:${sessionId}`, 'utf8')
      .digest('base64url');
  }

  createSessionToken(now = Date.now()): { token: string; context: SessionContext } {
    const sessionId = crypto.randomBytes(24).toString('base64url');
    const expiresAt = now + this.ttlMs;
    const payload = Buffer.from(JSON.stringify({ sid: sessionId, exp: expiresAt }), 'utf8').toString(
      'base64url'
    );
    const sig = this.signPayload(payload);
    return {
      token: `${payload}.${sig}`,
      context: {
        sessionId,
        csrfToken: this.deriveCsrfToken(sessionId),
        expiresAt,
      },
    };
  }

  verifySessionToken(token: string | undefined, now = Date.now()): SessionContext | null {
    if (!token || typeof token !== 'string' || token.length > 512) {
      return null;
    }
    const dotIndex = token.indexOf('.');
    if (dotIndex <= 0 || dotIndex === token.length - 1) return null;

    const payloadPart = token.slice(0, dotIndex);
    const sigPart = token.slice(dotIndex + 1);
    const expectedSig = this.signPayload(payloadPart);

    if (!constantTimeEqualStrings(sigPart, expectedSig)) {
      return null;
    }

    try {
      const parsed = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as {
        sid?: unknown;
        exp?: unknown;
      };
      if (
        typeof parsed.sid !== 'string' ||
        parsed.sid.length < 16 ||
        parsed.sid.length > 64 ||
        typeof parsed.exp !== 'number' ||
        !Number.isFinite(parsed.exp)
      ) {
        return null;
      }
      if (parsed.exp <= now) {
        return null;
      }
      if (this.isRevoked(parsed.sid, now)) {
        return null;
      }
      return {
        sessionId: parsed.sid,
        csrfToken: this.deriveCsrfToken(parsed.sid),
        expiresAt: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  readSessionFromRequest(req: Request, now = Date.now()): SessionContext | null {
    const cookies = parseCookies(req.headers.cookie);
    const rawSid = cookies.get(SESSION_COOKIE_NAME);
    return this.verifySessionToken(rawSid, now);
  }

  issueSessionCookies(req: Request, res: Response, existing?: SessionContext): SessionContext {
    if (existing) {
      res.setHeader('X-CSRF-Token', existing.csrfToken);
      return existing;
    }

    const { token, context } = this.createSessionToken();
    const https = isHttpsRequest(req);
    const maxAgeSec = Math.floor(this.ttlMs / 1000);

    const common = [`Path=/`, `Max-Age=${maxAgeSec}`];
    if (https) {
      common.push('Secure', 'SameSite=None', 'Partitioned');
    } else {
      common.push('SameSite=Lax');
    }

    const sidCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; ${common.join('; ')}`;
    const csrfCookie = `${CSRF_COOKIE_NAME}=${encodeURIComponent(context.csrfToken)}; ${common.join('; ')}`;

    res.setHeader('Set-Cookie', [sidCookie, csrfCookie]);
    res.setHeader('X-CSRF-Token', context.csrfToken);
    return context;
  }

  rotateSession(
    req: Request,
    res: Response
  ): { previousSessionId: string | null; active: SessionContext } {
    const existing = this.readSessionFromRequest(req);
    if (existing) {
      this.revokeSession(existing.sessionId, existing.expiresAt);
    }
    const active = this.issueSessionCookies(req, res);
    return {
      previousSessionId: existing?.sessionId ?? null,
      active,
    };
  }

  clearSessionCookies(req: Request, res: Response): void {
    const https = isHttpsRequest(req);
    const common = ['Path=/', 'Max-Age=0'];
    if (https) {
      common.push('Secure', 'SameSite=None', 'Partitioned');
    } else {
      common.push('SameSite=Lax');
    }
    res.setHeader('Set-Cookie', [
      `${SESSION_COOKIE_NAME}=; HttpOnly; ${common.join('; ')}`,
      `${CSRF_COOKIE_NAME}=; ${common.join('; ')}`,
    ]);
  }

  verifyCsrf(req: Request, session: SessionContext): boolean {
    const headerToken =
      typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'].trim() : '';
    if (!headerToken) return false;
    return constantTimeEqualStrings(headerToken, session.csrfToken);
  }
}

export interface AuthenticatedRequest extends Request {
  sessionContext?: SessionContext;
}

export function requireSessionAndCsrf(
  manager: SessionManager,
  onFailure?: (req: AuthenticatedRequest, reason: 'SESSION_REQUIRED' | 'CSRF_INVALID') => void
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const session = manager.readSessionFromRequest(req);
    if (!session) {
      onFailure?.(req, 'SESSION_REQUIRED');
      res.status(401).json({
        error: 'Active document session required or expired. Refreshing session token.',
        code: 'SESSION_REQUIRED',
      });
      return;
    }

    if (!manager.verifyCsrf(req, session)) {
      onFailure?.(req, 'CSRF_INVALID');
      res.status(403).json({
        error: 'Missing or invalid CSRF protection token.',
        code: 'CSRF_INVALID',
      });
      return;
    }

    req.sessionContext = session;
    next();
  };
}
