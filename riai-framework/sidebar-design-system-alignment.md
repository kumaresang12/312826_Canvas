# Sidebar — Design System Rebuild Spec

**Branch:** `feat/RIAI-0000-sidebar-migration`
**Audience:** Handover to developer using Figma MCP to rebuild the sidebar visual layer with Untitled UI
**Status:** Phase 1 (architecture + data layer) complete. Phase 2 (visual rebuild) is this spec.

---

## What was built on this branch

The sidebar migration moved a 2947-line `Sidebar.tsx` from the legacy `web/` app into the framework/shell architecture using a strict layered model. All the data wiring, headless hooks, and section component logic is done and tested. The **visual layer is what needs rebuilding** now that the `dev` branch has landed Untitled UI Pro, a new theme system, and a full primitive component library.

The stack, from bottom to top:

```
@riai/canvas-contracts       — data types only (ChatEntry, ProjectEntry, SidebarDataAdapter)
@riai/canvas-shell/sidebar   — headless hooks + data context (NO UI at all)
@riai/canvas-ui              — VISUAL LAYER ← THIS IS WHAT GETS REBUILT
@riai/canvas-shell           — section components that compose ui + hooks
construct-ui                 — RIAI product wiring (adapter, nav items, section assembly)
```

---

## The design system context (what `dev` branch landed)

The `dev` branch (`feat/RIAI-0000-rearch-design-system-clean`) introduced:

- **`@riai/canvas-ui/src/primitives/`** — ~50 Untitled UI Pro components: `Button`, `Avatar`, `Badge`, `Alert`, `Tooltip`, `Toggle`, `TextField`, `Checkbox`, `RadioGroup`, `Dropdown`, `FeaturedIcon`
- **3-layer CSS token cascade:**
  1. `styles/base/neutral-palette.css` — raw colour ramps (`--color-neutral-*`, `--color-brand-*`, `--color-error-*`, etc.)
  2. `styles/base/semantic-light.css` + `semantic-dark.css` — intent-named tokens (`--color-bg-primary`, `--color-fg-tertiary`, `--color-border-secondary`, etc.)
  3. `styles/legacy-bridge.css` — temporary aliases for old code; shrinks to zero as components migrate
- **ThemeProvider** — sets `data-theme` + `data-mode` attrs on `<html>`; CSS cascade does everything (no JS token injection)
- **Brand palettes** — `styles/themes/reinvention/light.css` and `styles/themes/accenture/light.css` define `--color-brand-*` values; everything else inherits from the semantic layer
- **`@riai/canvas-ui/tailwind-theme`** — exports the raw Tailwind `@theme` block for consumers to author `bg-brand-600` style utilities

**The key instruction for new code:** use semantic token names directly (`--color-bg-primary`, `--color-fg-tertiary`, `--color-text-secondary`), Tailwind utilities for layout, and Untitled UI primitives for interactive controls. Do not use `legacy-bridge.css` names in new code — the bridge is one-way and shrinks over time.

---

## Layer 1: What to REBUILD — `@riai/canvas-ui` sidebar components

These are the three presentational components plus their CSS. They currently work but were written against the old design language. They need to be rebuilt from the Figma sidebar design using Untitled UI primitives and the new token system.

### Files to rebuild

| File | Description |
|------|-------------|
| `riai-framework/packages/ui/src/patterns/sidebar/Sidebar.tsx` | Shell chrome: collapse toggle, nav slot, scrollable children slot, user footer with avatar + dropdown |
| `riai-framework/packages/ui/src/patterns/sidebar/SidebarSection.tsx` | Collapsible accordion section header (used by every data section) |
| `riai-framework/packages/ui/src/patterns/sidebar/SidebarListItem.tsx` | Generic list row: `[icon | label | trailing]` — used for every chat/project/favorite item |
| `riai-framework/packages/ui/src/patterns/sidebar/styles.css` | All sidebar CSS — BEM classes, size tokens, animations |

### Prop contracts that MUST be maintained

