# LinguaMaster Security & Regression Test Results (V7)

**Execution Date:** 2026-12-12
**Test Runner:** Vitest `v4.1.12` (`npm test` -> `vitest run`)
**TypeScript Strict Check:** `npx tsc --noEmit --noUnusedLocals --noUnusedParameters`
**Production Build:** `npm run build` (`vite build`)

---

## 1. Command Verification Summary

| Check | Command | Outcome | Notes |
|---|---|---|---|
| TypeScript Strict Check | `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` | **Passed (0 errors)** | Covers `src/*`, `server.ts`, `server/*`, `tests/*` |
| Lint Script | `npm run lint` (`tsc --noEmit`) | **Passed (0 errors)** | Clean pass |
| Test Suite | `npm test` (`vitest run`) | **Passed (6 files / 48 tests)** | 0 failures, 0 skipped tests (18.60s total) |
| Dependency Audit | `bun audit --audit-level=moderate` | **Passed (0 vulnerabilities)** | 390 packages checked; 0 critical, 0 high, 0 moderate |
| Production Bundle | `npm run build` (`vite build`) | **Passed (1.33s)** | Generated `dist/index.html` and code-split JS/CSS chunks |

---

## 2. Test Suite Breakdown (48 / 48 Passing)

1. **`tests/securityV7.test.ts` (8 tests — Security V7 Penetration & Hardening Suite)**
   - **#1 Worker Hard Termination:** Spawns real `node:worker_threads` worker running a `5000ms` CPU spin, terminates cleanly near `50ms` timeout (`< 1.5s`), repeats timeout + `AbortSignal` cancellation without wedging worker pool, then succeeds on clean `.docx` extraction.
   - **#2 Concurrency Holding Until Worker Exit:** Verifies `maxConcurrentExtractions: 1` holds slot during worker execution/timeout (`422`/`503`) and cleanly frees slot once terminated.
   - **#3 Session Abuse, Session Rotation & Proxy Spoofing:** Verifies cookie-less `GET /api/session` & `POST /api/session` trigger `429` + `Retry-After` despite changing `X-Forwarded-For`; verifies 5 rotated sessions from the same IP stay blocked by independent IP layer (`429`); verifies explicit `trustProxy: 1` separates forwarded IPs.
   - **#4 Global Expensive Limit & Bucket Pruning:** Verifies `globalExpensiveLimitMax` blocks combined multi-IP/multi-session expensive requests (`429`) and `BoundedMemoryRateLimitStore.prune()` clears expired entries (`size: 2 -> 0`).
   - **#5 DNS-Pinned SSRF, Mixed DNS, Redirects & Stream Caps:** Verifies `::ffff:7f00:1`, `::ffff:a9fe:a9fe`, `fc00::1`, `fd12::`, `fe80::1`; blocks mixed public+private DNS `[93.184.216.34, 127.0.0.1]`; verifies single DNS lookup count (`1`) pinning socket against simulated rebinding flip; blocks redirects by default (`maxRedirects: 0`) AND blocks redirect hops pointing to `169.254.169.254` when `maxRedirects: 2`; destroys stream when exceeding `maxBytes: 128`.
   - **#6 Tightened Production CSP & `frame-ancestors`:** Confirms `'self' https://aistudio.google.com` + validated `ALLOWED_FRAME_ANCESTORS`, rejects wildcards (`https://*.google.com`, `https://*.googleusercontent.com`, `https://*.evil.com`), confirms `script-src 'self'`, `frame-src 'none'`, and HSTS (`max-age=31536000`).
   - **#7 ExcelJS Post-Override Regression:** Exercises workbook creation with conditional formatting (`uuidv4`) + extraction (`Sheet: Vocabulary`, `كِتَاب | Book`).
   - **#8 CI Workflow Verification:** Asserts `.github/workflows/ci.yml` includes `contents: read`, `--frozen-lockfile`, `tsc --noEmit`, `npm run lint`, `npm test`, `bun audit`, `npm run build`, `gitleaks`, and zero `continue-on-error: true`.

2. **`tests/backendAndDocuments.test.ts` (7 tests — Node + Supertest)**
   - Health, Helmet CSP, `X-Request-Id`, AI status & CSRF bootstrap.
   - PDF, DOCX (with tables), XLSX, PPTX extraction + grounded Q&A + session document deletion.
   - Ownership & CSRF (`401`/`403`/`404` on TTL expiry), spoofed magic bytes (`400`), encrypted OOXML (`422`), ZIP traversal (`422`), DEFLATE expansion bomb, 125-page PDF (`422`), `> 15 MB` upload (`413`), malformed `fallbackDocument` (`400`).
   - CORS (`403`), `Content-Type` (`415`), `429` + `Retry-After` recovery, public API routes, `sanitizeSafeExternalMediaUrl`, and `OnlineVocabService` malformed JSON offline fallback.

3. **`tests/uiWorkspaces.test.tsx` (17 tests — jsdom + Testing Library)**
   - Onboarding, RTL Urdu layout, single-language isolation, Vocabulary/Revision, LearnWorkspace Alphabet Test, Arabic harakat/letter TTS, static German pronunciation layout (zero CLS), `javascript:` URL blocking, PracticeCenterView, ProfileAndExportView, ErrorBoundary, Footer, and XSS string escaping.

4. **`tests/curriculumAndRtl.test.ts` (8 tests)** — 15 languages, A1–B2 tracks, 2,000+ isolated vocabulary entries per language.
5. **`tests/storageAndBackup.test.ts` (4 tests)** — v1->v2 migration, corrupt storage recovery, `> 5 MB`/`> 10 MB` rejection, prototype-key stripping.
6. **`tests/sm2.test.ts` (4 tests)** — SM-2 ease factor, interval scheduling, lapse reset, deduplication.

---

## 3. Honest Testing Scope Note
- `/api/tts` live audio stream test accepts `[200, 503]` depending on container outbound connectivity; external fault fallback was deterministically tested via injected `SafeFetchLike` mocks, and SSRF pinning/redirects were exercised against a real local `node:http` server + deterministic DNS test hooks.
