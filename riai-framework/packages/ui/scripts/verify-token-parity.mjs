#!/usr/bin/env node
/**
 * verify-token-parity.mjs — the "validate before we delete" gate.
 *
 * For each hand-authored token CSS file we're considering retiring, this checks:
 * every `--var` it declares is ALSO declared by the Figma-generated CSS, with an
 * EQUAL resolved value (chasing var() chains down to a concrete hex / rgb / px /
 * literal). Reports each var as COVERED · MISMATCH · MISSING.
 *
 *   - COVERED  → generated fully supersedes it; safe to delete this declaration.
 *   - MISMATCH → generated defines it but with a different value (a real change).
 *   - MISSING  → generated doesn't define it at all; deleting would drop the token.
 *
 * A file is safe to retire only when it has zero MISSING and every MISMATCH is a
 * consciously-accepted change (see spec/design-tokens-figma-pipeline.md §7).
 *
 * Usage: node scripts/verify-token-parity.mjs [--theme reinvention] [--mode light]
 * Exposed as checkParity() for the co-located vitest test.
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STYLES = join(__dirname, '../src/styles');

// ─── CSS parsing ────────────────────────────────────────────────────────────

/** Parse a CSS file into [{ selector, name, value }] custom-property decls.
 *  Handles `selector { … }` and Tailwind v4 `@theme { … }` (treated as :root). */
function parseDecls(absPath) {
  let css = readFileSync(absPath, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
  const decls = [];
  const blockRe = /(@theme|[^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = blockRe.exec(css))) {
    const rawSel = m[1].trim();
    const selector = rawSel === '@theme' ? ':root' : rawSel;
    const body = m[2];
    const varRe = /(--[a-z0-9_-]+)\s*:\s*([^;]+);/gi;
    let v;
    while ((v = varRe.exec(body))) {
      decls.push({ selector, name: v[1].trim(), value: v[2].trim() });
    }
  }
  return decls;
}

// ─── value resolution ─────────────────────────────────────────────────────────

/** Recursively resolve a value, chasing var(--x[, fallback]) through `map`. */
function resolve(value, map, seen = new Set()) {
  const varRe = /var\(\s*(--[a-z0-9_-]+)\s*(?:,\s*([^)]+))?\)/i;
  let cur = value.trim();
  let guard = 0;
  while (varRe.test(cur) && guard++ < 50) {
    cur = cur.replace(varRe, (_, name, fallback) => {
      if (seen.has(name)) return fallback?.trim() ?? name;
      if (map.has(name)) {
        const next = map.get(name);
        return resolve(next, map, new Set([...seen, name]));
      }
      return fallback?.trim() ?? `«unresolved:${name}»`;
    });
  }
  return cur.trim();
}

// ─── value normalization (so #307d8a == RGB(48,125,138), spacing tidy) ─────────

function normalize(value) {
  const v = value.trim().toLowerCase();
  const rgb = toRgb(v);
  if (rgb) return `rgb(${rgb.join(',')})`;
  // collapse whitespace, strip trailing zeros on unitful numbers
  return v.replace(/\s+/g, ' ');
}

