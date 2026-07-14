# Sidebar migration — repo split plan

**Status:** Planned  
**Branch being split:** `feat/RIAI-0000-sidebar-migration` (PR #783)  
**Target repos:** `312826_Framework` (Phase 1) → `312826_Canvas` cleanup (Phase 2)  
**Urgency:** PR #840 (riai-framework removal) lands on `dev` imminently — Phase 2 must follow within the same day.

---

## Why this split is needed

PR #783 was developed when `riai-framework/` still lived inside `312826_Canvas`. PR #840 removes that folder entirely and makes `312826_Framework` the authoritative home for `@riai/canvas-*` packages. If #783 merges to `dev` as-is, every `riai-framework/` change will conflict with #840's deletion and be lost.

The fix is to split #783 into two sequenced PRs — one per repo — before rebasing #783 onto the updated `dev`.

---

## File inventory: what goes where

### Framework PR — `312826_Framework`

All files under `riai-framework/` on the sidebar-migration branch map 1:1 to the Framework repo under `frontend/`. Strip the `riai-framework/` prefix and the path is identical.

#### `@riai/canvas-contracts` (`frontend/packages/shell-contracts/`)

| Canvas path (strip prefix) | Notes |
|---|---|
| `src/api/chat/index.ts` | New — `ChatEntry`, `CreateChatResponse` types |
| `src/api/favorites/index.ts` | New — `FavoriteEntry`, `FavoriteType` types |
| `src/api/index.ts` | New barrel |
| `src/api/project/index.ts` | New — `ProjectEntry` type |
| `src/auth.ts` | Updated |
| `src/config.ts` | Updated |
| `src/index.ts` | Updated — add new sidebar/api/tab exports |
| `src/plugin.ts` | Updated — `appearInSidebar`, `sidebarLabel`, `sidebarIcon`, `sidebarHref` on `PluginConfig` |
| `src/routes.ts` | New — `CHAT_ROUTES`, `PROJECT_ROUTES`, `FAVORITES_ROUTES` |
| `src/sidebar/adapter.ts` | New — `SidebarDataAdapter` interface (including `onChatRenamed`/`onChatDeleted` callbacks) |
| `src/sidebar/config.ts` | New — `SidebarConfig`, `SidebarSectionKey` |
| `src/sidebar/index.ts` | New barrel |
| `src/tab.ts` | New — `TabEntry` type |
| `package.json` | Updated — version bump |

#### `@riai/canvas-shell` (`frontend/packages/shell/`)

| Canvas path (strip prefix) | Notes |
|---|---|
| `src/api/index.ts` | New — API barrel |
| `src/api/routes.ts` | New — BFF route constants |
| `src/auth/adapters/OfflineDevelopmentAdapter.ts` | Updated |
| `src/branding/index.ts` | Updated |
| `src/components/LandingPage/CanvasLandingPage.tsx` | Updated |
| `src/components/Layout/Layout.tsx` | Updated — sidebar slot wired in |
| `src/components/Layout/Sidebar.tsx` | Updated |
| `src/components/Layout/SidebarNavItem.tsx` | Updated |
| `src/components/Layout/TabBarSection.tsx` | New |
| `src/components/Layout/index.ts` | Updated |
| `src/components/Layout/sidebar/ArchivedSection.tsx` | New |
| `src/components/Layout/sidebar/ChatItem.tsx` | New |
| `src/components/Layout/sidebar/FavoritesSection.tsx` | New |
| `src/components/Layout/sidebar/FederatedRemotesSection.tsx` | New |
| `src/components/Layout/sidebar/NavSection.tsx` | New |
| `src/components/Layout/sidebar/ProjectsSection.tsx` | New |
| `src/components/Layout/sidebar/RecentChatsSection.tsx` | New |
| `src/components/Layout/sidebar/SidebarContextMenu.tsx` | New |
| `src/components/index.ts` | Updated |
| `src/hooks/index.ts` | Updated |
| `src/hooks/useDeleteConfirmation.ts` | New — generic confirmation hook |
| `src/hooks/useDeleteConfirmation.test.ts` | New — 9 tests |
| `src/index.ts` | Updated — add sidebar/tabs public exports |
| `src/providers/CanvasProvider.tsx` | Updated — accepts `sidebar` prop |
| `src/providers/index.ts` | Updated |
| `src/router/index.ts` | Updated |
| `src/router/routes.tsx` | Updated |
| `src/services/index.ts` | Updated |
| `src/sidebar/SidebarDataContext.tsx` | New — `SidebarDataProvider`, `useSidebarData`, `useSidebarActions`, `useFederatedSidebar` |
| `src/sidebar/__tests__/selectors.test.ts` | New — 14 tests |
| `src/sidebar/__tests__/useFederatedSidebar.test.tsx` | New — 7 tests |
| `src/sidebar/__tests__/useSidebarActions.test.tsx` | New — 11 tests |
| `src/sidebar/__tests__/useSidebarData.test.tsx` | New — 9 tests |
| `src/sidebar/index.ts` | New barrel |
| `src/sidebar/selectors.ts` | New |
| `src/sidebar/useFederatedSidebar.ts` | New |
| `src/sidebar/useSidebarActions.ts` | New |
| `src/sidebar/useSidebarData.ts` | New |
| `src/tabs/index.ts` | New |
| `src/tabs/useTabManager.test.ts` | New — 8 tests |
| `src/tabs/useTabManager.ts` | New |
| `tsconfig.json` | Updated |
| `vite.config.ts` | Updated |
| `package.json` | Updated |

#### `@riai/canvas-ui` (`frontend/packages/ui/`)

| Canvas path (strip prefix) | Notes |
|---|---|
| `.storybook/main.ts` | Updated |
| `package.json` | Updated |
| `postcss.config.js` | Updated |
| `src/components/TabBar/TabBar.tsx` | New |
| `src/components/TabBar/TabBar.stories.tsx` | New |
| `src/components/TabBar/index.ts` | New |
| `src/components/TabBar/styles.css` | New |
| `src/icons/index.tsx` | Updated — `AlertTriangleIcon`, `ArchiveIcon` added |
| `src/index.ts` | Updated — add `TabBar`, `SidebarListItem`, `SidebarSection`, `Modal*` exports |
| `src/patterns/header-bar/HeaderBar.css` | Updated |
| `src/patterns/page-layout/PageLayout.tsx` | Updated |
| `src/patterns/sidebar/Sidebar.stories.tsx` | New |
| `src/patterns/sidebar/Sidebar.tsx` | Updated |
| `src/patterns/sidebar/SidebarListItem.tsx` | New |
| `src/patterns/sidebar/SidebarSection.tsx` | New |
| `src/patterns/sidebar/index.ts` | Updated |
| `src/patterns/sidebar/styles.css` | Updated |
| `src/primitives/modal/modal.css` | New — **fix hardcoded `rgba(52, 64, 84, 0.6)` → CSS var before merging** |
| `src/primitives/modal/modal.stories.tsx` | New |
| `src/primitives/modal/modal.test.tsx` | New — 12 tests |
| `src/primitives/modal/modal.tsx` | New |
| `src/styles/globals.css` | Updated |
| `src/vite-env.d.ts` | Updated |

**Do NOT port:** `src/patterns/sidebar/sidebar-parity-plan.md` — planning doc that was committed into package source by mistake. Delete it from the Canvas branch too.

#### Framework tooling & docs (`frontend/`)

| Canvas path | Framework path | Notes |
|---|---|---|
| `riai-framework/AGENTS.md` | `frontend/AGENTS.md` | Updated |
| `riai-framework/docs/packages/shell.md` | `frontend/docs/packages/shell.md` | Updated |
| `riai-framework/docs/packages/ui.md` | `frontend/docs/packages/ui.md` | Updated |
| `riai-framework/docs/shell-feature-pattern.md` | `frontend/docs/shell-feature-pattern.md` | New |
| `riai-framework/docs/shell-services.md` | `frontend/docs/shell-services.md` | Updated |
| `riai-framework/packages/cli/src/index.ts` | `frontend/packages/cli/src/index.ts` | Updated |
| `riai-framework/packages/create-app/src/index.ts` | `frontend/packages/create-app/src/index.ts` | Updated |
| `riai-framework/packages/create-app/templates/public/images/*` | same under `frontend/` | New assets |
| `riai-framework/packages/plugins/hello-world-plugin/src/index.tsx` | same under `frontend/` | Updated |
| `riai-framework/packages/plugins/kitchen-sink-plugin/src/index.tsx` | same under `frontend/` | Updated |
| `riai-framework/tests/cli/scaffold.test.ts` | `frontend/tests/cli/scaffold.test.ts` | Updated |
| `riai-framework/pnpm-lock.yaml` | `frontend/pnpm-lock.yaml` | Regenerate rather than copy |

---

### Canvas PR — `312826_Canvas` (cleaned `feat/RIAI-0000-sidebar-migration`)

Everything in `construct-ui/`, `web/`, and `spec/` stays in Canvas. No riai-framework files remain.

#### `construct-ui/` — all changes stay as-is

| File | Notes |
|---|---|
| `src/App.tsx` | Stays — chatSyncStore wiring |
| `src/components/AppHeader.tsx` | Stays |
| `src/components/AppLayout.tsx` | Stays |
| `src/components/AppSidebar.tsx` | Stays — RIAI product sidebar composition |
| `src/components/AppTabBar.tsx` | Stays — chatSyncStore subscription |
| `src/plugins/index.ts` | Stays |
| `src/shared/stores/chatSyncStore.ts` | Stays — correct Phase 1 store location |
| `src/shared/stores/index.ts` | Stays |
| `src/sidebar/CollabChatsSection.tsx` | Stays |
| `src/sidebar/RiaiSidebarAdapter.ts` | Stays |
| `src/sidebar/ServiceNowChatsSection.tsx` | Stays |
| `src/sidebar/__tests__/selectors.test.ts` | Stays |
| `src/sidebar/selectors.ts` | Stays |
| `src/plugins/index.ts` | Stays |
| `packages/canvas/*` | Stays |
| `packages/dashboard/*` | Stays |
| `packages/legacy/*` | Stays |
| `docs/MIGRATION.md` | Stays |
| `docs/customising-the-shell.md` | Stays |
| `tsconfig.json` | Stays |
| `package.json` | Stays (but CLI script path changes — see below) |

#### `vite.config.ts` — path aliases must change

The three framework aliases currently point into the removed `riai-framework/` folder. After the split they must point into the sibling `312826_Framework` repo.

```diff
- "@riai/canvas-contracts": resolve(__dirname, "../riai-framework/packages/shell-contracts/src/index.ts"),
- "@riai/canvas-shell":     resolve(__dirname, "../riai-framework/packages/shell/src/index.ts"),
- "@riai/canvas-ui":        resolve(__dirname, "../riai-framework/packages/ui/src/index.ts"),
- "@riai/canvas-federation/runtime": resolve(__dirname, "../riai-framework/packages/federation/src/runtime.ts"),
+ "@riai/canvas-contracts": resolve(__dirname, "../../312826_Framework/frontend/packages/shell-contracts/src/index.ts"),
+ "@riai/canvas-shell":     resolve(__dirname, "../../312826_Framework/frontend/packages/shell/src/index.ts"),
+ "@riai/canvas-ui":        resolve(__dirname, "../../312826_Framework/frontend/packages/ui/src/index.ts"),
+ "@riai/canvas-federation/runtime": resolve(__dirname, "../../312826_Framework/frontend/packages/federation/src/runtime.ts"),
```

Also update the `bundleBuckets()` classifier:

```diff
- id.includes("/riai-framework/packages/")
+ id.includes("/312826_Framework/frontend/packages/")
```

#### `package.json` — CLI script path changes

```diff
- "canvas": "tsx ../riai-framework/packages/cli/src/index.ts",
+ "canvas": "tsx ../../312826_Framework/frontend/packages/cli/src/index.ts",
```

#### `tsconfig.json` — `paths` must mirror vite aliases

TypeScript's `paths` block uses the same `../riai-framework/...` roots. All entries need the same update:

```diff
  "paths": {
-   "@riai/canvas-contracts/api/chat":      ["../riai-framework/packages/shell-contracts/src/api/chat/index.ts"],
-   "@riai/canvas-contracts/api/project":   ["../riai-framework/packages/shell-contracts/src/api/project/index.ts"],
-   "@riai/canvas-contracts/api/favorites": ["../riai-framework/packages/shell-contracts/src/api/favorites/index.ts"],
-   "@riai/canvas-contracts/sidebar":       ["../riai-framework/packages/shell-contracts/src/sidebar/index.ts"],
-   "@riai/canvas-contracts":               ["../riai-framework/packages/shell-contracts/src/index.ts"],
-   "@riai/canvas-shell/sidebar":           ["../riai-framework/packages/shell/src/sidebar/index.ts"],
-   "@riai/canvas-shell":                   ["../riai-framework/packages/shell/src/index.ts"],
-   "@riai/canvas-ui":                      ["../riai-framework/packages/ui/src/index.ts"],
+   "@riai/canvas-contracts/api/chat":      ["../../312826_Framework/frontend/packages/shell-contracts/src/api/chat/index.ts"],
+   "@riai/canvas-contracts/api/project":   ["../../312826_Framework/frontend/packages/shell-contracts/src/api/project/index.ts"],
+   "@riai/canvas-contracts/api/favorites": ["../../312826_Framework/frontend/packages/shell-contracts/src/api/favorites/index.ts"],
+   "@riai/canvas-contracts/sidebar":       ["../../312826_Framework/frontend/packages/shell-contracts/src/sidebar/index.ts"],
+   "@riai/canvas-contracts":               ["../../312826_Framework/frontend/packages/shell-contracts/src/index.ts"],
+   "@riai/canvas-shell/sidebar":           ["../../312826_Framework/frontend/packages/shell/src/sidebar/index.ts"],
+   "@riai/canvas-shell":                   ["../../312826_Framework/frontend/packages/shell/src/index.ts"],
+   "@riai/canvas-ui":                      ["../../312826_Framework/frontend/packages/ui/src/index.ts"],
    "@reinvention-ai/canvas-core":  ["../web/library/index.ts"],
    "@reinvention-ai/canvas-core/*":["../web/library/*"],
    "@/*":                          ["../web/src/*"]
  }
```

#### `web/` — all changes stay

| File | Notes |
|---|---|
| `src/components/AppShell.tsx` | Stays — `LegacyChromeContext` wiring |
| `src/components/Layout.tsx` | Stays |
| `src/components/dashboard/DashboardGallery.tsx` | Stays |
| `src/contexts/LegacyChromeContext.tsx` | Stays — new context enabling `hideLegacyChrome` |

#### `spec/` — all stay in Canvas

All files under `spec/sidebar-migration/` and `spec/shell-chrome-migration/` stay in Canvas.

---

## Execution sequence

```
Step 1 ── Framework PR (312826_Framework)
          Branch: feat/sidebar-migration
          Base: dev
          Port all riai-framework/ changes listed above.
          Fix modal.css rgba hardcode.
          Do NOT include sidebar-parity-plan.md.
          Run: pnpm typecheck && pnpm test:coverage
          ↓ Merge when green

Step 2 ── Canvas cleanup (312826_Canvas, feat/RIAI-0000-sidebar-migration)
          a. git rm -r riai-framework/   (remove everything riai-framework/ added by this branch)
          b. Update vite.config.ts aliases → 312826_Framework paths (diff above)
          c. Update package.json CLI script path
          d. Delete sidebar-parity-plan.md if still present
          e. Run: pnpm typecheck && pnpm test
          ↓ Open as updated PR #783

Step 3 ── Rebase #783 onto new dev (after #840 has merged)
          git rebase origin/dev
          Conflicts expected: pnpm-workspace.yaml, pnpm-lock.yaml, possibly construct-ui/vite.config.ts
          resolve: keep the Framework alias paths from Step 2; accept dev's riai-framework removal
          ↓ Force-push to feat/RIAI-0000-sidebar-migration
          ↓ PR #783 is now a clean construct-ui + web + spec PR only
```

---

## Known risk: developer machine path dependency

The `vite.config.ts` path aliases assume `312826_Framework` is a sibling directory to `312826_Canvas` on every developer's machine. This is the same assumption that existed for `riai-framework/` (it was a sibling folder within `312826_Canvas/`).

This needs to be called out in the PR description and `construct-ui/README.md` — anyone cloning `312826_Canvas` must also clone `312826_Framework` at the same parent path. CI handles this via a `git clone` step in the pipeline; confirm the `build-construct-ui.yml` workflow has (or gets) that step when #840 merges.

---

## What does NOT need to change

- `construct-ui` does not gain npm dependencies on `@riai/canvas-*` — the source alias approach continues. The `package.json` comment block that explains this stays verbatim.
- `pnpm-workspace.yaml` at Canvas root: the `riai-framework` workspace member removal is handled by #840. #783 (Canvas cleanup) just needs to not re-add it.
- `tsconfig.json` paths in `construct-ui/tsconfig.json` — check if it mirrors the vite aliases. If it has `paths` for `@riai/canvas-*`, update those to match the new `312826_Framework` paths.
