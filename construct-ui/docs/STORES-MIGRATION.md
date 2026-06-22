# State management — store conventions

**Audience:** any engineer working in `construct-ui` or migrating pages from `web/`.

---

## The decision (Phase 1)

The legacy `web/` app has 25+ global Zustand stores. Rather than design the perfect architecture
upfront and block migration, we take a two-phase approach:

### Phase 1 — Migrate stores to `construct-ui/src/shared/stores/`

All existing stores that are needed by more than one plugin live in `construct-ui/src/shared/stores/`.
This is the immediate unblocking step. No behavioural change — stores work exactly as they do today,
just in a known location that construct-ui controls.

```
construct-ui/
  src/
    shared/
      stores/
        notificationStore.ts      ← cross-cutting (used by many plugins)
        favoritesStore.ts         ← cross-cutting
        canvasSessionStore.ts     ← feature-specific (will move to journey plugin in Tier 3)
        ...
```

Shared stores are initialised once, above the routes, in `src/App.tsx`. Plugins import directly
from `@/shared/stores/...`. No ceremony — just a known address.

**Classification rule** (apply when a store is touched during migration):

> "Is this store used by 2+ plugins, or is it cross-cutting infrastructure (notifications, auth state)?"
> - **Yes** → `construct-ui/src/shared/stores/`. Mount once in App.tsx.
> - **No, only one plugin uses it** → move it inside the plugin package.

When in doubt, start it in `shared/`. It's easier to move a store into a plugin than to untangle a
plugin store that turns out to be needed elsewhere.

---

### Phase 2 — New stores and Tier 3 rewrites use `createStore(deps)`

For any **new** store, and for every store created during a Tier 3 god-component rewrite, use the
dependency-injected factory pattern instead of a global singleton:

```typescript
// ❌ Old pattern — global singleton, untestable, transport coupled
export const useChatStore = create<ChatState>((set) => ({
  sendMessage: async (text) => {
    const res = await fetch('/api/sessions/stream', { ... }); // coupled to real transport
    // ...
  }
}));

// ✅ New pattern — factory, injected deps, testable
export interface ChatStoreDeps {
  sessionId: string;
  transport: ChatTransport;  // interface — fake in tests, real in production
  channel: JourneyChannel;
}

export function createChatStore(deps: ChatStoreDeps): ChatStore {
  return create<ChatStoreState>((set, get) => ({
    // ...
    sendMessage: (text) => {
      deps.transport.send({ text }, (event) => {
        set((s) => chatReducer(s, event));  // pure reducer inside
      });
    },
  }));
}
```

This pattern is validated and running in `chat-journey-reference/` with 22 unit tests. The key
properties it gives you:

- **Testable with a fake transport** — no real SSE, no timers, no `sleep()` in tests
- **Pure reducer inside** — `(state, event) => state` — lets you replay captured sessions and diff
  against legacy output to verify parity
- **No global singletons** — each plugin instance gets its own store; no cross-contamination

---

## Where does logic go? (decision tree)

```
Is it presentational only? (dropdown open, scroll pos, hover, input draft)
  └─ YES → useState IN THE COMPONENT. Don't extract.

Is it a pure data transform? (shape A → shape B, validation, formatting)
  └─ YES → plain exported FUNCTION. No React. Put it next to the store, unit-test it.

Is it shared domain state with behaviour? (messages, canvas doc, streaming state)
  └─ YES → STORE. Wrap a pure reducer if there's meaningful state machine logic.

Is it state that arrives over time from outside? (SSE, websocket, polling)
  └─ YES → TRANSPORT PORT (injected interface). Keep the protocol OUT of the store.

Is it data fetched from a backend? (GET journey, GET history)
  └─ YES → API PORT (interface). Core depends on it; shell/backend.ts injects the real client.

Is it one feature telling another feature something happened?
  └─ YES → typed CHANNEL EVENT. Never a direct import between plugins.
           e.g. JourneyEvent published on JourneyChannel

Is it genuinely shared React behaviour? (focus trap, keyboard nav, subscription lifecycle)
  └─ YES → a hook. This is the small, real reason hooks exist.
```

---

## What NOT to do

- **Don't import between plugins.** If plugin A needs to react to something plugin B did, use a
  channel event via the shell, not a direct import.
- **Don't put RIAI-specific stores in `@riai/canvas-shell`.** Shell stays product-agnostic.
  RIAI stores live in `construct-ui/src/shared/stores/` or inside a plugin.
- **Don't promote a store to `@riai/canvas-contracts` prematurely.** Contracts are types + hooks
  only; adding shared store state there means a contracts update for every store change. Do this
  only for the handful of stores that every plugin genuinely needs (e.g. auth, notifications),
  and only once the pattern is stable.

---

## Relationship to the migration guide

When migrating a page from `web/src/`:

1. Find all stores the page imports.
2. Apply the classification rule above.
3. Cross-cutting stores → check if they're in `shared/stores/` already; if not, move them there
   as a separate PR before migrating the page.
4. Feature-local stores → move them into the plugin package.
5. If you're in a Tier 3 rewrite (Canvas, ChatPanel, Journey): use `createStore(deps)`, not the
   global singleton pattern. Refer to `chat-journey-reference/` as the reference implementation.

See [MIGRATION.md](./MIGRATION.md) for the full per-page recipe.
