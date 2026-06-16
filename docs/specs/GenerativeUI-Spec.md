<!--
Description: Specification for generative UI in canvas-framework — adopting Google's A2UI as the agent→UI contract and Vercel's json-render as the frontend renderer. Covers the @riai/canvas-generative-ui integration package, the A2UI catalog authoring convention for component teams, plugin catalog registration, catalog negotiation, versioning, and a backend-free fixture testing strategy. A2UI is transport-agnostic; A2A is noted only as a future-friendly transport, not a dependency.
-->

# Generative UI — Framework Specification

> **Branch:** authored against `feat/RIAI-0000-ui-rearch-npm-packages` (the latest framework branch, where packages are scoped `@riai/canvas-*`).
> **Decision:** Adopt **A2UI** (Google's open agent-driven UI protocol) as the agent→frontend contract, and **`json-render`** (Vercel Labs) as the frontend renderer. Do **not** build a bespoke render protocol or renderer. This spec defines the thin canvas-framework integration layer, the component-authoring convention the team follows during the `web` → `canvas-framework` migration, and a testing strategy the UI team can run with no backend.

## Overview

When a user clicks "Ask AI" in a plugin (e.g. enterprise-memory), the backend agent responds not with prose but with a **declarative UI description** — a JSON payload naming which components to render and with what data. The frontend renders that payload against a catalog of trusted, pre-approved components.

This is a solved problem with an emerging industry standard. We use it rather than reinventing it:

- **A2UI** (`github.com/google/A2UI`, Apache 2.0) is the protocol. The agent emits A2UI messages; the client owns a **catalog** of trusted components the agent may reference. It is declarative data, not executable code — agents cannot inject arbitrary HTML/JS. A2UI is **transport-agnostic** — the messages can be delivered over REST, WebSockets, or A2A; the frontend only cares that it receives a valid A2UI message to render. (If the backend later adopts A2A, A2UI slots in as its native UI layer with zero frontend change — a bonus, not a requirement. See §3.3.)
- **`json-render`** (`github.com/vercel-labs/json-render`, Apache 2.0) is the renderer. `@json-render/core` is schema-agnostic and has **native A2UI support** — you define a catalog matching A2UI's format and `@json-render/react` renders the A2UI message stream with no conversion layer. It is framework-agnostic (not RSC-dependent), so it fits our Module Federation / SPA architecture.

The canvas-framework's job is **not** to build a generative UI engine. It is to:
1. Define and version the canvas **A2UI catalog** — the trusted component vocabulary.
2. Provide the authoring convention so component teams contribute to the catalog as they build.
3. Wire the `json-render` renderer into the shell and let plugins extend the catalog.
4. Emit the catalog as a self-contained `catalog.json` artifact the backend team consumes.

> **Scope note (whose job is what):** this is a **UI-team spec**. The backend — how the agent is hosted, what protocol carries the message (REST/WebSocket/A2A), how the LLM is prompted — is owned by another team and is **out of scope**. The only thing the UI team owns and ships across the boundary is the **`catalog.json`** (the component vocabulary) and the expectation that the backend returns a **valid A2UI message**. Everything else in this spec is frontend-internal.

---

## 1. Problem Statement

- The enterprise-memory plugin (and future plugins) need to render backend-driven, agent-composed UI — KPI dashboards, data tables, mixed layouts — without hardcoding view logic.
- The backend is owned by another team (agents may be in Python, exposed via an MCP server). The UI team has no backend control. The contract between agent and UI must be **language-agnostic** and **transport-agnostic** — the UI must not care whether the message arrives over REST, WebSockets, or (possibly later) A2A.
- `@riai/canvas-ui` will grow continuously through the migration — new components, prop changes, breaking changes. The catalog must version cleanly and not silently drift from the real components.
- The UI team must be able to develop and test the full generative cycle **inside the canvas-framework repo, with no running backend or LLM**.

---

## 2. Why A2UI + json-render (Decision Record)

The landscape was evaluated before committing. Summary of what exists and why we chose as we did:

| Option | What it is | Verdict |
|---|---|---|
| **A2UI** (Google) | Open declarative UI protocol; client-owned catalog; transport-agnostic (REST, WebSockets, AG-UI, A2A) | **Chosen as the contract.** Language-agnostic; client-owned catalog security model fits "agent can only use approved components"; transport-agnostic so it doesn't constrain the backend; Apache 2.0. |
| **`json-render`** (Vercel Labs) | Framework-agnostic catalog→render engine; **documented A2UI integration**; ~13k★ | **Chosen as the renderer.** Not RSC-bound (fits MFE/SPA); renders A2UI natively; mature. |
| `@a2ui-sdk/react` | A2UI's own React renderer | Viable fallback renderer. We prefer `json-render` for its broader catalog tooling, but the A2UI message format means we can swap to this with low cost. |
| Vercel AI SDK `streamUI` | RSC-first generative UI | **Rejected.** RSC-only; "AI SDK RSC is currently paused." Does not fit our SPA. |
| Thesys C1 / Crayon | Commercial hosted GenUI middleware + design system | **Rejected.** Vendor lock-in, hosted, own design system. |
| CopilotKit AG-UI / Open-JSON-UI | AG-UI event protocol; Open-JSON-UI (OpenAI's schema) | AG-UI overlaps A2UI's transport concern; A2UI can run over AG-UI if needed. Not a separate adoption. |
| Build our own | Bespoke `ComponentSpec` + emitters + `DynamicRenderer` | **Rejected.** This is exactly what A2UI + json-render already are. Reinventing it adds maintenance with no upside. |

**The deciding factors** (all independent of any backend choice):
1. **Language- and transport-agnostic contract.** The UI team ships a `catalog.json`; the backend can be any language and use any transport. Nothing about A2UI forces a backend decision.
2. **Client-owned trusted catalog.** The security model — "the agent may only reference components we approved" — is exactly what we want, and it's built in, not bolted on.
3. **Renderer already exists** (`json-render`) and fits our SPA/MFE architecture.
4. **It's a real standard with momentum**, so the contract is documented and portable rather than a homegrown format only we understand.

**Forward-compatibility bonus (not a dependency):** A2UI is also the native UI extension of the A2A agent stack (`a2ui.org/a2a-extension/a2ui/...`). *If* the backend team adopts A2A in future, A2UI slots straight in with no frontend change. We are not assuming or requiring that today.

References:
- A2UI spec & catalogs: https://a2ui.org/concepts/catalogs/ · https://a2ui.org/specification/v0.9-a2ui/
- A2UI repo: https://github.com/google/A2UI
- json-render A2UI integration: https://json-render.dev/docs/a2ui
- json-render repo: https://github.com/vercel-labs/json-render

---

## 3. How A2UI Works (Primer)

So the rest of the spec is readable, here is the protocol in brief.

### 3.1 The catalog

A **catalog** is a JSON Schema file declaring the components an agent may use. The client owns it; it is not part of the protocol stream. Minimal shape:

```json
{
  "$id": "https://riai.accenture.com/canvas/catalog/v1/catalog.json",
  "catalogId": "https://riai.accenture.com/canvas/catalog/v1/catalog.json",
  "components": {
    "KpiCard": {
      "type": "object",
      "description": "Displays a single KPI metric. Use for headline numbers and summary stats.",
      "properties": {
        "label": { "type": "string", "description": "Metric name, e.g. \"Total Queries\"" },
        "value": { "type": "string", "description": "Formatted value, e.g. \"1,204\" or \"$2.4M\"" },
        "trend": { "type": "string", "description": "Trend vs previous period, e.g. \"+12% vs last month\"" }
      },
      "required": ["label", "value"]
    }
  }
}
```

`catalogId` is the only required field. `components`, `functions`, and `theme` are optional. The `catalogId` is a **URI used as a version identifier** — it does not imply runtime fetching; definitions are known at compile time.

### 3.2 The wire protocol

The agent sends A2UI messages over whatever transport the backend uses (REST, WebSockets, A2A — the frontend doesn't care). Key operations:
- `createSurface` — opens a render surface, **locks a `catalogId`** for that surface's lifetime
- `surfaceUpdate` — registers components (a flat list of nodes with ID references — an adjacency list)
- `dataModelUpdate` — manages state/bindings
- `beginRendering` — names the root node

The renderer stores nodes by ID, applies the data model, and resolves the tree from the root.

### 3.3 Catalog negotiation (the contract handshake)

A2UI defines how the client tells the backend which catalog (version) it can render. The mechanism is the same regardless of transport:

1. **Client advertises** its catalogs with every request, in preference order:
   ```json
   "metadata": {
     "a2uiClientCapabilities": {
       "supportedCatalogIds": [
         "https://riai.accenture.com/canvas/catalog/v1/catalog.json",
         "https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json"
       ]
     }
   }
   ```
2. **Agent selects** the highest-priority match and locks it on `createSurface`.

This is how the shell tells the backend "here is the canvas catalog version I can render." It is the only contract handshake the UI team owns. *If* the backend uses A2A, the agent can additionally advertise its supported catalogs in the A2A `capabilities.extensions` block — but that's the backend's concern, not ours.

### 3.4 Security & graceful degradation

- A2UI is **declarative data, not code** — agents reference catalog components, they cannot emit HTML/JS. Client validates every message against its local catalog.
- The spec **mandates** graceful degradation: clients encountering unknown components or properties *must* render a fallback / skip / placeholder rather than crash. Unknown props are safely ignored.
- Validation failures are reported back to the agent (`VALIDATION_FAILED` with a JSON path), enabling the agent to self-correct or fall back to text.

---

## 4. Architecture in canvas-framework

```
Backend (other team — agent host; transport is theirs: REST/WS/A2A)
        │  emits A2UI messages, locked to the canvas catalogId
        ▼
@riai/canvas-generative-ui   ← thin integration layer (NEW package)
   ├─ catalog/           the canvas A2UI catalog (json-render defineCatalog)
   ├─ registry (React)   catalog component name → @riai/canvas-ui React component
   ├─ <CanvasA2UIRenderer/>  wraps @json-render/react over A2UI messages
   └─ build: catalog.json    self-contained A2UI artifact for the backend team
        ▲
@riai/canvas-ui         ← components + co-located catalog entries (.catalog.ts)
@riai/canvas-contracts  ← PluginModule.generativeCatalog field
plugins (e.g. EM)       ← contribute catalog entries; render "Ask AI" responses
```

**Dependency law (unchanged):**
```
@riai/canvas-contracts     →  zero deps
@riai/canvas-ui            →  zero deps on shell or contracts
@riai/canvas-generative-ui →  depends on @riai/canvas-ui + @riai/canvas-contracts + json-render
Plugins                    →  import @riai/canvas-generative-ui for the renderer.
                              Never import @riai/canvas-shell.
```

`@riai/canvas-generative-ui` owns the dependency on `@json-render/core` and `@json-render/react`. If we ever swap renderer (e.g. to `@a2ui-sdk/react`), only this package changes — plugins and `@riai/canvas-ui` are unaffected, because the contract they touch is the A2UI catalog, not the renderer.

---

## 5. The Component Author Convention

> This is the most important section for the team. The system only works if component developers consistently contribute catalog entries as they build during the migration. Treat it as a standard, not an optional extra. The libraries give you the *mechanism*; this convention gives you the *team discipline*.

### 5.1 The mental model

Every `@riai/canvas-ui` component that should be agent-renderable ships a sibling **catalog entry** — a `defineCatalog`-style declaration co-located with the component. Think of it like a Storybook story or a type export: it lives next to the component forever and is updated in the same PR. There is no "add catalog entries later" — if a component should be in the catalog, its entry lands in the same PR.

It is **opt-in by design** — not every component needs a catalog entry. Layout wrappers, buttons, nav chrome, and form inputs do not. Display components that an agent would plausibly use to answer a data question do.

### 5.2 Decision guide — does this component belong in the catalog?

```
Is the component display/presentational?
  No  → No catalog entry. Hooks, providers, layout utilities, icon wrappers = out.
  Yes ↓
Are its props purely data-driven (strings, numbers, arrays of plain objects)?
  No  → No catalog entry. Event handlers, refs, render props = not agent-renderable.
  Yes ↓
Would an agent plausibly choose this component to answer a data question?
  No  → No catalog entry. Internal chrome, skeletons, modals = out.
  Yes ↓
→ Add a catalog entry (.catalog.ts) next to the component.
```

**Typically in the catalog:** KPI cards, metric displays, data tables, charts, summary panels, alert banners, stat rows, collection/item lists, layout containers (Row/Column/Card).

**Typically not:** layout shells, navigation, form inputs, buttons, icons, skeleton loaders, error boundaries, modals.

### 5.3 What makes a good catalog entry

**Description tells the agent WHEN to use it, not WHAT it is:**
```ts
// Good — answers "when should I use this?"
description: 'Displays a single KPI metric. Prefer a row of KpiCards over a table when there are 6 or fewer metrics.'
// Bad — just describes the visual
description: 'A card that shows a label and a value.'
```

**Prop descriptions are examples, not type restatements:**
```ts
// Good
value: z.string().describe('Formatted metric value, e.g. "1,204" or "$2.4M"')
// Bad
value: z.string().describe('A string value')
```

**Props are JSON-serialisable only — no React types.** An agent cannot produce a `ReactNode`, an `onClick`, or a `ref`. Those are wired by the registry's React implementation, not exposed in the catalog. An icon is a string name, not a node.

**Component names are stable and namespaced.** Core canvas components: `PascalCase`, no prefix (`KpiCard`, `DataTable`). Plugin components: prefixed with plugin id (`Em_CollectionCard`, `Ump_BriefSummary`). Renaming a name is a breaking catalog change (see §9).

### 5.4 PR checklist for new `@riai/canvas-ui` components

```
[ ] Component file:  ComponentName.tsx
[ ] Type export:     ComponentNameProps from the component file
[ ] Index re-export: added to packages/ui/src/index.ts
[ ] If it passes the §5.2 decision guide:
    [ ] Catalog entry:   ComponentName.catalog.ts (Zod props + description)
    [ ] Registry impl:   mapped to the React component in @riai/canvas-generative-ui registry
    [ ] Added to the canvas catalog assembly in @riai/canvas-generative-ui
    [ ] Fixture:         at least one A2UI fixture in fixtures/ that uses this component
```

### 5.5 Review criteria

- Does `description` say *when* to use the component, not just *what* it is?
- Are prop `.describe()` strings examples, not type restatements?
- Are all props JSON-serialisable (no React types in the catalog)?
- Does the component name follow the convention (PascalCase, plugin-prefixed if plugin-specific)?
- Is there at least one A2UI fixture exercising it?
- Is it registered in both the catalog assembly and the React registry?

---

## 6. Catalog Definition & the `@riai/canvas-generative-ui` Package

### 6.1 Repo topology

```
canvas-framework/
└── packages/
    ├── shell-contracts/    @riai/canvas-contracts
    ├── ui/                 @riai/canvas-ui
    │   └── src/components/KpiCard/
    │       ├── KpiCard.tsx
    │       └── KpiCard.catalog.ts      ← NEW: catalog entry (Zod, no React)
    └── generative-ui/      @riai/canvas-generative-ui     ← NEW PACKAGE
        ├── src/
        │   ├── catalog.ts              assembles the canvas catalog (defineCatalog)
        │   ├── registry.tsx            maps catalog names → @riai/canvas-ui React components
        │   ├── renderer.tsx            <CanvasA2UIRenderer/> over @json-render/react
        │   └── build-catalog.ts        compiles catalog → self-contained catalog.json
        ├── catalog/
        │   └── v1/catalog.json         ← BUILD ARTIFACT (A2UI catalog for the backend)
        ├── fixtures/                   A2UI message fixtures for tests + stories
        ├── package.json
        └── vitest.config.ts
```

### 6.2 A catalog entry (co-located in `@riai/canvas-ui`)

```ts
// canvas-framework/packages/ui/src/components/KpiCard/KpiCard.catalog.ts
import { z } from 'zod';
import type { CatalogEntry } from '@riai/canvas-generative-ui';

export const KpiCardCatalog: CatalogEntry = {
  description:
    'Displays a single KPI metric. Use for headline numbers, totals, or summary statistics. ' +
    'Prefer a row of KpiCards over a table when there are 6 or fewer metrics.',
  props: z.object({
    label: z.string().describe('Metric name, e.g. "Total Queries"'),
    value: z.string().describe('Formatted value, e.g. "1,204" or "$2.4M"'),
    trend: z.string().optional().describe('Trend vs previous period, e.g. "+12% vs last month"'),
    sentiment: z.enum(['positive', 'negative', 'neutral']).optional()
      .describe('Colour signal for the trend'),
  }),
};
```

`CatalogEntry` is a thin alias re-exported from `@riai/canvas-generative-ui` over json-render's component-definition shape, so authors never import json-render directly.

### 6.3 Catalog assembly

```ts
// @riai/canvas-generative-ui/src/catalog.ts
import { defineCatalog } from '@json-render/core';
import { KpiCardCatalog }   from '@riai/canvas-ui/src/components/KpiCard/KpiCard.catalog';
import { DataTableCatalog } from '@riai/canvas-ui/src/components/DataTable/DataTable.catalog';
import { CardCatalog }      from '@riai/canvas-ui/src/components/Card/Card.catalog';
// ... one import per catalog component (explicit, not a glob — the catalog is one readable file)

export const CANVAS_CATALOG_ID =
  'https://riai.accenture.com/canvas/catalog/v1/catalog.json';

export const coreCatalog = {
  KpiCard:   KpiCardCatalog,
  DataTable: DataTableCatalog,
  Card:      CardCatalog,
};

/** Merge plugin-contributed entries; reject duplicate component names. */
export function assembleCatalog(pluginEntries: Record<string, CatalogEntry>[] = []) {
  const merged = { ...coreCatalog };
  for (const entries of pluginEntries) {
    for (const [name, entry] of Object.entries(entries)) {
      if (name in merged) throw new Error(`[generative-ui] Duplicate catalog component: ${name}`);
      merged[name] = entry;
    }
  }
  return defineCatalog({ catalogId: CANVAS_CATALOG_ID }, { components: merged });
}
```

### 6.4 The React registry

```tsx
// @riai/canvas-generative-ui/src/registry.tsx
import { defineRegistry } from '@json-render/react';
import { KpiCard, DataTable, Card } from '@riai/canvas-ui';
import { assembleCatalog } from './catalog';

export function buildRegistry(catalog, pluginComponents = {}) {
  return defineRegistry(catalog, {
    components: {
      KpiCard:   ({ props }) => <KpiCard {...props} />,
      DataTable: ({ props }) => <DataTable {...props} />,
      Card:      ({ props, children }) => <Card {...props}>{children}</Card>,
      ...pluginComponents,  // plugin React implementations
    },
  });
}
```

The catalog (data) and the registry (React) are deliberately separate, mirroring json-render's design: the same catalog can drive the renderer *and* be compiled to `catalog.json` for the backend.

### 6.5 The renderer

```tsx
// @riai/canvas-generative-ui/src/renderer.tsx
import { Renderer } from '@json-render/react';

interface CanvasA2UIRendererProps {
  /** A2UI message(s) from the agent (createSurface/surfaceUpdate/beginRendering). */
  message: unknown;
  registry: ReturnType<typeof buildRegistry>;
  /** Rendered when a node references a component not in the catalog (A2UI mandates graceful degradation). */
  fallback?: React.ComponentType<{ componentName: string }>;
}

export function CanvasA2UIRenderer({ message, registry, fallback }: CanvasA2UIRendererProps) {
  return <Renderer message={message} registry={registry} fallback={fallback} />;
}
```

Unknown-component handling is the library's concern (A2UI mandates it), not ours — we only supply the fallback UI.

### 6.6 The `catalog.json` build artifact

```ts
// @riai/canvas-generative-ui/src/build-catalog.ts — run at build time
// Converts the assembled catalog's Zod schemas to JSON Schema and writes a
// self-contained A2UI catalog.json (no external $refs — fully resolved).
// Output: catalog/v1/catalog.json — published alongside the package and
// consumable by the backend team (any language, Python included) over HTTP.
```

This artifact is the contract. The backend team fetches it and validates agent output against it (and, if they later use A2A, advertises it in A2A capability metadata — optional, their concern).

### 6.7 Package exports

```json
{
  "name": "@riai/canvas-generative-ui",
  "exports": {
    ".":      { "types": "./dist/index.d.ts",    "import": "./dist/index.js" },
    "./react":{ "types": "./dist/renderer.d.ts", "import": "./dist/renderer.js" }
  }
}
```
`.` exports the catalog types, `CatalogEntry`, `assembleCatalog`, `CANVAS_CATALOG_ID`, and the `build-catalog` helper (no React). `./react` exports `CanvasA2UIRenderer` and `buildRegistry`.

---

## 7. Plugin Catalog Registration & Negotiation

### 7.1 PluginModule extension

`canvas-framework/packages/shell-contracts/src/plugin.ts` — add one optional field:

```ts
import type { CatalogEntry } from './generative'; // thin type, no json-render import in contracts

export interface PluginModule {
  // ... existing fields unchanged ...

  /**
   * A2UI catalog components this plugin contributes. Names must be globally
   * unique — prefix with the plugin id (e.g. 'Em_CollectionCard'). The shell
   * merges all plugin entries into the canvas catalog at load time.
   */
  generativeCatalog?: Record<string, CatalogEntry>;

  /** React implementations for the plugin's catalog components. */
  generativeComponents?: Record<string, React.ComponentType<any>>;
}
```

### 7.2 Enterprise-memory example

```ts
// EM web/src/plugin.ts
import type { PluginModule } from '@riai/canvas-contracts';
import { CollectionCardCatalog } from './components/CollectionCard/CollectionCard.catalog';
import { CollectionCard } from './components/CollectionCard/CollectionCard';

const plugin: PluginModule = {
  id: 'enterprise-memory-admin',
  routeManifest: { /* ... */ },
  generativeCatalog:    { Em_CollectionCard: CollectionCardCatalog },
  generativeComponents: { Em_CollectionCard: CollectionCard },
};
export default plugin;
```

### 7.3 Shell assembly & catalog negotiation

```tsx
// shell: after all plugins load
import { assembleCatalog, buildRegistry, CANVAS_CATALOG_ID } from '@riai/canvas-generative-ui';
import { CanvasA2UIRenderer } from '@riai/canvas-generative-ui/react';

const pluginEntries     = loadedPlugins.map(p => p.module?.generativeCatalog ?? {});
const pluginComponents  = Object.assign({}, ...loadedPlugins.map(p => p.module?.generativeComponents ?? {}));

const catalog  = assembleCatalog(pluginEntries);
const registry = buildRegistry(catalog, pluginComponents);
```

When the shell (or a plugin's API client) opens an "Ask AI" request, it advertises the catalog id so the backend agent locks to it (whatever transport carries the request):

```ts
metadata: {
  a2uiClientCapabilities: {
    supportedCatalogIds: [CANVAS_CATALOG_ID, 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json'],
  },
}
```

The agent returns A2UI messages; the plugin renders them with `<CanvasA2UIRenderer message={...} registry={registry} />`.

> **Note on dynamic catalogs:** because plugins load at runtime (Module Federation, Phase 2), the *full* catalog can vary by which plugins are mounted. Two strategies, decided in implementation: (a) publish one superset `catalog.json` per release containing all known plugin components, or (b) advertise a composed `catalogId` per session. Start with (a) — simpler, and the backend only needs one artifact per release. Tracked in §12.

---

## 8. What the Backend / Other Teams Consume

| Team | Needs | Source |
|---|---|---|
| Backend (any language, incl. Python) | The trusted catalog to validate agent output against | `catalog/v1/catalog.json` build artifact (HTTP/CDN) |
| Agent authors | Component vocabulary + when to use each | The `description` fields in `catalog.json` (the agent's system context) |
| Frontend plugins | The renderer + registry | `@riai/canvas-generative-ui/react` |
| Plugin developers | `CatalogEntry` type | `@riai/canvas-generative-ui` (or `@riai/canvas-contracts` for the bare type) |

The UI team's single deliverable to the backend team is **`catalog.json`** at a versioned URI. Everything else (rendering, fallbacks, registry) is internal to the frontend.

---

## 9. Versioning (A2UI Model)

We follow A2UI's catalog versioning — we do not invent our own.

- **Catalog id is a versioned URI:** `.../canvas/catalog/v1/catalog.json`. It is an identifier, not a fetch URL; definitions are compiled in.
- **Breaking changes → new version URI (`v2`)**: removing/renaming a component, changing a prop type, adding a required prop without a default, adding/removing container components.
- **Non-breaking → same version**: adding a leaf component, adding an optional prop, removing a prop, doc/description updates.
- **Zero-downtime migration:** the client advertises both versions in preference order (`[".../v2/...", ".../v1/..."]`). Updated agents prefer v2; older agents keep using v1 until they update. No coordinated deploy needed.
- **Graceful degradation is mandated by the spec**, not bolted on: unknown components render a fallback; unknown props are ignored. This is the library's behaviour; we only supply the fallback component.

This maps cleanly onto canvas-framework's existing Phase 1/2 model: a `@riai/canvas-ui` minor that adds a component bumps the catalog within the same version URI; a breaking `@riai/canvas-ui` major mints a new catalog version URI.

---

## 10. Testing Strategy

> **Constraint:** the UI team has no backend and no running agent. **Unlock:** an A2UI message is just JSON. We don't need a live agent to test rendering — we need fixture A2UI messages representing what an agent would emit. Those fixtures double as the UI↔backend contract and as Storybook stories.

### 10.1 Fixtures — the backbone

```
@riai/canvas-generative-ui/fixtures/
├── dashboard-with-kpis.json     happy path: card containing a KpiCard row + DataTable
├── single-table.json            simple tabular result
├── empty-surface.json           agent found nothing to show
├── unknown-component.json       agent referenced a component not in the catalog
├── missing-required-prop.json   malformed message (KpiCard without value)
├── deeply-nested.json           card → sections → tables
└── plugin-components.json       message using Em_CollectionCard
```

Each fixture is a real A2UI message (`createSurface` + `surfaceUpdate` + `beginRendering`). They serve three purposes at once: **test inputs**, **the backend spec** (the backend team reads them to learn what to emit), and **Storybook stories**.

### 10.2 Test levels

**Level 1 — Catalog validity (unit).** Assert every entry has a non-empty `description`, that component names are unique and follow the naming convention, that props are a Zod object, and that `assembleCatalog` rejects duplicate names.

**Level 2 — `catalog.json` artifact (unit).** Build the artifact and assert it is valid JSON Schema, has the right `catalogId`, contains an entry per registered component, and is **self-contained** (no unresolved external `$ref`). This is the contract guard — if it breaks, the backend breaks.

**Level 3 — Fixture conformance (unit).** For every fixture: assert it is valid JSON and that every component it references exists in the assembled catalog (except the intentionally-invalid fixtures, which assert the opposite). This keeps fixtures honest as the catalog evolves.

**Level 4 — Renderer (component tests, jsdom).** Render each fixture through `CanvasA2UIRenderer` with a test registry and assert the right components appear. Explicitly cover: `unknown-component.json` renders the fallback (not a crash), `empty-surface.json` renders nothing, `missing-required-prop.json` degrades gracefully.

**Level 5 — Plugin conformance (in the plugin repo).** Mirror of the federation spec's `plugin-contract.test.ts`: assert the plugin's `generativeCatalog` names are all plugin-prefixed, that every catalog name has a matching `generativeComponents` implementation, and that entries are well-formed.

**Level 6 — Round-trip / instruction quality (optional, CI-gated).** The highest-value test obtainable without the real backend: call the Anthropic API with the catalog rendered as the system context, send a predictable prompt ("show one KPI: total collections = 48"), and assert the model emits a valid A2UI message referencing `KpiCard` with the right props. Gate behind `RUN_LLM_TESTS=true` + `ANTHROPIC_API_KEY`; use the cheapest model (`claude-haiku-4-5-20251001`); never block the main pipeline. This tests whether the catalog *descriptions* actually steer the agent — the one thing fixtures can't.

### 10.3 Storybook

Each fixture maps to a story rendering through `CanvasA2UIRenderer` with the real registry — full visual preview of every agent-output scenario, no backend, no LLM. When a fixture changes, the story updates automatically.

### 10.4 The validation-error loop as a test aid

A2UI defines a `VALIDATION_FAILED` error (with a JSON path) that the client sends back to the agent. In tests, asserting that an invalid fixture produces the correct error path doubles as documentation for the backend team of exactly what we reject and why.

---

## 11. Implementation Sequence

### Phase A — Contract & convention (no renderer wiring yet)
1. Add `@json-render/core` + `@json-render/react` to the workspace; scaffold `@riai/canvas-generative-ui`.
2. Define `CatalogEntry` type and re-export from `@riai/canvas-generative-ui` (+ bare type in `@riai/canvas-contracts`).
3. Add `generativeCatalog` + `generativeComponents` to `PluginModule`.
4. Write `.catalog.ts` for 3 starter components: `KpiCard`, `DataTable`, `Card`.
5. Implement `assembleCatalog` + `build-catalog.ts`; emit `catalog/v1/catalog.json`.

**Deliverable:** the backend team has a real `catalog.json` to build against. No UI wired yet.

### Phase B — Renderer
6. Implement `buildRegistry` and `CanvasA2UIRenderer` over `@json-render/react`.
7. Create 6–8 A2UI fixtures (§10.1).
8. Write Level 1–4 tests; wire fixtures into Storybook.

**Deliverable:** full render path, fully tested with no backend.

### Phase C — Enterprise-memory integration
9. Add `CollectionCard.catalog.ts` + `CollectionCard` impl in EM; register via `generativeCatalog`/`generativeComponents`.
10. Add Level 5 plugin conformance test.
11. Wire the EM "Ask AI" view to call the backend with `supportedCatalogIds` and render the A2UI response with `CanvasA2UIRenderer`.
12. (Optional) Add Level 6 instruction-quality test, CI-gated.

**Deliverable:** end-to-end "Ask AI" → A2UI → rendered dashboard in EM.

### Phase D — Catalog negotiation hardening
13. Decide superset-vs-composed catalog strategy for dynamic plugins (§7.3 note).
14. Align the shell's API client to advertise `a2uiClientCapabilities` consistently on every "Ask AI" request (transport-independent).
15. Publish `catalog.json` to the same CDN/registry as the other `@riai/canvas-*` artifacts.

---

## 12. Out of Scope / Follow-up

1. **Dynamic per-session catalog composition** — if the superset `catalog.json` proves too coarse (e.g. plugins gated by entitlement), move to composed `catalogId`s advertised per session. Start with the superset.
2. **Theming via A2UI `theme`** — A2UI catalogs can carry a `theme` block. Mapping this to `@riai/canvas-ui` design tokens / the existing `themeTokens` plugin mechanism is deferred.
3. **A2UI `functions` / interactive actions** — A2UI supports actions (button → agent callback). First milestone is read-only rendering (dashboards, tables); wire actions once the read path is proven.
4. **Streaming render** — A2UI is streaming-first and json-render renders progressively. Enable once the backend streams; not required for the first milestone.
5. **Renderer swap option** — `@a2ui-sdk/react` remains a documented fallback if json-render ever stops fitting. The A2UI message format keeps this a `@riai/canvas-generative-ui`-local change.
6. **Publishing artifacts** — `catalog.json` and `@riai/canvas-generative-ui` publish alongside the other `@riai/canvas-*` packages (tracked with the federation spec's publish work).
