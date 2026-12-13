# LinguaMaster v4.0.1

> **Every Language. From Zero to Fluent.**  
> An offline-first, zero-API-key multilingual learning academy offering complete **CEFR A1–B2** tracks across **15 languages**, bilingual **English & Urdu (`اردو`)** RTL support, a **3-tier Arabic & multilingual Text-to-Speech engine**, **SM-2 spaced repetition**, a worker-isolated **Document Lab**, **PWA / Android** support, and layered server-side security hardening.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Supported Languages (15 A1–B2 Tracks)](#supported-languages-15-a1b2-tracks)
- [Feature Highlights](#feature-highlights)
  - [Multi-Language Curriculum & Guided Workspace](#multi-language-curriculum--guided-workspace)
  - [3-Tier Arabic & Multilingual Text-to-Speech Fallback Engine](#3-tier-arabic--multilingual-text-to-speech-fallback-engine)
  - [Vocabulary Library, SM-2 Revision & Keyless Online Lookup](#vocabulary-library-sm-2-revision--keyless-online-lookup)
  - [15-Mode Practice Center & CEFR Examinations](#15-mode-practice-center--cefr-examinations)
  - [Document Lab (Web Worker & Server NLP Extraction & Q&A)](#document-lab-web-worker--server-nlp-extraction--qa)
  - [Offline-First Storage, PWA & Android Install](#offline-first-storage-pwa--android-install)
  - [Security Architecture & Hardening](#security-architecture--hardening)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Running Locally](#running-locally)
- [Verification & Testing](#verification--testing)
- [Author](#author)

---

## Project Overview

LinguaMaster is a full-stack TypeScript and React language learning platform built to operate smoothly **offline** (via 60 level-sliced CEFR packs + 2,300-word packs per language, in-browser Web Worker document parsing, and IndexedDB v3 storage) and **online** (via keyless community linguistic APIs and server-proxied neural TTS streaming)—without requiring paid user API keys.

Learners begin with a 6-step onboarding flow (`OnboardingWizard`) to select their active target language, explanation preference (English or bilingual English + RTL Urdu), and starting level, then study inside a single-language workspace (`AcademyContexts` + modular lazy-loaded views) with responsive desktop and `< 768px` mobile navigation.

---

## Supported Languages (15 A1–B2 Tracks)

Each language includes an isolated **2,300-word CEFR A1–B2 vocabulary pack** (34,500 offline words total, plus 60 granular level packs across `A1`–`B2`), writing-system drills, 13+ structured grammar topics, survival phrasebooks, smart word connections, and A1–B2 certification exams:

| Language | Native Name | Code | Script / Direction | Offline Vocabulary | Levels |
| :--- | :--- | :--- | :--- | :---: | :---: |
| German | Deutsch | `de` | Latin (LTR) + `der/die/das` | 2,300 words | A1–B2 |
| French | Français | `fr` | Latin + diacritics (LTR) | 2,300 words | A1–B2 |
| Arabic | العربية | `ar` | Arabic abjad (RTL) | 2,300 words | A1–B2 |
| Spanish | Español | `es` | Latin + ñ / accents (LTR) | 2,300 words | A1–B2 |
| Italian | Italiano | `it` | Latin (LTR) | 2,300 words | A1–B2 |
| Portuguese | Português | `pt` | Latin + nasal/cedilla (LTR) | 2,300 words | A1–B2 |
| Dutch | Nederlands | `nl` | Latin (LTR) | 2,300 words | A1–B2 |
| Turkish | Türkçe | `tr` | Turkish Latin (LTR) | 2,300 words | A1–B2 |
| Japanese | 日本語 | `ja` | Hiragana, Katakana, Kanji | 2,300 words | A1–B2 |
| Korean | 한국어 | `ko` | Hangul blocks | 2,300 words | A1–B2 |
| Russian | Русский | `ru` | Cyrillic (33 letters) | 2,300 words | A1–B2 |
| Chinese | 中文 | `zh` | Pinyin + Simplified Hanzi | 2,300 words | A1–B2 |
| Swedish | Svenska | `sv` | Latin + å, ä, ö (LTR) | 2,300 words | A1–B2 |
| Norwegian | Norsk | `no` | Bokmål + æ, ø, å (LTR) | 2,300 words | A1–B2 |
| Polish | Polski | `pl` | Polish Latin (LTR) | 2,300 words | A1–B2 |

---

## Feature Highlights

### Multi-Language Curriculum & Guided Workspace

- **Single-Language Home Dashboard**: Displays progress, daily study streaks, today's guided checklist, due SM-2 queue metrics, and bookmarks scoped strictly to the active language (`src/components/DashboardView.tsx`).
- **Interactive Writing Systems & Arabic Harakat Lab**: Letter tiles with zero-CLS static audio controls, contextual Arabic forms (isolated, initial, medial, final), an interactive **Harakat & Tashkeel Syllable Builder**, and an **Alphabet Recognition Test**.
- **Full Grammar Academy**: 13+ A1–B2 grammar topics per language with English / RTL Urdu (`dir="rtl"`, `lang="ur"`) / Side-by-Side display toggles, Common Mistakes warnings, and interactive mini-quizzes.
- **Everyday Survival Phrasebook**: Categorized real-world phrases with pronunciation guides, cultural context tips, and 1-click promotion into SM-2 decks.
- **Listening, Speaking, Reading & Writing Labs**: Supports `0.65x`, `0.7x`, `0.85x`, and `1.0x` playback speeds, **Loop Repeat-After-Me** mode, Web Speech API recognition with phonetic self-comparison fallback, word-glossed reading passages, and guided writing exercises.
- **Smart Connections**: Word relationships across cognates, false friends, word families, roots, affixes, compounds, synonyms/antonyms, loanwords, and commonly confused pairs.
- **Productivity & Mobile-First UX**: Built-in 15-minute Focus Timer, `Ctrl+K` / `Cmd+K` focus-trapped **Quick Jump** modal, Light/Dark mode, responsive `< 768px` bottom navigation bar, and `>= 44px` touch targets.

### 3-Tier Arabic & Multilingual Text-to-Speech Fallback Engine

Implemented across `src/utils/speechEngine.ts` and `server/tts/ttsService.ts`:

1. **Tier 1 — Human Dictionary Audio**: Plays verified `https:` Wiktionary / Free Dictionary recordings (`audioUrl`) first when available (with unsafe URI schemes blocked).
2. **Tier 2 — Filtered Neural System Voices**: Selects high-quality neural/vendor `speechSynthesis` voices while filtering out generic/robotic synthesizers (`eSpeak`, `festival`, `mbrola`, `pico`, `flite`).
3. **Tier 3 — Keyless Cloud Web TTS Stream (`POST /api/tts`)**: Submits normalized pronunciation requests via `POST /api/tts` (`Cache-Control: private, no-store`, forwarding text transiently to Google Translate TTS with an explicit in-app disclosure) when no high-quality local voice is installed, backed by an in-memory cache and offline local speech fallback.
4. **Arabic Phonetic & Harakat Normalization (`normalizeArabicTtsText`)**: Maps isolated Arabic letters and traditional hamza-ending names (`ب` / `بَاء` -> `بَا`, `ت` / `تَاء` -> `تَا`, `ث` / `ثَاء` -> `ثَا`, `ح` / `حَاء` -> `حَا`) and strips unintended trailing tanween (`ً ٌ ٍ`) on standalone cards while preserving explicit tanween grammar drills.

### Vocabulary Library, SM-2 Revision & Keyless Online Lookup

- **Level-Sliced Packs & Virtualized Library**: Fetches only the active CEFR level (`/data/packs/{lang}/{level}.json`) first, hydrates full 2,300-word packs on idle, renders large lists smoothly with `useVirtualList`, shows German `der/die/das` gender badges, provides an A–Z index jump bar, custom collections, and **CSV** export.
- **SM-2 Spaced Repetition (`src/utils/sm2.ts`)**: Computes UTC-midnight intervals (`1`–`5` quality ratings), surfaces **Overdue**, **Due Today**, and **Hard Cards** (`easeFactor < 2.0` or weak/lapsed items), and supports keyboard shortcuts (`Space` to reveal, `1`–`4` to rate).
- **Keyless Online Dictionary & Translator (`server/vocab/OnlineVocabService.ts`)**: Integrates **Free Dictionary API**, **MyMemory Translated API**, **Wiktionary REST API**, and **REST Countries API** with schema validation (`zod`) and offline fallback—zero API keys required.

### 15-Mode Practice Center & CEFR Examinations

- **Diagnostic Placement Test**: Evaluates initial proficiency and sets the learner's active CEFR level (`A1`–`B2`).
- **15 Interactive Study Modes & Speed Word Match**: Includes Vocab Drill, Flashcards, Listening/Audio drills, Sentence Order, Sentence Formation, Cloze, and the timed **Speed Word Match** challenge.
- **CEFR Level Exams (`A1`, `A2`, `B1`, `B2`)**: Full assessments that log mistakes for targeted review and award level certifications upon passing.

### Document Lab (Web Worker & Server NLP Extraction & Q&A)

- Upload `.pdf`, `.docx`, `.xlsx`, or `.pptx` files up to **15 MB**.
- **Off-Thread Extraction**: Runs primary parsing in an in-browser Web Worker (`src/workers/documentParser.worker.ts`) with progress stages and cancellation (`AbortController`), plus optional Express `node:worker_threads` analysis (`server/documents/extractor.ts`) with timeout/abort hard termination and concurrency limits.
- **Multi-Format Parser Stack**: Uses `pdfjs-dist` (`isEvalSupported: false` on both browser worker and server parser), `exceljs` for spreadsheets, and `jszip` + XML extraction for `.docx` / `.pptx` (with OOXML macro/executable blocking, XXE `<!DOCTYPE`/`<!ENTITY` rejection, Zip-Slip checks, expansion ratio limits, and page/sheet/slide caps).
- **Grounded Study Outputs**: Generates extractive summaries, keyword frequencies, bilingual flashcard suggestions (1-click add to SM-2), cloze exercises, and cited Q&A locally via deterministic Rule-Based NLP (`RuleBasedProvider`), with optional local open-source (`LOCAL_AI_URL`) or confirmed external (`PUBLIC_AI_URL`) model endpoints.

### Offline-First Storage, PWA & Android Install

- **IndexedDB v3 + `WriteQueueManager` (`src/utils/indexedDbStore.ts`)**: Uses 6 dedicated object stores (`user_profile`, `lesson_progress`, `sm2_cards`, `bookmarks_mistakes`, `cached_packs`, `meta_state`) with 300ms write coalescing, hydration overwrite protection, LRU pack quota management, `BroadcastChannel` multi-tab sync, and **SHA-256 checksummed** JSON backup export/import.
- **PWA Offline Resilience (`public/sw.js`, `public/manifest.webmanifest`, `public/offline.html`)**: Cache-first static assets & level packs, network-only `/api/*` bypass, SPA navigation fallback to `/offline.html`, and Brotli/Gzip response compression in production.
- **Mobile & Android App**: Direct PWA installation via `MobileInstallModal` and `ProfileAndExportView`, plus hosted APK status/download support (`/api/android-apk-status`, `/downloads/LinguaMaster.apk`) and Android/Kotlin project generators (`src/data/androidApkWrapper.ts`, `src/data/kotlinBlueprint.ts`).

### Security Architecture & Hardening

- **Signed Session & Distinct CSRF Protection (`server/security/sessionAuth.ts`, `server.ts`)**: Issues HMAC-SHA256 `HttpOnly` `lm_sid` and `lm_csrf` cookies with `CSRF_SECRET` key separation (or domain-separated subkey), `POST /api/session` rotation, CSRF-protected `POST /api/session/revoke` blocklisting, constant-time token comparison, and per-document session ownership checks.
- **HTTP, CORS & Input Hardening (`server.ts`, `server/security/sanitizer.ts`)**: Configures Helmet CSP (`script-src 'self'` in production, explicit `ALLOWED_FRAME_ANCESTORS` without wildcards), tightened `Permissions-Policy`, `Cache-Control: no-store, private` on session/document/TTS responses, exact scheme/host/port CORS & `Referer` checks (rejecting `http://` in production), strict `Content-Type` validation, and JSON prototype-pollution scrubbing (`__proto__`, `constructor`, `prototype`, max depth 20).
- **Outbound Guard & Startup Validation (`server/security/ssrfGuard.ts`, `server/security/envCheck.ts`)**: Pins outbound DNS resolution on single lookup, keeps timeout enforcement active through response body consumption to tear down stalled streams, blocks private/loopback/CGNAT/metadata/reserved IPv4 & IPv6 ranges, rejects redirects by default, enforces byte limits, and activates `validateStartupEnvironment` strict production validation at startup.
- **Layered Rate Limiting & Redacted Audit Logs (`server/security/rateLimiter.ts`, `server/security/logger.ts`)**: Stacks independent IP, session, and global-expensive rate-limit buckets, ignores spoofed `X-Forwarded-For` unless `TRUSTED_PROXIES` is configured, and emits correlation-tagged `SECURITY_AUDIT` logs that redact Bearer tokens, JWTs, cookies, CSRF tokens, and extracted document text.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React |
| **Backend** | Node.js 22+, Express 4, Helmet 8, Multer 2, Zod 4, `tsx`, `dotenv` |
| **Document Parsing** | `pdfjs-dist`, `exceljs`, `jszip` (in-browser Web Worker & Node `worker_threads`) |
| **Client Storage & PWA** | IndexedDB v3 (`WriteQueueManager`, `BroadcastChannel`), Service Worker (`public/sw.js`), Web App Manifest |
| **Keyless Web APIs** | Free Dictionary API, MyMemory Translated API, Wiktionary REST API, REST Countries API, Web TTS Proxy |
| **Testing, Audit & CI** | Vitest 4, React Testing Library, `jsdom`, Supertest, `@testing-library/jest-dom`, Bun Audit, GitHub Actions |

---

## Project Structure

```text
.
├── .github/
│   ├── workflows/ci.yml          # Least-privilege CI: typecheck, lint, test, bun audit, build, gitleaks
│   └── dependabot.yml            # Weekly npm & GitHub Actions dependency updates
├── public/
│   ├── data/packs/               # 60 level-sliced JSON packs (15 languages × A1..B2)
│   ├── vocab/                    # Full 2,300-word offline JSON pack per language
│   ├── manifest.webmanifest      # PWA install metadata
│   ├── offline.html              # Offline SPA navigation fallback page
│   └── sw.js                     # Offline service worker (app shell + vocab packs, /api bypass)
├── scripts/
│   └── generate_vocab_packs.py   # Offline curriculum vocabulary generator
├── server/
│   ├── ai/                       # Rule-based NLP + optional Local/Public AI providers & Zod validator
│   ├── documents/                # worker_threads PDF, DOCX, XLSX, PPTX extractors + XML/macro/bomb guards
│   ├── security/                 # Session auth, rate limiter, SSRF guard, sanitizer, env validator, logger
│   ├── tts/                      # Keyless Web TTS proxy + bounded audio cache
│   └── vocab/                    # Keyless public dictionary, translation & country APIs
├── src/
│   ├── components/               # Dashboard, LearnWorkspace, PracticeCenter, Vocab, DocumentLab, Footer, ErrorBoundary
│   ├── constants/                # App version metadata (4.0.1)
│   ├── contexts/                 # Modular theme, language, and toast state contexts
│   ├── data/                     # Lazy curriculum loaders, language catalog, alphabets, phrasebooks, APK/Kotlin exports
│   ├── types/                    # Shared TypeScript interfaces (CEFR, SM-2, LanguageId, etc.)
│   ├── utils/                    # Speech/TTS engine, SM-2 scheduler, IndexedDB v3 store, virtual list, PWA helpers
│   ├── workers/                  # In-browser Document Lab Web Worker
│   └── App.tsx                   # Root layout, lazy routes, navigation & hydration
├── tests/                        # Vitest unit, UI, curriculum, backend, PWA, and security V7/V8/V9 suites
├── server.ts                     # Express API, compression, security middleware & Vite middleware
├── vite.config.ts
├── package.json
└── .env.example
```

---

## Running Locally

### Prerequisites

- **Node.js** `20.x` or `22.x` LTS (Node 22 recommended)
- **npm** (or **Bun**)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment (Optional)

LinguaMaster works out of the box with **no API keys required**. To configure optional server settings (such as production secrets, trusted reverse proxies, CORS origins, iframe ancestors, or local/public AI endpoints):

```bash
cp .env.example .env
```

Available variables in `.env.example`:

- `PORT` — HTTP server port (defaults to `3000`).
- `SESSION_SECRET` — HMAC secret for signing `lm_sid` cookies (`>= 32` chars; ephemeral 256-bit CSPRNG fallback when unset unless `REQUIRE_SESSION_SECRET=true`).
- `REQUIRE_SESSION_SECRET` — Set to `true` to require `SESSION_SECRET` at production startup rather than falling back to an ephemeral CSPRNG secret.
- `CSRF_SECRET` — Optional distinct `>= 32`-character secret validated by `validateStrictSecurityConfig`.
- `APP_URL` — Primary application URL allowed for CORS origin validation.
- `ALLOWED_ORIGINS` — Comma-separated HTTPS origins permitted for `/api` CORS.
- `ALLOWED_FRAME_ANCESTORS` — Comma-separated HTTPS origins permitted in CSP `frame-ancestors`.
- `TRUSTED_PROXIES` — Express `trust proxy` configuration (defaults to `false`; set explicit hop count or subnet).
- `LOCAL_AI_URL` / `LOCAL_AI_MODEL` / `ALLOW_LOCAL_AI_PRIVATE_NET` — Optional local OpenAI/Ollama-compatible endpoint settings.
- `PUBLIC_AI_URL` / `PUBLIC_AI_MODEL` — Optional HTTPS keyless public AI endpoint (only called with explicit user confirmation).

### 3. Start the Development Server

Starts Express + Vite middleware on **port `3000`**:

```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

### 4. Production Build & Start

```bash
npm run build
NODE_ENV=production npm start
```

---

## Verification & Testing

Run strict TypeScript checks, linting, full Vitest test suites, dependency audit, and production build:

```bash
npx tsc --noEmit --noUnusedLocals --noUnusedParameters
npm run lint
npm test
bun audit --audit-level=moderate
npm run build
```

---

## Author

Created by **Mahad Hussain**  
Contact: [mahad59632@gmail.com](mailto:mahad59632@gmail.com)