/** Parse hex / rgb() / rgba() → [r,g,b,a] (a rounded to 3dp). null if not a colour. */
function toRgb(v) {
  let m;
  if ((m = v.match(/^#([0-9a-f]{3,8})$/))) {
    const h = m[1];
    const ex = (s) => parseInt(s.length === 1 ? s + s : s, 16);
    if (h.length === 3) return [ex(h[0]), ex(h[1]), ex(h[2]), 1];
    if (h.length === 4) return [ex(h[0]), ex(h[1]), ex(h[2]), +(ex(h[3]) / 255).toFixed(3)];
    if (h.length === 6) return [ex(h.slice(0, 2)), ex(h.slice(2, 4)), ex(h.slice(4, 6)), 1];
    if (h.length === 8)
      return [ex(h.slice(0, 2)), ex(h.slice(2, 4)), ex(h.slice(4, 6)), +(ex(h.slice(6, 8)) / 255).toFixed(3)];
  }
  if ((m = v.match(/^rgba?\(([^)]+)\)$/))) {
    const parts = m[1].split(/[\s,\/]+/).filter(Boolean);
    if (parts.length >= 3) {
      const [r, g, b] = parts.map((p) => Math.round(parseFloat(p)));
      const a = parts[3] !== undefined ? +parseFloat(parts[3]).toFixed(3) : 1;
      return [r, g, b, a];
    }
  }
  return null;
}

// ─── resolution-context builders ───────────────────────────────────────────────

const F = (rel) => join(STYLES, rel);

/** Build a name→value map from files, for a given theme + mode.
 *  Later files win; theme-scoped and mode-scoped decls override :root. */
function buildMap(files, theme, mode) {
  const map = new Map();
  for (const rel of files) {
    for (const { selector, name, value } of parseDecls(F(rel))) {
      if (!selectorApplies(selector, theme, mode)) continue;
      map.set(name, value);
    }
  }
  return map;
}

function selectorApplies(selector, theme, mode) {
  const s = selector.toLowerCase();
  if (s.includes('.dark-mode') || s.includes('.dark')) return mode === 'dark';
  if (s.includes('[data-theme=')) {
    const m = s.match(/\[data-theme=["']?([a-z0-9-]+)/);
    return m ? m[1] === theme : false;
  }
  return true; // :root, @theme, html/body, etc.
}

// Files that make up the "generated" world (Figma → CSS).
const GEN_FILES = (theme) => [
  `generated/primitives-${theme}.css`,
  'generated/semantic-light.css',
  'generated/semantic-dark.css',
  'generated/radius.css',
  'generated/spacing.css',
  'generated/widths.css',
  'generated/containers.css',
  'generated/typography.css',
];

// The full current world, used to resolve what a hand-authored file means today.
const WORLD_FILES = (theme) => [
  'base/untitled-ui.css',
  'base/neutral-palette.css',
  'base/semantic-light.css',
  'base/semantic-dark.css',
  `themes/${theme}/light.css`,
  `themes/${theme}/dark.css`,
  ...GEN_FILES(theme),
];

// ─── the check ──────────────────────────────────────────────────────────────

export function checkParity({ theme = 'reinvention', mode = 'light' } = {}) {
  const world = buildMap(WORLD_FILES(theme), theme, mode);
  const gen = buildMap(GEN_FILES(theme), theme, mode);

  const candidates =
    mode === 'dark'
      ? ['base/semantic-dark.css', `themes/${theme}/dark.css`, 'base/neutral-palette.css']
      : ['base/semantic-light.css', `themes/${theme}/light.css`, 'base/neutral-palette.css'];

  const report = {};
  for (const rel of candidates) {
    const decls = parseDecls(F(rel)).filter(({ selector }) => selectorApplies(selector, theme, mode));
    const covered = [];
    const mismatch = [];
    const missing = [];
    for (const { name, value } of decls) {
      const want = normalize(resolve(value, world));
      if (!gen.has(name)) {
        missing.push({ name, want });
        continue;
      }
      const got = normalize(resolve(gen.get(name), gen));
      if (want === got) covered.push({ name });
      else mismatch.push({ name, want, got });
    }
    report[rel] = { total: decls.length, covered, mismatch, missing };
  }
  return report;
}

// ─── CLI ──────────────────────────────────────────────────────────────────────

function isMain() {
  return process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
}

if (isMain()) {
  const args = process.argv.slice(2);
  const theme = args[args.indexOf('--theme') + 1] || 'reinvention';
  const mode = args.includes('--mode') ? args[args.indexOf('--mode') + 1] : 'light';
  const report = checkParity({ theme, mode });

  console.log(`\nToken parity — theme="${theme}", mode="${mode}"\n${'─'.repeat(60)}`);
  for (const [file, r] of Object.entries(report)) {
    const verdict = r.missing.length ? '⚠ HAS MISSING' : r.mismatch.length ? '≈ mismatches only' : '✓ fully covered';
    console.log(`\n${file}  —  ${r.covered.length}/${r.total} covered  [${verdict}]`);
    if (r.mismatch.length) {
      console.log(`  MISMATCH (${r.mismatch.length}) — generated differs (a real change):`);
      for (const x of r.mismatch.slice(0, 40)) console.log(`    ${x.name}: had ${x.want} → gen ${x.got}`);
      if (r.mismatch.length > 40) console.log(`    …and ${r.mismatch.length - 40} more`);
    }
    if (r.missing.length) {
      console.log(`  MISSING (${r.missing.length}) — generated has no such token:`);
      for (const x of r.missing.slice(0, 60)) console.log(`    ${x.name} (was ${x.want})`);
      if (r.missing.length > 60) console.log(`    …and ${r.missing.length - 60} more`);
    }
  }
  console.log('');
}
