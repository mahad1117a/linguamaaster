# LinguaMaster Dependency & Supply-Chain Audit Report

**Package Manager:** Bun (`bun.lock`) + npm scripts
**Audit Commands Executed:** `bun audit --audit-level=moderate`, `npx tsc --noEmit --noUnusedLocals --noUnusedParameters`, `npm run lint`, `npm test`, `npm run build`
**Audit Date:** 2026-12-12 (Security V7)

---

## 1. Final `bun audit` Output

```text
bun audit v1.4.5 (a7733435c)
No vulnerabilities found (checked 390 packages) [283.00ms]
```

**Total Vulnerabilities (Critical / High / Moderate / Low):** **0 across 390 installed packages**.

---

## 2. Remediated Packages & Transitive Overrides (V6 + V7)

| Package | Previous State | Vulnerability / Issue | Severity | Action Taken | Resolved Version | Reachability & Compatibility Notes |
|---|---|---|---|---|---|---|
| `xlsx` | `0.18.5` | Known Prototype Pollution & ReDoS (`GHSA-4r6h-8v6p-xvw6`, `GHSA-5pgg-2g8v-p4x9`) | **Critical / High** | Removed `xlsx`; migrated `.xlsx` extraction to `exceljs@4.4.0` + `JSZip` pre-validation | **Removed** | Preserved identical `Sheet: <name>` and `cell \| cell` output (`tests/backendAndDocuments.test.ts`). |
| `unzipper` | `0.10.14` (`exceljs > unzipper`) | Zip Slip Arbitrary File Write (`GHSA-2756-j7rr-9464`) | **High** | Added `"overrides": { "unzipper": "^0.12.5" }` in `package.json` + regenerated `bun.lock` | **`0.12.5`** | Patched upstream; additionally unreachable because `extractorCore.ts` only uses in-memory `workbook.xlsx.load(buffer)` (never `WorkbookReader` disk extraction). |
| `uuid` | `8.3.2` (`exceljs > uuid`) | Missing buffer bounds check in v3/v5/v6 (`GHSA-w5hq-g745-h8pq`) | **Moderate** | Added `"overrides": { "uuid": "^11.1.1" }` in `package.json` | **`11.1.1+`** | Patched upstream; tested `ExcelJS` conditional formatting (`cf-rule-ext-xform.js` `uuidv4()`) write + read round-trip in `tests/securityV7.test.ts` #7. |
| `glob` | `7.2.3` (`exceljs > archiver > archiver-utils > glob`) | Absolute `ignore` bypass with braces (`GHSA-c6wh-w8c3-cv3g`) | **Moderate** | Added `"overrides": { "glob": "^14.0.6" }` in `package.json` | **`14.0.6+`** | Patched upstream; additionally `WorkbookWriter` (`archiver`) is never called by LinguaMaster's read-only document analyzer. |
| `multer` | `^1.4.5-lts.1` mismatch | Manifest/lockfile mismatch & 1.x DoS advisories | **High** | Aligned to `multer@^2.1.1` (`2.5.0` resolved) | **`2.5.0`** | Verified 15 MB cap, `413` oversize rejection, field caps. |
| `zod` | Transitive `<4.6.6` | Strict request & upstream validation | **Moderate** | Direct patched dependency | **`4.6.7`** | Used in `fallbackSchema.ts` & `OnlineVocabService.ts`. |
| `helmet` | Missing | HTTP security headers | **Medium** | Installed patched `helmet` | **`8.3.1`** | Tightened CSP & `frame-ancestors` verified in `tests/securityV7.test.ts` #6. |
| `vitest` | `3.2.7` | Dev-runner transitive advisories | **Moderate (dev)** | Upgraded to Vitest 4 | **`4.1.12`** | 6 suites / 48 tests pass cleanly. |
| `mammoth`, `motion` | Unused dependencies | Unnecessary attack surface | **Info** | Removed cleanly via `bun remove` | **Removed** | Zero regression impact. |

---

## 3. Supply-Chain Guardrails in CI

- `.github/workflows/ci.yml` executes `bun install --frozen-lockfile` so dependencies cannot drift silently from `bun.lock`.
- CI enforces `bun audit --audit-level=moderate` on every pull request and push to `main`, failing the build if any new moderate, high, or critical vulnerability appears.
- Remaining operational risk: `exceljs@4.4.0` upstream remains unmaintained for v4; our `package.json` `"overrides"` combined with in-memory `JSZip` pre-validation and isolated worker thread execution (`maxOldGenerationSizeMb: 256`) mitigates both transitive CVEs and parser-level resource exhaustion.
