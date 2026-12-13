# LinguaMaster Security Policy & Architecture

**Version:** 4.0.1 (Security V9 Hardening)
**Architecture:** React 19 + TypeScript + Vite 8 SPA · Express 4 + Node 22 Worker Threads · Web Worker Document Lab · IndexedDB v3 Offline Store · PWA Service Worker

---

## 1. Security Architecture Overview

LinguaMaster is a privacy-first, zero-API-key-required multilingual academy supporting 15 languages (A1–B2), offline IndexedDB persistence, live public dictionary/cultural APIs, and an isolated Document Lab.

Key architectural security boundaries:
- **Zero Secrets in Client Code**: All private environment configuration stays in server-side `process.env`. No paid API keys are required or embedded in frontend code.
- **Worker-Isolated Ephemeral Document Processing**: Uploaded `.pdf`, `.docx`, `.xlsx`, and `.pptx` study files are parsed inside an in-browser Web Worker (`src/workers/documentParser.worker.ts`) and isolated server `node:worker_threads` threads (`maxOldGenerationSizeMb: 256`), never written to disk, bound to a cryptographically signed anonymous session, and automatically expired (2-hour TTL).
- **Offline-First Storage Isolation**: Learner progress, bookmarks, SM-2 revision schedules, and custom packs stay inside the browser's IndexedDB v3 (`src/utils/indexedDbStore.ts`) with strict import size limits (`10 MB` backup / `5 MB` pack), SHA-256 backup integrity verification, and prototype-key sanitization.

---

## 2. Anonymous Sessions, Rotation, CSRF Separation & Revocation

- **Session Issuance (`GET /api/session`, `POST /api/session`, `GET /api/ai/status`)**: The backend issues an `HttpOnly` signed session cookie (`lm_sid`) containing a 24-byte CSPRNG session identifier and expiration timestamp signed with HMAC-SHA256 (`crypto.timingSafeEqual` verification). Minting new sessions is strictly capped per client IP (`session-create:ip:<ip>`) to stop session-creation flooding.
- **Distinct `CSRF_SECRET` Key Derivation**: `SessionManager` uses `CSRF_SECRET` when configured (`>= 16` chars and distinct from `SESSION_SECRET`) to derive `lm_csrf` tokens, or falls back to a dedicated HMAC subkey (`linguamaster:csrf-subkey:v1`) for cryptographic key separation.
- **Session Rotation & Revocation (`POST /api/session`, `POST /api/session/revoke`)**: Rotating a session revokes the previous `lm_sid` against a bounded TTL-pruned revocation blocklist (`max 10,000` entries). Revoking a session requires a valid `X-CSRF-Token` when an active session is present (preventing logout CSRF), purges session-owned documents from memory, clears cookies (`Max-Age=0`), and logs `SESSION_REVOKED`.
- **Production Startup Secret Enforcement**: `startServer()` calls `validateStartupEnvironment(process.env)` (`server/security/envCheck.ts`), which invokes `validateStrictSecurityConfig()` to refuse production (`NODE_ENV=production`) launch if `SESSION_SECRET` or `CSRF_SECRET` is shorter than 32 characters or contains weak patterns, if `CSRF_SECRET` matches `SESSION_SECRET`, if `ALLOWED_ORIGINS` contains `*` or `http://`, or if `SESSION_SECRET` is missing while `REQUIRE_SESSION_SECRET=true` (or `STRICT_SECURITY_CONFIG=true`). Zero-config managed deployments (including Cloud Run) and `development` start cleanly using an ephemeral 256-bit CSPRNG secret when `SESSION_SECRET` is unset.
- **Cookie Flags**: `HttpOnly; Path=/; Max-Age=43200`; over HTTPS (`req.secure` or trusted `X-Forwarded-Proto: https`), adds `Secure; SameSite=None; Partitioned` for iframe embed compatibility; over local HTTP dev, uses `SameSite=Lax`.
- **Ownership Binding**: Every document uploaded via `POST /api/documents/analyze` is tagged with `ownerSessionId`. Subsequent `POST /api/documents/ask` and `DELETE /api/documents/:id` requests verify the active signed session and return HTTP `403` on cross-session access.
- **Fallback Document Schema Validation**: Client-supplied `fallbackDocument` objects on `POST /api/documents/ask` are strictly validated using Zod v4 (`server/security/fallbackSchema.ts`) for valid types, ID format, sanitized filename, chunk count (`<= 250`), chunk text length (`<= 2500`), and strict object keys.

