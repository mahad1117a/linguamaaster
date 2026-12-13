const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strips active HTML tags, SVG XSS payloads, inline event handlers,
 * and dangerous URI schemes from untrusted rich text or extracted snippets.
 */
export function sanitizeRichTextHtml(dirtyHtml: string): string {
  return dirtyHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(['"]?)\s*(javascript|vbscript|data):/gi, '$1=$2#blocked:');
}

/**
 * Deeply clones parsed JSON objects while stripping prototype-pollution keys
 * and enforcing a safe maximum object nesting depth.
 */
export function sanitizeParsedJson<T>(value: T, depth = 0): T {
  if (depth > 20) {
    throw new Error('JSON_MAX_DEPTH_EXCEEDED');
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeParsedJson(item, depth + 1)) as unknown as T;
  }

  const safeObj: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) {
      continue;
    }
    safeObj[key] = sanitizeParsedJson(val, depth + 1);
  }
  return safeObj as T;
}
