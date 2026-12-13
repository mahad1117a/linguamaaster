# LinguaMaster V8 Mobile UX & Responsive Audit

**Design Architecture:** Mobile-First Responsive (`320px`–`1280px+`)
**Verified Breakpoints & Layout Mechanisms (Audited in JSX/CSS & JSDOM Tests):**

---

## 1. Navigation & Ergonomics
- **One-Handed Bottom Navigation (`< 768px` / `md:hidden`):** Sticky bottom bar (`Dashboard`, `Learn`, `Revise`, `Vocab`, `More`) in `src/App.tsx` with `pb-[env(safe-area-inset-bottom)]` safe-area inset handling and main container bottom clearance (`pb-24 md:pb-12`).
- **Minimum 44px Touch Targets (`WCAG 2.5.5` / `tests/v8Upgrades.test.tsx`):** Verified interactive controls (`QuickJumpModal`, `VocabularyAndRevisionView` Flashcards / Reveal / Rating `min-h-[48px]`, `LearnWorkspace`, `DashboardView`) use `min-h-[44px]` and `min-w-[44px]` classes on mobile viewports.
- **Keyboard & Viewport Height Safety:** Modals (`QuickJumpModal`, `MobileInstallModal`) use `max-h-[90dvh]` / `100dvh`-aware containers so Android Chrome on-screen keyboards do not trap or obscure inputs.

## 2. Mobile Dashboard & Learning Workflows
- **Dashboard Summary & Metrics Grid:** Top compact strip displays active language flag/selector, CEFR badge, streak counter, and goal ring; metrics arrange cleanly in a 2x2 mobile grid (`grid-cols-2 lg:grid-cols-4`) above quick-action shortcuts.
- **RTL & Bilingual Parity (`dir="rtl"` / `lang="ur"`):** Verified in `tests/v8Upgrades.test.tsx` and `tests/curriculumAndRtl.test.ts` — Grammar Academy toggles cleanly between `English`, `اردو (RTL)`, and `Side-by-Side`, applying `dir="rtl"` and `lang="ur"` strictly on Urdu/Arabic containers using CSS logical alignment.
- **Document Lab Mobile Progress & Cancel:** Offloaded Web Worker extraction displays non-blocking stage progress bar (`validating` -> `extracting` -> `indexing`) and an accessible `Cancel` action button.
