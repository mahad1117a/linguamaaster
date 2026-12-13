import crypto from 'node:crypto';

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'secret',
  'authorization',
  'cookie',
  'setcookie',
  'apikey',
  'api_key',
  'sessionid',
  'csrftoken',
  'documentcontent',
  'extractedtext',
  'cleantext',
]);

export function generateCorrelationId(incomingHeader?: string | null): string {
  if (incomingHeader && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingHeader)) {
    return incomingHeader;
  }
  return crypto.randomUUID();
}

export function redactSensitiveData(input: unknown, depth = 0): unknown {
  if (depth > 5) return '[TRUNCATED_DEPTH]';
  if (input === null || input === undefined) return input;

  if (typeof input === 'string') {
    return input
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]');
  }

  if (Array.isArray(input)) {
    return input.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      const normalizedKey = key.toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (SENSITIVE_KEYS.has(normalizedKey)) {
        clean[key] = '[REDACTED]';
      } else {
        clean[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return clean;
  }

  return input;
}

export type SecurityEventType =
  | 'AUTH_SUCCESS'
  | 'AUTH_FAILURE'
  | 'SESSION_ROTATED'
  | 'SESSION_REVOKED'
  | 'CSRF_VIOLATION'
  | 'SSRF_BLOCKED'
  | 'UPLOAD_REJECTED'
  | 'ARCHIVE_BOMB_BLOCKED'
  | 'XXE_BLOCKED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'AUTHORIZATION_DENIED'
  | 'INPUT_VALIDATION_FAILED';

export interface StructuredSecurityLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  category: 'SECURITY_AUDIT';
  event: SecurityEventType;
  correlationId: string;
  details: unknown;
}

export function buildSecurityLogEntry(
  level: 'info' | 'warn' | 'error',
  event: SecurityEventType,
  correlationId: string,
  details: Record<string, unknown>
): StructuredSecurityLogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    category: 'SECURITY_AUDIT',
    event,
    correlationId,
    details: redactSensitiveData(details),
  };
}

export function logSecurityEvent(
  level: 'info' | 'warn' | 'error',
  event: SecurityEventType,
  correlationId: string,
  details: Record<string, unknown>
): void {
  const payload = buildSecurityLogEntry(level, event, correlationId, details);
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else if (process.env.NODE_ENV !== 'test') {
    console.info(line);
  }
}
