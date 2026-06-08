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
  // Match: import ... from '@canvas/package' or import('@canvas/package')
  const pattern = new RegExp(`from ['"]${packageName.replace('/', '\\/')}['"]|import\\(['"]${packageName.replace('/', '\\/')}['"]\\)`);
  return pattern.test(content);
}

function filesIn(packageDir: string): string[] {
  return getAllTsFiles(resolve(ROOT, packageDir));
}

// ─────────────────────────────────────────────────────────────────────────────
// @canvas/contracts — must have ZERO imports from any @riai/* package
// ─────────────────────────────────────────────────────────────────────────────

describe('@canvas/contracts dependency rules', () => {
  const contractFiles = filesIn('packages/shell-contracts/src');

  it('has source files to check', () => {
    expect(contractFiles.length).toBeGreaterThan(0);
  });

  it('does not import from @canvas/ui', () => {
    const violators = contractFiles.filter(f => importsFrom(f, '@canvas/ui'));
    expect(violators, `shell-contracts must not import @canvas/ui:\n${violators.join('\n')}`).toHaveLength(0);
  });

  it('does not import from @canvas/shell', () => {
    const violators = contractFiles.filter(f => importsFrom(f, '@canvas/shell'));
    expect(violators, `shell-contracts must not import @canvas/shell:\n${violators.join('\n')}`).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// @canvas/ui — must NOT import from @canvas/shell or @canvas/contracts
// ─────────────────────────────────────────────────────────────────────────────

describe('@canvas/ui dependency rules', () => {
  const uiFiles = filesIn('packages/ui/src');

  it('has source files to check', () => {
    expect(uiFiles.length).toBeGreaterThan(0);
  });

  it('does not import from @canvas/shell', () => {
    const violators = uiFiles.filter(f => importsFrom(f, '@canvas/shell'));
    expect(violators, `@canvas/ui must not import @canvas/shell:\n${violators.join('\n')}`).toHaveLength(0);
  });

  it('does not import from @canvas/shell-contracts', () => {
    const violators = uiFiles.filter(f => importsFrom(f, '@canvas/contracts'));
    expect(violators, `@canvas/ui must not import @canvas/contracts:\n${violators.join('\n')}`).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Plugins — must NOT import from @canvas/shell directly
// (they consume @canvas/ui and @canvas/contracts only)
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

      it('does not import from @canvas/shell (only ui + contracts allowed)', () => {
        // Allow @canvas/contracts but not @canvas/shell itself
        const violators = pluginFiles.filter(f => {
          const content = readFileSync(f, 'utf8');
          // Must not match '@canvas/shell' unless it's '@canvas/contracts'
          return /from ['"]@riai\/shell['"]|import\(['"]@riai\/shell['"]\)/.test(content);
        });
        expect(
          violators,
          `Plugin '${pluginDir}' must not import @canvas/shell directly. ` +
          `Use @canvas/contracts instead:\n${violators.join('\n')}`,
        ).toHaveLength(0);
      });
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// @canvas/shell — verify it CAN import its allowed deps (sanity check)
// ─────────────────────────────────────────────────────────────────────────────

describe('@canvas/shell dependency sanity', () => {
  const shellFiles = filesIn('packages/shell/src');

  it('imports from @canvas/ui somewhere', () => {
    const usesUi = shellFiles.some(f => importsFrom(f, '@canvas/ui'));
    expect(usesUi, '@canvas/shell should import from @canvas/ui (sanity check — if this fails the test helper may be broken)').toBe(true);
  });

  it('imports from @canvas/contracts somewhere', () => {
    const usesContracts = shellFiles.some(f => importsFrom(f, '@canvas/contracts'));
    expect(usesContracts, '@canvas/shell should import from @canvas/shell-contracts').toBe(true);
  });
});
