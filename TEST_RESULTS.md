# LinguaMaster Security & Regression Test Results (V8)

**Execution Date:** 2026-12-13
**Test Runner:** Vitest `v4.1.12` (`npm test` -> `vitest run`)
**TypeScript Strict Check:** `npx tsc --noEmit --noUnusedLocals --noUnusedParameters`
**Production Build:** `npm run build` (`vite build`)

---

## 1. Command Verification Summary

| Check | Command | Outcome | Notes |
|---|---|---|---|
| TypeScript Strict Check | `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` | **Passed (0 errors)** | Covers `src/*`, `server.ts`, `server/*`, `tests/*`, `vite.config.ts` |
| Lint Script | `npm run lint` (`tsc --noEmit`) | **Passed (0 errors)** | Clean pass |
| Test Suite | `npm test` (`vitest run`) | **Passed (9 files / 64 tests)** | 0 failures, 0 skipped tests (24.68s total) |
| Dependency Audit | `bun audit --audit-level=moderate` | **Passed (0 vulnerabilities)** | 390 packages checked; 0 critical, 0 high, 0 moderate |
| Production Bundle | `npm run build` (`vite build`) | **Passed (2.13s, 0 warnings)** | 1,704 modules; generated `dist/index.html` and code-split JS/CSS chunks |

---

## 2. Test Suite Breakdown (64 / 64 Passing)

1. **`tests/uiWorkspaces.test.tsx` (17 tests — jsdom + Testing Library)**
   - Onboarding, RTL Urdu layout, single-language isolation, Vocabulary/Revision, LearnWorkspace Alphabet Test, Arabic harakat/letter TTS, static German pronunciation layout (zero CLS), `javascript:` URL blocking, PracticeCenterView, ProfileAndExportView, ErrorBoundary, Footer, and XSS string escaping.

2. **`tests/curriculumAndRtl.test.ts` (8 tests)**
   - Verifies 15 languages, A1–B2 tracks, RTL metadata, and 2,300+ isolated vocabulary entries per language without cross-language leakage.

3. **`tests/securityV7.test.ts` (8 tests — Security V7 Penetration & Hardening Suite)**
   - **#1 Worker Hard Termination:** Spawns real `node:worker_threads` worker running a `5000ms` CPU spin, terminates cleanly near `50ms` timeout (`< 1.5s`), repeats timeout + `AbortSignal` cancellation without wedging worker pool, then succeeds on clean `.docx` extraction.
   - **#2 Concurrency Holding Until Worker Exit:** Verifies `maxConcurrentExtractions: 1` holds slot during worker execution/timeout (`422`/`503`) and cleanly frees slot once terminated.
   - **#3 Session Abuse, Session Rotation & Proxy Spoofing:** Verifies cookie-less `GET /api/session` & `POST /api/session` trigger `429` + `Retry-After` despite changing `X-Forwarded-For`; verifies rotated sessions from the same IP stay blocked by the independent IP layer (`429`); verifies explicit `trustProxy: 1` separates forwarded IPs.
   - **#4 Global Expensive Limit & Bucket Pruning:** Verifies `globalExpensiveLimitMax` blocks combined multi-IP/multi-session expensive requests (`429`) and `BoundedMemoryRateLimitStore.prune()` clears expired entries.
   - **#5 DNS-Pinned SSRF, Mixed DNS, Redirects & Stream Caps:** Verifies IPv4-mapped/ULA/link-local IPv6 blocking, mixed public+private DNS blocking, single DNS lookup socket pinning, blocked redirects (`maxRedirects: 0` and private redirect targets), and byte-stream abort caps (`maxBytes: 128`).
   - **#6 Tightened Production CSP & `frame-ancestors`:** Confirms `'self' https://aistudio.google.com` + validated `ALLOWED_FRAME_ANCESTORS`, rejects wildcards, confirms `script-src 'self'`, `frame-src 'none'`, and HSTS (`max-age=31536000`).
   - **#7 ExcelJS Post-Override Regression:** Exercises workbook creation with conditional formatting + extraction.
   - **#8 CI Workflow Verification:** Asserts `.github/workflows/ci.yml` includes `contents: read`, `--frozen-lockfile`, `tsc --noEmit`, `npm run lint`, `npm test`, `bun audit`, `npm run build`, `gitleaks`, and zero `continue-on-error: true`.

4. **`tests/securityV8.test.ts` (7 tests — Security V8 Hardening Regression Suite)**
   - Session HMAC signing, session identifier rotation on `POST /api/session`, revocation on `POST /api/session/logout` + document cleanup, `Origin` & `Referer` enforcement, tightened `Permissions-Policy`, OOXML macro/XXE rejection (`<!DOCTYPE` / `<!ENTITY` and `vbaProject.bin`), JSON body sanitization, and log redaction.

5. **`tests/backendAndDocuments.test.ts` (7 tests — Node + Supertest)**
   - Health, Helmet CSP, `X-Request-Id`, AI status & CSRF bootstrap.
   - PDF, DOCX (with tables), XLSX, PPTX extraction + grounded Q&A + session document deletion.
   - Ownership & CSRF (`401`/`403`/`404` on TTL expiry), spoofed magic bytes (`400`), encrypted OOXML (`422`), ZIP traversal (`422`), DEFLATE expansion bomb, 125-page PDF (`422`), `> 15 MB` upload (`413`), malformed `fallbackDocument` (`400`).
   - CORS (`403`), `Content-Type` (`415`), `429` + `Retry-After` recovery, public API routes, `sanitizeSafeExternalMediaUrl`, and `OnlineVocabService` malformed JSON offline fallback.

6. **`tests/v8Upgrades.test.tsx` (6 tests — V8 Frontend & Feature Suite)**
   - German noun gender color badges (der/die/das) isolated to German, A–Z index quick jump, SM-2 keyboard shortcuts (`Space` flip + `1–4` grading), Hard Cards tab filtering, level-sliced JSON pack loading, and `useVirtualList` windowing.

7. **`tests/sm2.test.ts` (4 tests)**
   - SM-2 ease factor, interval scheduling, lapse reset, and card deduplication.

8. **`tests/storageAndBackup.test.ts` (4 tests)**
   - v1->v2->v3 schema migration, corrupt storage recovery, oversized payload rejection, and prototype-key stripping.

9. **`tests/v8ServerAndPwa.test.ts` (3 tests — V8 Server & PWA Suite)**
   - `gzip`/`br` HTTP compression behavior, `public/offline.html` & `public/manifest.json` PWA assets, and `/api/releases/android/linguamaster-v4.apk` hosted APK download route.

---

## 3. Honest Testing Scope Note
- `/api/tts` live audio stream test accepts `[200, 503]` depending on container outbound connectivity; external fault fallback was deterministically tested via injected `SafeFetchLike` mocks, and SSRF pinning/redirects were exercised against a real local `node:http` server + deterministic DNS test hooks.
