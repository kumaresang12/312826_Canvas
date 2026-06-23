/**
 * Bundle Boundary Tests
 *
 * These tests perform static analysis on source files — no build step required.
 * They enforce the rules that keep plugin code splitting working correctly.
 *
 * Background:
 *   Vite creates a separate async chunk for each `await import(...)` call it finds
 *   at build time. If a plugin is statically imported instead (top-level `import`),
 *   its code collapses into the shell chunk and ships to every user — defeating the
 *   purpose of the Shell + Guest architecture and the `requiredGroups` access gate.
 *
 *   These tests catch that class of mistake before it reaches CI.
 *
 * Related: tests/architecture/dependency-rules.test.ts (enforces the import seam)
 *          packages/shell/vite.config.ts manualChunks (auto-discovers from plugin.config.json)
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve, join } from 'path';

// ─── helpers ─────────────────────────────────────────────────────────────────

const ROOT = resolve(__dirname, '../..');
const SHELL_SRC = join(ROOT, 'packages/shell/src');
const PLUGINS_DIR = join(ROOT, 'packages/plugins');

function readSource(filePath: string): string {
  return readFileSync(filePath, 'utf-8');
}

function findSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules') {
      results.push(...findSourceFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

function extractDynamicPluginImports(source: string): string[] {
  const matches = source.matchAll(/await\s+import\s*\(\s*['"](\@riai\/canvas-[^'"]+)['"]\s*\)/g);
  return [...matches].map(m => m[1]);
}

function extractStaticPluginImports(source: string): { line: number; text: string }[] {
  return source
    .split('\n')
    .map((text, i) => ({ line: i + 1, text }))
    .filter(({ text }) =>
      /^import\s+.+\s+from\s+['"]@riai\/canvas-[^'"]*-plugin['"]/.test(text.trim())
    );
}

// ─── tests ───────────────────────────────────────────────────────────────────

describe('bundle boundary enforcement', () => {
  /**
   * The most critical test.
   *
   * A top-level static import of a plugin package collapses the code-split
   * boundary. Vite sees `import X from '@riai/ump-brief'` and inlines the
   * entire plugin (including heavy deps like @tiptap, @ag-ui/client) into the
   * shell chunk — shipping it to every user regardless of their groups.
   *
   * Only PluginInitializer.ts is permitted to reference plugin packages,
   * and it must do so via `await import(...)` inside a function body.
   */
  it('no shell source file statically imports a plugin package at the top level', () => {
    const files = findSourceFiles(SHELL_SRC);
    const violations: string[] = [];

    for (const file of files) {
      const source = readSource(file);
      const staticImports = extractStaticPluginImports(source);
      for (const { line, text } of staticImports) {
        violations.push(`${file}:${line}  →  ${text.trim()}`);
      }
    }

    if (violations.length > 0) {
      console.error(
        '\nBundle boundary violation!\n' +
        'Static plugin imports collapse code-splitting — every user downloads the plugin code.\n' +
        'Fix: move these imports inside a function and use `await import(...)` instead.\n\n' +
        violations.join('\n')
      );
    }

    expect(violations).toEqual([]);
  });

  /**
   * PluginInitializer is the ONLY place plugins are loaded.
   * Every plugin load must use `await import()` — this is what creates the
   * separate async chunk that users only download if they reach that plugin.
   */
  it('PluginInitializer registers every plugin via await import(), not static imports', () => {
    const initializerPath = join(SHELL_SRC, 'services/PluginInitializer.ts');
    const source = readSource(initializerPath);

    const dynamicImports = extractDynamicPluginImports(source);
    const staticImports = extractStaticPluginImports(source);

    // Must register at least one plugin dynamically
    expect(dynamicImports.length).toBeGreaterThan(0);

    // Must have zero top-level static plugin imports
    if (staticImports.length > 0) {
      console.error(
        '\nPluginInitializer has static plugin imports:\n' +
        staticImports.map(({ line, text }) => `  line ${line}: ${text.trim()}`).join('\n') +
        '\nAll plugin imports must use `await import(...)` inside a function body.'
      );
    }
    expect(staticImports).toHaveLength(0);
  });

  /**
   * Every plugin dynamically imported in PluginInitializer must have a
   * `plugin.config.json` in `packages/plugins/{dirname}/`.
   *
   * The shell's vite.config.ts auto-discovers plugins from these JSON files and
   * generates the `manualChunks` entries automatically. Without a config file the
   * plugin gets an auto-generated chunk name (e.g. "index-BxKq3a1.js"), which:
   *   - Makes the visualizer report hard to read
   *   - Breaks CI size-budget assertions that reference chunks by name
   *   - Means you can't tell in build logs whether the code is isolated or inlined
   *
   * When you add a new plugin to PluginInitializer, add a `plugin.config.json`
   * to its directory. This test will remind you if you forget.
   */
  it('every dynamically imported plugin has a plugin.config.json in packages/plugins/', () => {
    const initializerPath = join(SHELL_SRC, 'services/PluginInitializer.ts');
    const dynamicImports = extractDynamicPluginImports(readSource(initializerPath));
    const missing: string[] = [];

    // Build a map of packageName → dirName by reading each plugin's package.json
    const packageNameToDir = new Map<string, string>();
    for (const entry of readdirSync(PLUGINS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'node_modules') continue;
      const pkgJsonPath = join(PLUGINS_DIR, entry.name, 'package.json');
      if (existsSync(pkgJsonPath)) {
        try {
          const { name } = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'));
          if (name) packageNameToDir.set(name, entry.name);
        } catch { /* ignore */ }
      }
    }

    for (const pkg of dynamicImports) {
      const dirName = packageNameToDir.get(pkg) ?? pkg.replace(/^@[^/]+\//, '');
      const configPath = join(PLUGINS_DIR, dirName, 'plugin.config.json');
      if (!existsSync(configPath)) {
        missing.push(
          `  ${pkg}  →  create packages/plugins/${dirName}/plugin.config.json with at least { "id": "${dirName}" }`
        );
      }
    }

    if (missing.length > 0) {
      console.error(
        '\nMissing plugin.config.json files:\n' +
        missing.join('\n') +
        '\n\nThe shell vite.config.ts auto-discovers plugins from these files to generate named chunks.'
      );
    }

    expect(missing).toHaveLength(0);
  });

  /**
   * Plugins must not import from each other.
   * If plugin A imports plugin B, both get bundled into the same chunk
   * (or create a circular dependency) — violating the dependency law
   * and collapsing the isolation boundary.
   *
   * This mirrors the inter-package import check in dependency-rules.test.ts
   * but focuses on the bundle consequence: inter-plugin imports prevent
   * independent code splitting.
   */
  it('no plugin imports from a sibling plugin package', () => {
    const pluginDirs = readdirSync(PLUGINS_DIR, { withFileTypes: true })
      .filter(d => d.isDirectory() && d.name !== 'node_modules')
      .map(d => join(PLUGINS_DIR, d.name));

    const violations: string[] = [];

    for (const pluginDir of pluginDirs) {
      const srcDir = join(pluginDir, 'src');
      let files: string[] = [];
      try {
        files = findSourceFiles(srcDir);
      } catch {
        continue; // no src dir
      }

      for (const file of files) {
        const source = readSource(file);
        const lines = source.split('\n');
        lines.forEach((line, i) => {
          if (/from\s+['"]@riai\/[^'"]*-plugin['"]/.test(line)) {
            violations.push(`${file}:${i + 1}  →  ${line.trim()}`);
          }
        });
      }
    }

    if (violations.length > 0) {
      console.error(
        '\nPlugin imports sibling plugin — this breaks code splitting and design isolation:\n' +
        violations.join('\n') +
        '\n\nPlugins must only import from @riai/canvas-ui, @riai/canvas-contracts, and external packages.'
      );
    }

    expect(violations).toEqual([]);
  });
});
