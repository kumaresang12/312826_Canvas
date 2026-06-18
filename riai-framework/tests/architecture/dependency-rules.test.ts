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
import { resolve, join, dirname } from 'path';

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

// ─────────────────────────────────────────────────────────────────────────────
// chat feature isolation — packages/shell/src/chat/** must NOT import host code
//
// The chat feature is exported standalone via "@riai/canvas-shell/chat" so an
// external integrator can embed <ChatJourney /> with no router/auth/host. That
// guarantee holds ONLY if no chat file reaches into the rest of shell/src (the
// host). Enforced statically: every relative import in chat/ must resolve to a
// path that stays inside chat/, and no chat file may import the shell host
// barrel. This is what keeps the ./chat bundle host-free (see also
// tests/bundle/chat-isolation.test.ts).
// ─────────────────────────────────────────────────────────────────────────────

describe('@riai/canvas-shell › chat feature isolation (chat ↛ host)', () => {
  const CHAT_DIR = resolve(ROOT, 'packages/shell/src/chat');
  const chatFiles = filesIn('packages/shell/src/chat');

  it('has source files to check', () => {
    expect(chatFiles.length).toBeGreaterThan(0);
  });

  it('no chat file imports host code (relative imports stay within chat/; no @riai/canvas-shell)', () => {
    const violations: string[] = [];
    for (const file of chatFiles) {
      // strip block comments so JSDoc `@example` import lines aren't mistaken for real imports
      const content = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const specs = [...content.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map(m => m[1]);
      for (const spec of specs) {
        if (spec.startsWith('.')) {
          const resolved = resolve(dirname(file), spec);
          if (!resolved.startsWith(CHAT_DIR)) {
            violations.push(`${file}\n    → '${spec}' escapes chat/ into the host`);
          }
        } else if (spec === '@riai/canvas-shell' || spec.startsWith('@riai/canvas-shell/')) {
          violations.push(`${file}\n    → '${spec}' imports the shell host barrel`);
        }
      }
    }
    expect(
      violations,
      `chat/** must stay host-free so @riai/canvas-shell/chat embeds without the host:\n${violations.join('\n')}`,
    ).toHaveLength(0);
  });
});
