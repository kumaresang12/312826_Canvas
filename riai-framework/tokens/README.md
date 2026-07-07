# Design Tokens — Source of Record

This folder (`riai-framework/tokens/`) is the **single source of truth for design
tokens**. It lives at the framework root — deliberately **outside** any package —
so designers update it via the **Tokens Studio** Figma plugin without touching the
UI library. `@riai/canvas-ui` is the sole consumer: it transforms this source into
CSS and exposes it through `ThemeProvider`.

```
Figma variables
     │
     │  Tokens Studio plugin  ──"Push to GitHub"──▶  PR into THIS folder
     ▼
riai-framework/tokens/**                     ← SOURCE (Tokens Studio JSON)  ← you are here
     │
     │  pnpm build:tokens   (Style Dictionary + @tokens-studio/sd-transforms)
     ▼
packages/ui/src/styles/generated/*.css       ← GENERATED (do not edit)
     │
     │  @import
     ▼
packages/ui/src/styles/globals.css           ← consumed by every app via ThemeProvider
```

**Golden rule:** edit tokens in **Figma**, not here. This folder is regenerated
from Figma; the `generated/` CSS is regenerated from this folder. The only files
a human authors by hand are `$metadata.json` / `$themes.json` (structure) and the
build config (`style-dictionary.config.mjs`).

---

## Folder contract

Tokens Studio's multi-file GitHub sync writes exactly this shape:

| File | Purpose |
|---|---|
| `$metadata.json` | Ordered list of token sets (`tokenSetOrder`). |
| `$themes.json` | Theme definitions — which sets are `enabled` / `source` / `disabled` per theme. |
| `primitives/rai.json` | Re.AI (Reinvention) raw colour palette. |
| `primitives/takeda.json` | Takeda raw colour palette. |
| `semantic/light.json` | Semantic colour tokens (light) → reference primitives. |
| `semantic/dark.json` | Semantic colour tokens (dark) → reference primitives. |
| `radius.json`, `spacing.json`, `widths.json`, `containers.json`, `typography.json` | Theme-agnostic scales. |

`$type`/`$value` are DTCG; references use Tokens Studio syntax, e.g.
`"$value": "{color.neutral.900}"`. Semantic sets reference primitive sets so that
`build:tokens` can emit `var(--color-neutral-900)` (not a baked hex) — that
indirection is what makes runtime theme switching (`[data-theme="…"]`) work.

---

## Core vs client themes (important)

`@riai/canvas-ui` must stay **product-agnostic** — no single client's brand may be
baked into the library other clients install. So brand palettes split in two:

| | Where it lives | Bundled into `@riai/canvas-ui`? | How it's applied |
|---|---|---|---|
| **Core** — `reinvention`, `accenture` | built into `generated/*.css` | **Yes** | Just `initialTheme="reinvention"` |
| **Client** — `takeda`, future clients | `tokens/primitives/<client>.json` here (authoring + shareable source only) | **No** | Compiled at runtime by the consumer via `generateTheme()` |

Only core brands are emitted by `build:tokens` (see the `TARGETS`/CORE note in
`packages/ui/style-dictionary.config.mjs`). A client's `.json` stays here so
designers can keep authoring it in Figma, and we **share that file** with the
client's dev team — their app compiles it at runtime:

```tsx
import { ThemeProvider, generateTheme } from '@riai/canvas-ui';
import takedaTokens from './takeda.tokens.json'; // the shared file — NOT in the library

const takeda = generateTheme('takeda', takedaTokens); // → { id, name, defaultMode, css }

function Root() {
  return (
    <ThemeProvider initialTheme="takeda" customThemes={[takeda]}>
      <App />
    </ThemeProvider>
  );
}
```

`generateTheme` flattens the primitives palette into a `[data-theme="takeda"]`
block; `ThemeProvider` injects it as a `<style>` tag at runtime. The universal
semantic + dimension tokens (already in the library) re-map onto the client's
brand automatically. Nothing client-specific ever ships to anyone else.

> **Adding a client palette to `style-dictionary.config.mjs` TARGETS would leak
> that brand into every consumer — don't.** New client → new `primitives/<client>.json`
> here, consumed via `generateTheme` only.

---

## When does the CSS get rebuilt?

**Tokens are an independent source of truth — editing them does NOT touch the `ui`
package.** There is intentionally no automation that regenerates CSS on token PRs
(that would churn the `ui` package and muddy its versioning). Instead, the CSS is
regenerated as part of normal `ui` development:

- `pnpm --filter @riai/canvas-ui dev` (Storybook) → `predev` runs `build:tokens`
- `pnpm --filter @riai/canvas-ui build` → `prebuild` runs `build:tokens` (so every
  **published** `@riai/canvas-ui` version is regenerated from the latest tokens)
- or manually: `pnpm --filter @riai/canvas-ui build:tokens`

A UI dev commits the refreshed `packages/ui/src/styles/generated/*.css` as part of
their PR. **Consequence:** between a token PR merging and the next `ui` build, the
*committed* generated CSS lags the token source — that's expected. To adopt token
changes immediately, run `build:tokens` and commit the result.

---

## One-time setup: connect Tokens Studio to this repo

Do this **once** (Andris / whoever owns the Figma library). After that, designers
just click **Push to GitHub** in the plugin and a PR lands here.

1. In Figma, open **Tokens Studio → Settings → Sync providers → Add new → GitHub**.
2. Fill in:
   - **Personal Access Token** — a GitHub PAT with `repo` scope (fine-grained: Contents = Read/Write on `312826_Canvas`).
   - **Repository**: `<org>/312826_Canvas`
   - **Branch**: a working branch, e.g. `tokens/figma-sync`, that a PR is opened from.
   - **File path**: `riai-framework/tokens`
   - **File format**: **Multi-file** (one file per token set — matches this folder).
3. Set **Token storage** to **DTCG** (`$value`/`$type`) so the output matches what
   the build expects.
4. **Push** once to confirm the plugin overwrites these seed files with identical-shaped
   ones. Open the PR — it only changes `tokens/**` (the CSS is rebuilt later, during
   `ui` development — see above).
5. Review + merge like any PR.

> These files were **seeded** from the team's existing Figma variables so the app
> works today. The first real Tokens Studio push simply replaces them in place —
> nothing downstream changes.
