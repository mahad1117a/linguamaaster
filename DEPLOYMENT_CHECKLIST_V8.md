# LinguaMaster V8 Production Deployment Checklist (Security & Performance)

**Target Release:** `4.0.1` (V8 Security + Performance & UX Hardened)

---

## 1. Environment & Secret Configuration
- [ ] Set `NODE_ENV=production` in runtime environment.
- [ ] Generate and set high-entropy `SESSION_SECRET` (`>= 32` chars, e.g. `openssl rand -hex 32`) — avoid weak words (`changeme`, `secret`, `default`, `password`, `linguamaster`, `test`, `123456`).
- [ ] Set explicit `ALLOWED_ORIGINS` using `https://` origin(s) only (never `*` or `http://`).
- [ ] Set `ALLOWED_FRAME_ANCESTORS` if embedding inside additional trusted HTTPS studio hosts (`'self' https://aistudio.google.com` enabled by default).
- [ ] Set `TRUSTED_PROXIES` strictly to reverse proxy hop count/subnet (e.g., `1` or loopback CIDR) only when deployed behind Nginx/Cloudflare/ALB; keep unset when directly exposed to prevent `X-Forwarded-For` spoofing.
- [ ] Verify optional AI endpoint vars (`LOCAL_AI_URL`, `PUBLIC_AI_URL`) — `PUBLIC_AI_URL` requires `https://` and passes SSRF DNS pinning validation.
- [ ] Verify `.env` is excluded by `.gitignore` and zero credentials appear in repository source (`gitleaks` / `.env.example` stays empty).

## 2. Pre-Deployment Verification Gates (Run & Confirm Pass)
- [ ] `npx tsc --noEmit` / `npm run lint` — 0 TypeScript errors.
- [ ] `npm test` — 9/9 suites, 64/64 tests passing (`securityV7.test.ts`, `securityV8.test.ts`, `v8Upgrades.test.tsx`, `v8ServerAndPwa.test.ts`, etc.).
- [ ] `npm run build` — cleanly builds `dist/` client bundle and lazy chunks.
- [ ] `bun audit --audit-level=moderate` — 0 vulnerabilities across 390 packages.

## 3. HTTP Headers, Compression & Caching Verification
- [ ] Confirm `/assets/*` serves with `Cache-Control: public, max-age=31536000, immutable` and `Content-Encoding: br` or `gzip`.
- [ ] Confirm `/index.html` and `/sw.js` serve with `Cache-Control: no-cache`.
- [ ] Confirm `/api/session`, `/api/session/revoke`, `/api/ai/status`, `/api/documents/*` emit `Cache-Control: no-store, private`.
- [ ] Confirm `Content-Security-Policy` sets `script-src 'self'`, `object-src 'none'`, `frame-src 'none'`, and `Strict-Transport-Security` is enabled on HTTPS.
- [ ] Confirm `Permissions-Policy` sets `microphone=(self), geolocation=(), camera=(), payment=(), usb=()`.

## 4. Runtime Smoke Checks
- [ ] `GET /api/health` returns `200 { ok: true, apiKeyRequired: false }`.
- [ ] `GET /api/session` sets `lm_sid` (`HttpOnly`, `SameSite=None; Secure; Partitioned` over HTTPS) and returns `csrfToken`.
- [ ] `POST /api/session` rotates token & invalidates previous cookie.
- [ ] `POST /api/session/revoke` (with `X-CSRF-Token`) revokes session and clears cookies.
- [ ] Offline fallback page (`/offline.html`) and active-language A1–B2 packs (`/data/packs/{lang}/{level}.json`) resolve cleanly.
