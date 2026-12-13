# LinguaMaster V8 Dependency & Supply-Chain Audit

**Audit Date:** 2026-12-13
**Lockfile:** `bun.lock`
**Manifest:** `package.json` (`linguamaster-academy@4.0.1`)
**SBOM:** `SBOM.json` (CycloneDX 1.5, **30** direct runtime & development components)

---

## 1. Live Vulnerability Audit Output (`bun audit`)

```text
bun audit v1.4.5 (a7733435c)
No vulnerabilities found (checked 390 packages) [181.00ms]
```

*(Note: `npm audit --json` exited with `ENOLOCK` because dependency lock resolution is managed via `bun.lock`, verified directly by `bun audit` above.)*

---

## 2. Direct & Overridden Dependency Inventory

| Package | Version / Spec | Scope | Security Notes |
|---|---|---|---|
| `express` | `^4.21.2` | Runtime | Paired with `helmet@^8.1.0`, custom CORS/Referer guard, bounded rate limiter, `express.json({ limit: '512kb' })` |
| `helmet` | `^8.1.0` | Runtime | Production CSP (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'self' https://aistudio.google.com`) & HSTS |
| `multer` | `^2.1.1` | Runtime | Memory storage only (zero temp-file disk writes), 15 MB max file, 1 file max |
| `pdfjs-dist` | `^4.10.38` | Runtime | Executed inside isolated worker with `isEvalSupported: false`, `verbosity: 0`, and 120-page limit |
| `jszip` | `^3.10.1` | Runtime | Pre-validates OOXML archive entries, Zip-Slip paths, expansion ratios, VBA macros, and XXE XML before parsing |
| `exceljs` | `^4.4.0` | Runtime | Used read-only via in-memory `workbook.xlsx.load(buffer)` after JSZip + XXE manifest checks |
| `zod` | `^4.6.7` | Runtime | Strict schema validation for fallback Document Lab payloads and external API responses |
| `react` / `react-dom` | `^19.0.1` | Runtime | Automatic JSX escaping; no raw unsafe HTML injection sinks |
| `unzipper` (override) | `^0.12.5` | Transitive override | Patches historical Zip-Slip advisory under `exceljs` |
| `uuid` (override) | `^11.1.1` | Transitive override | Patches buffer bounds advisory (`securityV7.test.ts` #7 verified) |
| `glob` (override) | `^14.0.6` | Transitive override | Patches glob brace bypass advisory |

---

## 3. Supply-Chain Automation

- **CI Freeze & Audit:** `.github/workflows/ci.yml` runs `bun install --frozen-lockfile`, `bun audit --audit-level=moderate`, `tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`, and `gitleaks`.
- **Automated Updates:** Added `.github/dependabot.yml` with weekly update schedules for `npm` dependencies and `github-actions`.
- **Software Bill of Materials:** Generated `SBOM.json` directly from installed `node_modules/*/package.json` metadata.
