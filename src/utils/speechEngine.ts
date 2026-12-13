export interface VoiceCapabilityReport {
  ttsSupported: boolean;
  matchingVoicesCount: number;
  offlineVoiceDetected: boolean;
  activeVoiceName: string | null;
  statusMessage: string;
}

export interface SpeakTextOptions {
  rate?: number;
  voiceName?: string | null;
  audioUrl?: string;
  preserveTanween?: boolean;
  onWordBoundary?: (charIndex: number) => void;
  onEnd?: () => void;
}

const ARABIC_LETTER_TTS_MAP: Record<string, string> = {
  // Single isolated Arabic letters -> explicit fatha/sukun phonetic names (never "-un"/"-in")
  'ا': 'أَلِفْ',
  'أ': 'أَلِفْ',
  'إ': 'أَلِفْ',
  'آ': 'أَلِفْ',
  'ب': 'بَا',
  'ت': 'تَا',
  'ث': 'ثَا',
  'ج': 'جِيمْ',
  'ح': 'حَا',
  'خ': 'خَا',
  'د': 'دَالْ',
  'ذ': 'ذَالْ',
  'ر': 'رَا',
  'ز': 'زَايْ',
  'س': 'سِينْ',
  'ش': 'شِينْ',
  'ص': 'صَادْ',
  'ض': 'ضَادْ',
  'ط': 'طَا',
  'ظ': 'ظَا',
  'ع': 'عَيْنْ',
  'غ': 'غَيْنْ',
  'ف': 'فَا',
  'ق': 'قَافْ',
  'ك': 'كَافْ',
  'ل': 'لَامْ',
  'م': 'مِيمْ',
  'ن': 'نُونْ',
  'ه': 'هَا',
  'و': 'وَاوْ',
  'ي': 'يَا',
  'ة': 'تَا مَرْبُوطَة',
  'ء': 'هَمْزَة',
  // Traditional hamza-ending letter names (with or without tashkeel) -> clean spoken phonetic names
  'أَلِف': 'أَلِفْ',
  'ألف': 'أَلِفْ',
  'بَاء': 'بَا',
  'باء': 'بَا',
  'تَاء': 'تَا',
  'تاء': 'تَا',
  'ثَاء': 'ثَا',
  'ثاء': 'ثَا',
  'جِيم': 'جِيمْ',
  'جيم': 'جِيمْ',
  'حَاء': 'حَا',
  'حاء': 'حَا',
  'خَاء': 'خَا',
  'خاء': 'خَا',
  'دَال': 'دَالْ',
  'دال': 'دَالْ',
  'ذَال': 'ذَالْ',
  'ذال': 'ذَالْ',
  'رَاء': 'رَا',
  'راء': 'رَا',
  'زَاي': 'زَايْ',
  'زاي': 'زَايْ',
  'سِين': 'سِينْ',
  'سين': 'سِينْ',
  'شِين': 'شِينْ',
  'شين': 'شِينْ',
  'صَاد': 'صَادْ',
  'صاد': 'صَادْ',
  'ضَاد': 'ضَادْ',
  'ضاد': 'ضَادْ',
  'طَاء': 'طَا',
  'طاء': 'طَا',
  'ظَاء': 'ظَا',
  'ظاء': 'ظَا',
  'عَيْن': 'عَيْنْ',
  'عين': 'عَيْنْ',
  'غَيْن': 'غَيْنْ',
  'غين': 'غَيْنْ',
  'فَاء': 'فَا',
  'فاء': 'فَا',
  'قَاف': 'قَافْ',
  'قاف': 'قَافْ',
  'كَاف': 'كَافْ',
  'كاف': 'كَافْ',
  'لَام': 'لَامْ',
  'لام': 'لَامْ',
  'مِيم': 'مِيمْ',
  'ميم': 'مِيمْ',
  'نُون': 'نُونْ',
  'نون': 'نُونْ',
  'هَاء': 'هَا',
  'هاء': 'هَا',
  'وَاو': 'وَاوْ',
  'واو': 'وَاوْ',
  'يَاء': 'يَا',
  'ياء': 'يَا',
  'تَاء مَرْبُوطَة': 'تَا مَرْبُوطَة',
  'تاء مربوطة': 'تَا مَرْبُوطَة',
};

const GENERIC_FALLBACK_VOICE_RE = /espeak|festival|mbrola|pico|flite|synthesizer|compact|dummy|generic/i;
const HIGH_QUALITY_ARABIC_VOICE_RE =
  /google|microsoft|natural|neural|online|apple|siri|tarik|maged|laila|salma|shakir|hamed|zariyah|naayf|mariam|arabic test/i;

let activeTtsAudio: HTMLAudioElement | null = null;
let activeTtsAbortController: AbortController | null = null;
let activeTtsBlobUrl: string | null = null;

