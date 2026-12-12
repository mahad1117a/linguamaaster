export interface StartupEnvReport {
  valid: boolean;
  warnings: string[];
  nodeEnv: string;
  port: number;
}

export function validateServerEnvironment(): StartupEnvReport {
  const warnings: string[] = [];
  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawPort = process.env.PORT;
  const port = rawPort ? Number(rawPort) : 3000;

  if (rawPort && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    warnings.push('PORT is invalid; falling back to 3000.');
  }

  if (nodeEnv === 'production' && !process.env.SESSION_SECRET) {
    warnings.push(
      'SESSION_SECRET is not set; using an ephemeral per-process CSPRNG secret (sessions reset on restart).'
    );
  } else if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length < 16) {
    warnings.push(
      'SESSION_SECRET is shorter than 16 characters; ignoring weak value and using CSPRNG fallback.'
    );
  }

  if (process.env.APP_URL) {
    try {
      const u = new URL(process.env.APP_URL);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        warnings.push('APP_URL must use http: or https: scheme.');
      }
    } catch {
      warnings.push('APP_URL is not a valid URL.');
    }
  }

  if (process.env.LOCAL_AI_URL) {
    try {
      const u = new URL(process.env.LOCAL_AI_URL);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        warnings.push('LOCAL_AI_URL must use http: or https: scheme.');
      }
    } catch {
      warnings.push('LOCAL_AI_URL is not a valid URL.');
    }
  }

  if (process.env.PUBLIC_AI_URL) {
    try {
      const u = new URL(process.env.PUBLIC_AI_URL);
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
