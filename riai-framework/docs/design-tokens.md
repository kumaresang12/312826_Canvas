# Design Tokens

How Figma design tokens become the CSS that `@riai/canvas-ui` ships. For the
migration roadmap (retiring the old hand-authored token CSS), see
[`spec/design-tokens-figma-pipeline.md`](../../../spec/design-tokens-figma-pipeline.md).

## Pipeline

```
Figma ──(pnpm figma:sync — PAT-based script)──▶ riai-framework/tokens/**   SOURCE (designer-owned)
                                                       │  pnpm build:tokens  (Style Dictionary v5 + sd-transforms v2)
                                                       ▼
                                        packages/ui/src/styles/generated/*.css    GENERATED (committed)
                                                       │  @import (globals.css)
                                                       ▼
                                        @riai/canvas-ui  ──ThemeProvider──▶ apps
```

- **Source of truth:** `riai-framework/tokens/` (outside any package). See its
  [README](../tokens/README.md) for the folder layout and sync setup.
- **Sync:** `pnpm figma:sync` (`scripts/figma-sync.mjs`) calls the Figma REST API directly using a PAT. Credentials go in `riai-framework/.env.figma` (gitignored).
- **Transform:** `style-dictionary.config.mjs` (Style Dictionary v5 + `@tokens-studio/sd-transforms`) → 9 files in `src/styles/generated/`.
- **When it rebuilds:** only during `ui` work — `prebuild`/`predev` run `build:tokens`
  (and every published `ui` version regenerates). Token edits do **not** auto-touch
  the `ui` package; there is no CI auto-commit. So committed generated CSS may lag the
  token source until the next `ui` build — run `pnpm build:tokens` to adopt immediately.

## Themes: core vs client

`@riai/canvas-ui` stays product-agnostic. **Core** brands (`reinvention`, `accenture`)
are bundled. **Client** brands (`takeda`, …) are *not* bundled — their palette JSON
lives in `tokens/primitives/` and consumers load it at runtime:

```tsx
import { ThemeProvider, generateTheme } from '@riai/canvas-ui';
import takedaTokens from './takeda.tokens.json';
const takeda = generateTheme('takeda', takedaTokens);
<ThemeProvider initialTheme="takeda" customThemes={[takeda]}>…</ThemeProvider>
```

## Guardrails (`scripts/verify-token-parity.mjs`)

Two related checks, both exercised by `src/styles/token-parity.test.ts` (so they run
in `pnpm test` / CI):

### 1. Coverage ratchet — permanent hard gate

The set of custom properties the imported cascade defines (`globals.css` + everything
it `@import`s) must **never shrink** without a conscious update. A committed baseline,
`src/styles/token-coverage.baseline.json`, records every provided token; the test fails
if any is no longer provided.

- **Purpose:** prevent silently dropping tokens components rely on — e.g. deleting or
  trimming a token CSS file, or Figma removing a token.
- **Run:** `pnpm tokens:check` (exit 1 on regression).
- **When you legitimately remove a token** (a component migrated and no longer needs it):
  `pnpm tokens:baseline` to regenerate, and commit the baseline change in the same PR so
  the removal is reviewed. Adding tokens needs no baseline change.
- **Lifecycle:** ongoing — not tied to any migration.

### 2. Parity analysis — temporary migration aid

Answers "is this hand-authored token file redundant yet?" by resolving every `var()`
chain to a concrete value and comparing the hand-authored files against the generated
CSS, bucketing each token as **COVERED** (generated supersedes it), **MISMATCH**
(generated differs — a real value change), or **MISSING** (generated lacks it — deleting
would drop it).

- **Run:** `pnpm tokens:parity` (report) · `--theme` / `--mode` flags available.
- **Use:** gate for retiring a hand-authored file — safe only when it shows zero MISSING
  and every MISMATCH is a signed-off change (see spec §7). Today Figma is a *subset*, so
  the hand-authored files stay.
- **Lifecycle:** **temporary.** When the strangler migration finishes (last hand-authored
  token file retired, spec Phase B3), this analysis and its test assertions are removed —
  Figma becomes the sole source and there's nothing left to compare. The coverage ratchet
  (#1) stays.