function revokeActiveBlobUrl(): void {
  if (activeTtsBlobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(activeTtsBlobUrl);
    } catch {
      // Ignore cleanup errors
    }
  }
  activeTtsBlobUrl = null;
}

function stopActiveAudioElement(): void {
  if (activeTtsAbortController) {
    try {
      activeTtsAbortController.abort();
    } catch {
      // Ignore abort errors
    }
    activeTtsAbortController = null;
  }
  if (activeTtsAudio) {
    try {
      activeTtsAudio.onended = null;
      activeTtsAudio.onerror = null;
      activeTtsAudio.pause();
      activeTtsAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeTtsAudio = null;
  }
  revokeActiveBlobUrl();
}

function normalizeLangTag(tag: string): string {
  return tag.replace(/_/g, '-').trim().toLowerCase();
}

/**
 * Maps isolated Arabic letters and letter names to explicit fatha/sukun phonetic strings,
 * and strips trailing tanween (ً ٌ ٍ) unless explicitly demonstrating tanween grammar.
 */
export function normalizeArabicTtsText(
  rawText: string,
  options: { preserveTanween?: boolean } = {}
): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  if (options.preserveTanween) {
    return ARABIC_LETTER_TTS_MAP[trimmed] ?? trimmed;
  }

  // Strip trailing tanween (Fathatan ً, Dammatan ٌ, Kasratan ٍ) on standalone words/cards
  const withoutTrailingTanween = trimmed.replace(
    /([\u0621-\u0652])[\u064B\u064C\u064D]+(?=$|[\s.,!؟،])/g,
    '$1'
  );

  return ARABIC_LETTER_TTS_MAP[withoutTrailingTanween] ?? withoutTrailingTanween;
}

export function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  locale: string,
  preferredName?: string | null
): { voice: SpeechSynthesisVoice | null; isHighQuality: boolean } {
  const normLocale = normalizeLangTag(locale);
  const baseLang = normLocale.split('-')[0];

  const nonGeneric = voices.filter((v) => !GENERIC_FALLBACK_VOICE_RE.test(v.name || ''));
  const matching = nonGeneric.filter((v) => {
    const vLang = normalizeLangTag(v.lang || '');
    return vLang === normLocale || vLang.startsWith(`${baseLang}-`) || vLang === baseLang;
  });

  if (matching.length === 0) {
    return { voice: null, isHighQuality: false };
  }

  if (baseLang === 'ar') {
    const preferredRegions = ['ar-sa', 'ar-eg', 'ar-xa'];
    const highQualityMatches = matching.filter((v) => {
      const vLang = normalizeLangTag(v.lang || '');
      const hasPreferredRegion = preferredRegions.includes(vLang) || vLang.startsWith('ar-');
      return hasPreferredRegion && HIGH_QUALITY_ARABIC_VOICE_RE.test(v.name || '');
    });

    const chosenHq =
      (preferredName ? highQualityMatches.find((v) => v.name === preferredName) : undefined) ??
      highQualityMatches.find((v) => normalizeLangTag(v.lang) === 'ar-sa' && v.localService) ??
      highQualityMatches.find((v) => normalizeLangTag(v.lang) === 'ar-sa') ??
      highQualityMatches.find((v) => normalizeLangTag(v.lang) === 'ar-eg') ??
      highQualityMatches[0] ??
      null;

    if (chosenHq) {
      return { voice: chosenHq, isHighQuality: true };
    }

    // Only generic/unverified OS Arabic voice exists -> mark isHighQuality: false so Cloud Neural TTS runs
    const fallbackMatch =
      matching.find((v) => normalizeLangTag(v.lang) === normLocale) ?? matching[0] ?? null;
    return { voice: fallbackMatch, isHighQuality: false };
  }

  const chosen =
    (preferredName ? matching.find((v) => v.name === preferredName) : undefined) ??
    matching.find((v) => normalizeLangTag(v.lang) === normLocale && v.localService) ??
    matching.find((v) => normalizeLangTag(v.lang) === normLocale) ??
    matching.find((v) => normalizeLangTag(v.lang).startsWith(`${baseLang}-`) && v.localService) ??
    matching[0] ??
    null;

  return { voice: chosen, isHighQuality: Boolean(chosen) };
}

