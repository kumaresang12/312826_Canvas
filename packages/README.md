# Canvas Monorepo Packages

pnpm workspace packages for the Canvas frontend. Each package has an explicit boundary enforced by `@riai/shell-contracts`.

| Package | Status | Description |
|---------|--------|-------------|
| `@riai/shell-contracts` | Active | Shared types between shell and feature modules |
| `@riai/ui` | Planned | Canvas design system (tokens, components) |
| `@riai/shell` | Planned | Vite app host (replaces `web/`) |
| `@riai/ump-brief` | Planned | UMP Brief feature module |

## Migration order

1. **shell-contracts** — extract shared interfaces (current step)
2. **ui** — split from `@reinvention-ai/canvas-core`
3. **shell** — move `web/` app entry here
4. **ump-brief** — extract feature module
