# create-app templates

Files here are **copied into every app** scaffolded by `canvas new app` /
`canvas new workspace` (via `buildAppFiles` in `../src/index.ts`).

## `docs/`

The **consumer-facing documentation** that ships inside each generated app (at the
app's `docs/`). It's written for *app authors* (people building a product on Canvas),
not for framework contributors — so it references the CLI through the app's own
`canvas` npm script (`pnpm canvas …`), which works the same whether Canvas is the
vendored `canvas/` copy or a published `@riai/canvas-*` package.

This is the **single source of truth** for the in-app docs — edit the markdown here,
not inside generated apps. Placeholders `{{APP_TITLE}}` and `{{APP_NAME}}` are
substituted at scaffold time.

> Keep these in sync with the framework `docs/` and the AI instructions
> (`.github/instructions/ui.instructions.md`). They are reviewed on the same cadence —
> see `docs/ai-instructions.md`.