export function inspectTTSCapability(locale: string): VoiceCapabilityReport {
  const normLocale = normalizeLangTag(locale);
  const baseLang = normLocale.split('-')[0];
  const hasAudioApi = typeof Audio !== 'undefined';

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      ttsSupported: hasAudioApi,
      matchingVoicesCount: 0,
      offlineVoiceDetected: false,
      activeVoiceName: null,
      statusMessage: hasAudioApi
        ? 'Cloud Web TTS active (text may be sent to Google Translate TTS without storage; no OS voice required).'
        : 'Audio playback is not supported in this browser.',
    };
  }

  let voices: SpeechSynthesisVoice[] = [];
  try {
    voices = window.speechSynthesis.getVoices() ?? [];
  } catch {
    voices = [];
  }

  const matching = voices.filter((v) => {
    const vLang = normalizeLangTag(v.lang || '');
    return (
      !GENERIC_FALLBACK_VOICE_RE.test(v.name || '') &&
      (vLang === normLocale || vLang.startsWith(`${baseLang}-`) || vLang === baseLang)
    );
  });

  const { voice: chosen, isHighQuality } = selectBestVoice(voices, locale);

  if (baseLang === 'ar' && !isHighQuality) {
    return {
      ttsSupported: true,
      matchingVoicesCount: matching.length,
      offlineVoiceDetected: false,
      activeVoiceName: null,
      statusMessage:
        'Cloud Arabic TTS fallback active (text may be sent to Google Translate TTS, non-stored; local speech fallback offline).',
    };
  }

  if (matching.length === 0) {
    return {
      ttsSupported: true,
      matchingVoicesCount: 0,
      offlineVoiceDetected: false,
      activeVoiceName: null,
      statusMessage: hasAudioApi
        ? `Cloud Web TTS fallback active for ${locale} (text may be sent to Google Translate TTS, non-stored).`
        : `No dedicated ${locale} TTS voice detected on this device.`,
    };
  }

  const isLocal = Boolean(chosen?.localService);
  return {
    ttsSupported: true,
    matchingVoicesCount: matching.length,
    offlineVoiceDetected: isLocal,
    activeVoiceName: chosen?.name ?? null,
    statusMessage: isLocal
      ? `Offline-capable local voice detected (${chosen?.name}); audio stays on device.`
      : `Neural voice detected (${chosen?.name}); Cloud Google Translate TTS backup available if needed (non-stored).`,
  };
}

function speakWithBrowserSynthesis(
  spokenText: string,
  locale: string,
  options: SpeakTextOptions,
  preferredVoice: SpeechSynthesisVoice | null
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    options.onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = locale;
    utterance.rate = options.rate ?? 0.95;

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    if (options.onWordBoundary) {
      utterance.onboundary = (event) => {
        if (event.name === 'word') {
          options.onWordBoundary?.(event.charIndex);
        }
      };
    }
    if (options.onEnd) {
      utterance.onend = options.onEnd;
      utterance.onerror = options.onEnd;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onEnd?.();
    return false;
  }
}

function isSafeAudioUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/tts?')) return true;
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const parsed = new URL(trimmed, base);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function playAudioStream(
  url: string,
  rate: number,
  onSuccessEnd: (() => void) | undefined,
  onFallback: () => void,
  options: { isManagedBlobUrl?: boolean } = {}
): boolean {
  const allowedUrl = options.isManagedBlobUrl ? url.startsWith('blob:') : isSafeAudioUrl(url);
  if (typeof Audio === 'undefined' || !allowedUrl) {
    onFallback();
    return false;
  }
  try {
    stopActiveAudioElement();
    if (options.isManagedBlobUrl) {
      activeTtsBlobUrl = url;
    }
    const audio = new Audio(url);
    audio.playbackRate = Math.min(1.5, Math.max(0.5, rate));
    activeTtsAudio = audio;

    let fellBack = false;
    const triggerFallback = () => {
      if (fellBack) return;
      fellBack = true;
      if (activeTtsAudio === audio) activeTtsAudio = null;
      if (options.isManagedBlobUrl) revokeActiveBlobUrl();
      onFallback();
    };

    audio.onended = () => {
      if (activeTtsAudio === audio) activeTtsAudio = null;
      if (options.isManagedBlobUrl) revokeActiveBlobUrl();
      onSuccessEnd?.();
    };
    audio.onerror = triggerFallback;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(triggerFallback);
    }
    return true;
  } catch {
    if (options.isManagedBlobUrl) revokeActiveBlobUrl();
    onFallback();
    return false;
  }
}

