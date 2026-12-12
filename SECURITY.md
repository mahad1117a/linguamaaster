# LinguaMaster Security Policy & Architecture

**Version:** 4.0.1 (Hardened Baseline)
**Architecture:** React 19 + TypeScript + Vite SPA · Express 4 Backend · IndexedDB Offline Store · PWA Service Worker

---

## 1. Security Architecture Overview

LinguaMaster is a privacy-first, zero-API-key-required multilingual academy supporting 15 languages (A1–B2), offline IndexedDB persistence, live public dictionary/cultural APIs, and an in-memory Document Lab.

Key architectural security boundaries:
- **Zero Secrets in Client Code**: All private environment configuration stays in server-side `process.env`. No paid API keys are required or embedded in frontend code.
- **Ephemeral In-Memory Document Processing**: Uploaded `.pdf`, `.docx`, `.xlsx`, and `.pptx` study files are processed in memory, never written to disk, bound to a cryptographically signed anonymous session, and automatically expired (2-hour TTL).
- **Offline-First Storage Isolation**: Learner progress, bookmarks, SM-2 revision schedules, and custom packs stay inside the browser's IndexedDB/localStorage with strict import size limits and schema validation.

---

## 2. Anonymous Sessions & Document Ownership

- **Session Issuance (`GET /api/session`, `GET /api/ai/status`)**: The backend issues an `HttpOnly` signed session cookie (`lm_sid`) containing a 24-byte CSPRNG session identifier and expiration timestamp signed with HMAC-SHA256 (`crypto.timingSafeEqual` verification).
- **Secret Management**: `SESSION_SECRET` (>= 16 characters) is read from `process.env`; if unset, a per-process 32-byte CSPRNG ephemeral key is generated in memory.
- **Cookie Flags**: `HttpOnly; Path=/; Max-Age=43200`; over HTTPS (`req.secure` or `X-Forwarded-Proto: https`), adds `Secure; SameSite=None; Partitioned` for iframe embed compatibility; over local HTTP dev, uses `SameSite=Lax`.
- **Ownership Binding**: Every document uploaded via `POST /api/documents/analyze` is tagged with `ownerSessionId`. Subsequent `POST /api/documents/ask` and `DELETE /api/documents/:id` requests verify the active signed session and return HTTP `403` on cross-session access.
- **Fallback Document Schema Validation**: Client-supplied `fallbackDocument` objects on `POST /api/documents/ask` (used only if server memory expired and no active cross-session doc matches) are strictly validated using Zod v4 (`server/security/fallbackSchema.ts`) for valid types, ID format, sanitized filename, chunk count (`<= 250`), chunk text length (`<= 2500`), and strict object keys.

---

## 3. Rate Limiting, Concurrency & Payload Controls

Implemented via `server/security/rateLimiter.ts` with bounded IP/session bucket tracking (max 5,000 keys with LRU/TTL eviction to prevent memory exhaustion) and standard `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` headers:

| Route | Default Limit / 60s | Additional Controls |
|---|---:|---|
| `POST /api/documents/analyze` | 15 | 15 MB upload cap (`multer`), max 4 concurrent extractions (`503` + `Retry-After`) |
| `POST /api/documents/ask` | 30 | 512 KB JSON cap, strict Zod schema |
| `DELETE /api/documents/:id` | 40 | Session ownership check |
| `POST /api/vocab/lookup` | 40 | 120-char query cap, allowlisted `languageId` |
| `POST /api/vocab/translate-sentence` | 40 | 400-char text cap, regex-validated lang codes |
| `GET /api/tts` | 80 | 300-char text cap, allowlisted languages, 512 KB upstream audio cap |
| `GET /api/vocab/countries` | 60 | Cached 15 min + built-in static fallback |
| `GET /api/public-apis/ping` | 40 | Provider allowlist, SSRF guard |

For multi-instance production deployments behind a load balancer, replace `BoundedMemoryRateLimitStore` (and `documentStore`) with a shared Redis store implementing the `RateLimitStore` interface.

---

## 4. CORS, CSRF & Security Headers

- **Helmet & Content-Security-Policy**: Configures `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy: microphone=(self), geolocation=(), camera=()`, HSTS in production, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com`, and explicit `connect-src`/`media-src` permissions for integrated public APIs.
- **CORS**: Explicit trusted origin verification (`Host`, `APP_URL`, `ALLOWED_ORIGINS`, localhost/127.0.0.1) with `Access-Control-Allow-Credentials: true` and zero wildcard origins.
- **CSRF Protection**: State-changing document endpoints (`POST /api/documents/analyze`, `POST /api/documents/ask`, `DELETE /api/documents/:id`) enforce `X-CSRF-Token` verified in constant time against an HMAC-bound per-session CSRF token, alongside strict `Content-Type` enforcement (`multipart/form-data` vs `application/json`).

---

## 5. File Upload & Document Extraction Hardening

- **Magic-Byte & MIME Validation**: Validates both extension, MIME type, and leading binary signature (`%PDF-` for PDF; `PK` ZIP or encrypted OOXML CFB header detection).
- **Office Archive Protection (DOCX / XLSX / PPTX)**: Pre-inspects every ZIP archive via `JSZip` to reject encrypted wrappers, path traversal entries (`..`, leading `/`, Windows drive letters, null bytes), excessive entries (`> 600`), expansion ratios (`> 120x` over 1 MB), and decompressed XML exceeding `25 MB`. Spreadsheet parsing uses `exceljs` instead of SheetJS (`xlsx@0.18.5`).
- **PDF Resource Caps**: Caps PDF parsing at `120` pages max, enforces a `15s` extraction timeout, and destroys `pdfjs-dist` worker/page handles after extraction.

---

## 6. Outbound Requests & SSRF Protection

All server outbound HTTP requests (`LocalAIProvider`, `PublicAIProvider`, `OnlineVocabService`, `ttsService`) route through `server/security/ssrfGuard.ts`:
- Resolves DNS records (`dns.lookup(..., { all: true })`) and blocks private RFC1918, loopback, CGNAT, link-local, and cloud metadata (`169.254.169.254`, `metadata.google.internal`) IPs (loopback allowed exclusively when configured on `LOCAL_AI_URL` with `allowLoopback: true`).
- Rejects embedded URL credentials (`user:pass@`), non-HTTPS schemes for external providers, and HTTP redirects (`redirect: 'error'`).
- Enforces response body byte limits (`512 KB` audio / `1 MB` JSON) via streaming reader checks.

---

## 7. Dependencies, Logging & Error Handling

- **Dependency Hygiene**: Removed vulnerable `xlsx@0.18.5` (replaced with `exceljs@4.4.0`), upgraded `multer` (`2.5.0`), `zod` (`4.6.7`), `helmet` (`8.3.1`), `vitest` (`4.1.12`), and removed unused `mammoth` and `motion`.
- **Request IDs & Safe Logs**: Every API response includes `X-Request-Id`. Logs emit only sanitized metadata (`requestId`, `path`, error message) — never secrets, cookies, CSRF tokens, or document text. Production error responses omit stack traces.

---

## 8. Reporting a Security Issue

If you discover a security issue in LinguaMaster, please open a private security advisory on the repository or contact **Mahad Hussain** directly via email (`mahad59632@gmail.com`) with reproduction steps and affected endpoints/files.
