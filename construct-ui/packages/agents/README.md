# Agents plugin (`@riai/construct-agents`)

Construct-ui plugin for **Agent Studio**.  
UI from `@riai/canvas-ui` (Framework / CodeArtifact). No `web/` imports.  
Styling follows Framework docs: `@riai/canvas-ui` components + semantic design tokens — **no local CSS modules**, no `canvas-sidebar-*` reuse (AppSidebar-only).

## Routes

| Path | Page |
|------|------|
| `/home/agents/studio` | Agent Studio — under Reinvention app sidebar (same chrome as Agents list) |
| `/agents/studio` | Redirects to `/home/agents/studio` |

`/home/agents` list remains on the legacy plugin.

## Run

```powershell
cd construct-ui
pnpm install
pnpm dev
# open http://localhost:3000/home/agents → Create Agent
# or http://localhost:3000/home/agents/studio
```

## Phase 1 scope

- Top bar: Agent Studio + DETAILED badge, Simple/Expert toggle, Test / Save / Publish
- Left: step nav + Profile strength
- Main: Description (name*, domain*, description, icon) + footer
- **No right-side chat**

See [AGENT_STUDIO_APPROACH.md](./AGENT_STUDIO_APPROACH.md) for the full approach.

## Tests

```powershell
cd construct-ui
pnpm test -- packages/agents/src/types/studio.test.ts packages/agents/src/pages/AgentStudioPage.test.tsx
```