function playPostTtsAudio(
  spokenText: string,
  lang: string,
  rate: number,
  onSuccessEnd: (() => void) | undefined,
  onFallback: () => void
): boolean {
  if (
    typeof fetch !== 'function' ||
    typeof Audio === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  stopActiveAudioElement();
  const controller = new AbortController();
  activeTtsAbortController = controller;

  void fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: spokenText, lang, rate }),
    signal: controller.signal,
  })
    .then(async (resp) => {
      if (controller.signal.aborted || activeTtsAbortController !== controller) return;
      if (!resp.ok) {
        activeTtsAbortController = null;
        onFallback();
        return;
      }
      const blob = await resp.blob();
      if (controller.signal.aborted || activeTtsAbortController !== controller) return;
      if (!blob || blob.size < 100) {
        activeTtsAbortController = null;
        onFallback();
        return;
      }
      const blobUrl = URL.createObjectURL(blob);
      activeTtsAbortController = null;
      playAudioStream(blobUrl, rate, onSuccessEnd, onFallback, { isManagedBlobUrl: true });
    })
    .catch(() => {
      if (controller.signal.aborted || activeTtsAbortController !== controller) return;
      activeTtsAbortController = null;
      onFallback();
    });

  return true;
}

/**
 * Smart 3-tier TTS playback priority:
 * 1. Human audio URL (Wiktionary / Free Dictionary) when provided
 * 2. High-quality native neural voice via window.speechSynthesis (stays strictly on-device)
 * 3. Keyless Cloud Web TTS via private POST /api/tts (never cached/stored; falls back cleanly to local speechSynthesis offline)
 */
export function speakText(
  text: string,
  locale: string,
  options: SpeakTextOptions = {}
): boolean {
  const normLocale = normalizeLangTag(locale);
  const baseLang = normLocale.split('-')[0];
  const spokenText =
    baseLang === 'ar'
      ? normalizeArabicTtsText(text, { preserveTanween: options.preserveTanween })
      : text.trim();

  if (!spokenText && !options.audioUrl) {
    options.onEnd?.();
    return false;
  }

  stopSpeaking();

  const rate = options.rate ?? 0.95;
  const playTier2Or3 = () => {
    if (!spokenText) {
      options.onEnd?.();
      return false;
    }
    let voices: SpeechSynthesisVoice[] = [];
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        voices = window.speechSynthesis.getVoices() ?? [];
      } catch {
        voices = [];
      }
    }

    const { voice, isHighQuality } = selectBestVoice(voices, locale, options.voiceName);
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    // Tier 2: High-quality native neural voice (strictly on-device)
    if (isHighQuality && voice) {
      return speakWithBrowserSynthesis(spokenText, locale, options, voice);
    }

    // Tier 3: Private POST /api/tts audio stream when online (with local speechSynthesis fallback)
    if (!isOffline && typeof Audio !== 'undefined') {
      const targetLang = baseLang === 'zh' ? 'zh-CN' : baseLang;
      const fallbackToLocalSynth = () => {
        if (voice || (typeof window !== 'undefined' && 'speechSynthesis' in window)) {
          speakWithBrowserSynthesis(spokenText, locale, options, voice);
        } else {
          options.onEnd?.();
        }
      };

      if (playPostTtsAudio(spokenText, targetLang, rate, options.onEnd, fallbackToLocalSynth)) {
        return true;
      }

      const ttsUrl = `/api/tts?text=${encodeURIComponent(spokenText)}&lang=${encodeURIComponent(
        targetLang
      )}&rate=${encodeURIComponent(String(rate))}`;
      return playAudioStream(ttsUrl, rate, options.onEnd, fallbackToLocalSynth);
    }

    // Offline fallback to local speechSynthesis
    return speakWithBrowserSynthesis(spokenText, locale, options, voice);
  };

  // Tier 1: Human audio URL (Wiktionary / Free Dictionary)
  if (options.audioUrl && typeof Audio !== 'undefined') {
    return playAudioStream(options.audioUrl, rate, options.onEnd, () => {
      playTier2Or3();
    });
  }

  return playTier2Or3();
}

export function stopSpeaking() {
  stopActiveAudioElement();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis runtime errors
    }
  }
}

export function pauseSpeaking() {
  if (activeTtsAudio) {
    try {
      activeTtsAudio.pause();
    } catch {
      // Ignore audio pause errors
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.pause();
    } catch {
      // Ignore speechSynthesis runtime errors
    }
  }
}

export function resumeSpeaking() {
  if (activeTtsAudio) {
    try {
      const p = activeTtsAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore audio resume errors
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.resume();
    } catch {
      // Ignore speechSynthesis runtime errors
    }
  }
}

export interface SpeechRecognitionSupport {
  supported: boolean;
  note: string;
}

export function checkSpeechRecognitionSupport(): SpeechRecognitionSupport {
  if (typeof window === 'undefined') {
    return { supported: false, note: 'Speech recognition unavailable during SSR.' };
  }
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  if (win.SpeechRecognition || win.webkitSpeechRecognition) {
    return {
      supported: true,
      note: 'Browser speech recognition API detected (availability offline depends on OS/browser service).',
    };
  }
  return {
    supported: false,
    note: 'Browser speech recognition is unavailable here; use microphone recording and self-assessment comparison.',
  };
}