The section components in `@riai/canvas-shell` depend on these interfaces. You can extend them with new props but cannot remove or rename existing ones without updating all consumers.

**`SidebarProps` (Sidebar.tsx):**
```ts
interface SidebarProps {
  nav?: React.ReactNode;          // fixed top nav rail — non-scrolling
  children?: React.ReactNode;     // scrollable middle section (projects/chats)
  user?: SidebarUser;             // { name?, email?, avatarSrc?, subtitle? }
  onSignOut?: () => void;
  onProfileClick?: () => void;
  storageKey?: string;            // localStorage key for collapse state
}
```

**`SidebarSectionProps` (SidebarSection.tsx):**
```ts
interface SidebarSectionProps {
  title: string;
  defaultOpen?: boolean;          // default: true
  headerAction?: React.ReactNode; // optional + button in section header
  children?: React.ReactNode;
  className?: string;
}
```

**`SidebarListItemProps` (SidebarListItem.tsx):**
```ts
interface SidebarListItemProps {
  label: React.ReactNode;         // string or ReactNode (e.g. <input> during rename)
  icon?: React.ReactNode;
  isActive?: boolean;
  indent?: boolean;               // indents one level (nested chats under project)
  trailing?: React.ReactNode;     // hidden until hover (⋯ menu trigger)
  menuOpen?: boolean;             // force trailing visible (when context menu is open)
  muted?: boolean;                // de-emphasised / non-actionable
  onClick?: () => void;
  className?: string;
}
```

### What the current Sidebar.tsx does (behaviours to preserve)

- **Collapse/expand:** width transitions from 248px (expanded) to 74px (collapsed). State persisted to `localStorage` under `storageKey`. When collapsed: nav labels hidden, avatar ring centred, children slot (`__scroll`) hidden entirely.
- **Nav slot (`nav` prop):** renders in a fixed upper rail, not scrollable.
- **Children slot:** scrollable middle section that fills remaining height between nav and footer. When children are present the component gets `canvas-sidebar--has-scroll` class.
- **User footer:** avatar ring with gradient border + online status dot, name/subtitle, click opens an in-sidebar dropdown menu with Profile + Sign out actions.
- **Collapse toggle:** `DoubleChevronLeftIcon` rotates 180° when collapsed. Position: bottom-right of footer.
- **`componentOverrideRegistry`:** the Sidebar reads `componentOverrideRegistry.resolve('Sidebar')` at the top and delegates to a custom component if registered. Keep this pattern.

### Primitives available to use

These are all exported from `@riai/canvas-ui` and can be imported directly:

- **`Avatar`** (`src/primitives/avatar/avatar.tsx`) — `size: "xs"|"sm"|"md"|"lg"|"xl"|"2xl"`, `src`, `alt`, `status: "online"|"offline"`, `badge`. Use for the user footer avatar — the `status` prop replaces the custom `.canvas-sidebar__status-dot` span.
- **`Button`** (`src/primitives/button/button.tsx`) — `variant: "primary"|"secondary"|"tertiary"|"ghost"|"link"|"destructive"`, `size: "sm"|"md"|"lg"|"xl"`. Use for: the collapse toggle (ghost), section header toggles (ghost/sm), user menu items (ghost/sm), "Sign out" / "Profile" actions.
- **`Tooltip`** (`src/primitives/tooltip/tooltip.tsx`) — use to show the nav item label on hover when the sidebar is collapsed (replaces the custom `.sidebar-nav-item__tooltip`).
- **`Badge`** (`src/primitives/badge/badge.tsx`) — available if any nav item needs a count/indicator badge.
- **`Dropdown`** (`src/primitives/dropdown/dropdown.tsx`) — may replace the custom user dropdown menu in the footer.

---

## Layer 2: What to KEEP — the headless data layer

**Do not touch any of these files.** The data layer is complete, tested, and decoupled from the visual layer by design.

### `@riai/canvas-shell/sidebar` subpath

