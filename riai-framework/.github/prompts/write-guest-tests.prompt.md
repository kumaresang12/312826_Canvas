---
mode: agent
description: Write tests for a guest plugin in RIAI Canvas. Covers plugin contract conformance, unit tests for pure functions/hooks, and architecture boundary verification.
---

You are writing tests for a guest plugin in the RIAI Canvas monorepo. Follow
the patterns in the existing test files exactly. All tests go in `tests/` at the
repo root — NOT co-located with source.

## Context you need first

Before writing any tests, read these files:

1. `tests/architecture/plugin-contract.test.ts` — see how contract conformance
   tests are structured (auto-discovery pattern, `plugin.config.json` validation)
2. `tests/shell/services.test.ts` — see the unit test style (Vitest, no DOM,
   `vi.resetModules()` for fresh instances)
3. `packages/shell-contracts/src/plugin.ts` — the full `PluginModule` interface
4. `packages/shell-contracts/src/routes.ts` — the `RouteManifest` interface

## What to generate

### 1. Contract conformance test

The plugin-contract test suite auto-discovers all plugins in `packages/plugins/`
that have a `plugin.config.json`. It already covers the new plugin automatically.

**Verify this is true by checking that the new plugin:**
- Has `packages/plugins/<name>/plugin.config.json` with `id`, `name`, `version`
- Has a default export that is a valid `PluginModule` (the test will catch this)

If `plugin.config.json` is missing or the default export is malformed, fix that
first — the contract test is the ground truth.

### 2. Plugin unit tests

Create `tests/plugins/<name>.test.ts`.

**Always include these tests for every plugin:**

```ts
import { describe, it, expect } from 'vitest';
import pluginModule from '../../packages/plugins/<name>/src/index';

describe('<name> plugin', () => {
  describe('PluginModule structure', () => {
    it('has a non-empty string id', () => {
      expect(typeof pluginModule.id).toBe('string');
      expect(pluginModule.id.length).toBeGreaterThan(0);
    });

    it('id matches plugin.config.json', async () => {
      const { readFileSync } = await import('fs');
      const { resolve } = await import('path');
      const config = JSON.parse(
        readFileSync(
          resolve(__dirname, '../../packages/plugins/<name>/plugin.config.json'),
          'utf8'
        )
      );
      expect(pluginModule.id).toBe(config.id);
    });
  });

  describe('RouteManifest', () => {
    it('has a routeManifest', () => {
      expect(pluginModule.routeManifest).toBeDefined();
    });

    it('guestId is a non-empty string', () => {
      expect(typeof pluginModule.routeManifest?.guestId).toBe('string');
      expect(pluginModule.routeManifest!.guestId.length).toBeGreaterThan(0);
    });

    it('basePath starts with /', () => {
      expect(pluginModule.routeManifest?.basePath).toMatch(/^\//);
    });

    it('has at least one route', () => {
      expect(pluginModule.routeManifest?.routes.length).toBeGreaterThan(0);
    });

    it('every route has a path and a component', () => {
      for (const route of pluginModule.routeManifest!.routes) {
        expect(typeof route.path).toBe('string');
        expect(route.path.length).toBeGreaterThan(0);
        expect(typeof route.component).toBe('function');
      }
    });

    it('requiredGroups is an array when present', () => {
      for (const route of pluginModule.routeManifest!.routes) {
        if (route.requiredGroups !== undefined) {
          expect(Array.isArray(route.requiredGroups)).toBe(true);
        }
      }
    });
  });

  describe('Lifecycle hooks', () => {
    it('onLoad is a function when present', () => {
      if (pluginModule.onLoad !== undefined) {
        expect(typeof pluginModule.onLoad).toBe('function');
      }
    });

    it('onUnload is a function when present', () => {
      if (pluginModule.onUnload !== undefined) {
        expect(typeof pluginModule.onUnload).toBe('function');
      }
    });

    it('onLoad does not throw', () => {
      expect(() => pluginModule.onLoad?.()).not.toThrow();
    });

    it('onUnload does not throw', () => {
      expect(() => pluginModule.onUnload?.()).not.toThrow();
    });
  });

  describe('componentOverrides', () => {
    it('all override values are functions', () => {
      if (pluginModule.componentOverrides) {
        for (const [, component] of Object.entries(pluginModule.componentOverrides)) {
          expect(typeof component).toBe('function');
        }
      }
    });
  });

  describe('themeTokens', () => {
    it('all keys start with -- when themeTokens present', () => {
      if (pluginModule.themeTokens) {
        for (const key of Object.keys(pluginModule.themeTokens)) {
          expect(key).toMatch(/^--/);
        }
      }
    });

    it('all values are non-empty strings when themeTokens present', () => {
      if (pluginModule.themeTokens) {
        for (const value of Object.values(pluginModule.themeTokens)) {
          expect(typeof value).toBe('string');
          expect(value.length).toBeGreaterThan(0);
        }
      }
    });
  });
});
```

### 3. Pure function / hook tests (if applicable)

If the plugin exports pure functions (e.g. data transformers, formatters, ID
normalisation utilities) or custom hooks, add tests for those in the same file.

**Pattern for pure functions:**

```ts
import { describe, it, expect } from 'vitest';
import { myUtilFunction } from '../../packages/plugins/<name>/src/utils/myUtil';

describe('myUtilFunction', () => {
  it('transforms X to Y', () => {
    expect(myUtilFunction('input')).toBe('expected-output');
  });

  it('handles edge case: empty string', () => {
    expect(() => myUtilFunction('')).not.toThrow();
  });
});
```

**Do NOT write tests that require:**
- A DOM (JSDOM) — the vitest config uses `environment: 'node'`
- React rendering (`@testing-library/react`) — those need the shell package's
  own test setup which isn't wired at the root level yet
- Network calls — mock them or test the pure function directly
- Auth tokens or BFF sessions — the test environment has no BFF

### 4. Architecture boundary test (if the plugin has utility files)

If the plugin has utility files that import from shell internals, they will be
caught by `tests/architecture/dependency-rules.test.ts` automatically. Run the
tests after creating any plugin file to verify.

## Running the tests

```bash
pnpm test                              # run all tests
pnpm test:watch                        # watch mode
pnpm test -- tests/plugins/<name>      # run just this plugin's tests
```

All tests must pass before committing. If `dependency-rules.test.ts` fails, fix
the import — do not modify the test.

## What NOT to do

- Do not use `jest` — this project uses `vitest`
- Do not use `.only` or `.skip` in committed test code
- Do not mock the `PluginModule` default export — test the real implementation
- Do not test implementation details of React components at this level —
  component tests belong in the shell package's own Vitest setup (not yet wired)
- Do not add `@testing-library/react` to the root `package.json` without first
  checking `questions/testing-strategy.md`
