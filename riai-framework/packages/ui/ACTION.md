# ACTION: Header Bar Refactor with UntitledUI

**Goal:** Rebuild the `HeaderBar` component in `canvas-ui` using UntitledUI primitives,
then update the shell to consume it properly.

**Status:** ✅ Header Complete | 🔜 Sidebar Next (Monday)

---

## Context

- **Current state:** `HeaderBar` is a simple slotted component (left/center/right) with
  custom CSS. Story is broken. Uses legacy CSS variables.
- **Target state:** Clean UUI-based header that matches Figma, with proper stories + tests.
- **UUI available:** Icons (`@untitledui/icons`), Tailwind v4 tokens, primitives (Dropdown, etc.)
- **Shell integration:** `Header.tsx` in shell composes `HeaderBar` via `HeaderBrand` + `HeaderActions`

---

## Phase 1: Rebuild HeaderBar in canvas-ui

### 1.1 Clean up and rebuild HeaderBar component

- [x] Review Figma design for header structure
- [x] Replace `HeaderBar.css` approach with Tailwind + UUI tokens
- [x] Keep the slotted architecture (left/center/right) — it's a good pattern
- [x] Use `@untitledui/icons` for any icons (in stories)
- [x] Ensure proper light/dark mode support via CSS variables
- [x] Add `showBrandStripe` prop for brand gradient toggle
- [x] Tests updated and passing (11 tests)
- [x] TypeScript clean

### 1.2 Update supporting components

- [x] `LogoImage.tsx` — reviewed, fine as-is (presentational, uses img() helper)
- [x] `ThemeToggleButton.tsx` — updated to use UUI `Sun`/`Moon01` icons + Tailwind
- [x] `NotificationBell.tsx` — updated to use UUI `Bell01` icon + Tailwind badge
- [x] `SupportIcon.tsx` — updated to use UUI `HelpCircle` icon
- [x] `SettingsButton.tsx` (new) — created with UUI `Settings01` icon
- [x] All components exported from index.ts

### 1.3 Fix and expand stories

- [x] Fixed `HeaderBar.stories.tsx` — now has proper UUI icons and Tailwind
- [x] Added story: "Default" — minimal header with logo
- [x] Added story: "With Actions" — logo + support + settings + notifications (matches Figma)
- [x] Added story: "With Center" — breadcrumbs in center slot
- [x] Added story: "NoBrandStripe" — header without gradient
- [x] Added story: "Empty" — baseline
- [x] Created `HeaderActions.stories.tsx` — stories for all action buttons
  - ThemeToggleButton (light, dark, interactive)
  - NotificationBell (no badge, with badge, 9+, disabled)
  - SettingsButton
  - SupportIcon (default, sizes)
  - AllActions (combined)

### 1.4 Tests

- [x] Update `HeaderBar.test.tsx` for new implementation (done in 1.1, 11 tests)
- [x] All 82 tests pass in ui package
- [ ] Add tests for new action button components (optional, covered by shell integration)

---

## Phase 2: Update Shell to use new Header

### 2.1 Shell Header composition

- [x] Update `HeaderActions.tsx` to use new UUI-based icon buttons
- [x] Updated SupportLink to use Tailwind classes (replaced `canvas-header-link`)
- [x] Exported `cx` utility from canvas-ui for shell to use
- [x] Verify `HeaderBrand.tsx` works with new HeaderBar — no changes needed
- [x] TypeScript clean (both ui + shell packages)
- [x] All 82 tests pass

### 2.2 Verify in Storybook + running shell

- [x] Run shell dev server, confirm header renders correctly
- [x] Compare against Figma design
- [ ] Test light/dark mode toggle still works

---

## Phase 3: Cleanup

- [x] Remove any dead CSS/code from old implementation
  - [x] Deleted `HeaderBar.css` — no longer imported (HeaderBar.tsx uses Tailwind)
  - [~] `Avatar.tsx` + `Avatar.stories.tsx` — LEGACY but kept (Sidebar still imports it; migrate during Phase 4)
  - [~] `HeroBackground.tsx` — LEGACY styles but kept (used by PageLayout)
- [ ] Update `legacy-bridge.css` — remove any header-specific aliases no longer needed
- [ ] Document component API in JSDoc/comments
- [ ] Delete this ACTION.md when complete

---

## Phase 4: Sidebar Implementation ✅

Following the same pattern as Header — rebuild with UntitledUI + Tailwind, then integrate in shell.

### 4.1 Review existing sidebar structure

- [x] Audit `packages/ui/src/patterns/sidebar/` — identify components and current approach
- [x] Check Figma for sidebar design spec (sections, icons, collapsed state)
- [x] Identify which UUI icons are needed (`ChevronLeft` for collapse toggle)

### 4.2 Rebuild Sidebar in canvas-ui

