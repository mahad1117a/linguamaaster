# LinguaMaster Production Deployment Security Checklist

Complete this checklist before deploying LinguaMaster to production:

## 1. Environment Variables & Secrets
- [ ] Set `NODE_ENV=production` so HSTS (`Strict-Transport-Security`), strict production CSP (`script-src 'self'`), and sanitized production JSON errors (no stack traces) are enabled.
- [ ] Set a strong random `SESSION_SECRET` (at least 32 random characters; never commit `.env` to Git).
- [ ] Set `APP_URL` to your exact public HTTPS origin (e.g., `https://linguamaster.example.com`).
- [ ] Set `ALLOWED_ORIGINS` (comma-separated) only if additional trusted origins need `/api/*` access.
- [ ] Leave `LOCAL_AI_URL` and `PUBLIC_AI_URL` empty unless you explicitly intend to run an optional credential-free local Ollama server or external HTTPS AI endpoint (and verify `PUBLIC_AI_URL` uses `https://` with no private/metadata IP).
- [ ] Confirm `.gitignore` excludes `.env` and `.env.*` (except `.env.example`).

## 2. Reverse Proxy & HTTPS
- [ ] Terminate TLS (HTTPS) at your reverse proxy / platform load balancer and forward `X-Forwarded-Proto: https` (Express `trust proxy` is set to `1`).
- [ ] Confirm `lm_sid` and `lm_csrf` cookies carry `Secure; SameSite=None; Partitioned` over HTTPS (and `lm_sid` carries `HttpOnly`).
- [ ] Verify iframe embedding behavior if hosted inside Google AI Studio or an external trusted portal (`frame-ancestors` in `server.ts` Helmet CSP).

## 3. Scaling & Availability
- [ ] If deploying multiple Express server instances behind a load balancer, plug a shared Redis store into `RateLimitStore` (`server/security/rateLimiter.ts`) and `documentStore` (`server.ts`) instead of per-process memory.
- [ ] Monitor `503` concurrency backpressure on `POST /api/documents/analyze` and adjust `maxConcurrentExtractions` based on container CPU/RAM.

## 4. Supply-Chain & Maintenance
- [ ] Inspect remote Git history on GitHub (`gitleaks` / `trufflehog`) — local container lacks `.git` history — and rotate any credential if ever previously committed.
- [ ] Run `bun audit`, `npx tsc --noEmit`, `npm test`, and `npm run build` before every release.
- [ ] Bump `CACHE_NAME` in `public/sw.js` whenever updating static shell assets so PWA clients evict obsolete caches.