---

## 3. Layered Rate Limiting, Proxy Trust & Concurrency Controls

Implemented via `server/security/rateLimiter.ts` with bounded bucket tracking (max 5,000 keys with TTL pruning and saturation eviction) and `RateLimit-*` + `Retry-After` headers:
- **Safe Proxy Trust**: Express `trust proxy` defaults strictly to **`false`** so spoofed `X-Forwarded-For` headers are ignored unless `TRUSTED_PROXIES` is explicitly configured (`parseTrustedProxySetting`).
- **Independent Layered Enforcement (`consumeLayered`)**: Protected endpoints stack **IP-level**, **Session-level** (when authenticated), **Route-level**, and **Global-Expensive** (`POST /api/documents/analyze`, `POST /api/documents/ask`) limits so rotating cookies or clearing sessions never resets an IP's quota.

| Route | Default Limit / 60s | Additional Controls |
|---|---:|---|
| `GET`/`POST /api/session` (new mint) | 15 / IP | Independent IP bucket prevents session flooding |
| `POST /api/documents/analyze` | 15 (session) / 30 (IP) | Global expensive cap, 15 MB upload cap, max 4 concurrent Workers (`503` + `Retry-After`) |
| `POST /api/documents/ask` | 30 (session) / 60 (IP) | Global expensive cap, 512 KB JSON cap, strict Zod schema |
| `DELETE /api/documents/:id` | 40 | Session ownership check + IP/session layers |
| `POST /api/vocab/lookup` | 40 | 120-char query cap, allowlisted `languageId` |
| `POST /api/vocab/translate-sentence` | 40 | 400-char text cap, regex-validated lang codes |
| `POST` / `GET /api/tts` | 80 | Prefers `POST` JSON payload; `Cache-Control: private, no-store`; 300-char cap; 512 KB audio cap |
| `GET /api/vocab/countries` | 60 | Cached 15 min + built-in static fallback |

For multi-instance horizontal scaling, swap `BoundedMemoryRateLimitStore` and `SessionManager` revocation storage with a shared Redis/Valkey adapter (and use sticky sessions or shared storage for transient Document Lab uploads).

---

## 4. Exact-Origin CORS, Referer, Vite Dev Server & Security Headers

- **Helmet & Content-Security-Policy**:
  - Production `script-src` is strictly `'self'` (no `'unsafe-inline'` or `'unsafe-eval'`).
  - `style-src` permits `'self' 'unsafe-inline' https://fonts.googleapis.com` solely for React dynamic inline layout styles.
  - `frame-ancestors` permits `'self' https://aistudio.google.com` plus wildcard-free HTTPS origins configured in `ALLOWED_FRAME_ANCESTORS`.
  - `img-src` (`flagcdn.com`, `upload.wikimedia.org`), `media-src` (`api.dictionaryapi.dev`, `upload.wikimedia.org`, `ssl.gstatic.com`), `connect-src` (`'self'`), `worker-src` (`'self' blob:`), `frame-src 'none'`, `object-src 'none'`, production HSTS, `Permissions-Policy` (`microphone=(self), geolocation=(), camera=(), payment=(), usb=()`), `Referrer-Policy: same-origin`, and `Cache-Control: no-store, private` on session, document, and TTS responses.
- **Exact Scheme/Host/Port CORS & Referer Validation**: Compares full normalized `URL.origin` (`scheme + hostname + port`) against trusted self/configured origins (`APP_URL`, `ALLOWED_ORIGINS`), rejects `http://` scheme downgrades and localhost exceptions in `NODE_ENV=production`, and never reflects untrusted origins into credentialed CORS headers.
- **JSON & HTML Sanitization**: Enforces HTTP `415` `Content-Type` validation, `sanitizeParsedJson` middleware stripping `__proto__`/`constructor`/`prototype` (depth <= 20), and `escapeHtml` / `sanitizeRichTextHtml` helpers (`server/security/sanitizer.ts`).
- **Hardened Vite Dev Server (`vite.config.ts`)**: Binds to `127.0.0.1` by default (`VITE_DEV_HOST` overrideable) with an explicit `getAllowedDevHosts()` list (removing `allowedHosts: true`).

