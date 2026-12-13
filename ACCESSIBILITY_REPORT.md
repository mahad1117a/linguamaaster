# LinguaMaster V8 Accessibility (WCAG 2.1 AA) Report

**Verification Method:** Automated React Testing Library role/landmark/keyboard assertions (`tests/v8Upgrades.test.tsx`, `tests/uiWorkspaces.test.tsx`) + JSX/CSS semantic audit. *(Note: `axe-core` CLI browser scan was not run separately in this headless CLI environment.)*

---

## 1. Semantic Structure & Landmarks
- **Primary Landmarks (`src/App.tsx`):** Single `<header>`, top & mobile `<nav>` landmarks, `<main>` workspace container, and `<footer>`.
- **Heading Hierarchy (`h1 -> h2 -> h3`):** Added accessible `<h1>` landmarks across all views (`DashboardView`, `LearnWorkspace`, `VocabularyAndRevisionView`, `PracticeCenterView`, `DocumentLabView`, `ProfileAndExportView`), verified programmatically via `document.querySelector('h1')` assertions in `tests/v8Upgrades.test.tsx`.

## 2. Keyboard Navigation & Modal Focus Management
- **QuickJumpModal (`src/components/QuickJumpModal.tsx`):** Verified `role="dialog"`, `aria-modal="true"`, `Tab`/`Shift+Tab` focus trapping across dialog controls, and `Escape` dismissal (`tests/v8Upgrades.test.tsx` test #6).
- **SM-2 Flashcards (`src/components/VocabularyAndRevisionView.tsx`):** Full keyboard operability verified in `tests/v8Upgrades.test.tsx` test #4:
  - `Space`: flips card (`Reveal Meaning & Example (Space)`)
  - `1` (`Forgot [1]`), `2` (`Hard [2]`), `3` (`Good [3]`), `4` (`Easy [4]`): rates recall accuracy without mouse interaction.
- **Reduced Motion (`src/index.css`):** Honors `@media (prefers-reduced-motion: reduce)` by disabling/minimizing transition durations.

## 3. Multilingual Script & RTL Isolation
- **Explicit `lang` & `dir` Attributes:** Urdu explanations (`lang="ur"`, `dir="rtl"`, Nastaliq font stack) and Arabic script cards remain isolated inside dedicated RTL containers without inverting surrounding English LTR controls or Chrome navigation.
- **Touch Target Sizing:** Interactive controls meet `>= 44px` minimum height/width on mobile breakpoints (`min-h-[44px]`, `min-h-[48px]`).
