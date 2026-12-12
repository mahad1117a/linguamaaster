# LinguaMaster Production Deployment Security Checklist (V7)

Complete this checklist before deploying LinguaMaster to production:

## 1. Environment Variables & Secrets
- [ ] Set `NODE_ENV=production` so HSTS (`Strict-Transport-Security`), strict production CSP (`script-src 'self'`), and sanitized production JSON errors (no stack traces) are enabled.
- [ ] Set a strong random `SESSION_SECRET` (at least 32 random characters; never commit `.env` to Git).
- [ ] Set `APP_URL` to your exact public HTTPS origin (e.g., `https://linguamaster.example.com`).
- [ ] Set `ALLOWED_ORIGINS` (comma-separated) only if additional trusted origins need `/api/*` access.
- [ ] Set `ALLOWED_FRAME_ANCESTORS` (comma-separated exact HTTPS origins, no wildcards) only if additional trusted portals need iframe embedding alongside `https://aistudio.google.com`.
- [ ] Configure `TRUSTED_PROXIES` carefully (`false` by default; set to `1` or `loopback` / proxy subnet CIDR **only** when running behind Cloud Run, Cloudflare, Nginx, or another trusted reverse proxy so `X-Forwarded-For` cannot be spoofed directly).
- [ ] Leave `LOCAL_AI_URL` and `PUBLIC_AI_URL` empty unless you explicitly intend to run an optional credential-free local Ollama server or external HTTPS AI endpoint (and verify `PUBLIC_AI_URL` uses `https://` with no private/metadata IP).
- [ ] Confirm `.gitignore` excludes `.env` and `.env.*` (except `.env.example`).

## 2. Reverse Proxy, Transport & CSP
- [ ] Terminate TLS (HTTPS) at your reverse proxy / load balancer and forward `X-Forwarded-Proto: https` with matching `TRUSTED_PROXIES`.
- [ ] Confirm `lm_sid` and `lm_csrf` cookies carry `Secure; SameSite=None; Partitioned` over HTTPS (and `lm_sid` carries `HttpOnly`).
- [ ] Confirm `Content-Security-Policy` omits wildcard `https://*.google.com` / `https://*.googleusercontent.com` in `frame-ancestors` and omits `'unsafe-inline'`/`'unsafe-eval'` in `script-src`.

## 3. Scaling, Workers & Availability
- [ ] If deploying multiple Express server instances behind a load balancer, plug a shared Redis store into `RateLimitStore` (`server/security/rateLimiter.ts`) and `documentStore` (`server.ts`) instead of per-process memory.
- [ ] Monitor `503` concurrency backpressure on `POST /api/documents/analyze` and adjust `maxConcurrentExtractions` based on container CPU/RAM (`256 MB` worker heap ceiling per active upload).
- [ ] Confirm Node.js >= 22 (`node:worker_threads` native TypeScript execution for `server/documents/extractionWorker.ts`).

## 4. CI/CD, Supply Chain & Maintenance
- [ ] Enable GitHub branch protection requiring `.github/workflows/ci.yml` (`verify-and-audit` + `secret-scan`) to pass on all PRs to `main`.
- [ ] Trigger `.github/workflows/ci.yml` on GitHub to verify full commit-history `gitleaks` scan (`.git` history is not present inside ephemeral AI Studio containers) and rotate any key if ever previously committed.
- [ ] Keep `package.json` `"overrides"` (`unzipper`, `uuid`, `glob`) updated and maintain `bun audit --audit-level=moderate` = `0` vulnerabilities.
- [ ] Bump `CACHE_NAME` in `public/sw.js` whenever updating static shell assets so PWA clients evict obsolete caches.
