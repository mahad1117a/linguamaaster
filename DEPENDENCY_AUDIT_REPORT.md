# LinguaMaster Dependency & Supply-Chain Audit Report

**Package Manager:** Bun (`bun.lock`) + npm scripts
**Audit Commands Executed:** `bun audit`, `npx tsc --noEmit --noUnusedLocals --noUnusedParameters`, `npm test`, `npm run build`

---

## 1. Audited & Remediated Packages

| Package | Previous State | Vulnerability / Issue | Severity | Action Taken | New State | Compatibility Impact | Test Result |
|---|---|---|---|---|---|---|---|
| `xlsx` | `0.18.5` | Known Prototype Pollution & ReDoS (`GHSA-4r6h-8v6p-xvw6`, `GHSA-5pgg-2g8v-p4x9`) | **Critical / High** | Removed `xlsx`; migrated `extractXlsxUnits` to `exceljs` + `JSZip` archive validation | **Removed** (replaced by `exceljs@4.4.0`) | Preserved identical `Sheet: <name>` and `cell \| cell` output | Passed (`tests/backendAndDocuments.test.ts`) |
| `exceljs` | Not installed | Safe maintained replacement for `.xlsx` buffer parsing | **Low (transitive)** | Installed `exceljs@^4.4.0`; pre-validated ZIP buffers in `JSZip` before `workbook.xlsx.load(buffer)` | `4.4.0` | Async extraction + cell text formatting verified | Passed (`.xlsx` upload test) |
| `multer` | `^1.4.5-lts.1` in manifest / 2.x mismatch | Manifest/lockfile mismatch & 1.x DoS advisories | **High** | Aligned manifest & lockfile via `bun` to patched 2.x branch | `2.5.0` | Compatible with `multer.memoryStorage()` & `MulterError` | Passed (file upload, 413 oversize, 400 errors) |
| `zod` | Not explicitly installed (transitive `<4.6.6` DoS risk) | Needed strict request/upstream schema validator on patched release | **Moderate** | Installed patched `zod@4.6.7` | `4.6.7` | Used in `fallbackSchema.ts` & `OnlineVocabService.ts` | Passed (`400` malformed fallback test) |
| `helmet` | Not installed | Missing standardized CSP, HSTS, MIME/Referrer headers | **Medium** | Installed `helmet@8.3.1` | `8.3.1` | Configured `frameguard: false` + `frame-ancestors` for AI Studio iframe | Passed (header & CSP assertions) |
| `vitest` | `3.2.7` | Outdated dev test runner with transitive advisories (`@vitest/mocker`, `tinypool`) | **Moderate (dev)** | Upgraded to `vitest@4.1.12` | `4.1.12` | All 5 test files run cleanly under Vitest 4 | Passed (40/40 tests) |
| `mammoth` | `^1.8.0` | Unused production dependency (DOCX uses built-in `JSZip` table-preserving XML parser) | **Informational** | Removed via `bun remove mammoth` | **Removed** | Zero code impact | Passed |
| `motion` | `^12.23.24` | Unused production dependency | **Informational** | Removed via `bun remove motion` | **Removed** | Zero code impact | Passed |

---

## 2. Final `bun audit` Output Summary

After remediation (`bun audit`):
- **Critical vulnerabilities:** `0` (eliminated `xlsx@0.18.5` and `multer@1.x`).
- **Remaining advisories (`3` total, all inside `exceljs@4.4.0` transitive tree):**
  1. `unzipper@0.10.14` (`exceljs > unzipper`, **High** — Zip Slip Arbitrary File Write) — **Not reachable**: LinguaMaster never writes uploaded files or ZIP entries to disk and never invokes `unzipper` path extraction; `JSZip` validates every entry path (`..`, leading `/`, expansion ratio) before `workbook.xlsx.load(buffer)` parses strictly in memory.
  2. `glob@7.2.3` (`exceljs > archiver > archiver-utils > glob`, **Moderate**) — **Not reachable** (file globbing unused).
  3. `uuid@8.3.2` (`exceljs > uuid`, **Moderate**) — **Not reachable** (`extractor.ts` uses Node's built-in `crypto.randomUUID()`).
