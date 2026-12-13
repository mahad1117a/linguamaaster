# LinguaMaster V7 to V8 Changelog (Security, Performance, UX & Engineering)

**Release Identifier preserved:** `4.0.1` (`APP_VERSION` and `package.json` version unchanged)

---

## 1. Security Hardening Changes (V7 -> V8)

| Area | V7 Baseline | V8 Upgrade | Files Modified / Added |
|---|---|---|---|
| **Structured Audit Logging** | Plain `console.error` on 500s | JSON `SECURITY_AUDIT` logger with `X-Request-Id` correlation & automatic Bearer/JWT/secret/document-text redaction | Added `server/security/logger.ts`; wired into `server.ts` |
| **Input & Rich-Text Sanitization** | Ad-hoc `__proto__` strip on client pack import only | Global `/api` JSON body middleware (`sanitizeParsedJson`, depth cap 20) + `escapeHtml` / `sanitizeRichTextHtml` (SVG/script/event-handler/URI scrubber) | Added `server/security/sanitizer.ts`; wired into `server.ts` |
| **Session Lifecycle & Revocation** | Stateless HMAC cookies valid until 12h TTL | Bounded in-memory `revokedSessionIds` blocklist (`10k` cap, TTL-pruned), `POST /api/session` rotation revoking prior session, CSRF-protected `POST /api/session/revoke` clearing cookies & session documents | `server/security/sessionAuth.ts`, `server.ts` |
| **CSRF & Cache Headers** | `Origin` check + `X-CSRF-Token` + `Cache-Control: no-store` | Added `Referer` host verification fallback on mutating API routes; upgraded sensitive endpoints to `Cache-Control: no-store, private`; tightened `Permissions-Policy` (`payment=(), usb=()`) | `server.ts` |
| **Document Lab Parsers** | Magic bytes, ZIP bomb ratio, traversal, PDF page cap, worker timeout | Added OOXML macro/executable rejection (`vbaProject.bin`, `.exe/.dll/.scr/.js/.vbs/.ps1/.bat/.sh`) and XXE `<!DOCTYPE`/`<!ENTITY` XML rejection across both server worker and browser Web Worker | `server/documents/extractorCore.ts`, `src/workers/documentParser.worker.ts` |
| **SSRF Reserved Ranges** | RFC1918, loopback, CGNAT, metadata, IPv6 ULA/link-local/hex-mapped | Added IANA `192.0.0.0/24`, TEST-NET-1 `192.0.2.0/24`, Benchmarking `198.18.0.0/15`, TEST-NET-2 `198.51.100.0/24`, TEST-NET-3 `203.0.113.0/24` | `server/security/ssrfGuard.ts` |
| **Environment Validation** | Startup warnings for `<16`-char `SESSION_SECRET` | Added `<32`-char entropy warning, weak secret pattern detection, `ALLOWED_ORIGINS` prod warnings, plus strict `validateStrictSecurityConfig()` | `server/security/envCheck.ts` |
| **Supply Chain & CI** | `.github/workflows/ci.yml` (`bun audit`, `gitleaks`, `tsc`) | Preserved `ci.yml` intact; added weekly `.github/dependabot.yml` for `npm` & `github-actions`; generated CycloneDX `SBOM.json` | `.github/dependabot.yml`, `SBOM.json` |

---

## 2. Performance, Storage, UX & Accessibility Changes (V7 -> V8)

| Area | V7 Baseline | V8 Upgrade | Files Modified / Added |
|---|---|---|---|
| **Bundle & Lazy Code Splitting** | `1,563.86 KB` (`503.74 KB` gzip) single main bundle | Route/tab `React.lazy()` + `<Suspense>` + manual vendor/lang chunks + idle prefetch; initial shell chunk reduced to `136.42 kB` (`32.51 kB` gzip) | `vite.config.ts`, `src/App.tsx`, `src/data/vocabLoader.ts`, `src/data/asyncCurriculumLoader.ts` |
| **On-Demand Vocabulary Packs** | Bundled vocabulary arrays in initial bundle | 60 level-sliced JSON packs (`/public/data/packs/{lang}/{a1\|a2\|b1\|b2}.json`) loaded per active language/level with IndexedDB caching & LRU eviction | `public/data/packs/*`, `src/data/vocabLoader.ts` |
| **Document Lab Worker** | Main-thread browser fallback could freeze UI | Offloaded PDF/DOCX/XLSX/PPTX extraction into dedicated Web Worker (`documentParser.worker.ts`) with progress stages, `AbortController` cancel, and typed error codes | `src/workers/documentParser.worker.ts`, `src/utils/documentClientAnalysis.ts`, `src/components/DocumentLabView.tsx` |
| **IndexedDB & Multi-Tab Sync** | Monolithic JSON state write on change | IndexedDB v3 granular stores + `300ms` `WriteQueueManager` + hydration overwrite guard + `BroadcastChannel('linguamaster_sync_v8')` + SHA-256 backup verification | `src/utils/indexedDbStore.ts`, `src/App.tsx` |
| **Server Asset Compression** | Static uncompressed production serving | Native Node `zlib` Brotli (`br`) & Gzip (`gzip`) compression + `immutable` 1-year caching for `/assets/*` and `no-cache` for `index.html`/`sw.js` | `server.ts` |
| **PWA Service Worker** | Basic SW caching | Pure ES `public/sw.js` v8 (`lm-static-v8`, `lm-packs-v8`), `offline.html` navigation fallback, explicit `/api/*` bypass, idle-safe SW update toast | `public/sw.js`, `public/offline.html`, `src/utils/usePWAInstall.ts`, `src/App.tsx` |
| **Mobile-First UX & A11y** | Desktop top nav, varied card touch sizes | Mobile sticky bottom nav (`< 768px`, safe-area inset), `min-h-[44px]` touch targets, `100dvh` safe modals, `h1` landmarks, `Esc` focus trap in `QuickJumpModal`, `prefers-reduced-motion` | `src/App.tsx`, `src/components/*`, `src/index.css` |
| **Pedagogy, SM-2 & Speaking** | Mixed grammar presentation, local midnight SM-2 | Virtualized Vocab Grid + German `der/die/das` badges, A–Z jump, unified Grammar EN/UR/Side-by-Side + Common Mistakes + mini-quiz, UTC midnight SM-2 + Hard Cards tab + `Space`/`1-4` keys, `0.65x`/`0.7x` Loop audio & honest STT fallback | `src/components/LearnWorkspace.tsx`, `src/components/VocabularyAndRevisionView.tsx`, `src/utils/sm2.ts` |