| File | Purpose |
|------|---------|
| `riai-framework/packages/shell/src/sidebar/SidebarDataContext.tsx` | React context + `SidebarDataProvider` — fetches data via `SidebarDataAdapter`, holds loading/error state |
| `riai-framework/packages/shell/src/sidebar/useSidebarData.ts` | Hook that derives typed slices from context (`allChats`, `projects`, `isLoading`, `errors`, etc.) |
| `riai-framework/packages/shell/src/sidebar/useSidebarActions.ts` | Hook for mutations: `createChat`, `renameChat`, `deleteChat`, `renameProject`, `archiveProject` |
| `riai-framework/packages/shell/src/sidebar/useFederatedSidebar.ts` | Reads plugin registry for plugins with `appearInSidebar: true` |
| `riai-framework/packages/shell/src/sidebar/selectors.ts` | Pure selector functions (no hooks) |

### `@riai/canvas-shell` section components

These compose the headless hooks + `@riai/canvas-ui` presentational components. The **logic** stays; only the presentation changes as the UI components beneath them are rebuilt.

| File | What it renders |
|------|----------------|
| `shell/src/components/Layout/sidebar/NavSection.tsx` | Plugin-registry-driven nav items |
| `shell/src/components/Layout/sidebar/RecentChatsSection.tsx` | Recent chats with create/rename/delete |
| `shell/src/components/Layout/sidebar/ProjectsSection.tsx` | Projects with expand/rename/archive + nested chats |
| `shell/src/components/Layout/sidebar/ArchivedSection.tsx` | Archived projects |
| `shell/src/components/Layout/sidebar/FavoritesSection.tsx` | Favourited items |
| `shell/src/components/Layout/sidebar/FederatedRemotesSection.tsx` | Connected apps from plugin registry |
| `shell/src/components/Layout/sidebar/ChatItem.tsx` | Single chat row with ⋯ context menu |
| `shell/src/components/Layout/sidebar/SidebarContextMenu.tsx` | Portal context menu (rename/delete/archive) |

> **Important:** If the rebuilt `SidebarListItem` or `SidebarSection` changes how `trailing`, `menuOpen`, `headerAction`, or `indent` work, update `ChatItem`, `ProjectsSection`, and `RecentChatsSection` accordingly. The section components are owned by the same codebase so this is safe, but keep the hook calls identical.

### `construct-ui` wiring

| File | Purpose |
|------|---------|
| `construct-ui/src/sidebar/RiaiSidebarAdapter.ts` | Implements `SidebarDataAdapter` — BFF HTTP calls for chats/projects/favorites |
| `construct-ui/src/components/AppSidebar.tsx` | Assembles `<Sidebar>` with RIAI nav items + all section components |
| `construct-ui/src/sidebar/ServiceNowChatsSection.tsx` | RIAI-specific ServiceNow chat filter |
| `construct-ui/src/sidebar/CollabChatsSection.tsx` | RIAI-specific Collab chat filter |
| `construct-ui/src/sidebar/selectors.ts` | `selectRiaiRecentChats` — filters out ServiceNow/Collab chats from the Recent list |

---

## Layer 3: What to CHECK — `SidebarNavItem` in the shell

`SidebarNavItem` is the component that renders each top nav link (New chat, Dashboard, Marketplace, etc.). It lives in `@riai/canvas-shell` (not `@riai/canvas-ui`) because it depends on the router. It renders inside the `nav` slot of `<Sidebar>`.

The current implementation uses custom BEM classes from `styles.css` via `canvas-sidebar__item` / `canvas-sidebar__icon` / `canvas-sidebar__label`. Once `Sidebar.tsx` and its CSS are rebuilt, verify that `SidebarNavItem` still gets the correct layout from those classes — or move its styling to its own CSS file.

File: `riai-framework/packages/shell/src/components/Layout/SidebarNavItem.tsx`

---

## Figma MCP workflow

The incoming developer should use the Figma MCP server to:

