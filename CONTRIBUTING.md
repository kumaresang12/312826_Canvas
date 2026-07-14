# Contributing to 312826_Canvas

This repo contains three distinct layers. Understanding which layer your change belongs to is the most important thing you can do before raising a PR.

| Layer | Path | Rule |
|---|---|---|
| Framework | [`312826_Framework`](https://github.com/Accenture-NEU/312826_Framework) | Product-agnostic. `@riai/canvas-*` packages. No RIAI business logic. |
| Product | `construct-ui/` | RIAI-specific. Consumes framework via versioned packages from CodeArtifact. |
| Legacy | `web/` | Frozen. Migration target only. Do not add features here. |

Consumer repos (`312826_canvas-enterprise-memory`, `312826_ump`, etc.) sit outside this repo and depend on the framework packages via versioned npm references (CodeArtifact).

---

## Before You Raise a PR — Quick Checklist

Work through this before opening your PR. If anything is a "no", fix it first.

### Is your change in the right layer?
- [ ] RIAI-specific logic is in `construct-ui/`, not `312826_Framework`
- [ ] Framework changes have no product-specific imports, IDs, or references
- [ ] `web/` changes are migration-only (no new features added)

### Package boundaries
- [ ] Plugins import from `@riai/canvas-contracts` and `@riai/canvas-ui` only — never `@riai/canvas-shell`
- [ ] `@riai/canvas-contracts` (`shell-contracts/`) has no deps on other `@riai/canvas-*` packages
- [ ] `@riai/canvas-ui` has no deps on shell or contracts
- [ ] `@riai/contracts` (`construct-ui/packages/contracts/`) contains only event type augmentations — no migration helpers or interim shims

### Tests
- [ ] Tests are co-located next to the source file (e.g. `AuthProvider.test.tsx` beside `AuthProvider.tsx`)
- [ ] Tests are NOT in a top-level `tests/` folder unless explicitly cross-cutting (architecture rules, CLI scaffold, bundle, e2e)
- [ ] This PR ships a test with the logic it introduces

### No cross-repo relative paths
- [ ] `tailwind.config.js`, `vite.config.ts`, `tsconfig.json` do not use `../../sibling-repo/` paths
- [ ] Shared config (tokens, presets) flows through `@riai/canvas-*` packages — not raw relative paths

### PR sequencing (consumer repos only)
- [ ] If this PR depends on a Canvas framework change, that Canvas PR is already merged
- [ ] If the Canvas PR is still open, this PR is marked `[DRAFT]` and the dependency is stated in the description

### Code quality
- [ ] No commented-out code without an explanation
- [ ] No unexplained removal of existing features (removals need a reason in the PR description)

---

## Where New Things Go

| What you're building | Where it goes |
|---|---|
| New RIAI page / feature | New plugin in `construct-ui/packages/` |
| Shared UI component or token — **generic, no domain knowledge** | `312826_Framework/frontend/packages/ui/` |
| Reusable AI canvas domain component — Phase, Journey, Chat, or any concept that every framework consumer (RIAI, UMP, future products) would need | `312826_Framework/frontend/packages/shell/` |
| New typed event | Augment `CanvasEventMap` in `construct-ui/packages/contracts/src/events.ts` |
| Auth or routing logic | `312826_Framework/frontend/packages/shell/` |
| New plugin scaffold or CLI command | `312826_Framework/frontend/packages/cli/` |
| Migration of a `web/` page | `construct-ui/packages/legacy/` first, then a clean plugin |
| Interim migration shim | `construct-ui/packages/legacy/src/shims/` — not in `@riai/contracts` |

**Not sure which layer?** Apply the three-question test:
1. Could this exist in a non-AI product (a banking app, a logistics dashboard)? → `312826_Framework/frontend/packages/ui/`
2. Would every AI canvas product need this — RIAI, UMP, and future consumers? → `312826_Framework/frontend/packages/shell/`
3. Is this specific to RIAI's data, routes, or business logic? → `construct-ui/packages/`

When in doubt, go one layer higher than you think. It is easier to move something down into a consumer plugin later than to untangle product logic from a shared package that other consumers depend on.

**construct-ui plugins can be thin.** If a shell component is self-contained (including its own shared BFF data fetching), a construct-ui plugin may be as little as a route registration that mounts it. Resist the urge to duplicate data-fetching or rendering logic that the shell component already owns.

---

## PR Sequencing — Consumer Repos

Consumer repos (EM, UMP) depend on versioned `@riai/canvas-*` packages from CodeArtifact. This means:

1. **Framework PR → merged and published to CodeArtifact first**
2. **Consumer repo PR raised, bumping to the new package version**

A consumer PR raised before its framework dependency is published cannot be meaningfully tested and will need to be rebased. If early visibility is needed, mark it `[DRAFT]` and state the dependency explicitly in the description.

---

## Building Components from Figma

Read this before translating any Figma design into code. The design token system is complete — your job is to map Figma values to existing CSS variables, not invent new ones.

### One Figma component → one React component with variant props

Multiple Figma design variants (e.g. "Card — compact", "Card — marketplace", "Card — job listing") are **props on a single component**, not separate files. Before writing any code, read the Figma layer structure to identify what varies between the designs — those become the component's prop API.

**Do this:**
```tsx
<Card variant="marketplace" badge="HR" title="…" actions={<InstallButton />} />
<Card variant="job" showHeader title="…" location="Melbourne, AU" />
```

**Not this:** `CardMarketplace.tsx`, `CardJob.tsx`, `CardJobWithHeader.tsx` — separate files for design variants is always wrong.

---

### Check the generated CSS before writing any style

Every colour, spacing, radius, gradient, and typography value you see in Figma is already a CSS custom property in `@riai/canvas-ui`. The source files live in the Framework repo at:

```
312826_Framework/frontend/packages/ui/src/styles/generated/
├── semantic-light.css   ← all colour tokens (text, bg, border, fg)
├── gradients.css        ← every gradient — check here before writing linear-gradient(…)
├── spacing.css          ← spacing scale --spacing-1 … --spacing-24
├── radius.css           ← --radius-xs … --radius-full
└── typography.css       ← --text-xs … --text-xl, line-heights, font-weights
```

Or inspect them in the installed package at `construct-ui/node_modules/@riai/canvas-ui/`.

**The rule: zero new CSS custom properties in a component file.** If you find yourself writing `--card-border-color: #e5e7eb`, stop. That value is `var(--color-border-primary)`.

---

### Token translation

| What you see in Figma | Use this CSS var |
|---|---|
| Card / surface background | `var(--color-bg-primary)` |
| Card border | `var(--color-border-primary)` |
| Corner radius | `var(--radius-lg)` or `var(--radius-xl)` (check `radius.css`) |
| Padding inside card | `var(--spacing-4)` (16px) / `var(--spacing-5)` (20px) |
| Gap between elements | `var(--spacing-2)` … `var(--spacing-4)` |
| Primary body text | `var(--color-text-primary)` |
| Secondary / description text | `var(--color-text-secondary)` |
| Muted / meta / label text | `var(--color-text-tertiary)` |
| Brand link or CTA text | `var(--color-text-brand-primary)` |
| Warning / star rating icon | `var(--color-fg-warning-primary)` |
| Brand icon colour | `var(--color-fg-brand-primary)` |
| Font size | `var(--text-sm)` etc. — Tailwind v4: always pair with `var(--text-sm--line-height)` |
| Semibold font weight | `var(--font-weight-semibold)` — this is numeric `600`, not a string |

Use **semantic tokens** (from `semantic-light.css`), not primitives like `var(--color-neutral-900)`. Semantics remap automatically on theme/mode switch; primitives don't.

---

### Gradients

Gradient names follow three patterns — look up the right one visually in `gradients.css`:

| Pattern | Example | When to use |
|---|---|---|
| `--gradient-linear-NN` | `--gradient-linear-01` (teal → gold) | Fixed decorative gradients. 01–91 available. |
| `--gradient-brand-{a}-{b}` | `--gradient-brand-600-500` | Brand ramps — respond to client theme switching. |
| `--gradient-neutral-{a}-{b}` | `--gradient-neutral-900-700` | Neutral ramps. |

**Gradient borders** use the CSS padding-box trick — no custom variable needed:

```css
/* applies a gradient stroke without a box-shadow hack */
background:
  var(--color-bg-primary) padding-box,
  var(--gradient-linear-01) border-box;
border: 1px solid transparent;
border-radius: var(--radius-xl);
```

**Gradient icon fills** use `background-clip: text` or an SVG `<defs>` gradient referencing the CSS var via a fill style — don't inline hex values.

---

### If a style genuinely isn't in the token system

1. Search `semantic-light.css` for the concept, not the hex. Semantic tokens are named after their role (`--color-button-primary-bg`), not their colour.
2. Run `pnpm figma:sync` — the token may exist in Figma but not yet pulled.
3. If it's truly missing, raise it with the design system owner before adding anything. The gap belongs in Figma first; `figma:sync` then pulls it into the generated CSS.
4. Never add a one-off CSS custom property to a component file to paper over a missing token.

---

## Detailed Docs

| Topic | Document |
|---|---|
| Framework contribution rules (dependency law, architecture tests, package boundaries) | [312826_Framework/docs/guides/contributing.md](https://github.com/Accenture-NEU/312826_Framework/blob/main/docs/guides/contributing.md) |
| Plugin anatomy and checklist | [312826_Framework/docs/guides/building-a-plugin.md](https://github.com/Accenture-NEU/312826_Framework/blob/main/docs/guides/building-a-plugin.md) |
| Test placement and running tests | [312826_Framework/docs/guides/testing.md](https://github.com/Accenture-NEU/312826_Framework/blob/main/docs/guides/testing.md) |
| Module Federation — remote plugins (Phase 2) | [312826_Framework/docs/guides/module-federation.md](https://github.com/Accenture-NEU/312826_Framework/blob/main/docs/guides/module-federation.md) |
| Strangler migration process | [construct-ui/docs/MIGRATION.md](construct-ui/docs/MIGRATION.md) |
| Interim cleanup tracker | [construct-ui/docs/CLEANUP-CHECKLIST.md](construct-ui/docs/CLEANUP-CHECKLIST.md) |
| Architecture spec | [spec/riai-canvas-architecture.md](spec/riai-canvas-architecture.md) |
| Framework vs product separation | [spec/canvas-riai-separation-plan.md](spec/canvas-riai-separation-plan.md) |
