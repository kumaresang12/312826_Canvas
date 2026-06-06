# Canvas Monorepo Packages

All frontend packages live under `packages/`:

| Package | Description |
|---------|-------------|
| `@riai/shell-contracts` | Shared types between shell and feature modules |
| `@riai/reusable-components` | Canvas design system (tokens, components, Tailwind preset) |
| `@riai/canvas-webcore` | Feature logic — marketplace and shared web features |
| `@reinvention-ai/canvas-core` | Canvas engine logic, nodes, and types |
| `@riai/shell` | Vite app host (Canvas React application) |
| `@riai/ump-brief` | UMP Brief feature module (Hello UMP placeholder) |

## Build order

```bash
pnpm run build:contracts          # @riai/shell-contracts
pnpm run build:reusable-components # @riai/reusable-components
pnpm run build:webcore            # @riai/canvas-webcore
pnpm run build:ump-brief          # @riai/ump-brief
pnpm run build:core               # @reinvention-ai/canvas-core
pnpm run build:shell              # @riai/shell
```

Or from repo root: `pnpm build`

## Development

```bash
pnpm install    # from repo root
pnpm dev        # starts @riai/shell on port 3000
```

## Import conventions

```typescript
// Design system components
import { Button, Toast, Typography } from '@riai/reusable-components';

// Feature logic (marketplace)
import { MarketplacePage, AgentMarketplacePanel } from '@riai/canvas-webcore/marketplace';

// Engine logic and canvas types
import { CanvasEngine, type CanvasNode } from '@reinvention-ai/canvas-core';

// Feature modules (shell only)
import { UmpBriefPanel, umpBriefModule } from '@riai/ump-brief';
```

## Package boundaries

- **reusable-components** — presentational components + tokens; no routing or API calls
- **canvas-webcore** — feature logic (marketplace, etc.); receives shell APIs via host context
- **canvas-core** — engine/types only; no UI components
- **ump-brief** — lightweight UMP module via `shell-contracts`; opened as sidebar popup in shell
- **shell** — composition root; wires routes, providers, and lazy-loads features
