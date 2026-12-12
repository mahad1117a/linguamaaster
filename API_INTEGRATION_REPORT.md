# LinguaMaster Public API & External Service Integration Report

**Version:** 4.0.1
**API Key Requirement:** **None** (100% credential-free by default; optional local/public AI endpoints disabled unless explicitly configured by server admin)

---

## 1. Inventory of Existing Integrations (All Preserved & Hardened)

| # | API Name | Provider | Purpose | Domain & Endpoint | Where Used | Auth |
|---|---|---|---|---|---|---|
| 1 | **Free Dictionary API** | dictionaryapi.dev | English phonetic IPA, definitions, synonyms/antonyms, studio audio MP3/OGG URLs | `https://api.dictionaryapi.dev/api/v2/entries/en/{word}` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 2 | **MyMemory Translated API** | Translated.net | Bidirectional word & sentence translation including Urdu (`ur`), confidence scores, alternate matches | `https://api.mymemory.translated.net/get?q=...&langpair=...` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 3 | **Wiktionary REST API** | Wikimedia Foundation | Multilingual lexical definitions, parts of speech, literary example sentences | `https://en.wiktionary.org/api/rest_v1/page/definition/{word}` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 4 | **REST Countries Public API** | REST Countries | Sovereign flags, native language country names, capitals, populations, currencies | `https://restcountries.com/v3.1/lang/{code}?fields=...` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 5 | **Google Translate Web TTS** | Google Translate | High-clarity MP3 voice fallback (especially Arabic isolated letters & mobile browsers lacking native neural TTS) | `https://translate.googleapis.com/translate_tts?...`, `https://translate.google.com/translate_tts?...` | Backend proxy (`/api/tts` -> `ttsService.ts`) | None (Free) |
| 6 | **Local Open-Source AI (Optional)** | User-hosted Ollama / vLLM | Optional local LLM document analysis & Q&A when `LOCAL_AI_URL` is configured | Configured `LOCAL_AI_URL` (`/api/tags`, chat completions) | Backend (`LocalAIProvider.ts`) | None |
| 7 | **External Keyless AI (Optional)** | Admin-configured HTTPS AI | Optional external HTTPS AI provider; requires explicit user confirmation modal before transfer | Configured `PUBLIC_AI_URL` | Backend (`PublicAIProvider.ts`) + `DocumentLabView.tsx` | None |

---

## 2. Data Transmitted & Received

- **Free Dictionary / Wiktionary / MyMemory (`/api/vocab/lookup`, `/api/vocab/translate-sentence`)**:
  - *Sent:* Only the explicitly typed dictionary lookup word (`<= 120` chars) or sentence (`<= 400` chars) and language pair code. Never transmits uploaded documents, learner names, SM-2 progress, session tokens, or private data.
  - *Received:* Definitions, phonetic text, studio audio HTTPS URLs, translations, and examples — all HTML-stripped (`stripHtmlTags`), validated via Zod schemas (`server/vocab/OnlineVocabService.ts`), and rendered safely via React text bindings.
- **REST Countries (`/api/vocab/countries`)**:
  - *Sent:* 3-letter language code (e.g., `deu`, `ara`, `fra`) from static `LANGUAGE_INFO` allowlist.
  - *Received:* Country metadata & SVG/PNG flag URLs validated via `sanitizeSafeExternalMediaUrl` (strict `https:`, blocks private/loopback IPs and embedded credentials).
- **Web TTS (`/api/tts`)**:
  - *Sent:* Short vocabulary word/letter/phrase (`<= 300` chars) and allowlisted language code.
  - *Received:* MP3 audio stream (`audio/mpeg`), capped at `512 KB`, cached in memory (max 300 entries, 1h TTL).
- **Document Lab Optional External AI**:
  - Default mode is **100% local Rule-Based NLP** (zero external transmission).
  - External AI runs ONLY when `PUBLIC_AI_URL` is configured AND user confirms `externalTransferConfirmed: true` in the confirmation modal.

---

## 3. Applied Security & Reliability Protections

1. **SSRF & Redirect Protection (`server/security/ssrfGuard.ts`)**: All outbound calls enforce `redirect: 'error'`, DNS IP resolution validation blocking RFC1918/link-local/metadata (`169.254.169.254`), URL credential rejection, and trusted host suffix allowlists (`api.dictionaryapi.dev`, `api.mymemory.translated.net`, `en.wiktionary.org`, `restcountries.com`, `translate.googleapis.com`, `translate.google.com`).
2. **Timeouts & Controlled Retry Backoff**: `4.0s–4.5s` timeouts (`AbortSignal.timeout`) on public APIs (`5s` TTS, `10s–12s` optional AI) with bounded 1-retry (150ms backoff) on transient `429`/`5xx`/timeout errors in `fetchTrustedJson`.
3. **Response Schema & Size Validation**: Every JSON upstream response is bounded to `1 MB` (`readResponseBufferWithLimit`) and parsed against strict Zod schemas (`myMemoryResponseSchema`, `wiktionaryResponseSchema`, `freeDictResponseSchema`, `restCountriesResponseSchema`).
4. **Rate Limiting & Caching**: Route rate limits (`40/min` lookup/translate, `60/min` countries, `80/min` TTS, `429` + `Retry-After`) plus 15-minute bounded in-memory caches (`MAX_CACHE_ENTRIES = 350`).
5. **Graceful Offline & Fault Fallbacks**: If any public API returns malformed JSON, non-200, or times out, `OnlineVocabService` falls back seamlessly to the local 2,300-word pack per language and `DEFAULT_COUNTRY_DATA` without crashing the UI.
6. **CSP Alignment**: Express `helmet` CSP explicitly permits `connect-src` and `media-src` to integrated public APIs and `https:` audio sources without weakening script protections.

---

## 4. Verification & Limitations

- **Verified Automated Checks (`tests/backendAndDocuments.test.ts`):**
  - `/api/public-apis/catalog`, `/api/vocab/status`, `/api/vocab/countries?lang=ar`, `/api/public-apis/ping`, `/api/tts`, `/api/vocab/translate-sentence`, `/api/vocab/lookup` input validation (`400`, `415`).
  - `sanitizeSafeExternalMediaUrl` blocking `javascript:`, `http://127.0.0.1`, and `https://169.254.169.254`.
  - Fault-injection mock test proving malformed JSON responses from external APIs fall back cleanly to `offline-local-fallback` and `DEFAULT_COUNTRY_DATA`.
- **Limitation:** External public API availability depends on internet access and third-party uptime; offline fallbacks keep all core learning features operational when disconnected.
