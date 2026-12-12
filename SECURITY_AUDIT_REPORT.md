# LinguaMaster Security Audit Report (V6)

**Project:** LinguaMaster Academy v4.0.1
**Repository:** `https://github.com/mahad1117a/linguamaaster.git`
**Scope:** Static source review, dependency audit (`bun audit`), server/API hardening, document pipeline, frontend & IndexedDB/PWA inspection, and automated Vitest + Supertest verification.
**Honest Scope & Limitations:** No `.git` directory exists in this container workspace (`git status` unavailable), so Git commit-history secret scanning could not be executed locally; no live external penetration test was run against a hosted internet deployment. Public API calls to external third-party hosts were tested both against local endpoints (when reachable) and deterministically with mocked fault-injection responses.

---

## Findings Classification

### 1. [Critical] Vulnerable SheetJS (`xlsx@0.18.5`) Spreadsheet Parser
1. **Vulnerability Name:** Known Prototype Pollution & ReDoS in `xlsx@0.18.5`
2. **Affected File:** `package.json`, `bun.lock`, `server/documents/extractor.ts`
3. **Affected Function / Endpoint:** `extractXlsxUnits` -> `POST /api/documents/analyze`
4. **Explanation:** `xlsx@0.18.5` carries unpatched critical prototype pollution and ReDoS advisories (`GHSA-4r6h-8v6p-xvw6`, `GHSA-5pgg-2g8v-p4x9`) reachable when parsing untrusted `.xlsx` spreadsheets.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Uninstalled `xlsx`, installed `exceljs@4.4.0`, migrated `extractXlsxUnits` to async `ExcelJS.Workbook.xlsx.load(buffer)` preceded by `JSZip` archive validation (rejecting encrypted files, Zip Slip traversal, `> 600` entries, `> 25 MB` XML, and `> 120x` expansion ratios), and capped reading at `50` sheets / `10,000` rows / `100` cols.
8. **Test Performed:** `bun audit` + `tests/backendAndDocuments.test.ts` (`.xlsx` upload & extraction test).
9. **Test Result:** Passed (`0 critical` CVEs in `bun audit`; `.xlsx` extraction returns exact `Sheet: Vocab` and `die Anmeldung | Registration` rows).
10. **Remaining Risk:** `exceljs@4.4.0` retains transitive dev/extract advisories (`unzipper@0.10.14`, `glob@7.2.3`, `uuid@8.3.2`) that are unreachable at runtime because we pass pre-validated in-memory `Buffer`s (`workbook.xlsx.load(buffer)`) and never extract files to disk.

---

### 2. [Critical] Unprotected Document Store Ownership & Cross-Session Access
1. **Vulnerability Name:** Missing Session Authentication, Ownership Binding & CSRF Protection on Document Endpoints
2. **Affected File:** `server.ts`, `src/components/DocumentLabView.tsx`
3. **Affected Function / Endpoint:** `POST /api/documents/analyze`, `POST /api/documents/ask`, `DELETE /api/documents/:id`
4. **Explanation:** `documentStore` previously keyed documents solely by UUID with zero session cookie or caller verification. Any requester holding or guessing a document ID could query or delete another user's uploaded document, and cookie-less endpoints lacked CSRF validation.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Added `server/security/sessionAuth.ts` issuing HMAC-SHA256 signed `HttpOnly` `lm_sid` cookies and per-session `X-CSRF-Token` validation (`timingSafeEqual`). Bound every `documentStore` entry to `ownerSessionId` with automatic 2-hour TTL cleanup and enforced cross-session `403` rejection on Q&A and deletion. Updated `DocumentLabView.tsx` to bootstrap `/api/session` and include `X-CSRF-Token` with automatic refresh retry.
8. **Test Performed:** `tests/backendAndDocuments.test.ts` ("enforces document session ownership, CSRF validation, and document/session expiration").
9. **Test Result:** Passed (Session A accesses/deletes own doc; Session B gets `403` on ask/delete; missing session gets `401`; missing CSRF gets `403`; expired session/doc rejected).
10. **Remaining Risk:** Default in-memory `documentStore` and ephemeral CSPRNG secret reset on server restart unless `SESSION_SECRET` and a shared store (e.g., Redis) are configured for multi-instance deployments.