1. **Get the sidebar design context** — use `get_design_context` with the Figma sidebar frame URL to extract the full component tree, spacing, and token references
2. **Map Figma components → code components** — the three targets are `Sidebar` (the shell chrome), `SidebarSection` (the accordion header), and `SidebarListItem` (the list row)
3. **Use the Untitled UI primitives** from `@riai/canvas-ui` for any interactive sub-elements (Avatar, Button, Tooltip, Dropdown) rather than hand-rolling them — these are already wired to the Untitled UI token system
4. **Reference semantic tokens only** — Figma should be using the `--color-*` semantic token names. Map these directly to `semantic-light.css` tokens. Do not use `legacy-bridge.css` aliases.

The shell section components (`RecentChatsSection`, `ProjectsSection`, etc.) consume `SidebarSection` and `SidebarListItem` via `@riai/canvas-ui` imports — they will automatically pick up the rebuilt versions with no code changes needed.

---

## CSS approach

The sidebar CSS currently lives in `riai-framework/packages/ui/src/patterns/sidebar/styles.css` as BEM classes. You can continue this pattern OR move to Tailwind utilities inside the component TSX — both are acceptable in `@riai/canvas-ui`. If you use Tailwind utilities, use the `cx()` helper from `../../utils/cx` for conditional class merging.

**Whichever approach, these rules apply:**
- Use semantic tokens (`--color-bg-primary`, `--color-fg-tertiary`, etc.) not raw values or legacy bridge names
- Use Tailwind spacing/radius/shadow utilities where they exist (`rounded-lg`, `shadow-md`, etc.) rather than `--radius-*` / `--shadow-*` CSS vars
- The `--gradient-reinvent` var is fine to use — it's defined in `legacy-bridge.css` with a literal value (won't be removed until the gradient itself is replaced in the design system)

---

## Public exports (must remain stable)

These are exported from `riai-framework/packages/ui/src/index.ts`. The rebuild must export the same names with the same or compatible prop types.

```ts
export { Sidebar, SidebarSection, SidebarListItem } from "./patterns/sidebar";
export type { SidebarProps, SidebarUser, SidebarSectionProps, SidebarListItemProps } from "./patterns/sidebar";
```

The `index.ts` for `patterns/sidebar/` must re-export all four types:
```ts
// riai-framework/packages/ui/src/patterns/sidebar/index.ts
export { Sidebar } from './Sidebar';
export type { SidebarProps, SidebarUser } from './Sidebar';
export { SidebarSection } from './SidebarSection';
export type { SidebarSectionProps } from './SidebarSection';
export { SidebarListItem } from './SidebarListItem';
export type { SidebarListItemProps } from './SidebarListItem';
```

---

## Skeleton loading states

The section components render inline skeleton rows during loading using CSS classes from `styles.css`:

```html
<div class="canvas-sidebar-skeleton-row">
  <div class="canvas-sidebar-skeleton-icon" />
  <div class="canvas-sidebar-skeleton-text" style="width: 70%" />
</div>
```

These classes must survive the rebuild (or be replaced with an equivalent exported skeleton component). The section components will break at runtime if these classes disappear.

---

## Acceptance criteria

- [ ] `Sidebar`, `SidebarSection`, `SidebarListItem` rebuilt using Untitled UI primitives and `semantic-light.css` tokens
- [ ] No `legacy-bridge.css` token names used in new code
- [ ] All prop interfaces maintained — `SidebarProps`, `SidebarSectionProps`, `SidebarListItemProps`
- [ ] Skeleton CSS classes present: `canvas-sidebar-skeleton-row`, `canvas-sidebar-skeleton-icon`, `canvas-sidebar-skeleton-text`
- [ ] `componentOverrideRegistry.resolve('Sidebar')` delegation preserved in `Sidebar.tsx`
- [ ] Collapse/expand works; state persists to `localStorage` under `storageKey`
- [ ] `pnpm tsc --noEmit` passes across `riai-framework` and `construct-ui`
- [ ] All existing sidebar hook tests pass: `pnpm test --filter @riai/canvas-shell`
- [ ] `AppSidebar` in construct-ui renders without errors in dev server
- [ ] Storybook story added/updated for `Sidebar`, `SidebarSection`, `SidebarListItem`
