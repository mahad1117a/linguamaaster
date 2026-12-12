# LinguaMaster Security V7 Corrective Hardening Report

**Version:** 4.0.1 (Security V7 Final Hardening)
**Repository:** `https://github.com/mahad1117a/linguamaaster.git`
**Target URLs:** `https://linguamaaster.ai.studio/`, `https://ais-dev-y6pj3sct6jgf5i2a5yms4b-991338881939.asia-southeast1.run.app`, `https://ais-pre-y6pj3sct6jgf5i2a5yms4b-991338881939.asia-southeast1.run.app`
**Verification Date:** 2026-12-12

---

## 1. Executive Summary

Security V7 closes every residual high-impact architectural gap identified after the V6 hardening pass while preserving 100% of LinguaMaster's features, all 15 languages (A1–B2), zero-API-key architecture, IndexedDB/PWA offline mode, Android APK compatibility, Document Lab (`.pdf`, `.docx`, `.xlsx`, `.pptx`), and all keyless public API integrations.

| V7 Remediation Area | Previous V6 Gap | V7 Corrective Fix | Verification Status |
|---|---|---|---|
| **1. Worker-Isolated Document Parsing** | `Promise.race` left `pdfjs-dist`/`ExcelJS`/`JSZip` running in the event loop after timeout and could free `concurrencyLimiter` early | Moved parsing into isolated `node:worker_threads` Worker (`extractionWorker.ts` + `extractorCore.ts` with `AbortSignal` checkpoints and `maxOldGenerationSizeMb: 256`); timeouts and client disconnects call `await worker.terminate()` BEFORE rejecting and releasing the concurrency slot | **Verified** (`tests/securityV7.test.ts` #1, #2) |
| **2. Layered Rate Limiting & Proxy Spoofing** | `trust proxy = 1` trusted arbitrary `X-Forwarded-For`; `GET /api/session` lacked IP creation cap; `getClientBucketKey` switched from IP to session, permitting session rotation bypass | Defaulted `trust proxy` to `false` (explicit `TRUSTED_PROXIES` parser); added `POST /api/session`; stacked independent IP + Session + Endpoint + Global-Expensive rate-limit layers with `429` + `Retry-After` | **Verified** (`tests/securityV7.test.ts` #3, #4) |
| **3. Connection-Pinned SSRF / DNS Rebinding** | Separate `dns.lookup` followed by `fetch()` created a DNS-rebinding TOCTOU window | Replaced external `fetch()` in `ssrfGuard.ts` with pinned `node:http` / `node:https` socket connections enforcing single DNS resolution, mixed-DNS rejection, hex IPv6-mapped IPv4 (`::ffff:7f00:1`) checks, redirect hop validation/blocking, TLS SNI verification, and stream destruction on `maxBytes` | **Verified** (`tests/securityV7.test.ts` #5) |
| **4. Tightened CSP & `frame-ancestors`** | Included broad `https://*.google.com` and `https://*.googleusercontent.com` wildcards plus broad `https:` in `img-src`/`media-src` | Removed both wildcards from `frame-ancestors` (preserving `'self'`, `https://aistudio.google.com`, validated `ALLOWED_FRAME_ANCESTORS`); tightened `img-src`, `media-src`, `worker-src`, `frame-src: 'none'`, and `connect-src` | **Verified** (`tests/securityV7.test.ts` #6) |
| **5. `exceljs` Transitive CVEs** | `bun audit` showed `3` advisories (`unzipper@0.10.14`, `glob@7.2.3`, `uuid@8.3.2`) under `exceljs@4.4.0` | Added `package.json` `overrides` (`unzipper: ^0.12.5`, `uuid: ^11.1.1`, `glob: ^14.0.6`), re-locked `bun.lock`, verified `bun audit` (`0` vulnerabilities across 390 packages) and full ExcelJS read/write/conditional-formatting regression | **Verified** (`bun audit` + `tests/securityV7.test.ts` #7) |
| **6. CI Security Pipeline & Secret Scan** | No `.github/workflows/ci.yml` or formal workspace secret scan report existed | Added `.github/workflows/ci.yml` (`contents: read`, frozen install, strict `tsc`, `lint`, `npm test`, `bun audit`, `vite build`, `gitleaks-action@v2`); executed full workspace pattern scan (`SECRET_SCAN_REPORT.md`) | **Verified** (`tests/securityV7.test.ts` #8 + scan) |

---

## 2. Modified & Added Engineering Files

- `server/documents/extractorCore.ts` — Abortable extraction core with checkpoints across PDF pages, DOCX XML, XLSX sheets/rows, and PPTX slides.
- `server/documents/extractionWorker.ts` — Isolated `node:worker_threads` worker entrypoint handling cooperative abort and forced termination.
- `server/documents/extractor.ts` — Spawns resource-capped Worker, invokes `await worker.terminate()` before settling rejections, propagates client `AbortSignal`.
- `server/security/rateLimiter.ts` — Added `consumeLayered` (independent IP + Session + Endpoint + Global buckets), `parseTrustedProxySetting`, and store `size` inspection.
- `server/security/ssrfGuard.ts` — Connection-level pinned `node:http`/`node:https` transport with single DNS validation, hex IPv6-mapped IPv4 detection, redirect re-validation/blocking, and mid-stream socket destruction on `maxBytes`.
- `server.ts` — Applied default `trust proxy = false`, `GET` + `POST /api/session` IP caps, layered rate limiting, disconnect cancellation on `/api/documents/analyze`, and tightened CSP/`frame-ancestors`.
- `server/vocab/OnlineVocabService.ts` — Accepts injectable `SafeFetchLike` transport for isolated testing alongside connection-pinned `safeFetch`.
- `package.json` & `bun.lock` — Added dependency overrides resolving all 3 `exceljs` transitive advisories.
- `.env.example` — Documented `TRUSTED_PROXIES` and `ALLOWED_FRAME_ANCESTORS`.
- `.github/workflows/ci.yml` — Automated CI security, test, audit, build, and secret-scanning workflow.
- `tests/securityV7.test.ts` — Penetration-grade V7 regression and verification tests.

---

## 3. Honest Verification & Sandbox Scope

- **All Automated Checks Executed Locally (2026-12-12):**
  - `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` -> **0 errors**
  - `npm run lint` -> **0 errors**
  - `npm test` -> **6 test files / 48 tests passed**
  - `bun audit --audit-level=moderate` -> **No vulnerabilities found (390 packages checked)**
  - `npm run build` -> **Succeeded (`dist/` built in 1.33s)**
- **Container Limitations Disclosed:**
  - `.git` history and `gitleaks`/`trufflehog` binaries are not present inside this AI Studio container; CI workflow `.github/workflows/ci.yml` executes `gitleaks/gitleaks-action@v2` with `fetch-depth: 0` against GitHub remote history on every push/PR.
  - Note on `HTTPS_PROXY`: The AI Studio sandbox container injects `NODE_USE_ENV_PROXY=1` and `HTTP_PROXY=http://127.0.0.1:54356` for external internet egress; `ssrfGuard.ts` validates DNS IPs against all private/metadata ranges prior to any egress proxy hop while pinning loopback targets directly to `127.0.0.1` (`NO_PROXY`), and pins all remote sockets directly at TCP level outside sandboxed `NODE_USE_ENV_PROXY` environments.