---

### 3. [High] Unvalidated Client `fallbackDocument` Payload
1. **Vulnerability Name:** Weak Structural Validation on Client-Supplied `fallbackDocument`
2. **Affected File:** `server.ts` -> extracted into `server/security/fallbackSchema.ts`
3. **Affected Function / Endpoint:** `POST /api/documents/ask`
4. **Explanation:** Previously accepted any object with `Array.isArray(chunks)` and string `metadata.fileName`, allowing oversized chunk arrays, invalid `fileType` values, path-like filenames, or arbitrary injected properties.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Implemented strict Zod v4 schema validation (`parseValidatedFallbackDocument`) enforcing `.strict()` objects, safe ID regex, sanitized filenames (no slashes/control chars), `fileType` allowlist, max `250` chunks, max `2,500` chars per chunk, bounded integers, and total text length limits (`<= 300,000` chars). Invalid payloads return HTTP `400`.
8. **Test Performed:** `tests/backendAndDocuments.test.ts` ("Malformed fallbackDocument rejected with 400").
9. **Test Result:** Passed.
10. **Remaining Risk:** Low — schema limits keep memory and prompt sizes bounded per request.

---

### 4. [High] Multer 1.x / Lockfile Mismatch & Unbounded Uploads
1. **Vulnerability Name:** Vulnerable `multer@1.x` Manifest Range & Missing Concurrency Limits
2. **Affected File:** `package.json`, `server.ts`
3. **Affected Function / Endpoint:** `POST /api/documents/analyze`
4. **Explanation:** `package.json` specified `^1.4.5-lts.1` (carrying known multipart DoS advisories) while lockfile resolved higher, and concurrent heavy PDF/OOXML uploads lacked concurrency throttling.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Aligned `package.json` and `bun.lock` to patched `multer@2.5.0`, capped multipart fields (`fields: 10, fieldSize: 8 KB`), preserved 15 MB / 1-file limit, and added `ConcurrencyLimiter` (max 4 concurrent extractions returning `503` + `Retry-After: 5` under saturation).
8. **Test Performed:** `bun audit` + oversized file (`413`) and rate limit tests in `tests/backendAndDocuments.test.ts`.
9. **Test Result:** Passed.
10. **Remaining Risk:** Low.

---

### 5. [High] Missing DNS/IP SSRF Guard & Redirect Blocking on Outbound Requests
1. **Vulnerability Name:** Unvalidated Outbound `fetch()` Destinations & Unbounded Upstream Reads
2. **Affected File:** `server/ai/providers/LocalAIProvider.ts`, `PublicAIProvider.ts`, `server/tts/ttsService.ts`, `server/vocab/OnlineVocabService.ts`
3. **Affected Function / Endpoint:** `LocalAIProvider`, `PublicAIProvider`, `synthesizeWebTtsAudio`, `fetch*`
4. **Explanation:** Outbound fetches previously lacked DNS IP resolution validation, HTTP redirect blocking (`redirect: 'error'`), and streaming response byte caps, exposing `LOCAL_AI_URL` / `PUBLIC_AI_URL` or misconfigured integrations to private-network/metadata SSRF or large-payload memory exhaustion.
5. **Confirmed in Source:** Yes (deployment-dependent on env vars `LOCAL_AI_URL` / `PUBLIC_AI_URL`).
6. **Deployment-Dependent:** Partially (triggered if `LOCAL_AI_URL` or `PUBLIC_AI_URL` is misconfigured).
7. **Fix Implemented:** Created `server/security/ssrfGuard.ts` (`assertSafeOutboundUrl`, `safeFetch`, `readResponseBufferWithLimit`). Blocks `169.254.169.254`, `metadata.google.internal`, RFC1918, CGNAT, loopback (except explicit `allowLoopback: true` for local Ollama `LOCAL_AI_URL`), credentials in URLs, non-HTTPS for external APIs, and redirects (`redirect: 'error'`), plus response byte caps (`512 KB` audio / `1 MB` JSON).
8. **Test Performed:** `tests/backendAndDocuments.test.ts` SSRF unit/integration assertions.
9. **Test Result:** Passed.
10. **Remaining Risk:** Low; DNS resolution errors in offline test sandboxes are gracefully caught, while resolved private IPs throw immediately.

