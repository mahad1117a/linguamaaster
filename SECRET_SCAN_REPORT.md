# LinguaMaster Secret & Sensitive Data Scan Report

**Scan Date:** 2026-12-12
**Scope:** Full workspace recursive scan across all source, backend, script, test, HTML, and configuration files (excluding `node_modules/`, `dist/`, `.git/`).

---

## 1. Environment & Git History Scope Disclosure

| Check | Status in Local Workspace | Coverage Plan |
|---|---|---|
| Local working-tree files (`src/`, `server/`, `tests/`, `scripts/`, `public/`, root configs) | **Scanned completely** (Node.js automated regex + filename scan) | Documented below |
| `.env*` secret files in workspace | **Verified absent** (only `.env.example` template present; `.gitignore` blocks `.env` & `.env.*`) | Enforced by `.gitignore` |
| `gitleaks` / `trufflehog` local CLI | **Not installed** in container (`which gitleaks trufflehog` empty) | Covered by `.github/workflows/ci.yml` (`gitleaks/gitleaks-action@v2`) |
| `.git` commit history | **Not present** inside container (`/app/applet` lacks `.git`) | Scanned in GitHub Actions via `actions/checkout@v4` with `fetch-depth: 0` |

---

## 2. Scan Signatures Checked

The workspace scanner evaluated all non-binary files (`<= 2 MB`) for:
- PEM private keys (`-----BEGIN ... PRIVATE KEY-----`)
- AWS access keys (`AKIA*`, `ASIA*`)
- Google API keys (`AIza*`)
- GitHub personal access / OAuth tokens (`ghp_`, `github_pat_`, `gho_`, `ghu_`)
- Stripe / OpenAI style secret prefixes (`sk-live*`, `sk-proj*`, `sk-*`)
- Slack / Hugging Face tokens (`xox[baprs]-*`, `hf_*`)
- Credential-bearing URLs (`http(s)://user:pass@host`)
- Committed environment files (`.env`, `.env.local`, `.env.production`)
- Manual grep inspection of `SESSION_SECRET`, `secret`, `password`, `apiKey`, and `Bearer` across `src/`, `server/`, `public/`.

---

## 3. Scan Results Classification

### Confirmed Exposed Secrets: **0**
No real API keys, private keys, OAuth client secrets, database connection strings, webhook URLs, or signing secrets exist anywhere in the workspace.

### Potential / Review Matches Classified

| Match | Location | Classification | Rationale |
|---|---|---|---|
| `.env.example` | Root `.env.example` | **Placeholder (Safe)** | Template documentation only; all sensitive fields (`SESSION_SECRET=""`, `LOCAL_AI_URL=""`, `PUBLIC_AI_URL=""`) are empty strings. |
| `https://user:pass@api.dictionaryapi.dev/` | `tests/backendAndDocuments.test.ts:401` | **Test Fixture (Safe)** | Synthetic dummy URL strictly asserting that `assertSafeOutboundUrl` rejects embedded credentials. |
| `https://user:pass@api.dictionaryapi.dev/` | `walkthrough.md:86` (artifact) | **Documentation Example (Safe)** | References the blocked test fixture in the PoC verification table. |
| `secret`, `secreto`, `secretário`, `hemmelig` | `public/vocab/*.json`, `src/data/fullTracksRomance.ts` | **False Positive (Language Data)** | Multilingual vocabulary lesson words ("secret" / "secretary"). |
| `"password-protected or encrypted"` | `server/documents/extractorCore.ts` | **False Positive (User Error Text)** | Rejects encrypted PDF/Office uploads with safe guidance. |
| `process.env.SESSION_SECRET` | `server/security/sessionAuth.ts`, `server/security/envCheck.ts` | **Safe Env Lookup** | Reads runtime secret from environment or falls back to per-process 32-byte `crypto.randomBytes(32)`. |

---

## 4. Secret Prevention Controls

1. `.gitignore` ignores `.env` and `.env.*` while preserving `!.env.example`.
2. Frontend code contains zero secrets, zero API key inputs, and zero privileged endpoints.
3. `.github/workflows/ci.yml` includes a dedicated `secret-scan` job running `gitleaks/gitleaks-action@v2` over full Git history (`fetch-depth: 0`) on every push and pull request.
4. Maintainers should run a one-time remote history check (`gitleaks detect --source https://github.com/mahad1117a/linguamaaster.git`) or trigger the new GitHub Actions `workflow_dispatch` to verify all pre-existing remote commits on GitHub.
