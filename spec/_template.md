# [Feature name] — Shell / Plugin migration spec

> **Status:** S1 🔲 · S2 🔲 · ...
> **Effort estimate:** [S/M/L/XL]
> **Owner:** [name]
> **Branch:** `feat/RIAI-XXXX-<slug>`

---

## 1. Goal

One paragraph. What does "done" look like? What user-visible or developer-facing
behaviour changes?

---

## 2. Motivation

Why are we doing this? What's wrong with the current approach? Reference any
prior analysis or architecture decisions.

---

## 3. Architecture placement

| Concern | Home | Why |
|---|---|---|
| Types / interface | `@riai/canvas-contracts` | Product-agnostic contract |
| Business logic / hooks | `@riai/canvas-shell` or `construct-ui/src/...` | ... |
| Default components | `@riai/canvas-shell` | ... |
| RIAI-specific impl | `construct-ui/src/...` | ... |

Apply the dependency law: `@riai/canvas-contracts` → no deps · `@riai/canvas-ui` → no shell deps ·
`@riai/canvas-shell` → may depend on ui + contracts · plugins → contracts + ui only, never shell.

---

## 4. Phases

### S1 — [name]
**Target package(s):** ...
**What to build:**
- Item 1
- Item 2

**Definition of done:**
- [ ] ...

### S2 — [name]
...

---

## 5. Key interfaces

```ts
// Define the TypeScript interface(s) that form the seam between framework and consumer.
// These go in @riai/canvas-contracts before any implementation starts.
```

---

## 6. Strangler / rollback mechanism

If this is replacing legacy code: how does the new implementation coexist with
the old one during migration? What env var or feature flag gates the switch?
What is the rollback procedure?

---

## 7. What is NOT in scope

List things that could be confused as in-scope but are explicitly deferred.

---

## 8. Risks

| Risk | Mitigation |
|---|---|
| ... | ... |

---

## 9. Acceptance checklist

### S1 gates
- [ ] ...

### S2 gates
- [ ] ...

### Final gate
- [ ] Tests pass (`pnpm packages:ci`)
- [ ] Architecture tests pass
- [ ] QA sign-off on deployed environment (if replacing visible UI)
- [ ] Legacy code deleted / deprecated