- [x] Update main `Sidebar.tsx` to use Tailwind classes (like HeaderBar)
- [x] Keep slotted/composable architecture (nav slot, children slot, user footer)
- [x] Collapsed/expanded toggle with localStorage persistence
- [x] Used `group/sidebar` + `group-data-[collapsed=true]` pattern for nav items
- [x] Support active state styling (brand gradient on icon)
- [x] Light/dark mode works via UUI tokens

### 4.3 Stories & Tests

- [x] Updated `Sidebar.stories.tsx` with Tailwind-based NavItem
- [x] Updated tests to use `data-collapsed` attribute instead of CSS classes
- [x] All 23 sidebar tests pass

### 4.4 Shell integration

- [x] Updated `SidebarNavItem.tsx` to use Tailwind + `cx()` utility
- [x] TypeScript clean, all 152 shell tests pass

### 4.5 Cleanup

- [x] Deleted `patterns/sidebar/styles.css` (280 lines)
- [x] Deleted `patterns/header-bar/Avatar.tsx` + `Avatar.stories.tsx` (no longer used)

### Key learnings from Header (apply to Sidebar):

1. **`@source ".."`** in globals.css — ensures Tailwind scans canvas-ui components ✅
2. **Use `cx()` utility** from canvas-ui for className merging
3. **UUI icons** from `@untitledui/icons` (e.g., `Home01`, `Folder`, `Settings01`)
4. **Tailwind v4 tokens** — `bg-bg-primary`, `text-text-secondary`, etc.
5. **Test in shell dev server** — not just Storybook

---

## Files to touch

**canvas-ui (packages/ui):**

```
src/patterns/header-bar/
  HeaderBar.tsx         — main refactor
  HeaderBar.css         — likely delete, replace with Tailwind
  HeaderBar.stories.tsx — fix + expand
  HeaderBar.test.tsx    — update
  ThemeToggleButton.tsx — update styling
  NotificationBell.tsx  — update styling
  SupportIcon.tsx       — update styling
  LogoImage.tsx         — review (may be fine)
```

**shell (packages/shell):**

```
src/components/Layout/
  Header.tsx        — should need minimal changes (composes HeaderBar)
  HeaderActions.tsx — may need updates if icon components change
  HeaderBrand.tsx   — should be fine
```

---

## Notes

- **Don't overcomplicate:** HeaderBar's slotted approach is good. We're upgrading the
  styling/tokens, not fundamentally changing the architecture.
- **UUI pattern:** Use `@untitledui/icons` + Tailwind classes with UUI tokens (see
  `metrics.tsx` for reference).
- **Figma reference:** Header shows: Logo (left) | Support link + Settings cog + Notifications bell (right)

---

## Progress Log

| Date       | What                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-06-26 | Created action plan                                                                                                                                                                  |
| 2026-06-26 | **1.1 COMPLETE** — Rebuilt HeaderBar with Tailwind + UUI tokens, added showBrandStripe prop, updated stories with UUI icons, tests passing (11), TypeScript clean, shell compiles    |
| 2026-06-26 | **1.2 COMPLETE** — Updated ThemeToggleButton, NotificationBell, SupportIcon with UUI icons + Tailwind. Created new SettingsButton. All exported from index.ts                        |
| 2026-06-26 | **1.3 COMPLETE** — HeaderBar.stories.tsx fixed with 5 stories. Created HeaderActions.stories.tsx with 12 stories for all action components                                           |
| 2026-06-26 | Fixed missing `--color-brand-500` in accenture/light.css                                                                                                                             |
| 2026-06-26 | **2.1 COMPLETE** — Updated shell HeaderActions.tsx to use Tailwind. Exported `cx` from canvas-ui. TypeScript clean, all 82 tests pass                                                |
| 2026-06-26 | **🔑 CRITICAL FIX** — Added `@source ".."` to globals.css so Tailwind v4 scans canvas-ui components. Documented in `docs/TAILWIND-V4-SOURCE-SCANNING.md`                             |
| 2026-06-26 | **2.2 COMPLETE** — Shell dev server renders header correctly with all Tailwind utilities. Switched from @tailwindcss/postcss to @tailwindcss/vite                                    |
| 2026-06-29 | **Phase 3 Cleanup** — Deleted `HeaderBar.css` (dead code). Identified `Avatar.tsx` + `HeroBackground.tsx` as legacy but still used (deferred to Phase 4)                             |
| 2026-06-29 | **Phase 4 COMPLETE** — Rebuilt Sidebar with Tailwind + UUI. Deleted `styles.css` (280 lines). Updated tests to use `data-collapsed` attribute. Shell `SidebarNavItem` uses Tailwind. |
| 2026-06-29 | **Cleanup** — Deleted legacy `header-bar/Avatar.tsx` + stories (no longer imported). All 152 tests pass.                                                                             |
