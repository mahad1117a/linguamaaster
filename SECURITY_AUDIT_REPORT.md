# LinguaMaster Security Audit Report (V7 Complete)

**Project:** LinguaMaster Academy v4.0.1
**Repository:** `https://github.com/mahad1117a/linguamaaster.git`
**Scope:** Full static review, supply-chain audit (`bun audit`), worker isolation & cancellation review, rate-limit & proxy-trust penetration checks, connection-level DNS-pinning SSRF analysis, CSP tightening, secret scanning, and automated 6-suite Vitest verification.
**Honest Scope & Limitations:** No `.git` directory exists in this container workspace (`git status` unavailable), and `gitleaks`/`trufflehog` CLIs are not pre-installed locally; remote commit history is covered by the newly added GitHub Actions secret scan (`gitleaks/gitleaks-action@v2` with `fetch-depth: 0`). External public API hosts were tested both against local endpoints (when reachable) and deterministically against local HTTP test servers + mocked DNS/transport harnesses.

---

## V7 Corrective Findings Resolved

### V7-1. [High] Non-Cancellable Event-Loop Document Extraction & Early Concurrency Slot Release
1. **Affected Files:** `server/documents/extractor.ts`, `server/documents/extractorCore.ts`, `server/documents/extractionWorker.ts`, `server.ts`
2. **Affected Function / Endpoint:** `extractDocumentFromBuffer` -> `POST /api/documents/analyze`
3. **Explanation:** V6 used `Promise.race([runExtraction(), timeoutPromise])`. When timeout rejected, `finally { releaseSlot(); }` freed the concurrency slot in `server.ts` while `pdfjs-dist` / `ExcelJS` / `JSZip` could keep burning event-loop CPU, and client disconnects did not cancel running parses.
4. **Confirmed in Source:** Yes
5. **Fix Implemented:** Moved parsing into an isolated `node:worker_threads` Worker (`extractionWorker.ts` + `extractorCore.ts` with `AbortSignal` checkpoints across PDF pages, DOCX XML, XLSX sheets/rows, and PPTX slides, plus `resourceLimits: { maxOldGenerationSizeMb: 256, maxYoungGenerationSizeMb: 64 }`). Both `timeoutMs` and client disconnects (`res.on('close')`) call `await worker.terminate()` **before** rejecting, ensuring `releaseSlot()` only runs once worker execution has genuinely stopped.
6. **Test Performed:** `tests/securityV7.test.ts` #1, #2 (5000ms synchronous spin terminated in < 1.5s; repeated timeouts + `AbortSignal`; concurrency saturation `422`/`503` recovery).
7. **Test Result:** Passed.
8. **Remaining Risk:** Low — memory limits and hard OS thread termination enforce bounded CPU/RAM per job.

---

### V7-2. [High] `trust proxy` IP Spoofing, Missing Session-Creation IP Cap & Session-Rotation Rate-Limit Bypass
1. **Affected Files:** `server.ts`, `server/security/rateLimiter.ts`
2. **Affected Function / Endpoint:** `app.set('trust proxy')`, `GET /api/session`, `POST /api/session`, `GET /api/ai/status`, `enforceLayeredRouteRateLimit`
3. **Explanation:** V6 set `app.set('trust proxy', 1)` unconditionally (accepting forged `X-Forwarded-For` headers when directly exposed), lacked IP rate limits on minting new anonymous sessions via `GET /api/session` / `GET /api/ai/status`, omitted `POST /api/session`, and keyed limits by `session ? sid : ip`, enabling attackers to rotate sessions to reset route quotas.
4. **Confirmed in Source:** Yes
5. **Fix Implemented:** Defaulted `trust proxy` strictly to `false` unless configured via `TRUSTED_PROXIES` (`parseTrustedProxySetting`); added `POST /api/session`; added strict IP-keyed `session-create` limits on new session issuance; replaced single-bucket checks with `consumeLayered` evaluating independent **IP + Session + Endpoint + Global-Expensive** buckets on every protected operation (`429` + `Retry-After` + `RateLimit-*`).
6. **Test Performed:** `tests/securityV7.test.ts` #3, #4 (cookie-less session flooding, 5 rotated sessions with spoofed `X-Forwarded-For` blocked on 5th, explicit `trustProxy: 1` behavior, global expensive ceiling, bucket pruning).
7. **Test Result:** Passed.
8. **Remaining Risk:** Single-instance memory store (`BoundedMemoryRateLimitStore`); multi-instance horizontal deployments should plug Redis into the `RateLimitStore` interface.

---

