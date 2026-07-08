#!/usr/bin/env node
/**
 * figma-sync.mjs — pull Figma variables + gradient paint styles → DTCG token JSON
 *
 * Reads variable collections and fill/gradient paint styles from a Figma file
 * and writes them as DTCG-format JSON into riai-framework/tokens/, which is the
 * source of record for the token pipeline (style-dictionary picks it up from there).
 *
 * Usage:
 *   node scripts/figma-sync.mjs               # reads .env.figma for credentials
 *   node scripts/figma-sync.mjs --dry-run      # show what would change; write nothing
 *   node scripts/figma-sync.mjs --list         # inspect file contents, then exit
 *   node scripts/figma-sync.mjs --file <key>   # override FIGMA_FILE
 *
 * Credentials (set either as env vars or in riai-framework/.env.figma — gitignored):
 *   FIGMA_TOKEN=figd_...       Personal Access Token (needs "Read variables" scope)
 *   FIGMA_FILE=AbCdEfGhIj      File key from the Figma URL: figma.com/design/<KEY>/...
 *
 * After sync:
 *   Review the diff in tokens/, then run `pnpm build:tokens` inside packages/ui
 *   to regenerate the CSS. Commit both the token JSON + generated CSS together.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const TOKENS_DIR = join(ROOT, 'tokens');

// ─── CLI & credentials ────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const LIST_ONLY = args.includes('--list');
const fileArgIdx = args.indexOf('--file');

let TOKEN = process.env.FIGMA_TOKEN;
let FILE_KEY = fileArgIdx !== -1 ? args[fileArgIdx + 1] : process.env.FIGMA_FILE;

// Load from .env.figma if present
const dotEnvPath = join(ROOT, '.env.figma');
if (existsSync(dotEnvPath)) {
  for (const line of readFileSync(dotEnvPath, 'utf8').split('\n')) {
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key === 'FIGMA_TOKEN' && !TOKEN) TOKEN = val;
    if (key === 'FIGMA_FILE' && !FILE_KEY) FILE_KEY = val;
  }
}

if (!TOKEN) {
  console.error(
    '❌  FIGMA_TOKEN is required.\n' +
      '   Add it to riai-framework/.env.figma (gitignored) or set as an env var.\n' +
      '   See .env.figma.example for the format.',
  );
  process.exit(1);
}
if (!FILE_KEY) {
  console.error(
    '❌  FIGMA_FILE is required.\n' +
      '   Add it to riai-framework/.env.figma, pass --file <key>, or set as an env var.\n' +
      '   The key is the segment after /design/ in your Figma URL.',
  );
  process.exit(1);
}

// ─── Figma REST API ───────────────────────────────────────────────────────────

async function figma(path, { allowedFailures = [] } = {}) {
  const url = `https://api.figma.com/v1${path}`;
  const res = await fetch(url, { headers: { 'X-Figma-Token': TOKEN } });
  if (!res.ok) {
    if (allowedFailures.includes(res.status)) {
      return { __status: res.status, __body: await res.text().catch(() => '') };
    }
    const body = await res.text().catch(() => '');
    throw new Error(`Figma API ${path} → HTTP ${res.status}\n${body.slice(0, 600)}`);
  }
  return res.json();
}

// ─── Value helpers ────────────────────────────────────────────────────────────

/** Figma RGBA (normalised 0–1) → CSS hex or rgba() string */
function figmaColorToCss({ r, g, b, a = 1 }) {
  const hex2 = (n) => Math.round(n * 255).toString(16).padStart(2, '0');
  if (Math.round(a * 1000) < 1000)
    return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${+a.toFixed(3)})`;
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
}

/** Return uppercase 6-digit hex from a CSS hex string, or null if not a solid hex */
function toHex6(v) {
  const m = typeof v === 'string' && v.match(/^#([0-9a-f]{6})$/i);
  return m ? m[1].toUpperCase() : null;
}

/**
 * Normalize a single Figma name segment to a clean token key:
 *   "text-primary (900)" → "text-primary"
 *   "Neutral (alpha)"    → "neutral-alpha"
 *   "Colors"             → "color"        (strip trailing 's' on well-known group names)
 *   "Brand"              → "brand"
 */
const STRIP_PLURAL = new Set(['colors', 'spacings', 'widths']);
function normalizeSegment(s) {
  const stripped = s
    .replace(/\s*\([^)]*\)\s*$/, '') // strip trailing (hint)
    .replace(/\s*\([^)]*\)\s*/g, (m) => `-${m.replace(/[()]/g, '').trim()}-`) // inline (hint) → -hint-
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, '') // strip chars that aren't valid CSS ident (>, <, =, etc.)
    .replace(/\s+/g, '-')  // spaces → hyphens
    .replace(/-+/g, '-')   // collapse multiple hyphens
    .replace(/^-|-$/g, ''); // trim leading/trailing hyphens
  // Singularize well-known group names so "Colors" → "color" matches our existing vars
  return STRIP_PLURAL.has(stripped) ? stripped.slice(0, -1) : stripped;
}

/**
 * Convert a Figma variable name (slash-separated) to normalized path parts.
 * "Colors/Text/text-primary (900)" → ["color","text-primary"]  (org group collapsed)
 * "Colors/Brand/400"               → ["color","brand","400"]
 * "text-primary (900)"             → ["text-primary"]  (no slash = single segment)
 */
function varNameToParts(name) {
  const raw = name.split('/').map(normalizeSegment).filter(Boolean);
  return collapseRedundantGroups(raw);
}

/**
 * Build a DTCG reference path from a Figma variable name.
 * "Colors/Neutral/900" → "color.neutral.900"
 */
function varNameToRef(name) {
  return varNameToParts(name).join('.');
}

/** Slugify to kebab-case */
function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** True for collections whose FLOAT variables represent CSS pixel values */
function isDimensionCollection(collectionName) {
  return /radius|spacing|width|container|typograph/i.test(collectionName);
}

/**
 * Collapse intermediate Figma organization groups that are redundant because
 * the leaf name already embeds the same prefix.
 *
 * Figma designers put variables like "text-primary" under a "Text" folder for
 * visual grouping — but that "Text" segment shouldn't appear in the CSS var name
 * alongside the leaf that already starts with "text-". Same for Border/border-*,
 * Background/bg-*, Foreground/fg-*, FontFamily/font-family-* etc.
 *
 * Examples:
 *   ["color","text","text-primary"]       → ["color","text-primary"]
 *   ["color","border","border-primary"]   → ["color","border-primary"]
 *   ["color","background","bg-primary"]   → ["color","bg-primary"]
 *   ["color","foreground","fg-primary"]   → ["color","fg-primary"]
 *   ["font-family","font-family-body"]    → ["font-family-body"]
 *   ["color","brand","400"]               → ["color","brand","400"]   (no collapse)
 */
const GROUP_ABBREVIATIONS = {
  background: 'bg',
  foreground: 'fg',
  component: 'comp',
};

function collapseRedundantGroups(parts) {
  const result = [];
  for (let i = 0; i < parts.length; i++) {
    const cur = parts[i];
    const next = parts[i + 1];
    if (next) {
      const abbrev = GROUP_ABBREVIATIONS[cur] ?? cur;
      const nextIsPrefixed =
        next === cur || next === abbrev ||
        next.startsWith(cur + '-') || next.startsWith(cur + '_') ||
        next.startsWith(abbrev + '-') || next.startsWith(abbrev + '_');
      if (nextIsPrefixed) continue; // drop this organizational group
    }
    result.push(cur);
  }
  return result;
}

/**
 * Stray Figma workspace annotations that leak through as group names.
 * Variables/groups matching this pattern are skipped entirely.
 */
const ANNOTATION_RE = /^(Approach|Width MOVE|_Notes|🚫|⚠️|TODO|DO NOT|DEPRECATED)/i;

/** Set a deeply nested value, creating intermediate objects as needed */
function setDeep(obj, parts, value) {
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts.at(-1)] = value;
}

// ─── Collection → output file mapping ────────────────────────────────────────
//
// Maps a Figma collection name + mode name to a file path under tokens/.
// Rules are tested in order — first match wins.
//
// `byMode: true` means the collection has multiple modes (e.g. Light / Dark)
// and each mode writes to a different file. `modeMap` does a partial-match on
// the mode name (case-insensitive substring).
//
// RUN WITH --list TO SEE YOUR ACTUAL COLLECTION NAMES, then adjust rules here.
//
const COLLECTION_RULES = [
  // Primitives — multi-brand: mode name selects the brand file.
  // "_Primitives" in Figma has modes "RAI" and "Takeda".
  {
    match: /^_?primitiv/i,
    byMode: true,
    modeMap: { rai: 'primitives/rai.json', takeda: 'primitives/takeda.json' },
  },
  // Semantic / mode-split (Figma: "1. Color modes" with Light mode / Dark mode)
  {
    match: /color.*mode|mode.*color|^\d+\.\s*color/i,
    byMode: true,
    modeMap: { light: 'semantic/light.json', dark: 'semantic/dark.json' },
  },
  // Dimension + typography — no anchors; Figma names these "2. Radius", "3. Spacing" etc.
  { match: /radius/i,      file: 'radius.json' },
  { match: /spacing/i,     file: 'spacing.json' },
  { match: /width/i,       file: 'widths.json' },
  { match: /container/i,   file: 'containers.json' },
  { match: /typograph/i,   file: 'typography.json' },
];

function resolveOutputFile(collectionName, modeName) {
  for (const rule of COLLECTION_RULES) {
    if (!rule.match.test(collectionName)) continue;
    if (rule.byMode) {
      const lower = modeName.toLowerCase();
      for (const [key, file] of Object.entries(rule.modeMap)) {
        if (lower.includes(key)) return file;
      }
      return `semantic/${slug(modeName)}.json`; // fallback for unknown mode names
    }
    return rule.file;
  }
  // Fallback: derive from collection + mode name
  const modeIsDefault = /^(value|default|mode\s*1?)$/i.test(modeName.trim());
  return modeIsDefault ? `${slug(collectionName)}.json` : `${slug(collectionName)}-${slug(modeName)}.json`;
}

// ─── Variable → DTCG entry ────────────────────────────────────────────────────

/**
 * Convert a Figma variable + mode to a DTCG token entry.
 *
 * options.inferDimension      — treat FLOAT as `dimension` + add `px` (spacing/radius/etc.)
 * options.visited             — cycle guard for inline resolution
 * options.variableCollections — full collections map; needed to find the default mode of a
 *                               cross-collection ref (its mode IDs differ from ours)
 */
function variableToEntry(variable, modeId, variablesById, options = {}) {
  const { inferDimension = false, visited = new Set(), variableCollections = {} } = options;
  const raw = variable.valuesByMode[modeId];
  if (raw === undefined) return null;

  // Variable alias
  if (typeof raw === 'object' && raw !== null && raw.type === 'VARIABLE_ALIAS') {
    const ref = variablesById[raw.id];
    if (!ref) return null;

    const isSameCollection = ref.variableCollectionId === variable.variableCollectionId;

    if (isSameCollection || inferDimension) {
      // Resolve inline when:
      //   a) Same-collection alias (spacing-xs → Spacing.1 (4px) in same collection)
      //   b) Dimension collection alias (container-padding → Spacing.N in _Primitives)
      //      Concrete px values don't need cross-collection SD references.
      if (visited.has(ref.id)) return null; // cycle guard

      // When crossing collection boundaries, the modeId won't exist on the ref —
      // use the referenced collection's defaultModeId instead.
      let refModeId = modeId;
      if (!isSameCollection) {
        const refCol = variableCollections[ref.variableCollectionId];
        refModeId = refCol?.defaultModeId ?? refCol?.modes?.[0]?.modeId ?? modeId;
      }

      return variableToEntry(ref, refModeId, variablesById, {
        inferDimension,
        visited: new Set([...visited, variable.id]),
        variableCollections,
      });
    }

    // Cross-collection alias → normalised DTCG {path.reference}
    const dtcgType = variable.resolvedType === 'COLOR' ? 'color'
      : variable.resolvedType === 'FLOAT' ? (inferDimension ? 'dimension' : 'number')
      : 'string';
    return { $type: dtcgType, $value: `{${varNameToRef(ref.name)}}` };
  }

  // Concrete value
  switch (variable.resolvedType) {
    case 'COLOR':
      return { $type: 'color', $value: figmaColorToCss(raw) };
    case 'FLOAT':
      return inferDimension
        ? { $type: 'dimension', $value: `${raw}px` }
        : { $type: 'number',    $value: raw };
    case 'STRING':
      return { $type: 'string',  $value: String(raw) };
    case 'BOOLEAN':
      return { $type: 'boolean', $value: Boolean(raw) };
    default:
      return { $type: 'string',  $value: String(raw) };
  }
}

// ─── Gradient paint styles ────────────────────────────────────────────────────

/**
 * Build a hex-color → token-path index from the DTCG trees we just extracted.
 * Used to resolve gradient stop colors back to token references where possible,
 * keeping gradients themeable rather than hardcoded.
 */
function buildColorIndex(trees) {
  const index = new Map(); // "#RRGGBB" → "color.brand.400"
  function walk(node, path) {
    if (node?.$type === 'color' && node.$value) {
      const h = toHex6(node.$value);
      if (h) index.set(h, path.join('.'));
      return;
    }
    if (node?.$type || node?.$value) return;
    for (const [k, v] of Object.entries(node ?? {})) {
      if (k.startsWith('$') || typeof v !== 'object') continue;
      walk(v, [...path, k]);
    }
  }
  for (const tree of Object.values(trees)) walk(tree, []);
  return index;
}

/**
 * Resolve a Figma gradient stop color to a CSS var() or a literal CSS color.
 * We emit var() directly (not a DTCG {ref}) so that Style Dictionary doesn't
 * try to resolve the gradient string as a token reference — the gradient value
 * is a plain CSS string that the gradient/css-vars transform passes through as-is.
 */
function resolveStopColor(figmaColor, colorIndex) {
  const css = figmaColorToCss(figmaColor);
  const hex = toHex6(css);
  if (hex && colorIndex.has(hex)) {
    const tokenPath = colorIndex.get(hex); // "color.brand.400"
    return `var(--${tokenPath.split('.').join('-')})`; // "var(--color-brand-400)"
  }
  return css;
}

/**
 * Derive the CSS gradient angle from Figma's gradient handle positions.
 * Figma represents the gradient as start/end/perpendicular points in frame-local
 * coordinates (0–1). Mapping to CSS: 0deg = top, 90deg = right.
 */
function gradientAngleDeg(fill) {
  const pts = fill.gradientHandlePositions;
  if (pts?.length >= 2) {
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    const deg = Math.round(Math.atan2(dy, dx) * (180 / Math.PI) + 90);
    return ((deg % 360) + 360) % 360;
  }
  return 90;
}

async function syncGradients(colorIndex) {
  process.stdout.write('  Fetching fill styles… ');
  const stylesResp = await figma(`/files/${FILE_KEY}/styles`);
  // Filter to only Gradient-named styles up front — Figma files commonly have
  // hundreds of fill styles (avatar photos, brand images, etc.) that are not
  // gradients. Fetching nodes for all of them is slow and wasteful.
  const allFills = (stylesResp.meta?.styles ?? []).filter((s) => s.style_type === 'FILL');
  const fillStyles = allFills.filter((s) => /^gradient\//i.test(s.name));

  console.log(`${allFills.length} fill styles total, ${fillStyles.length} named Gradient/*.`);

  if (!fillStyles.length) {
    console.log('  No Gradient/* paint styles found — skipping gradient extraction.');
    return null;
  }

  // Batch-fetch only the gradient style nodes to get actual paint data.
  // Requires file_content:read scope — degrade gracefully if missing.
  const ids = fillStyles.map((s) => s.node_id).join(',');
  process.stdout.write(`  Fetching ${fillStyles.length} style node(s)… `);
  const nodesResp = await figma(
    `/files/${FILE_KEY}/nodes?ids=${encodeURIComponent(ids)}`,
    { allowedFailures: [403] },
  );
  if (nodesResp.__status === 403) {
    console.log('');
    console.warn(
      '  ⚠️  HTTP 403 — gradient extraction skipped.\n' +
      '     Your PAT is missing the  file_content:read  scope.\n' +
      '     Regenerate it at figma.com → Settings → Security with all three\n' +
      '     required scopes (see .env.figma.example), then re-run figma:sync.',
    );
    return null;
  }
  console.log('done.');

  const gradientTree = {};
  let count = 0;

  for (const style of fillStyles) {
    const node = nodesResp.nodes?.[style.node_id]?.document;
    const fills = node?.fills ?? [];

    for (const fill of fills) {
      if (fill.type !== 'GRADIENT_LINEAR') continue; // radial/angular gradients: future work

      const stops = fill.gradientStops.map((stop) => {
        const color = resolveStopColor(stop.color, colorIndex);
        return `${color} ${Math.round(stop.position * 100)}%`;
      });
      const angle = gradientAngleDeg(fill);

      // Normalise path (e.g. "Gradient/Border/Brand" → ["gradient","border","brand"])
      const parts = varNameToParts(style.name);
      const entry = {
        $type: 'gradient',
        $value: `linear-gradient(${angle}deg, ${stops.join(', ')})`,
      };
      if (style.description) entry.$description = style.description;

      setDeep(gradientTree, parts, entry);
      count++;
    }
  }

  if (!count) {
    console.log('  No GRADIENT_LINEAR fills found in paint styles.');
    return null;
  }

  console.log(`  → ${count} gradient token(s) extracted.`);
  return gradientTree;
}

// ─── File writing ─────────────────────────────────────────────────────────────

function writeJson(absPath, content) {
  const rel = absPath.replace(ROOT + '/', '');
  if (DRY_RUN) {
    console.log(`  [dry-run]  ${rel}`);
    return;
  }
  const dir = dirname(absPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(absPath, JSON.stringify(content, null, 2) + '\n', 'utf8');
  console.log(`  ✓  ${rel}`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`\nfigma-sync  file=${FILE_KEY}${DRY_RUN ? '  [dry-run]' : ''}\n`);

  // 1. Fetch variables
  process.stdout.write('Fetching variables… ');
  const { meta } = await figma(`/files/${FILE_KEY}/variables/local`);
  const { variableCollections = {}, variables = {} } = meta;
  const collections = Object.values(variableCollections);
  console.log(`${collections.length} collection(s), ${Object.keys(variables).length} variable(s).`);

  // --list: report what the file contains, then exit
  if (LIST_ONLY) {
    console.log('\nVariable collections:');
    for (const c of collections) {
      console.log(`  "${c.name}"  modes: [${c.modes.map((m) => m.name).join(', ')}]  vars: ${c.variableIds.length}`);
      for (const mode of c.modes) {
        console.log(`    mode "${mode.name}"  →  tokens/${resolveOutputFile(c.name, mode.name)}`);
      }
    }
    process.stdout.write('\nFetching fill styles… ');
    const sr = await figma(`/files/${FILE_KEY}/styles`);
    const allFills = (sr.meta?.styles ?? []).filter((s) => s.style_type === 'FILL');
    const gradientFills = allFills.filter((s) => /^gradient\//i.test(s.name));
    console.log(`${allFills.length} total, ${gradientFills.length} named Gradient/*.`);
    if (gradientFills.length) {
      console.log('\nGradient/* styles:');
      for (const s of gradientFills) console.log(`  "${s.name}"`);
    }
    console.log('\nHint: if collection→file mappings look wrong, edit COLLECTION_RULES in scripts/figma-sync.mjs.');
    return;
  }

  if (!collections.length) {
    console.warn(
      '⚠️  No variable collections found.\n' +
        '   Run with --list to inspect the file.\n' +
        '   Check that your PAT has the "Read variables" scope.',
    );
    process.exit(0);
  }

  // 2. Build DTCG trees, one per output file
  const trees = {}; // absPath → DTCG JSON object
  const labels = {};

  for (const collection of collections) {
    const inferDimension = isDimensionCollection(collection.name);

    for (const mode of collection.modes) {
      const rel = resolveOutputFile(collection.name, mode.name);
      const abs = join(TOKENS_DIR, rel);
      trees[abs] ??= {};
      labels[abs] ??= [];
      labels[abs].push(`${collection.name} / ${mode.name}`);

      for (const varId of collection.variableIds) {
        const variable = variables[varId];
        if (!variable) continue;

        // Skip stray Figma design annotations (e.g. "Approach #2", "Width MOVE")
        if (ANNOTATION_RE.test(variable.name)) continue;

        const entry = variableToEntry(variable, mode.modeId, variables, { inferDimension, variableCollections });
        if (!entry) continue;

        // Normalise the variable name → DTCG path parts
        const parts = varNameToParts(variable.name);
        if (!parts.length) continue;

        setDeep(trees[abs], parts, entry);
      }
    }
  }

  console.log(`\n${collections.length} collection(s) → ${Object.keys(trees).length} file(s):`);
  for (const [abs, lbls] of Object.entries(labels)) {
    console.log(`  [${lbls.join(' + ')}]  →  tokens/${abs.replace(TOKENS_DIR + '/', '')}`);
  }

  // 3. Gradient paint styles
  console.log('\nGradient paint styles:');
  const colorIndex = buildColorIndex(trees);
  const gradientTree = await syncGradients(colorIndex);
  if (gradientTree) {
    const abs = join(TOKENS_DIR, 'gradients.json');
    trees[abs] = gradientTree;
    labels[abs] = ['Gradient paint styles'];
  }

  // 4. Write all token files
  console.log('\nWriting:');
  for (const [abs, tree] of Object.entries(trees)) {
    writeJson(abs, tree);
  }

  // 5. Keep $metadata.json tokenSetOrder in sync (add new keys; preserve existing order)
  const metaAbs = join(TOKENS_DIR, '$metadata.json');
  if (existsSync(metaAbs)) {
    const existing = JSON.parse(readFileSync(metaAbs, 'utf8'));
    const newKeys = Object.keys(trees).map((p) => p.replace(TOKENS_DIR + '/', '').replace(/\.json$/, ''));
    const merged = [...existing.tokenSetOrder];
    let changed = false;
    for (const k of newKeys) {
      if (!merged.includes(k)) { merged.push(k); changed = true; }
    }
    if (changed) {
      console.log('\nUpdating $metadata.json tokenSetOrder:');
      writeJson(metaAbs, { ...existing, tokenSetOrder: merged });
    }
  }

  const outro = DRY_RUN
    ? '\n✅  Dry run complete — no files written.'
    : '\n✅  Sync complete.\n   Review the diff in tokens/, then:\n   cd packages/ui && pnpm build:tokens';
  console.log(outro);
}

main().catch((err) => {
  console.error('\n❌ ', err.message);
  process.exit(1);
});