---

## 5. Worker-Isolated File Upload & PDF/Office Parser Hardening

- **Real Termination & Resource Limits (`server/documents/extractor.ts`, `extractionWorker.ts`, `extractorCore.ts`, `src/workers/documentParser.worker.ts`)**: Extraction runs in-browser via Web Worker and server-side inside a `node:worker_threads` Worker with `256 MB` heap ceiling and `AbortSignal` checkpoints across PDF pages, DOCX XML, XLSX sheets/rows, and PPTX slides. Timeout (`15s`) or client disconnect triggers `await worker.terminate()` before releasing the concurrency slot.
- **Parser & Archive Defenses**: Both browser Web Worker and server `extractorCore.ts` pass `isEvalSupported: false` to `pdfjs-dist`; server and worker validate magic bytes (`%PDF-`, `PK`, encrypted CFB detection), block OOXML macros/executables (`vbaProject.bin`, `.exe`, `.dll`, `.ps1`, `.js`, etc.), reject XML XXE `<!DOCTYPE` / `<!ENTITY`, and cap ZIP entries (`<= 600`), Zip Slip paths, expansion ratio (`<= 120x`), XML size (`<= 25 MB`), and PDF pages (`<= 120`).

---

## 6. Connection-Pinned Outbound Requests, TTS Privacy & Audit Logging

- **Full-Lifecycle Timeout & Pinned Requests (`server/security/ssrfGuard.ts`)**: Performs a single DNS lookup and rejects any private, loopback, CGNAT (`100.64.0.0/10`), TEST-NET/IANA/Benchmarking (`192.0.0.0/24`, `192.0.2.0/24`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24`), multicast, link-local, metadata (`169.254.169.254`, `metadata.google.internal`), or canonicalized hex IPv4-mapped IPv6 (`::ffff:7f00:1`) record. Pins socket connections strictly to the verified IP, rejects redirects by default, enforces byte limits, and keeps the timeout/abort guard active throughout response-body streaming so stalled upstream connections are torn down cleanly.
- **Personalized TTS Privacy**: `src/utils/speechEngine.ts` prefers `POST /api/tts` (avoiding speech text in query strings/logs), sets `Cache-Control: private, no-store`, explicitly discloses Google Translate TTS transmission in the voice status banner, and falls back to local on-device `speechSynthesis` offline.
- **Structured Audit Logging (`server/security/logger.ts`)**: Emits `X-Request-Id` correlation-tagged JSON security audit events with recursive redaction of Bearer tokens, JWTs, cookies, CSRF tokens, secrets, and extracted document text.

---

## 7. Dependencies, CI Pipeline & Incident Reporting

- **Zero Audit Vulnerabilities**: Removed `xlsx@0.18.5`, `mammoth`, and `motion`; uses `multer@^2.1.1`, `exceljs@^4.4.0`, `pdfjs-dist@^4.10.38`, `jszip@^3.10.1`, and `package.json` `"overrides"` (`unzipper@^0.12.5`, `uuid@^11.1.1`, `glob@^14.0.6`). `bun audit --audit-level=moderate` passes with `0` vulnerabilities across 390 packages.
- **Continuous Security Verification (`.github/workflows/ci.yml`)**: Least-privilege GitHub Actions workflow (`contents: read`) runs `bun install --frozen-lockfile`, `tsc --noEmit --noUnusedLocals --noUnusedParameters`, `npm run lint`, `npm test`, `bun audit --audit-level=moderate`, `npm run build`, and `gitleaks/gitleaks-action@v2` over full Git history (`fetch-depth: 0`) on every push and pull request to `main`.
- **Reporting a Security Issue**: Open a private GitHub security advisory or contact **Mahad Hussain** directly via email (`mahad59632@gmail.com`) with reproduction steps.
