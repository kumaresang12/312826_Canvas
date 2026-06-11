---
mode: agent
description: Add a new cross-cutting hook or service to @riai/canvas-contracts. Follows the interface → implementation → re-export pattern. Use this for hooks that every guest plugin might need (e.g. useToast, useBasePath, useShellNavigate).
---

You are adding a new cross-cutting hook or service to the RIAI Canvas shell
contract surface. Follow these steps exactly.

Before starting, read:
- `packages/shell-contracts/src/index.ts` — the current public barrel
- `packages/shell-contracts/src/auth.ts` — an example of how contracts are shaped
- `packages/shell/src/hooks/useAuth.ts` — an example of a shell implementation

## Qualifying question

Ask the user: **Is this hook needed by guest plugins, or only by the shell itself?**

- If **shell-only**: the hook does NOT go in `shell-contracts`. It lives in
  `packages/shell/src/hooks/` only. Skip to Step 4.
- If **needed by guests**: continue with all steps.

---

## Step 1 — Define the interface in `@riai/canvas-contracts`

Create `packages/shell-contracts/src/<hookName>.ts`.

The file should contain:
1. The TypeScript interface or type for the hook's return value
2. A `declare function` for the hook itself (no implementation — contracts has no runtime code)
3. A JSDoc comment explaining what it does and who should use it

**Pattern:**

```ts
// packages/shell-contracts/src/<hookName>.ts

/**
 * <One sentence: what this hook provides and why it is shell-owned>
 *
 * Consumed by guest plugins via import from '@riai/canvas-shell'.
 * Implementation lives in packages/shell/src/hooks/<hookName>.ts.
 */
export interface <HookReturnType> {
  // ... fields
}

export declare function <hookName>(): <HookReturnType>;
```

**Rules for the interface:**
- Keep it minimal — only what every guest actually needs
- Prefer optional fields over required ones (easier to extend without breaking)
- No React imports in `shell-contracts` unless needed for types (it has @types/react as a devDep)
- No business logic, no implementation code

---

## Step 2 — Export from the barrel

Edit `packages/shell-contracts/src/index.ts` and add:

```ts
export type { <HookReturnType> } from './<hookName>';
```

If the hook itself needs to be re-exported (not just its types), add:

```ts
export { <hookName> } from './<hookName>';
```

Note: since `shell-contracts` has no runtime code, hook re-exports from here
only work if the hook implementation is injected at the shell level. The
standard pattern is: types are exported from `shell-contracts`, the implementation
lives in `@riai/canvas-shell` and is re-exported from `packages/shell/src/index.ts`.

---

## Step 3 — Implement in `@riai/canvas-shell`

Create `packages/shell/src/hooks/<hookName>.ts`.

The implementation:
- Must satisfy the interface declared in Step 1
- Should use React Context if state needs to be shared (follow the `useAuth` pattern)
- Should throw a clear error if called outside its Provider (if a Provider is needed)

**Pattern for a simple derived hook (no Provider needed):**

```ts
// packages/shell/src/hooks/<hookName>.ts
import { useCallback } from 'react';
import type { <HookReturnType> } from '@riai/canvas-contracts';

export const <hookName> = (): <HookReturnType> => {
  // implementation
};
```

**Pattern for a Context-backed hook (Provider needed):**

```ts
// packages/shell/src/hooks/<hookName>.ts
import { useContext } from 'react';
import type { <HookReturnType> } from '@riai/canvas-contracts';
import { <HookContext> } from '../contexts/<HookContext>';

export const <hookName> = (): <HookReturnType> => {
  const ctx = useContext(<HookContext>);
  if (!ctx) throw new Error('<hookName> must be called inside <<HookProvider>>');
  return ctx;
};
```

If a Provider is needed, also create:
- `packages/shell/src/contexts/<HookContext>.ts` — the React context object
- `packages/shell/src/providers/<HookProvider>.tsx` — the Provider component
- Add the Provider to `packages/shell/src/App.tsx` provider stack

---

## Step 4 — Re-export from the shell's public barrel

Edit `packages/shell/src/index.ts` (the public barrel) and add:

```ts
export { <hookName> } from './hooks/<hookName>';
```

This is the only file guest plugins should ever import from when using shell hooks:

```ts
// Correct guest usage:
import { <hookName> } from '@riai/canvas-shell';
```

---

## Step 5 — Write a unit test

Add tests to `tests/shell/services.test.ts` (or create a new file
`tests/shell/<hookName>.test.ts` if the hook has meaningful logic).

Test the hook's pure logic. Do NOT test React rendering at this level (the
vitest config uses `environment: 'node'`).

```ts
import { describe, it, expect } from 'vitest';

describe('<hookName>', () => {
  it('does X when Y', () => {
    // test pure logic, not React rendering
  });
});
```

---

## Step 6 — Verify

```bash
pnpm -r lint          # tsc --noEmit across all packages — must pass
pnpm test             # all tests must pass
```

Check that `tests/architecture/dependency-rules.test.ts` still passes — the new
hook in `shell-contracts` must not import from `@riai/canvas-shell`.

---

## Common mistakes to avoid

- ❌ Adding implementation code to `shell-contracts` — it is types-only
- ❌ Making the interface too specific to one use case — contracts should be
  general enough for any guest
- ❌ Forgetting to add the Provider to `App.tsx` when the hook needs a Context
- ❌ Exporting the hook from `shell-contracts` directly when the implementation
  lives in `shell` — types come from `shell-contracts`, the hook itself
  comes from `@riai/canvas-shell`
- ❌ Using `any` in the interface — use proper types or `unknown`

---

## When NOT to add to `shell-contracts`

Check `questions/component-library.md` and `questions/plugin-model.md` before
adding hooks in these areas:

- Design system component hooks (Storybook, theming beyond what exists) — open question
- Role/permission checking (`useCan`) — open question, no RBAC defined yet
- Feature flags (`useFeatureFlag`) — no feature flag service chosen yet
- i18n (`useTranslate`, `useLocale`) — not in scope yet
- Analytics (`useAnalytics`) — not in scope yet

If the question is marked `[ ]` (unanswered), put your proposed interface in the
questions file as a comment and wait for the answer.
