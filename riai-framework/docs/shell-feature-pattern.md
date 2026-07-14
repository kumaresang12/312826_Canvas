# Shell feature pattern — headless brains + replaceable rendering

Every feature added to `@riai/canvas-shell` that manages data, state, or async
operations must follow this pattern. The sidebar is the reference implementation.

---

## The rule

**Expose the logic as hooks first. Default components are optional rendering on top.**

A shell feature has two layers:

```
Provider  (manages lifecycle, calls adapters, owns cancellation + error state)
    │
    └── Context  (the typed seam — what the feature exposes to the tree)
            │
            ├── useSidebarData()       ← the "brains" — composable, testable
            ├── useSidebarActions()
            └── useFederatedSidebar()
                    │
                    └── <RecentChatsSection />   ← default rendering, optional
                        <ProjectsSection />       ← consumer replaces these,
                        <ArchivedSection />         not the hooks
```

Consumers (RIAI, UMP, VS Code extension) share the same hooks. They replace
the rendering when their UI differs, without touching the data logic.

---

## Why this matters

The framework has three consumers today. When you put logic in a component you
force every consumer to either accept that component or copy the logic. When you
put logic in a hook you give every consumer the ability to build their own UI
while sharing the brains. The hook is the stable API. The component is a
convenience.

---

## The four parts of every shell feature

### 1. The interface (in `@riai/canvas-contracts`)

Define the adapter interface and domain types **before** writing any implementation.
This is the contract between the framework and the consumer's backend.

```ts
// packages/shell-contracts/src/sidebar/adapter.ts
export interface SidebarDataAdapter {
  fetchRecentChats(): Promise<ChatEntry[]>;
  createChat(title?: string): Promise<ChatEntry>;
  // ...
}
```

Consumers implement this interface. The framework never calls a specific
implementation — only the interface.

### 2. The Provider (in `packages/shell/src/<feature>/`)

Owns async lifecycles: calling the adapter, managing loading/error state,
cancelling stale requests. Publishes data via React context.

```ts
// SidebarDataProvider.tsx
export const SidebarDataContext = createContext<SidebarDataContextValue | null>(null);

export const SidebarDataProvider: React.FC<{ config?: SidebarConfig; children: ReactNode }> = ({
  config,
  children,
}) => {
  // fetch, cancel, error handling all live here
  return <SidebarDataContext.Provider value={value}>{children}</SidebarDataContext.Provider>;
};
```

The Provider is wired once by `CanvasProvider` — no consumer touches it directly.

### 3. The hooks (importable from `@riai/canvas-shell/<feature>` subpath)

Each hook is a thin read of context. Keep them small and single-purpose so
consumers can compose them.

```ts
export function useSidebarData(): SidebarDataContextValue { ... }
export function useSidebarActions(): SidebarActionsValue { ... }
```

This is the public brain API. Document it. Test it. Treat it as stable.

### 4. Default components (in `packages/shell/src/components/Layout/<feature>/`)

Build after the hooks are solid. These are one valid rendering of the hooks —
not the rendering. Annotate props that allow consumers to filter or extend
behaviour without replacing the whole component.

```tsx
// RecentChatsSection.tsx
interface RecentChatsSectionProps {
  filter?: (chats: ChatEntry[]) => ChatEntry[]; // consumer filters without re-implementing
}
```

Export default components from `@riai/canvas-shell` so consumers can use them
directly or cherry-pick sections.

---

## What NOT to do

**Don't build logic into the component.**

```tsx
// ❌ wrong — data fetching in the component means consumers can't replace the UI
const Sidebar: React.FC = () => {
  const [chats, setChats] = useState<ChatEntry[]>([]);
  useEffect(() => { fetch('/v1/chat-sessions').then(r => r.json()).then(setChats); }, []);
  return <ul>{chats.map(c => <li key={c.chat_id}>{c.title}</li>)}</ul>;
};

// ✅ right — data is in the hook, component is a renderer
const RecentChatsSection: React.FC = () => {
  const { allChats } = useSidebarData();
  return <ul>{allChats.map(c => <li key={c.chat_id}>{c.title}</li>)}</ul>;
};
```

**Don't start with the component.** Design the hook signature first — that is
the API. If you can't describe the hook signature you don't understand the
feature's data model yet.

---

## The sidebar as reference implementation

| Part | File |
|---|---|
| Interface | `packages/shell-contracts/src/sidebar/adapter.ts` |
| Domain types | `packages/shell-contracts/src/api/chat/index.ts` etc. |
| Provider | `packages/shell/src/sidebar/SidebarDataProvider.tsx` |
| Hooks | `packages/shell/src/sidebar/useSidebarData.ts` / `useSidebarActions.ts` |
| Default components | `packages/shell/src/components/Layout/sidebar/` |
| Tests | `packages/shell/src/sidebar/__tests__/` |

Read the provider + hooks before reading the components. The components should
be the simplest part.

---

## Wiring into `CanvasProvider`

Shell features are activated via props on `CanvasProvider`, not by consumers
manually mounting providers. When adding a new feature:

1. Add a config prop to `CanvasProvider` (e.g. `sidebar?: SidebarConfig`).
2. `CanvasProvider` memoises the config and wraps children in the feature's
   Provider.
3. Consumer activates the feature with a one-liner: `<CanvasProvider sidebar={{ adapter }} />`.

---

## Checklist for a new shell feature

- [ ] Interface defined in `@riai/canvas-contracts` before any implementation
- [ ] Domain types in `@riai/canvas-contracts/api/<feature>`
- [ ] Provider owns all side effects; no fetch calls in components or hooks
- [ ] Hooks are the public API — documented, exported via a subpath (`@riai/canvas-shell/<feature>`)
- [ ] Default components use only the feature's own hooks (no direct fetch)
- [ ] Props on default components allow filter/override without full replacement
- [ ] `CanvasProvider` wires the Provider — consumers don't mount Providers manually
- [ ] Tests cover the hooks in isolation (mock the context value, not the network)
- [ ] Architecture tests still pass (`pnpm packages:ci`)
