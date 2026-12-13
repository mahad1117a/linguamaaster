# LinguaMaster V8 Performance & Bundle Audit

**Build Tool:** Vite `8.4.2` (`vite build`)
**Measured Build Duration:** `2.33s` (1,707 modules transformed)

---

## 1. Initial Boot Bundle Comparison (Measured Pre-V8 vs V8)

| Asset Category | V7 Baseline | V8 Measured (`npm run build`) | Delta / Budget Status |
|---|---|---|---|
| **Entry HTML (`dist/index.html`)** | `2.33 kB` | `2.33 kB` (`0.93 kB` gzip) | Cached `no-cache` |
| **App Entry Chunk (`index-*.js`)** | `1,563.86 kB` (`503.74 kB` gzip) | `136.42 kB` (`32.51 kB` gzip) | **-93.5% gzip** |
| **UI Icon Chunk (`vendor-ui-*.js`)** | *(bundled in monolith)* | `14.57 kB` (`5.27 kB` gzip) | Isolated icon vendor chunk |
| **React 19 Runtime (`vendor-react-*.js`)** | *(bundled in monolith)* | `425.28 kB` (`129.40 kB` gzip) | Cache-immutable 1-year vendor chunk |
| **Rolldown Runtime (`rolldown-runtime-*.js`)** | — | `1.16 kB` (`0.64 kB` gzip) | Module loader overhead |
| **Total Initial Boot JS (App + React + UI)** | `1,563.86 kB` (`503.74 kB` gzip) | `577.43 kB` (`167.82 kB` gzip) | **-66.7% total gzip** *(App+UI shell `37.78 kB` gzip; React 19.0.1 runtime accounts for `129.40 kB` gzip, `17.82 kB` above `150 kB` all-in target)* |
| **Initial CSS (`index-*.css`)** | `69.43 kB` (`10.84 kB` gzip) | `76.26 kB` (`11.91 kB` gzip) | **Within `<= 35 kB` CSS budget** (`34%` of limit) |

*(Note: Core Web Vitals field numbers—FCP, LCP, INP, CLS—were not executed against a headless Chromium Lighthouse instance in this CLI sandbox; instead, bundle weights, lazy chunk isolation, and list virtualization are verified via production Vite build artifacts and Vitest DOM benchmarks.)*

---

## 2. Lazy-Loaded Chunks Isolated Off Initial Boot

| Chunk | Raw Size | Gzipped | Trigger Condition |
|---|---|---|---|
| `DocumentLabView-*.js` | `33.98 kB` | `9.05 kB` | User opens Document Lab tab |
| `doc-parsers-*.js` | `95.90 kB` | `28.46 kB` | Document Lab client fallback/helpers |
| `documentParser.worker-*.js` | `1,419.98 kB` | *(Worker JS)* | Spawns off main thread only upon file parse |
| `LearnWorkspace-*.js` | `115.26 kB` | `23.63 kB` | Opens Learn / Grammar / Speaking tabs (idle prefetched) |
| `VocabularyAndRevisionView-*.js` | `103.00 kB` | `18.80 kB` | Opens Vocabulary / SM-2 Revision tab (idle prefetched when due cards > 0) |
| `PracticeCenterView-*.js` | `42.39 kB` | `10.00 kB` | Opens Practice & Testing Center |
| `ProfileAndExportView-*.js` | `33.63 kB` | `6.72 kB` | Opens Profile & Backup |
| `lang-data-*` chunks | `46.63 kB`–`218.61 kB` | `19.54 kB`–`76.85 kB` | Loaded per active language |
| `/public/data/packs/{lang}/{a1..b2}.json` | **60 JSON files** | Served gzip/br | On-demand CEFR pack fetch + IndexedDB LRU cache |

---

## 3. Runtime Performance Engineering

- **Brotli & Gzip Express Compression (`server.ts`):** Compresses static JS/CSS/JSON/SVG/manifest payloads with `zlib.brotliCompressSync` (quality 5) / `zlib.gzipSync` (level 6) and sets `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`.
- **Vocabulary Grid Windowing (`VocabularyAndRevisionView.tsx`):** Custom viewport-windowed virtualization (`useWindowVirtualGrid`) caps rendered DOM cards during A1–B2 browsing, eliminating scroll lag on 2,300-word datasets.
- **Debounced Search & Write Coalescing:** `150ms` search debouncing + `300ms` IndexedDB `WriteQueueManager` coalescing prevent main-thread write thrashing during rapid SM-2 ratings.
- **Note for Future Build Polish:** `DashboardView.tsx` currently statically imports `src/data/asyncCurriculumLoader.ts` (`[INEFFECTIVE_DYNAMIC_IMPORT]` warning from Vite); converting that import to dynamic or inline-lightweight summary lookup would remove that warning in a minor cleanup.
