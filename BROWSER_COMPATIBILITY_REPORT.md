# LinguaMaster V8 Browser & Platform Compatibility Report

**Verification Scope:** Code & Progressive-Enhancement Feature-Detection Audit + Vitest JSDOM / Node Test Execution (Live multi-browser device testing pending manual QA on target Safari/Firefox/Android devices).

---

## 1. Compatibility Matrix & Progressive Fallbacks

| Browser / Platform | Web Speech TTS | Web Speech STT (Pronunciation) | Document Lab Worker | IndexedDB / BroadcastChannel | PWA Offline SW (`public/sw.js`) |
|---|---|---|---|---|---|
| **Chrome / Edge (Desktop & Android)** | Full (`speechSynthesis` + `onvoiceschanged` voice resolution + server `/api/tts` fallback) | Full (`SpeechRecognition` / `webkitSpeechRecognition` capability-checked) | Dedicated ES Module Web Worker (`pdfjs-dist`, `jszip`, `exceljs`) | Full IndexedDB v3 + `BroadcastChannel('linguamaster_sync_v8')` + `navigator.storage.estimate()` LRU | Full (`Cache-First` static + `Stale-While-Revalidate` `/data/packs/*` + `/offline.html`) |
| **Firefox (Desktop & Android)** | Supported via `speechSynthesis` + server `/api/tts` | **Unsupported natively** — capability probe hides/disables mic grader and surfaces `Listen & Self-Compare Phonetic Breakdown` | Supported (Module Worker) | Full IndexedDB v3 + `BroadcastChannel`; graceful guard if storage estimate absent | Full SW support (`SkipWaiting` update toast) |
| **Safari / iOS WebKit** | Handled via `onvoiceschanged` async listener + `0.65x`/`0.7x`/`1.0x` playback rate options | Limited/prompt-gated — denied mic permissions fall back cleanly to `Listen & Self-Compare` | Supported (`ArrayBuffer` slice copied safely for ExcelJS) | Private-browsing / restricted quota guarded with in-memory + `localStorage` fallback & clear notice | Supported (`apple-touch-icon.png`, `apple-mobile-web-app-capable`) |
| **AI Studio Preview / Sandboxed Iframe** | Supported | `requestFramePermissions: ["microphone"]` + `Permissions-Policy: microphone=(self)` | Supported (`worker-src 'self' blob:`) | `SameSite=None; Secure; Partitioned` cookies over HTTPS | SW gracefully skips registration on unsupported protocols |

---

## 2. Resolved Cross-Environment Edge Cases in V8
- Fixed `SharedArrayBuffer` / `ArrayBufferLike` TypeScript incompatibility in `src/workers/documentParser.worker.ts` by copying into a standard `Uint8Array` buffer for `workbook.xlsx.load()`.
- Replaced JSX/non-standard syntax risk in `public/sw.js` and added a Vitest `vm.Script` syntax & lifecycle test (`tests/v8ServerAndPwa.test.ts`).
- Guarded `BroadcastChannel`, `navigator.storage.estimate`, and `requestIdleCallback` behind `typeof ... !== 'undefined'` checks so Node/JSDOM SSR and older WebViews never throw `ReferenceError`.
