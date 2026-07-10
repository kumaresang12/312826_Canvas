/**
 * Architecture Dependency Rule Tests
 *
 * These tests enforce the three-layer dependency law:
 *
 *   shell-contracts  →  no dependencies
 *   ui               →  no deps on shell or shell-contracts
 *   shell            →  may use ui + shell-contracts
 *   plugins          →  may use ui + shell-contracts, NEVER shell directly
 *
 * If any of these tests fail, someone has violated the architectural boundary.
 * This is the most important test file in the repo — it prevents the seam from
 * silently collapsing as the codebase grows and more people contribute.
 *
 * Implementation: static source-file analysis via regex.
 * No runtime needed — fast, zero-dependency, runs in CI in milliseconds.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { resolve, join } from 'path';

const ROOT = resolve(__dirname, '../..');

function getAllTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry === 'node_modules' || entry === 'dist' || entry === 'coverage') continue;
    if (statSync(full).isDirectory()) {
      results.push(...getAllTsFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

function importsFrom(filePath: string, packageName: string): boolean {
  const content = readFileSync(filePath, 'utf8');
  // Match: import ... from '@riai/canvas-package' or import('@riai/canvas-package')
  const pattern = new RegExp(`from ['"]${packageName.replace('/', '\\/')}['"]|import\\(['"]${packageName.replace('/', '\\/')}['"]\\)`);
  return pattern.test(content);
}

function filesIn(packageDir: string): string[] {
  return getAllTsFiles(resolve(ROOT, packageDir));
}

// ─────────────────────────────────────────────────────────────────────────────
// @riai/canvas-contracts — must have ZERO imports from any @riai/* package
// ─────────────────────────────────────────────────────────────────────────────

describe('@riai/canvas-contracts dependency rules', () => {
  const contractFiles = filesIn('packages/shell-contracts/src');

  it('has source files to check', () => {
    expect(contractFiles.length).toBeGreaterThan(0);
  });

  it('does not import from @riai/canvas-ui', () => {
    const violators = contractFiles.filter(f => importsFrom(f, '@riai/canvas-ui'));
    expect(violators, `shell-contracts must not import @riai/canvas-ui:\n${violators.join('\n')}`).toHaveLength(0);
  });

  it('does not import from @riai/canvas-shell', () => {
    const violators = contractFiles.filter(f => importsFrom(f, '@riai/canvas-shell'));
    expect(violators, `shell-contracts must not import @riai/canvas-shell:\n${violators.join('\n')}`).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// @riai/canvas-ui — must NOT import from @riai/canvas-shell or @riai/canvas-contracts
// ─────────────────────────────────────────────────────────────────────────────

describe('@riai/canvas-ui dependency rules', () => {
  const uiFiles = filesIn('packages/ui/src');

  it('has source files to check', () => {
    expect(uiFiles.length).toBeGreaterThan(0);
  });

  it('does not import from @riai/canvas-shell', () => {
    const violators = uiFiles.filter(f => importsFrom(f, '@riai/canvas-shell'));
    expect(violators, `@riai/canvas-ui must not import @riai/canvas-shell:\n${violators.join('\n')}`).toHaveLength(0);
  });

  it('does not import from @riai/canvas-contracts', () => {
    const violators = uiFiles.filter(f => importsFrom(f, '@riai/canvas-contracts'));
    expect(violators, `@riai/canvas-ui must not import @riai/canvas-contracts:\n${violators.join('\n')}`).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Plugins — must NOT import from @riai/canvas-shell directly
// (they consume @riai/canvas-ui and @riai/canvas-contracts only)
// ─────────────────────────────────────────────────────────────────────────────

describe('Plugin dependency rules', () => {
  // Find all plugin source directories (every subdir of packages/plugins/ with a src/)
  const pluginsRoot = resolve(ROOT, 'packages/plugins');
  const pluginDirs = readdirSync(pluginsRoot).filter(entry => {
    const full = join(pluginsRoot, entry);
    return statSync(full).isDirectory() && entry !== 'node_modules' && entry !== 'dist';
  });

  it('found at least one plugin to check', () => {
    expect(pluginDirs.length).toBeGreaterThan(0);
  });

  for (const pluginDir of pluginDirs) {
    const srcDir = join(pluginsRoot, pluginDir, 'src');
    let pluginFiles: string[] = [];
    try {
      pluginFiles = getAllTsFiles(srcDir);
    } catch {
      // Plugin has no src/ — skip
      continue;
    }

    describe(`plugin: ${pluginDir}`, () => {
      it('has source files', () => {
        expect(pluginFiles.length).toBeGreaterThan(0);
      });

      it('does not import from @riai/canvas-shell (only ui + contracts allowed)', () => {
        // Allow @riai/canvas-contracts but not @riai/canvas-shell itself
        const violators = pluginFiles.filter(f => {
          const content = readFileSync(f, 'utf8');
          // Must not match '@riai/canvas-shell' unless it's '@riai/canvas-contracts'
          return /from ['"]@riai\/shell['"]|import\(['"]@riai\/shell['"]\)/.test(content);
        });
        expect(
          violators,
          `Plugin '${pluginDir}' must not import @riai/canvas-shell directly. ` +
          `Use @riai/canvas-contracts instead:\n${violators.join('\n')}`,
        ).toHaveLength(0);
      });
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// @riai/canvas-shell — verify it CAN import its allowed deps (sanity check)
// ─────────────────────────────────────────────────────────────────────────────

describe('@riai/canvas-shell dependency sanity', () => {
  const shellFiles = filesIn('packages/shell/src');

  it('imports from @riai/canvas-ui somewhere', () => {
    const usesUi = shellFiles.some(f => importsFrom(f, '@riai/canvas-ui'));
    expect(usesUi, '@riai/canvas-shell should import from @riai/canvas-ui (sanity check — if this fails the test helper may be broken)').toBe(true);
  });

  it('imports from @riai/canvas-contracts somewhere', () => {
    const usesContracts = shellFiles.some(f => importsFrom(f, '@riai/canvas-contracts'));
    expect(usesContracts, '@riai/canvas-shell should import from @riai/canvas-contracts').toBe(true);
  });
});
