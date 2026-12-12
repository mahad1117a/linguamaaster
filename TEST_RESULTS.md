# LinguaMaster Security & Regression Test Results

**Execution Date:** 2026-12-12
**Test Runner:** Vitest `v4.1.12` (`npm test` -> `vitest run`)
**TypeScript Check:** `npx tsc --noEmit --noUnusedLocals --noUnusedParameters`
**Production Build:** `npm run build` (`vite build`)

---

## 1. Command Summary

| Check | Command | Outcome | Notes |
|---|---|---|---|
| TypeScript Strict Check | `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` | **Passed (0 errors)** | Covers frontend (`src/*`), backend (`server.ts`, `server/*`), and tests (`tests/*`) |
| Test Suite | `npm test` (`vitest run`) | **Passed (5 files / 40 tests)** | 0 failures, 0 skipped tests |
| Production Bundle | `npm run build` (`vite build`) | **Passed (1.45s)** | Built `dist/index.html` and code-split JS/CSS chunks |
| Dependency Audit | `bun audit` | **0 Critical** | 3 unreachable transitive advisories inside `exceljs@4.4.0` documented |

---

## 2. Test Suite Breakdown

1. **`tests/backendAndDocuments.test.ts` (7 tests — Node + Supertest)**
   - Health check, Helmet CSP (`frame-ancestors`), `X-Content-Type-Options`, `X-Request-Id`, AI provider status + `X-CSRF-Token` bootstrap.
   - PDF, DOCX (with tables), XLSX (via `ExcelJS`), and PPTX extraction + grounded Q&A + session document deletion.
   - Document ownership & session security: unauthenticated (`401`), missing CSRF (`403`), cross-session Q&A/delete (`403`), expired document (`404`), expired session (`401`).
   - File & payload validation: missing file (`400`), spoofed PDF magic signature (`400`), encrypted OOXML (`422`), Zip Slip path traversal (`422`), DEFLATE ZIP expansion bomb rejection, `125`-page PDF rejection (`422`), `> 15 MB` upload (`413`), malformed `fallbackDocument` (`400`).
   - API controls: untrusted CORS (`403`), wrong `Content-Type` (`415`), rate-limit `429` + `Retry-After` + window expiration recovery.
   - SSRF guard blocking metadata/private/loopback IPs (`169.254.169.254`, `10.0.0.5`, `127.0.0.1` when disallowed, `ftp://`, embedded creds) while permitting explicit `LOCAL_AI_URL` loopback.
   - Public API endpoints (`/api/vocab/status`, `/api/public-apis/catalog`, `/api/vocab/countries`, `/api/public-apis/ping`, `/api/tts`, `/api/vocab/translate-sentence`) + `sanitizeSafeExternalMediaUrl`.
   - Mocked upstream fault-injection test verifying malformed JSON responses fall back cleanly to offline pack & `DEFAULT_COUNTRY_DATA`.

2. **`tests/storageAndBackup.test.ts` (4 tests — jsdom)**
   - State v1 -> v2 migration preserving progress, completed grammar, passed exams, and SM-2 revisions.
   - Corrupt `localStorage` JSON recovery with user notice.
   - Custom pack validation rejecting script payloads, empty vocabulary, `> 5 MB` packs, and stripping `__proto__` prototype keys.
   - Backup validation rejecting `> 10 MB` payloads, unsupported `schemaVersion`, and malformed `revisions` arrays.

3. **`tests/uiWorkspaces.test.tsx` (17 tests — jsdom + Testing Library)**
   - Onboarding wizard (6 steps + Urdu bilingual toggle).
   - Dashboard RTL Urdu layout, Arabic selection, single-language isolation, study streaks, guided checklist.
   - Vocabulary filtering, difficult word isolation per language, Flashcards, CSV export, Online Lookup tab.
   - LearnWorkspace Alphabet Test, Arabic letter sound normalization & Harakat syllable combination, 3-tier TTS fallback chain, German static pronunciation layout (zero CLS) & `javascript:` URL blocking.
   - PracticeCenterView blank-submission guard, mistake logging, 15-mode practice & A1–B2 exams.
   - ProfileAndExportView backup restore confirmation modal & Android/APK export tabs.
   - `ErrorBoundary` recovery and `Footer` attribution.
   - Unblocked normal inspection/right-click + escaped XSS payload (`<img src=x onerror=alert(1)>`) rendering verification.

4. **`tests/curriculumAndRtl.test.ts` (8 tests)**
   - All 15 languages, A1–B2 grammar, reading, dialogue, writing tracks, and 2,000+ isolated vocabulary entries per language on disk.

5. **`tests/sm2.test.ts` (4 tests)**
   - SM-2 ease factor, interval scheduling, lapse reset, and deduplication logic.

---

## 3. Honest Testing Scope Note
- `/api/tts` live audio stream test accepts `[200, 503]` depending on container outbound connectivity; fallback paths were explicitly verified with `fetch` mocking in `OnlineVocabService` tests.
- All tests ran locally in Vitest (`node` and `jsdom` environments); live multi-instance horizontal scaling with Redis was not provisioned in this single-container workspace.
