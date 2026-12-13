# LinguaMaster V8 Security Audit & Hardening Report

**Application Version:** `4.0.1` (`APP_VERSION` preserved)
**Architecture:** React 19 + TypeScript + Vite 8 + Node.js 22 / Express 4 + Dedicated Worker Threads (`server/documents/extractionWorker.ts`, `src/workers/documentParser.worker.ts`)
**Baseline Reviewed:** Security V7 (`tests/securityV7.test.ts` — 8/8 passing)
**Target State:** Security V8 Hardened (`tests/securityV7.test.ts` + `tests/securityV8.test.ts` — 15/15 security tests passing; 64/64 full suite passing)

---

## 1. Executive Summary

| Metric | Result (Observed) |
|---|---|
| Total security test suites executed | 2 dedicated (`securityV7.test.ts`, `securityV8.test.ts`) + backend security assertions (`backendAndDocuments.test.ts`) |
| Confirmed V7->V8 hardening gaps closed | **7** (OOXML macro/executable blocking, OOXML XXE rejection, session revocation & rotation blocklist, Referer CSRF fallback, strict prod env validator & weak-secret checks, structured log redaction + correlation auditing, JSON prototype-pollution body middleware + extended SSRF CIDRs) |
| TypeScript & lint verification | `npm run lint` (`tsc --noEmit`) — 0 errors |
| Production build verification | `npm run build` (`vite build`) — succeeded in `2.33s` |
| Dependency vulnerability scan (`bun audit`) | `0` vulnerabilities across **390** packages (`181.00ms`) |
| Existing functionality regressions | **0** (all 15 languages, A1–B2 packs, EN+Urdu RTL, SM-2, Document Lab PDF/DOCX/XLSX/PPTX, PWA, Android APK/Kotlin blueprints preserved) |

---

## 2. Hardening Controls Implemented in V8

### 2.1 Document Lab Parser Hardening (Server Worker & Browser Web Worker)
- **Files:** `server/documents/extractorCore.ts`, `src/workers/documentParser.worker.ts`
- **Macro & Executable Payload Rejection:** Inspects all OOXML ZIP manifest entries and rejects `vbaProject.bin`, `.exe`, `.dll`, `.scr`, `.js`, `.vbs`, `.ps1`, `.bat`, and `.sh` entries before decompression or workbook parsing.
- **XXE & Entity Expansion Defense:** Validates XML text in DOCX (`word/document.xml`), XLSX (`.xml` entries), and PPTX (`ppt/slides/slide*.xml`) against `<!DOCTYPE` and `<!ENTITY` declarations prior to parsing.
- **Retained V7 Controls:** Magic-byte signature checks (`%PDF-`, `PK`, CFB encrypted reject), 15 MB upload limit, 600-entry ZIP cap, 25 MB decompressed XML cap, `120x` expansion ratio bomb check, Zip-Slip path traversal rejection, `isEvalSupported: false` on PDF.js worker, and `worker_threads` termination on timeout/abort (`5s` / `15s`).

### 2.2 Session Rotation, Explicit Revocation & Logout CSRF Protection
- **Files:** `server/security/sessionAuth.ts`, `server.ts`
- **Bounded Revocation Blocklist:** Added TTL-pruned `revokedSessionIds` store (cap `10,000` entries) inside `SessionManager`; `verifySessionToken` rejects any revoked session ID immediately.
- **Session Rotation (`POST /api/session`):** `SessionManager.rotateSession` automatically revokes the caller's previous `lm_sid` before issuing fresh HMAC-SHA256 session & CSRF cookies and logs `SESSION_ROTATED`.
- **Explicit Session Revocation (`POST /api/session/revoke`):** Requires valid CSRF verification when an active session cookie is present (preventing logout-CSRF), revokes the session ID, purges all session-owned documents from `documentStore`, clears cookies with `Max-Age=0`, and emits `SESSION_REVOKED`.

### 2.3 Origin, Referer, JSON Sanitization & Cache Isolation
- **Files:** `server.ts`, `server/security/sanitizer.ts`
- **Referer Fallback Enforcement:** Mutating API requests (`POST`, `DELETE`, `PUT`, `PATCH`) omitting `Origin` but sending a cross-origin or malformed `Referer` header are rejected with HTTP `403` and logged as `CSRF_VIOLATION`.
- **Prototype-Pollution & Nesting Guard:** All JSON request bodies under `/api/*` pass through `sanitizeParsedJson` stripping `__proto__`, `constructor`, and `prototype` keys and capping object depth at `20`.
- **Rich-Text / SVG Sanitizer:** Added `escapeHtml` and `sanitizeRichTextHtml` stripping `<script>`, `<iframe>`, `<object>`, `<embed>`, `<svg>`, inline `on*=` attributes, and `javascript:/vbscript:/data:` URIs.
- **Sensitive Response Cache Isolation:** Session and Document Lab endpoints emit `Cache-Control: no-store, private`.
- **Tightened `Permissions-Policy`:** Expanded to `microphone=(self), geolocation=(), camera=(), payment=(), usb=()` (retaining microphone access for pronunciation practice and AI Studio iframe `frame-ancestors 'self' https://aistudio.google.com`).

### 2.4 Extended SSRF & Environment Secret Hardening
- **Files:** `server/security/ssrfGuard.ts`, `server/security/envCheck.ts`
- **Extended Reserved IPv4 CIDRs:** Added `192.0.0.0/24`, `192.0.2.0/24` (TEST-NET-1), `198.18.0.0/15` (Benchmarking), `198.51.100.0/24` (TEST-NET-2), and `203.0.113.0/24` (TEST-NET-3) alongside RFC1918, CGNAT, loopback, cloud metadata `169.254.0.0/16`, IPv4-mapped IPv6 (`::ffff:*` dotted & hex), ULA `fc00::/7`, link-local `fe80::/10`, single-lookup DNS pinning, and redirect hop blocking.
- **Strict Production Config Validator:** Added `validateStrictSecurityConfig()` rejecting missing/short (`< 32` chars) secrets, predictable substrings (`changeme`, `secret`, `default`, `password`, `linguamaster`, `123456`, `test`), identical `SESSION_SECRET`/`CSRF_SECRET`, wildcard `*`, or insecure `http://` `ALLOWED_ORIGINS` in production, while keeping `validateServerEnvironment()` warning behavior intact for zero-config local/AI Studio preview startup.

### 2.5 Structured Security Audit Logging (`server/security/logger.ts`)
- Emits structured JSON `SECURITY_AUDIT` events (`AUTH_FAILURE`, `SESSION_ROTATED`, `SESSION_REVOKED`, `CSRF_VIOLATION`, `UPLOAD_REJECTED`, `ARCHIVE_BOMB_BLOCKED`, `XXE_BLOCKED`, `RATE_LIMIT_EXCEEDED`, `AUTHORIZATION_DENIED`, `INPUT_VALIDATION_FAILED`) tagged with `X-Request-Id` correlation IDs.
- Recursively redacts Bearer tokens, JWTs (`eyJ...`), and sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `csrfToken`, `documentContent`, `extractedText`, `cleanText`).
