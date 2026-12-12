import { readResponseBufferWithLimit, safeFetch } from '../security/ssrfGuard.ts';

const TTS_LANG_MAP: Record<string, string> = {
  ar: 'ar',
  'ar-sa': 'ar',
  'ar-eg': 'ar',
  'ar-xa': 'ar',
  de: 'de',
  'de-de': 'de',
  fr: 'fr',
  'fr-fr': 'fr',
  es: 'es',
  'es-es': 'es',
  it: 'it',
  'it-it': 'it',
  pt: 'pt',
  'pt-pt': 'pt',
  'pt-br': 'pt',
  nl: 'nl',
  'nl-nl': 'nl',
  tr: 'tr',
  'tr-tr': 'tr',
  ja: 'ja',
  'ja-jp': 'ja',
  ko: 'ko',
  'ko-kr': 'ko',
  ru: 'ru',
  'ru-ru': 'ru',
  zh: 'zh-CN',
  'zh-cn': 'zh-CN',
  sv: 'sv',
  'sv-se': 'sv',
  no: 'no',
  'nb-no': 'no',
  pl: 'pl',
  'pl-pl': 'pl',
  en: 'en',
  'en-us': 'en',
  ur: 'ur',
  'ur-pk': 'ur',
};

interface CachedTtsAudio {
  contentType: string;
  buffer: Buffer;
  expiresAt: number;
}

const ttsAudioCache = new Map<string, CachedTtsAudio>();
const TTS_CACHE_TTL_MS = 60 * 60 * 1000;
const TTS_CACHE_MAX_ENTRIES = 300;
const MAX_TTS_AUDIO_BYTES = 512 * 1024;
const TTS_ALLOWED_HOSTS = ['translate.googleapis.com', 'translate.google.com'];

function pruneTtsCache(now = Date.now()) {
  for (const [k, entry] of ttsAudioCache.entries()) {
    if (entry.expiresAt <= now) {
      ttsAudioCache.delete(k);
    }
  }
}

export function resolveTtsLangCode(rawLang: string): string | null {
  const norm = rawLang.replace(/_/g, '-').trim().toLowerCase();
  if (norm in TTS_LANG_MAP) return TTS_LANG_MAP[norm];
  const base = norm.split('-')[0];
  return base in TTS_LANG_MAP ? TTS_LANG_MAP[base] : null;
}

export async function synthesizeWebTtsAudio(
  rawText: string,
  langCode: string,
  rate = 1
): Promise<{ contentType: string; buffer: Buffer } | null> {
  const text = rawText.trim().slice(0, 300);
  if (!text) return null;

  const tl = resolveTtsLangCode(langCode);
  if (!tl) return null;

  const speed = rate <= 0.8 ? '0.6' : '1';
  const cacheKey = `${tl}:${speed}:${text}`;
  const now = Date.now();
  const cached = ttsAudioCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { contentType: cached.contentType, buffer: cached.buffer };
  }

  const encoded = encodeURIComponent(text);
  const endpoints = [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(tl)}&ttsspeed=${speed}&q=${encoded}`,
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&ttsspeed=${speed}&q=${encoded}`,
  ];

  for (const url of endpoints) {
    try {
      const resp = await safeFetch(
        url,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
          },
        },
        {
          allowHttp: false,
          allowedHostSuffixes: TTS_ALLOWED_HOSTS,
          timeoutMs: 5000,
        }
      );
      if (!resp.ok) continue;
      const contentType = resp.headers.get('content-type') || 'audio/mpeg';
      if (!contentType.includes('audio') && !contentType.includes('octet-stream')) {
        continue;
      }
      const buffer = await readResponseBufferWithLimit(resp, MAX_TTS_AUDIO_BYTES);
      if (buffer.byteLength < 100) continue;

      pruneTtsCache(now);
      if (ttsAudioCache.size >= TTS_CACHE_MAX_ENTRIES) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, {
        contentType: 'audio/mpeg',
        buffer,
        expiresAt: now + TTS_CACHE_TTL_MS,
      });
      return { contentType: 'audio/mpeg', buffer };
    } catch {
      // Try next public TTS endpoint
    }
  }

  return null;
}
