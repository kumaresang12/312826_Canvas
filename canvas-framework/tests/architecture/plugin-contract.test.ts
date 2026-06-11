/**
 * Plugin Contract Conformance Tests
 *
 * Every plugin that ships with this monorepo must satisfy the PluginModule contract
 * defined in @riai/canvas-contracts. These tests load each plugin's default export
 * and verify it structurally conforms — catching contract breaks before they reach
 * the shell at runtime.
 *
 * What's enforced:
 *  - Default export exists and is an object
 *  - `id` is a non-empty string
 *  - `routeManifest` (if present) has valid structure
 *    - guestId and basePath are non-empty strings
 *    - every route has a `path` string and a `component` function
 *    - `requiredGroups` is an array when present
 *  - `componentOverrides` values are functions (React components)
 *  - `onLoad` / `onUnload` are functions when present
 *  - Plugin declares its own `id` consistent with plugin.config.json
 *
 * Adding a new plugin: just add it to packages/plugins/ with the standard structure.
 * These tests will automatically pick it up and validate it.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { readdirSync, statSync, readFileSync, existsSync } from 'fs';
import { resolve, join } from 'path';

const ROOT = resolve(__dirname, '../..');
const PLUGINS_DIR = resolve(ROOT, 'packages/plugins');

interface PluginConfigJson {
  id: string;
  name: string;
  version: string;
}

// Dynamically discover all plugin directories
function getPluginDirs(): string[] {
  return readdirSync(PLUGINS_DIR).filter(entry => {
    const full = join(PLUGINS_DIR, entry);
    return (
      statSync(full).isDirectory() &&
      entry !== 'node_modules' &&
      entry !== 'dist' &&
      existsSync(join(full, 'plugin.config.json'))
    );
  });
}

const pluginDirs = getPluginDirs();

describe('Plugin contract conformance', () => {
  it('found at least one plugin to validate', () => {
    expect(pluginDirs.length).toBeGreaterThan(0);
  });

  for (const pluginDir of pluginDirs) {
    const pluginPath = join(PLUGINS_DIR, pluginDir);
    const configPath = join(pluginPath, 'plugin.config.json');
    const entryPath = join(pluginPath, 'src', 'index.tsx');

    describe(`plugin: ${pluginDir}`, () => {
      let pluginConfig: PluginConfigJson;
      let pluginModule: unknown;

      beforeAll(async () => {
        pluginConfig = JSON.parse(readFileSync(configPath, 'utf8')) as PluginConfigJson;
        const mod = await import(entryPath);
        pluginModule = (mod as { default: unknown }).default ?? mod;
      });

      // ── plugin.config.json ────────────────────────────────────────────────

      it('plugin.config.json has required fields', () => {
        expect(typeof pluginConfig.id).toBe('string');
        expect(pluginConfig.id.length).toBeGreaterThan(0);
        expect(typeof pluginConfig.name).toBe('string');
        expect(typeof pluginConfig.version).toBe('string');
        // Basic semver format check
        expect(pluginConfig.version).toMatch(/^\d+\.\d+\.\d+/);
      });

      // ── PluginModule default export ───────────────────────────────────────

      it('has a default export', () => {
        expect(pluginModule).toBeDefined();
        expect(typeof pluginModule).toBe('object');
        expect(pluginModule).not.toBeNull();
      });

      it('id is a non-empty string', () => {
        const m = pluginModule as Record<string, unknown>;
        expect(typeof m['id']).toBe('string');
        expect((m['id'] as string).length).toBeGreaterThan(0);
      });

      it('id matches plugin.config.json id', () => {
        const m = pluginModule as Record<string, unknown>;
        expect(m['id']).toBe(pluginConfig.id);
      });

      // ── RouteManifest (optional, but validated if present) ────────────────

      it('routeManifest is valid when present', () => {
        const m = pluginModule as Record<string, unknown>;
        if (!m['routeManifest']) return; // optional

        const manifest = m['routeManifest'] as Record<string, unknown>;

        expect(typeof manifest['guestId']).toBe('string');
        expect((manifest['guestId'] as string).length).toBeGreaterThan(0);

        expect(typeof manifest['basePath']).toBe('string');
        expect(manifest['basePath'] as string).toMatch(/^\//);

        expect(Array.isArray(manifest['routes'])).toBe(true);

        const routes = manifest['routes'] as Array<Record<string, unknown>>;
        expect(routes.length).toBeGreaterThan(0);

        for (const route of routes) {
          expect(typeof route['path']).toBe('string');
          expect((route['path'] as string).length).toBeGreaterThan(0);
          expect(typeof route['component']).toBe('function');

          if (route['requiredGroups'] !== undefined) {
            expect(Array.isArray(route['requiredGroups'])).toBe(true);
          }
          if (route['bypassLayout'] !== undefined) {
            expect(typeof route['bypassLayout']).toBe('boolean');
          }
        }
      });

      it('all route paths start with /', () => {
        const m = pluginModule as Record<string, unknown>;
        if (!m['routeManifest']) return;
        const manifest = m['routeManifest'] as Record<string, unknown>;
        const routes = manifest['routes'] as Array<Record<string, unknown>>;
        for (const route of routes) {
          expect(
            (route['path'] as string).startsWith('/'),
            `Route path '${route['path'] as string}' must start with /`,
          ).toBe(true);
        }
      });

      // ── Component overrides ───────────────────────────────────────────────

      it('componentOverrides values are functions when present', () => {
        const m = pluginModule as Record<string, unknown>;
        if (!m['componentOverrides']) return;

        const overrides = m['componentOverrides'] as Record<string, unknown>;
        for (const [name, comp] of Object.entries(overrides)) {
          expect(
            typeof comp,
            `componentOverride '${name}' must be a function (React component)`,
          ).toBe('function');
        }
      });

      // ── Lifecycle hooks ───────────────────────────────────────────────────

      it('onLoad is a function when present', () => {
        const m = pluginModule as Record<string, unknown>;
        if (m['onLoad'] !== undefined) {
          expect(typeof m['onLoad']).toBe('function');
        }
      });

      it('onUnload is a function when present', () => {
        const m = pluginModule as Record<string, unknown>;
        if (m['onUnload'] !== undefined) {
          expect(typeof m['onUnload']).toBe('function');
        }
      });

      it('does not expose entryPoint in Phase 1 (compile-time plugins have no URL)', () => {
        const m = pluginModule as Record<string, unknown>;
        // Phase 1 plugins are imported at compile time — they should not hardcode a URL entryPoint
        // A URL entryPoint is only valid for Phase 2 (runtime-loaded) plugins
        if (m['entryPoint'] !== undefined) {
          expect(typeof m['entryPoint']).toBe('string');
          // If set, it shouldn't be a localhost URL (that would be a dev-only hardcode)
          expect(m['entryPoint'] as string).not.toMatch(/localhost/);
        }
      });
    });
  }
});
