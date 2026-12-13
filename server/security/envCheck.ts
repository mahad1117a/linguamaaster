export interface StartupEnvReport {
  valid: boolean;
  warnings: string[];
  nodeEnv: string;
  port: number;
}

const WEAK_SECRET_PATTERNS = [
  'changeme',
  'secret',
  'default',
  'password',
  'linguamaster',
  '123456',
  'test',
];

function hasWeakSecretPattern(secret: string): boolean {
  const lower = secret.toLowerCase();
  return WEAK_SECRET_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function validateStrictSecurityConfig(
  envSource: Record<string, string | undefined> = process.env
): {
  nodeEnv: string;
  sessionSecret: string;
  csrfSecret?: string;
  allowedOrigins: string[];
} {
  const nodeEnv = envSource.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const requirePersistentSecret =
    envSource.REQUIRE_SESSION_SECRET === 'true' || envSource.STRICT_SECURITY_CONFIG === 'true';

  const rawSessionSecret = envSource.SESSION_SECRET?.trim() ?? '';
  if (!rawSessionSecret) {
    if (isProd && requirePersistentSecret) {
      throw new Error('[SECURITY_STARTUP_FATAL] Missing required secret: SESSION_SECRET');
    }
  } else {
    if (rawSessionSecret.length < 32) {
      throw new Error(
        '[SECURITY_STARTUP_FATAL] SESSION_SECRET must be at least 32 characters (256-bit entropy).'
      );
    }
    if (isProd && hasWeakSecretPattern(rawSessionSecret)) {
      throw new Error(
        '[SECURITY_STARTUP_FATAL] SESSION_SECRET contains a weak or predictable substring in production.'
      );
    }
  }

  const rawCsrfSecret = envSource.CSRF_SECRET?.trim();
  if (rawCsrfSecret) {
    if (rawCsrfSecret.length < 32) {
      throw new Error(
        '[SECURITY_STARTUP_FATAL] CSRF_SECRET must be at least 32 characters (256-bit entropy).'
      );
    }
    if (isProd && hasWeakSecretPattern(rawCsrfSecret)) {
      throw new Error(
        '[SECURITY_STARTUP_FATAL] CSRF_SECRET contains a weak or predictable substring in production.'
      );
    }
    if (rawSessionSecret && rawCsrfSecret === rawSessionSecret) {
      throw new Error('[SECURITY_STARTUP_FATAL] SESSION_SECRET and CSRF_SECRET must be distinct.');
    }
  }

  const allowedOrigins = (envSource.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (isProd && allowedOrigins.some((o) => o === '*' || o.toLowerCase().startsWith('http://'))) {
    throw new Error(
      '[SECURITY_STARTUP_FATAL] ALLOWED_ORIGINS must not use wildcard (*) or insecure http:// in production.'
    );
  }

  return {
    nodeEnv,
    sessionSecret: rawSessionSecret,
    csrfSecret: rawCsrfSecret,
    allowedOrigins,
  };
}

export function validateServerEnvironment(
  envSource: Record<string, string | undefined> = process.env
): StartupEnvReport {
  const warnings: string[] = [];
  const nodeEnv = envSource.NODE_ENV || 'development';
  const rawPort = envSource.PORT;
  const port = rawPort ? Number(rawPort) : 3000;

  if (rawPort && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    warnings.push('PORT is invalid; falling back to 3000.');
  }

  const sessionSecret = envSource.SESSION_SECRET?.trim() ?? '';
  if (nodeEnv === 'production' && !sessionSecret) {
    warnings.push(
      'SESSION_SECRET is not set; using an ephemeral per-process CSPRNG secret (sessions reset on restart).'
    );
  } else if (sessionSecret && sessionSecret.length < 16) {
    warnings.push(
      'SESSION_SECRET is shorter than 16 characters; ignoring weak value and using CSPRNG fallback.'
    );
  } else if (sessionSecret && sessionSecret.length < 32) {
    warnings.push('SESSION_SECRET should be at least 32 characters for full 256-bit entropy.');
  } else if (nodeEnv === 'production' && sessionSecret && hasWeakSecretPattern(sessionSecret)) {
    warnings.push('SESSION_SECRET contains a predictable word in production; rotate immediately.');
  }

  const allowedOriginsRaw = envSource.ALLOWED_ORIGINS?.trim();
  if (allowedOriginsRaw) {
    const origins = allowedOriginsRaw.split(',').map((o) => o.trim()).filter(Boolean);
    if (origins.some((o) => o === '*')) {
      warnings.push('ALLOWED_ORIGINS contains wildcard (*); restrict to explicit trusted hosts.');
    }
    if (nodeEnv === 'production' && origins.some((o) => o.toLowerCase().startsWith('http://'))) {
      warnings.push('ALLOWED_ORIGINS contains insecure http:// origin in production.');
    }
  }

  if (envSource.APP_URL) {
    try {
      const u = new URL(envSource.APP_URL);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        warnings.push('APP_URL must use http: or https: scheme.');
      }
    } catch {
      warnings.push('APP_URL is not a valid URL.');
    }
  }

  if (envSource.LOCAL_AI_URL) {
    try {
      const u = new URL(envSource.LOCAL_AI_URL);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        warnings.push('LOCAL_AI_URL must use http: or https: scheme.');
      }
    } catch {
      warnings.push('LOCAL_AI_URL is not a valid URL.');
    }
  }

  if (envSource.PUBLIC_AI_URL) {
    try {
      const u = new URL(envSource.PUBLIC_AI_URL);
      if (u.protocol !== 'https:') {
        warnings.push('PUBLIC_AI_URL must use https: scheme.');
      }
    } catch {
      warnings.push('PUBLIC_AI_URL is not a valid URL.');
    }
  }

  return {
    valid: warnings.length === 0,
    warnings,
    nodeEnv,
    port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 3000,
  };
}

/**
 * Enforces strict production security validation (throwing [SECURITY_STARTUP_FATAL] on
 * weak/short secrets, insecure production origins, or missing secrets when
 * REQUIRE_SESSION_SECRET=true) while allowing managed zero-config Cloud Run startup
 * via an ephemeral 256-bit CSPRNG secret when SESSION_SECRET is omitted.
 */
export function validateStartupEnvironment(
  envSource: Record<string, string | undefined> = process.env
): {
  report: StartupEnvReport;
  securityConfig: ReturnType<typeof validateStrictSecurityConfig>;
} {
  const report = validateServerEnvironment(envSource);
  const securityConfig = validateStrictSecurityConfig(envSource);
  return { report, securityConfig };
}
