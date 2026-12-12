# LinguaMaster v4.0.1

> **Every Language. From Zero to Fluent.**  
> An offline-first, zero-API-key multilingual learning academy offering complete **CEFR A1–B2** tracks across **15 languages**, bilingual **English & Urdu (`اردو`)** RTL support, a **3-tier Arabic & multilingual Text-to-Speech engine**, **SM-2 spaced repetition**, **Document Lab** study tools, **PWA / Android export**, and a built-in client- and server-side security layer.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Supported Languages (15 A1–B2 Tracks)](#supported-languages-15-a1b2-tracks)
- [Feature Highlights](#feature-highlights)
  - [Multi-Language Curriculum & Guided Workspace](#multi-language-curriculum--guided-workspace)
  - [3-Tier Arabic & Multilingual Text-to-Speech Fallback Engine](#3-tier-arabic--multilingual-text-to-speech-fallback-engine)
  - [Vocabulary Library, SM-2 Revision & Keyless Online Lookup](#vocabulary-library-sm-2-revision--keyless-online-lookup)
  - [15-Mode Practice Center & CEFR Examinations](#15-mode-practice-center--cefr-examinations)
  - [Document Lab (Offline NLP Extraction & Q&A)](#document-lab-offline-nlp-extraction--qa)
  - [Offline-First Mode, PWA & Android Export](#offline-first-mode-pwa--android-export)
  - [Built-In Anti-Inspection & Security Layer](#built-in-anti-inspection--security-layer)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Running Locally](#running-locally)
- [Verification & Testing](#verification--testing)
- [Author](#author)

---

## Project Overview

LinguaMaster is a full-stack TypeScript and React learning platform designed to work reliably both **offline** (via bundled vocabulary packs, deterministic NLP, and IndexedDB persistence) and **online** (via keyless public linguistic APIs and cloud neural TTS audio streaming)—without requiring users to configure any paid API keys.

Users start with a 6-step onboarding flow (`OnboardingWizard`) to select their active target language, explanation preference (English or bilingual English + RTL Urdu), and starting goal, then work inside a focused workspace tailored strictly to their selected language.

---

## Supported Languages (15 A1–B2 Tracks)

Every language is equipped with an isolated **2,300-word CEFR A1–B2 vocabulary pack** (34,500 offline words total), writing-system drills, a 13+ topic grammar curriculum, survival phrasebooks, smart word connections, and A1–B2 certification exams:

| Language | Native Name | Code | Script / Direction | Offline Vocabulary | Levels |
| :--- | :--- | :--- | :--- | :---: | :---: |
| German | Deutsch | `de` | Latin (LTR) | 2,300 words | A1–B2 |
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

- **Single-Language Home Dashboard**: Displays progress, daily study streaks, today's guided study checklist, and bookmarks strictly scoped to the active language (`src/components/DashboardView.tsx`).
- **Interactive Writing Systems & Arabic Harakat Lab**: Letter tiles, contextual Arabic forms (isolated, initial, medial, final), an interactive **Harakat & Tashkeel Syllable Builder**, and an interactive **Alphabet Recognition Test**.
- **Full Grammar Academy**: 13+ structured A1–B2 grammar topics per language with clear explanations, bilingual Urdu support, and interactive examples.
- **Everyday Survival Phrasebook**: Categorized real-world phrases with pronunciation guides, contextual tips, and 1-click addition to spaced-repetition decks.
- **Listening, Speaking, Reading & Writing Labs**: Controlled playback speed, Web Speech API recognition checks, word-glossed reading passages, and guided writing tasks.
- **Smart Connections**: Cross-word insights across 10 relationship types (cognates, false friends, word families & roots, affixes, compounds, synonyms/antonyms, loanwords, and commonly confused pairs).
- **Productivity Utilities**: Built-in 15-minute Focus Study Timer, `Ctrl+K` / `Cmd+K` **Quick Jump** modal for rapid navigation/language switching, and Light/Dark mode.

### 3-Tier Arabic & Multilingual Text-to-Speech Fallback Engine

Implemented across `src/utils/speechEngine.ts` and `server/tts/ttsService.ts`, audio playback eliminates broken OS fallback voices and mispronounced isolated Arabic letters:

1. **Tier 1 — Human Dictionary Audio**: Plays verified Wiktionary / Free Dictionary recordings (`audioUrl`) first when available.
2. **Tier 2 — Filtered Neural System Voices**: Selects recognized neural/vendor `speechSynthesis` voices (`Google`, `Microsoft Natural/Online`, `Apple/Siri`, `Tarik`, `Maged`, `Laila`, `Salma`, `Hamed`, `Zariyah`, etc.) while explicitly filtering out robotic/generic fallback synthesizers (`eSpeak`, `festival`, `mbrola`, `pico`, `flite`).
3. **Tier 3 — Keyless Cloud Web TTS Stream (`/api/tts`)**: Automatically streams MP3 pronunciation audio via Express when no high-quality neural Arabic voice is detected on desktop or mobile browsers, with an in-memory LRU cache (`300` entries, 1-hour TTL) and graceful offline `speechSynthesis` fallback.
4. **Arabic Phonetic & Harakat Normalization (`normalizeArabicTtsText`)**: Maps isolated Arabic letters and traditional hamza-ending names (`ب` / `بَاء` → `بَا`, `ت` / `تَاء` → `تَا`, `ث` / `ثَاء` → `ثَا`, `ح` / `حَاء` → `حَا`) and strips unintended trailing tanween (`ً ٌ ٍ`) on standalone cards (while preserving tanween when explicitly demonstrating tanween grammar).

### Vocabulary Library, SM-2 Revision & Keyless Online Lookup

- **Offline Vocabulary Browser (`src/components/VocabularyAndRevisionView.tsx`)**: Filter all 2,300 words per language by CEFR level (`A1`–`B2`), topic, bookmarks, difficult words, or custom collections, and export word lists to **CSV**.
- **SM-2 Spaced Repetition (`src/utils/sm2.ts`)**: Schedules flashcards (`1`–`5` quality ratings), tracks review history, and surfaces due cards daily.
- **Flashcards & Keyless Online Dictionary (`server/vocab/OnlineVocabService.ts`)**: Interactive shuffleable flashcards plus live word definitions, sentence translations, and country cultural context powered by **Free Dictionary API**, **MyMemory Translated API**, **Wiktionary REST API**, and **REST Countries API**—with zero API keys required.

### 15-Mode Practice Center & CEFR Examinations

- **Diagnostic Placement Test**: Automatically recommends and unlocks the learner's starting CEFR level (`A1`–`B2`).
- **15 Interactive Study Modes & Speed Word Match**: Includes Vocab Drill, Flashcards, Listening/Audio drills, Sentence Formation, and the timed **Speed Word Match** game.
- **CEFR Level Exams (`A1`, `A2`, `B1`, `B2`)**: Full certification assessments per language that record mistakes for targeted revision and unlock level badges upon passing.

### Document Lab (Offline NLP Extraction & Q&A)

- Upload `.pdf`, `.docx`, `.xlsx`, or `.pptx` files (up to **15 MB**) via `/api/documents/analyze`.
- Validates uploads by extension, MIME allowlist, and binary magic-byte signatures (`%PDF-` / ZIP/CFB headers).
- Extracts structured text, slide contents, and spreadsheet tables (`pdfjs-dist`, `mammoth`, `xlsx`, `jszip`), supports grounded Q&A with exact source references (`/api/documents/ask`), and saves extracted target vocabulary directly to SM-2 flashcard decks.
- Runs **100% offline** using built-in deterministic Rule-Based NLP (`server/ai/AIService.ts`), with optional support for a local Open-Source AI server (`LOCAL_AI_URL` / `LOCAL_AI_MODEL` such as Ollama or vLLM).

### Offline-First Mode, PWA & Android Export

- **IndexedDB Persistence (`src/utils/indexedDbStore.ts`)**: Saves learner profiles, SM-2 revision queues, streaks, mistake logs, and custom packs locally in the browser with quota warnings and full JSON backup/restore (protected by explicit restore confirmation).
- **PWA Ready (`public/sw.js`, `public/manifest.webmanifest`)**: Installable on desktop and mobile devices for offline usage while cleanly bypassing `/api/*` routes for live network features.
- **Android APK Wrapper & Kotlin Project Export**: Built-in ZIP generators inside Profile & Export and the Mobile Install modal (`jszip`) to download an Android APK wrapper project or native Kotlin curriculum export.

### Built-In Anti-Inspection & Security Layer

- **Client-Side Anti-Inspection & Screen Lock (`src/App.tsx`)**:
  - Disables the browser right-click `contextmenu` globally.
  - Intercepts common inspection and source-viewing keyboard shortcuts (`F12`, `Ctrl+Shift+I` / `Cmd+Option+I`, `Ctrl+Shift+J` / `Cmd+Option+J`, `Ctrl+Shift+C` / `Cmd+Option+C`, `Ctrl+U` / `Cmd+Option+U`, `Ctrl+S` / `Cmd+S`) without interfering with normal text input, audio playback, buttons, or `Ctrl+K` Quick Jump.
  - Runs a lightweight docked DevTools window-dimension monitor (`outerWidth - innerWidth > 160` or `outerHeight - innerHeight > 160` in top-level windows) via `resize` and a periodic check; when triggered, blurs the workspace and displays a full-screen lock overlay (`"Inspection & Developer Tools are disabled for this application"`) until DevTools are closed, with full `useEffect` listener/interval cleanup on unmount.
- **Backend Security Hardening (`server.ts`)**:
  - Enforces same-origin / `APP_URL` CORS validation on `/api/*` (no wildcard `*` CORS).
  - Sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-DNS-Prefetch-Control: off`, and `Permissions-Policy: microphone=(self)`.
  - Applies sliding-window IP rate limiting on `/api/documents/*` and `/api/vocab/lookup`, transient 2-hour in-memory document expiry, and production error masking.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, Motion |
| **Backend** | Node.js, Express 4, `tsx`, Multer (memory upload), `dotenv` |
| **Document Parsing** | `pdfjs-dist`, `mammoth` (DOCX), `xlsx` (Excel), `jszip` (PPTX & export bundles) |
| **Client Storage & PWA** | Browser IndexedDB, Service Worker (`sw.js`), Web App Manifest |
| **Keyless Web APIs** | Free Dictionary API, MyMemory Translated API, Wiktionary REST API, REST Countries API, Web TTS Fallback |
| **Testing & QA** | Vitest 3, React Testing Library, `jsdom`, Supertest, `@testing-library/jest-dom` |

---

## Project Structure

```text
.
├── public/
│   ├── manifest.webmanifest      # PWA install metadata
│   ├── sw.js                     # Offline service worker (app shell + vocab packs)
│   └── vocab/                    # Pre-built 2,300-word JSON packs per language
├── scripts/
│   └── generate_vocab_packs.py   # Offline curriculum vocabulary generator
├── server/
│   ├── ai/                       # Rule-based NLP + optional local Ollama/vLLM provider
│   ├── documents/                # PDF, DOCX, XLSX, PPTX text & table extractors
│   ├── tts/                      # Keyless Web TTS proxy + LRU audio cache
│   └── vocab/                    # Keyless public dictionary, translation & country APIs
├── src/
│   ├── components/               # Dashboard, LearnWorkspace, PracticeCenter, Vocab, DocumentLab, Footer, ErrorBoundary
│   ├── constants/                # App version metadata (4.0.1)
│   ├── data/                     # Language catalog, alphabets, grammar, phrasebooks, smart connections, vocab loader
│   ├── types/                    # Shared TypeScript interfaces (CEFR, SM-2, LanguageId, etc.)
│   ├── utils/                    # Speech/TTS engine, SM-2 scheduler, IndexedDB store, PWA & export helpers
│   └── App.tsx                   # Root layout, navigation, state hydration & anti-inspection security layer
├── tests/                        # Vitest unit, UI component, backend API & curriculum integrity suites
├── server.ts                     # Express API + Vite dev middleware / production static server
├── package.json
└── .env.example
```

---

## Running Locally

### Prerequisites

- **Node.js** `20.x` or newer (LTS recommended)
- **npm** (bundled with Node.js)

### 1. Clone & Install Dependencies

```bash
git clone <repository-url>
cd linguamaster-academy
npm install
```

### 2. Configure Environment (Optional)

LinguaMaster runs out of the box with **no API keys required**. If you want to customize the allowed origin or connect an optional local LLM (such as Ollama or vLLM) for Document Lab Q&A:

```bash
cp .env.example .env
```

Available variables in `.env.example`:

- `APP_URL` — Hosting URL used for CORS origin validation (defaults to `http://localhost:3000`).
- `LOCAL_AI_URL` — Optional local OpenAI/Ollama-compatible endpoint URL.
- `LOCAL_AI_MODEL` — Optional model identifier for `LOCAL_AI_URL`.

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

Run TypeScript type checking and the full Vitest suite (curriculum integrity, SM-2 algorithm, Document Lab extraction/API endpoints, TTS normalization/fallback, UI workspaces, and anti-inspection protections):

```bash
npm run lint
npm test
```

---

## Author

Created by **Mahad Hussain**  
Contact: [mahad59632@gmail.com](mailto:mahad59632@gmail.com)