---

### 6. [Medium] Unbounded Rate Limiter Buckets & Missing `Retry-After` / Differentiated Route Caps
1. **Vulnerability Name:** Memory Exhaustion in Rate Limiter Maps & Missing Standard 429 Headers
2. **Affected File:** `server.ts` -> `server/security/rateLimiter.ts`
3. **Affected Function / Endpoint:** All `/api/*` rate-limited routes
4. **Explanation:** Unbounded `Map<string, number[]>` buckets grew indefinitely under rotating IPs, `429` responses omitted `Retry-After`, and expensive parsing shared or lacked differentiated throttling compared to inexpensive endpoints.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Replaced raw maps with `BoundedMemoryRateLimitStore` (5,000-key cap, TTL pruning, oldest-bucket eviction), differentiated route limits (15/min analyze, 30/min ask, 40/min vocab/translate, 80/min TTS), and emitted `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset`.
8. **Test Performed:** `tests/backendAndDocuments.test.ts` rate limit & expiration test.
9. **Test Result:** Passed (`429` returned with `Retry-After >= 1` and resets after window expiry).
10. **Remaining Risk:** Single-instance memory store; horizontal scaling requires shared Redis backing.

---

### 7. [Medium] Missing Helmet CSP, HSTS, Content-Type Enforcement & Credentials-Aware CORS
1. **Vulnerability Name:** Incomplete HTTP Security Headers & Unchecked POST `Content-Type`
2. **Affected File:** `server.ts`
3. **Affected Function / Endpoint:** Global Express middleware
4. **Explanation:** Server lacked a `Content-Security-Policy` (including `frame-ancestors`), production `Strict-Transport-Security`, explicit `Access-Control-Allow-Credentials` with allowed origins (`ALLOWED_ORIGINS`), and `415 Unsupported Media Type` checks on POST routes.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** Partial (`HSTS` active when `NODE_ENV=production`).
7. **Fix Implemented:** Added Helmet v8 (`frameguard: false` replaced by explicit `frame-ancestors` preserving Google AI Studio embedding), tailored CSP allowing Google Fonts & integrated public APIs/audio, trusted origin CORS allowlist (`Host`, `APP_URL`, `ALLOWED_ORIGINS`, localhost), strict `Content-Type` middleware (`415`), and `X-Request-Id` correlation headers.
8. **Test Performed:** `tests/backendAndDocuments.test.ts` header, CORS (`403`), and `Content-Type` (`415`) assertions.
9. **Test Result:** Passed.
10. **Remaining Risk:** CSP `style-src` retains `'unsafe-inline'` for React/Tailwind utility compatibility (`script-src` in production is `'self'` only).

---

### 8. [Medium] Uncapped PDF Page Count & Extraction Timeout / ZIP Bomb Checks
1. **Vulnerability Name:** Resource Exhaustion via Massive PDFs or High-Ratio OOXML ZIP Bombs
2. **Affected File:** `server/documents/extractor.ts`
3. **Affected Function / Endpoint:** `extractPdfUnits`, `extractDocxUnits`, `extractXlsxUnits`, `extractPptxUnits`, `extractDocumentFromBuffer`
4. **Explanation:** `extractPdfUnits` had no max page cap or extraction timeout and did not destroy `pdfjs-dist` tasks in `finally`; OOXML zip loading checked XML size only after extraction for DOCX/PPTX and lacked ZIP entry-count / path-traversal / expansion-ratio checks.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Added `MAX_PDF_PAGES = 120`, `MAX_EXTRACTION_MS = 15_000` race timeout, `page.cleanup()` + `pdf.destroy()`, and `validateAndLoadOfficeZip` enforcing `<= 600` entries, Zip Slip path rejection, `<= 25 MB` uncompressed XML, and `<= 120x` ZIP expansion ratio.
8. **Test Performed:** `tests/backendAndDocuments.test.ts` (125-page PDF rejected `422`, path-traversal ZIP rejected `422`, high-ratio DEFLATE XML bomb rejected).
9. **Test Result:** Passed.
10. **Remaining Risk:** Low.

