/**
 * Chat Bundle Isolation Test
 *
 * Proves that the "@riai/canvas-shell/chat" standalone export is HOST-FREE: an
 * external integrator who embeds <ChatJourney /> must not download the shell's
 * router/auth/host code.
 *
 * Like the other architecture/bundle suites this is STATIC — no build step. It
 * walks the import graph starting from the chat entry (src/chat/index.ts,
 * which maps to the "./chat" export) and asserts every reachable source file
 * lives under src/chat, and that the only external deps are the allowed leaves.
 *
 * Complements tests/architecture/dependency-rules.test.ts (which enforces the
 * same rule per-file); this models it at the entry-graph / bundle level.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, statSync } from 'fs';
import { resolve, dirname, join } from 'path';

const ROOT = resolve(__dirname, '../..');
const CHAT_DIR = resolve(ROOT, 'packages/shell/src/chat');
const ENTRY = join(CHAT_DIR, 'index.ts');

const ALLOWED_EXTERNALS = new Set([
  'react',
  'react-dom',
  'react/jsx-runtime',
  'zustand',
  '@riai/canvas-contracts',
  '@riai/canvas-ui',
]);

function isFile(p: string): boolean {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

function resolveRelative(fromFile: string, spec: string): string | null {
  const base = resolve(dirname(fromFile), spec);
  // Note: a bare directory specifier (e.g. './core') must resolve to its
  // index file, not the directory itself — so only accept files.
  const candidates = [`${base}.ts`, `${base}.tsx`, base, join(base, 'index.ts'), join(base, 'index.tsx')];
  return candidates.find(isFile) ?? null;
}

function walkGraph(entry: string): { reached: Set<string>; externals: Set<string> } {
  const reached = new Set<string>();
  const externals = new Set<string>();
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop()!;
    if (reached.has(file)) continue;
    reached.add(file);
    // strip block comments so JSDoc `@example` import lines aren't followed as real imports
    const content = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const specs = [...content.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const spec of specs) {
      if (spec.startsWith('.')) {
        const resolved = resolveRelative(file, spec);
        if (resolved) stack.push(resolved);
        else externals.add(spec); // unresolved relative — surfaces as a failure below
      } else {
        externals.add(spec);
      }
    }
  }
  return { reached, externals };
}

describe('@riai/canvas-shell/chat is host-free (what ships in the ./chat bundle)', () => {
  it('the chat entry exists', () => {
    expect(existsSync(ENTRY), `expected chat entry at ${ENTRY}`).toBe(true);
  });

  it('every source file reachable from the chat entry lives under src/chat', () => {
    const { reached } = walkGraph(ENTRY);
    const escapes = [...reached].filter((f) => !f.startsWith(CHAT_DIR));
    expect(
      escapes,
      `These host files are reachable from @riai/canvas-shell/chat and would ship to embedders:\n${escapes.join('\n')}`,
    ).toEqual([]);
  });

  it('only depends on allowed external packages (no host packages)', () => {
    const { externals } = walkGraph(ENTRY);
    const disallowed = [...externals].filter((e) => !ALLOWED_EXTERNALS.has(e));
    expect(
      disallowed,
      `Unexpected deps in the chat bundle graph (must be relative-within-chat or an allowed external):\n${disallowed.join('\n')}`,
    ).toEqual([]);
  });
});
