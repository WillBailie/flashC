# Home redesign — implementation and verification note

**Date:** 20 December 2026
**Brief:** [`docs/handoffs/2026-12-20-home-redesign-implementation.md`](../handoffs/2026-12-20-home-redesign-implementation.md)

## What changed

- Replaced the hero/ring/mode cards/stat pills/activity dashboard with the three-layer
  home: compact brand header, one Today card, optional **A little extra**, and **Your practice**.
- Split the old all-in-one `MandarinTodayCard` into focused components under
  `src/components/home/`:
  - `HomeHeader` — wordmark + conditional streak chip.
  - `HomeTodayCard` — setup, lesson, return, review and done; real goal progress only for lesson;
    done proof rows and next-return line; one primary `Button` plus the quiet adjust link.
  - `HomePlanSheet` — every real alternative routed by kind, guarded return rows, gated
    short-lesson row, edit goal/time row, empty note on Done, backdrop/Close/Android back.
  - `HomeExtraPractice` — Daily stretch with existing `AudioButton`, plus the actual matching
    scenario row (no fabricated turn counts).
  - `HomePracticeSection` — Daily review, Freeflow (with zero-card → Decks path), can-do path
    footer, reviewed-today footnote, and an optional legacy Daily Words slot.
  - `HomeLegacyDailyWords` — existing legacy Daily Words states, rendered inside the practice
    card only for setup/legacy (never beside an active Mandarin plan).
  - `HomeSectionHeader` — shared section label/hint.
- `HomeScreen` remains the orchestrator: planner, stats, focus reload, pull-to-refresh, Freeflow
  modal, template picker, Daily Words review, deck picker and new-deck modal are preserved.
- Added a `planLoaded` gate (and `statsLoaded`) so legacy Daily Words never flashes beneath a
  loading Mandarin plan. A planner failure falls back to practice/library + legacy Daily Words.
- Added Home strings to both `en.json` and `zh.json` (including the Phase 3B additions in the
  current worktree left untouched).

## Decisions

- **Tokens:** added semantic `primaryStrong` (`#B75132` light, `#00E5A0` dark),
  `secondaryStrong`, `warningStrong`, `textMuted`, `textFaint`; `spacing.page = 16`;
  `borderRadius.xxl = 28`. Light values meet AA contrast on surfaces; dark values are lifted from
  the existing dim `textSecondary`.
- **Button:** additive `icon` and `tone="strong"` props; existing variants/defaults unchanged.
  Home uses `size="lg"`, `tone="strong"` and a trailing icon.
- **Sheet implementation:** a focused `HomePlanSheet` uses React Native's `Modal` (full-screen,
  above the tab bar) with Reanimated open/close and safe-area bottom padding. The shared `Modal`
  was left unchanged for existing consumers.
- **Setup:** Today invitation shows the setup CTA only (no adjust link because there is no plan
  to adjust); practice stays reachable below; extra practice is hidden; legacy Daily Words lives
  inside the practice card.
- **Review duplicate rule:** when the planner chose `review` and `newToday === 0` and no other
  due cards exist outside the Mandarin pack, the generic `Daily review` row is hidden. If new
  cards or other due decks exist, the row is kept and labelled `More to review in your library`.
- **Zero cards:** Freeflow is not a dead end; it shows the honest add-cards message, its side
  text becomes `Decks`, and pressing it opens the Decks tab.
- **Truthfulness:** goal strips appear only on `lesson` (using `completedLessons/totalLessons`);
  `return`/`review`/`done` have no numeric goal bar. Done keeps `plan.reason` and all three proof
  groups. No counts are hardcoded.
- **Reverse mode:** the old Home header toggle was removed with the old dashboard; the setting
  remains available on Deck Detail and Home still reads it when opening Daily review/Freeflow.
- **Icons:** the brief's suggested `headphones-outline` is not a glyph in the installed
  Ionicons set; `headset-outline` is used instead.
- **Fonts:** no new font weights were added; headings use the loaded Playfair Display (dark:
  Space Grotesk), eyebrows use the existing numeric family, and body/UI uses the system font.

## Verification

- `npx tsc --noEmit` — pass.
- `npx jest --passWithNoTests --runInBand` — **56 suites / 469 tests passed**
  (baseline was 53 suites / 441 tests).
  - New: `HomeTodayCard`, `HomePlanSheet`, `HomeExtraPractice`, `HomePracticeSection` tests;
    updated `HomeScreen` integration tests for the new home, setup/legacy/failure cases and the
    review duplicate rule. Removed the superseded `MandarinTodayCard` test (its assertions were
    ported to the new components).
- **Android emulator smoke** (`emulator-5554`, debug build + Metro; 1080×2220 @ 480dpi = 360dp):
  - all five planner shapes — `lesson`, `return`, `review`, `done`, `setup` — rendered from real
    planner/stats data in **light and dark**;
  - lesson also checked at ~390dp width (density 443) including the adjust sheet;
  - checked `Adjust today’s plan` sheet (short-lesson row when `fallbackMinutes = 5`, edit row,
    close button, backdrop close, Android back, sheet overlay above tab bar, outer scroll locked);
  - Daily stretch audio button toggled to `Pause audio`; matched scenario opened the actual
    `No tea today` Scenario screen;
  - Freeflow count modal opened and cancelled; Daily review opened `Practice · Daily Review: All
    Decks`; can-do path opened `CanDoPath`;
  - review state hid the duplicate generic Daily review row; setup state showed the setup card,
    practice tools and legacy Daily Words in the practice card;
  - Chinese (`appLanguage: zh`) lesson state checked for wrapping/layout.
  - After the smoke run the emulator was restored to its previous release APK and baseline app
    data (the smoke build was a temporary dev build).