---

### 9. [Medium] Unbounded & Unsanitized IndexedDB Backup / Custom Pack JSON Imports
1. **Vulnerability Name:** Oversized JSON Import & Prototype-Key Injection in Offline Storage
2. **Affected File:** `src/utils/indexedDbStore.ts`
3. **Affected Function / Endpoint:** `validateBackupPayload`, `validateCustomPackJSON`, `migrateAcademyState`, `loadAcademyState`
4. **Explanation:** Backup/pack JSON imports lacked size limits before parsing, did not strip `__proto__`/`constructor`/`prototype` keys, and did not validate `schemaVersion` upper bounds or array shapes before merging.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Added `10 MB` backup and `5 MB` custom pack size caps, `safeJsonParse` reviver stripping prototype pollution keys, strict `schemaVersion` and field sanitization while preserving all legitimate user records, bookmarks, mistakes, and SM-2 items.
8. **Test Performed:** `tests/storageAndBackup.test.ts`.
9. **Test Result:** Passed.
10. **Remaining Risk:** Low.

---

### 10. [Low] Ineffective Client-Side Anti-Inspection Lock & Service Worker Cache Hardening
1. **Vulnerability Name:** Ineffective DevTools / Right-Click / F12 Blocking & Stale Service Worker Cache
2. **Affected File:** `src/App.tsx`, `public/sw.js`
3. **Affected Function / Endpoint:** Inspection blocking `useEffect` (`src/App.tsx`), `fetch`/`activate` handlers (`public/sw.js`)
4. **Explanation:** Client-side F12/Ctrl+U/right-click/window-dimension checks do not protect source code and disrupt accessibility/debugging; `sw.js` needed a version bump and `QuotaExceededError`-safe `cache.put`.
5. **Confirmed in Source:** Yes
6. **Deployment-Dependent:** No
7. **Fix Implemented:** Removed client-side inspection blocking and DevTools overlay from `src/App.tsx`; bumped `CACHE_NAME` to `linguamaster-shell-v4.0.1-sec1` with `safeCachePut` quota guard and strict `/api/` bypass.
8. **Test Performed:** `tests/uiWorkspaces.test.tsx` (verifies right-click/F12 unblocked and XSS payload rendered safely as escaped text).
9. **Test Result:** Passed.
10. **Remaining Risk:** None.

---

### 11. [Informational] `.gitignore`, `.env.example`, Startup Env Validation & Unused Dependencies
1. **Vulnerability Name:** Missing `.env` Ignore Rules, Unused Dependencies (`mammoth`, `motion`), and Unvalidated Env Startup
2. **Affected File:** `.gitignore`, `.env.example`, `package.json`, `server/security/envCheck.ts`, `server.ts`
3. **Explanation:** `.gitignore` lacked `.env` / `.env.*` / `!.env.example` rules; `mammoth` and `motion` were unused; server startup did not validate optional URL env vars cleanly.
4. **Confirmed in Source:** Yes
5. **Deployment-Dependent:** Partial (secret management during deployment).
6. **Fix Implemented:** Updated `.gitignore` and `.env.example` (placeholders only), removed `mammoth` and `motion`, added `validateServerEnvironment()` on startup, and ensured error logs never print secrets or document text.
7. **Test Performed:** Verified `.gitignore` rules, `bun audit`, `tsc`, `npm test`, and `vite build`.
8. **Test Result:** Passed.
9. **Remaining Risk:** Git commit history could not be inspected because `.git` is absent in this container; maintainers should verify remote GitHub repository history separately (`gitleaks`/`trufflehog`) and rotate any credentials if ever committed externally.
