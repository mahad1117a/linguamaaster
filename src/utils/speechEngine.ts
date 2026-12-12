export interface VoiceCapabilityReport {
  ttsSupported: boolean;
  matchingVoicesCount: number;
  offlineVoiceDetected: boolean;
  activeVoiceName: string | null;
  statusMessage: string;
}

function normalizeLangTag(tag: string): string {
  return tag.replace(/_/g, '-').trim().toLowerCase();
}

export function inspectTTSCapability(locale: string): VoiceCapabilityReport {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      ttsSupported: false,
      matchingVoicesCount: 0,
      offlineVoiceDetected: false,
      activeVoiceName: null,
      statusMessage: 'Browser Text-to-Speech is not supported in this browser.',
    };
  }

  let voices: SpeechSynthesisVoice[] = [];
  try {
    voices = window.speechSynthesis.getVoices() ?? [];
  } catch {
    voices = [];
  }
  const normLocale = normalizeLangTag(locale);
  const baseLang = normLocale.split('-')[0];
  const matching = voices.filter((v) => {
    const vLang = normalizeLangTag(v.lang);
    return vLang === normLocale || vLang.startsWith(`${baseLang}-`) || vLang === baseLang;
  });

  const localVoice =
    matching.find((v) => normalizeLangTag(v.lang) === normLocale && v.localService) ??
    matching.find((v) => v.localService);
  const chosen =
    localVoice ??
    matching.find((v) => normalizeLangTag(v.lang) === normLocale) ??
    matching[0] ??
    null;

  if (matching.length === 0) {
    return {
      ttsSupported: true,
      matchingVoicesCount: 0,
      offlineVoiceDetected: false,
      activeVoiceName: null,
      statusMessage: `No dedicated ${locale} TTS voice detected on this device; browser default fallback may sound accented or require OS voice pack installation.`,
    };
  }

  return {
    ttsSupported: true,
    matchingVoicesCount: matching.length,
    offlineVoiceDetected: Boolean(localVoice),
    activeVoiceName: chosen?.name ?? null,
    statusMessage: localVoice
      ? `Offline-capable local voice detected (${localVoice.name}).`
      : `Browser voice detected (${chosen?.name}); offline operation is unverified for this system voice.`,
  };
}

export function speakText(
  text: string,
  locale: string,
  options: {
    rate?: number;
    voiceName?: string | null;
    onWordBoundary?: (charIndex: number) => void;
    onEnd?: () => void;
  } = {}
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined' ||
    !text.trim()
  ) {
    options.onEnd?.();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.rate = options.rate ?? 0.95;

    const voices = window.speechSynthesis.getVoices() ?? [];
    const normLocale = normalizeLangTag(locale);
    const baseLang = normLocale.split('-')[0];
    const chosenVoice =
      (options.voiceName ? voices.find((v) => v.name === options.voiceName) : undefined) ??
      voices.find((v) => normalizeLangTag(v.lang) === normLocale && v.localService) ??
      voices.find((v) => normalizeLangTag(v.lang) === normLocale) ??
      voices.find((v) => normalizeLangTag(v.lang).startsWith(`${baseLang}-`) && v.localService) ??
      voices.find((v) => {
        const vLang = normalizeLangTag(v.lang);
        return vLang === baseLang || vLang.startsWith(`${baseLang}-`);
      });

    if (chosenVoice) {
      utterance.voice = chosenVoice;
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

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis runtime errors
    }
  }
}

export function pauseSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.pause();
    } catch {
      // Ignore speechSynthesis runtime errors
    }
  }
}

export function resumeSpeaking() {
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
