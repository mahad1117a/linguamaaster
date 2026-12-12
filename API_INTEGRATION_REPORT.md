# LinguaMaster Public API & External Service Integration Report

**Version:** 4.0.1 (Security V7)
**API Key Requirement:** **None** (100% credential-free by default; optional local/public AI endpoints disabled unless explicitly configured by server admin)

---

## 1. Inventory of Existing Integrations (All Preserved & Hardened)

| # | API Name | Provider | Purpose | Origin & Endpoint | Where Used | Auth |
|---|---|---|---|---|---|---|
| 1 | **Free Dictionary API** | dictionaryapi.dev | English phonetic IPA, definitions, synonyms/antonyms, studio audio MP3/OGG URLs | `https://api.dictionaryapi.dev/api/v2/entries/en/{word}` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 2 | **MyMemory Translated API** | Translated.net | Bidirectional word & sentence translation including Urdu (`ur`), confidence scores, alternate matches | `https://api.mymemory.translated.net/get?q=...&langpair=...` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 3 | **Wiktionary REST API** | Wikimedia Foundation | Multilingual lexical definitions, parts of speech, literary example sentences | `https://en.wiktionary.org/api/rest_v1/page/definition/{word}` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 4 | **REST Countries Public API** | REST Countries | Sovereign flags, native language country names, capitals, populations, currencies | `https://restcountries.com/v3.1/lang/{code}?fields=...` | Backend (`OnlineVocabService.ts`) | None (Free) |
| 5 | **Google Translate Web TTS** | Google Translate | High-clarity MP3 voice fallback (especially Arabic isolated letters & mobile browsers lacking native neural TTS) | `https://translate.googleapis.com/translate_tts?...`, `https://translate.google.com/translate_tts?...` | Backend proxy (`/api/tts` -> `ttsService.ts`) | None (Free) |
| 6 | **Local Open-Source AI (Optional)** | User-hosted Ollama / vLLM | Optional local LLM document analysis & Q&A when `LOCAL_AI_URL` is configured | Configured `LOCAL_AI_URL` (`/api/tags`, chat completions) | Backend (`LocalAIProvider.ts`) | None |
| 7 | **External Keyless AI (Optional)** | Admin-configured HTTPS AI | Optional external HTTPS AI provider; requires explicit user confirmation modal before transfer | Configured `PUBLIC_AI_URL` | Backend (`PublicAIProvider.ts`) + `DocumentLabView.tsx` | None |

---

## 2. Browser CSP Origins & `'unsafe-inline'` Exception Documentation

All API lookups run exclusively through LinguaMaster's backend (`/api/*`), so the browser never calls third-party APIs directly (`connect-src 'self'` in production):

| CSP Directive | Allowed Values (Production) | Justification |
|---|---|---|
| `default-src` | `'self'` | Restricts all unspecified resource types to own origin. |
| `script-src` | `'self'` | Zero inline scripts and zero `unsafe-eval` in production (`NODE_ENV=production`). |
| `style-src` | `'self' 'unsafe-inline' https://fonts.googleapis.com` | **Documented Exception:** `'unsafe-inline'` is retained solely in `style-src` for React dynamic inline layout/progress-bar attributes and Tailwind runtime styles; zero `script-src` relaxation. |
| `font-src` | `'self' https://fonts.gstatic.com data:` | Google Fonts static font assets + local assets. |
| `img-src` | `'self' data: blob: https://flagcdn.com https://upload.wikimedia.org` | Explicitly scoped to sovereign flags returned by REST Countries (`flagUrl`) and local SVG/data previews (replaces V6 `https:` wildcard). |
| `media-src` | `'self' blob: data: https://api.dictionaryapi.dev https://upload.wikimedia.org https://ssl.gstatic.com` | Explicitly scoped to `/api/tts` (`'self'`) and Free Dictionary / Wikimedia phonetic recordings (replaces V6 `https:` wildcard). |
| `worker-src` | `'self' blob:` | PWA Service Worker (`public/sw.js`) and local bundle workers. |
| `connect-src` | `'self'` (`'self' ws: wss:` in dev) | Frontend fetches only same-origin `/api/*` and offline `/vocab/*.json`. |
| `frame-src` / `object-src` | `'none'` | Disables embedded iframes and plugins inside the app. |
| `frame-ancestors` | `'self' https://aistudio.google.com` (+ validated `ALLOWED_FRAME_ANCESTORS`) | Embeds cleanly inside Google AI Studio while removing V6 `*.google.com` and `*.googleusercontent.com` wildcards. |

---

## 3. V7 Connection-Level SSRF & Redirect Protections (`server/security/ssrfGuard.ts`)

1. **Single-Lookup DNS & Socket IP Pinning**: Replaces generic `fetch()` with `node:http` / `node:https` carrying a custom `lookup` override pinned strictly to the validated IP returned by the single DNS query (`assertAndPinOutboundUrl`), preserving TLS `servername` (SNI + certificate verification) while defeating DNS-rebinding TOCTOU races. (In sandboxed containers with `NODE_USE_ENV_PROXY=1`, DNS validation still runs first against all returned IPs while loopback targets connect directly via `127.0.0.1`.)
2. **Mixed DNS & IPv6-Mapped IPv4 Blocking**: Rejects a response if **any** returned IPv4/IPv6 record falls in private/loopback/CGNAT/link-local/metadata ranges, including canonicalized hex IPv4-mapped IPv6 forms like `::ffff:7f00:1` (`127.0.0.1`) and `::ffff:a9fe:a9fe` (`169.254.169.254`).
3. **Redirect Blocking & Hop Re-Validation**: Defaults to `maxRedirects = 0` (rejects HTTP 3xx immediately). Even when `maxRedirects > 0` is explicitly configured in tests, each `Location` hop undergoes full protocol, allowlist, and DNS/IP validation before dispatch.
4. **Mid-Stream Response Byte Caps & Timeouts**: Enforces connection/response timeouts plus streaming byte checks (`512 KB` audio, `1 MB` JSON) calling `req.destroy()` immediately on overshoot.
5. **Graceful Offline Fallbacks**: `OnlineVocabService` validates all upstream payloads via Zod v4 (`myMemoryResponseSchema`, `wiktionaryResponseSchema`, `freeDictResponseSchema`, `restCountriesResponseSchema`) and degrades smoothly to the local 2,300-word pack and `DEFAULT_COUNTRY_DATA` on any error or timeout.
