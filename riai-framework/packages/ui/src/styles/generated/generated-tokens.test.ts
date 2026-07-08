/**
 * Guards the Figma → CSS token pipeline (style-dictionary.config.mjs).
 * These invariants are what keep theme-switching and the existing var() names
 * working; if the build config or Tokens Studio source drifts in a way that
 * breaks them, this fails loudly rather than shipping visually-broken CSS.
 *
 * Regenerate the files under test with: pnpm build:tokens
 */
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { describe, it, expect } from 'vitest';

const DIR = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => readFileSync(join(DIR, f), 'utf-8');

const FILES = [
  'primitives-reinvention.css',
  // NOTE: no primitives-takeda.css — client brands are NOT bundled (loaded at
  // runtime via generateTheme). See spec/design-tokens-figma-pipeline.md Phase C.
  'semantic-light.css',
  'semantic-dark.css',
  'radius.css',
  'spacing.css',
  'widths.css',
  'containers.css',
  'typography.css',
];

describe('generated design tokens', () => {
  it('emits every expected file', () => {
    for (const f of FILES) expect(existsSync(join(DIR, f)), `${f} missing — run pnpm build:tokens`).toBe(true);
  });

  it('scopes the core reinvention palette with raw values', () => {
    const rai = read('primitives-reinvention.css');
    expect(rai).toContain('[data-theme="reinvention"]');
    expect(rai).toMatch(/--color-brand-600:\s*#307d8a/i); // Re.AI teal
  });

  it('does NOT bundle client brand palettes', () => {
    expect(existsSync(join(DIR, 'primitives-takeda.css'))).toBe(false);
  });

  it('emits semantic light tokens as var() refs at :root (not baked values)', () => {
    const light = read('semantic-light.css');
    expect(light).toMatch(/^:root\s*\{/m);
    // theme switching requires indirection, not a hard-coded hex
    expect(light).toMatch(/--color-text-primary:\s*var\(--color-neutral-900\)/);
    expect(light).not.toMatch(/--color-text-primary:\s*#/);
  });

  it('scopes dark-mode semantics under .dark-mode', () => {
    expect(read('semantic-dark.css')).toContain('.dark-mode');
  });

  it('preserves underscores in semantic token names', () => {
    expect(read('semantic-light.css')).toMatch(/--color-text-secondary_hover:/);
  });

  it('uses Figma radius values (radius-xs = 4px)', () => {
    expect(read('radius.css')).toMatch(/--radius-xs:\s*4px/);
  });

  it('emits paired line-heights and numeric font-weights', () => {
    const typo = read('typography.css');
    expect(typo).toMatch(/--text-xs:\s*12px/);
    expect(typo).toMatch(/--text-xs--line-height:\s*18px/);
    expect(typo).toMatch(/--font-weight-semibold:\s*600/); // transformed from "Semibold"
  });
});