### V7-3. [High] DNS Rebinding TOCTOU Window & Hex IPv6-Mapped IPv4 Gaps in SSRF Guard
1. **Affected Files:** `server/security/ssrfGuard.ts`, `server/vocab/OnlineVocabService.ts`
2. **Affected Function / Endpoint:** `assertAndPinOutboundUrl`, `safeFetch`, `isPrivateOrReservedIp`
3. **Explanation:** V6 resolved DNS (`dns.lookup`) and separately called `fetch(rawUrl)`, leaving a time-of-check-to-time-of-use (TOCTOU) window for DNS rebinding, and `isPrivateOrReservedIp` needed explicit hex-normalized `::ffff:xxxx:yyyy` decoding (because `new URL('http://[::ffff:127.0.0.1]').hostname` normalizes to `[::ffff:7f00:1]`).
4. **Confirmed in Source:** Yes
5. **Fix Implemented:** Implemented `executePinnedRequest` over `node:http` / `node:https` using a custom `lookup` override pinned to the single validated IP while keeping TLS `servername` SNI intact; added mixed-DNS rejection across all returned IPv4/IPv6 records; added hex `::ffff:xxxx:yyyy` extraction; added per-hop redirect validation (`maxRedirects = 0` default); and enforced mid-stream socket destruction when `maxBytes` is exceeded.
6. **Test Performed:** `tests/securityV7.test.ts` #5 (DNS lookup called once and socket pinned against simulated flip, mixed public+private DNS rejection, `::ffff:7f00:1` & `::ffff:a9fe:a9fe` detection, redirect to `169.254.169.254` blocked even with `maxRedirects: 2`, mid-stream `maxBytes: 128` destruction).
7. **Test Result:** Passed.
8. **Remaining Risk:** Low; in sandboxed environments injecting `NODE_USE_ENV_PROXY=1`, remote HTTP/HTTPS passes through the platform proxy after pre-flight DNS IP validation while loopback connects directly to `127.0.0.1`.

---

### V7-4. [Medium] Overly Broad Wildcard `frame-ancestors` & Resource Directives in CSP
1. **Affected Files:** `server.ts`
2. **Affected Function / Endpoint:** Helmet CSP middleware
3. **Explanation:** V6 permitted `https://*.google.com` and `https://*.googleusercontent.com` in `frame-ancestors` and broad `https:` in `img-src`/`media-src`/`connect-src`.
4. **Confirmed in Source:** Yes
5. **Fix Implemented:** Removed `https://*.google.com` and `https://*.googleusercontent.com` wildcards from `frame-ancestors`, keeping strictly `'self'` + `https://aistudio.google.com` + wildcard-free validated HTTPS entries in `ALLOWED_FRAME_ANCESTORS`. Scoped `img-src` (`flagcdn.com`, `upload.wikimedia.org`), `media-src` (`api.dictionaryapi.dev`, `upload.wikimedia.org`, `ssl.gstatic.com`), `connect-src` (`'self'`), `worker-src` (`'self' blob:`), and `frame-src: 'none'`.
6. **Test Performed:** `tests/securityV7.test.ts` #6 (verifies wildcard rejection, production `script-src 'self'`, `frame-src 'none'`, HSTS).
7. **Test Result:** Passed.
8. **Remaining Risk:** `style-src` retains `'unsafe-inline'` for React inline style bindings (explicitly documented; scripts remain strictly `'self'` in production).

---

### V7-5. [Medium] Transitive `exceljs@4.4.0` Advisories (`unzipper`, `uuid`, `glob`) & Missing CI Security Workflow
1. **Affected Files:** `package.json`, `bun.lock`, `.github/workflows/ci.yml`
2. **Explanation:** V6 `bun audit` showed 3 transitive advisories under `exceljs@4.4.0` (`unzipper@0.10.14`, `uuid@8.3.2`, `glob@7.2.3`), and the repository had no automated GitHub Actions CI pipeline.
3. **Confirmed in Source:** Yes
4. **Fix Implemented:** Added `"overrides"` in `package.json` (`unzipper: ^0.12.5`, `uuid: ^11.1.1`, `glob: ^14.0.6`), regenerated `bun.lock`, verified `bun audit` reports **0 vulnerabilities across 390 packages**, verified `ExcelJS` conditional formatting (`uuidv4`) & spreadsheet extraction regression, and added `.github/workflows/ci.yml` (`contents: read`, `--frozen-lockfile`, `tsc`, `lint`, `test`, `bun audit --audit-level=moderate`, `build`, `gitleaks`).
5. **Test Performed:** `bun audit --audit-level=moderate` + `tests/securityV7.test.ts` #7, #8.
6. **Test Result:** Passed.
7. **Remaining Risk:** None within active dependency lockfile.

---

## V6 Baseline Findings Verified Still Intact (Tests Passing)

- **V6-1 (`xlsx@0.18.5` removed):** Replaced with `exceljs@4.4.0` + `JSZip` archive pre-validation (`<= 600` entries, path traversal blocking, `<= 120x` expansion ratio, `<= 25 MB` XML, encrypted wrapper rejection).
- **V6-2 (Document session ownership & CSRF):** HMAC-SHA256 `HttpOnly` `lm_sid` + `X-CSRF-Token` timing-safe verification + `ownerSessionId` isolation (`403` cross-session) + 2-hour TTL expiry.
- **V6-3 (`fallbackDocument` schema):** Strict Zod v4 `.strict()` validation (`400` on malformed/oversized payloads).
- **V6-4 (Multer 2.x & payload caps):** `multer@2.5.0`, 15 MB / 1-file cap (`413` on overshoot), `415` `Content-Type` validation, `120`-page PDF cap.
- **V6-5 (IndexedDB & Backup safety):** `10 MB` backup / `5 MB` pack size limits, prototype-key sanitization (`__proto__`, `constructor`, `prototype`), strict schema validation.
- **V6-6 (Client accessibility & XSS protection):** No broken right-click/F12 locks; all dynamic text safely escaped via React bindings; Service Worker `v4.0.1-sec1` ignores `/api/` routes.
