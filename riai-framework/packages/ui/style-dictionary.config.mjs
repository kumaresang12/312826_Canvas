#!/usr/bin/env node
/**
 * style-dictionary.config.mjs — the TRANSFORM step of the token pipeline.
 *
 *   Figma ──(Tokens Studio plugin → GitHub PR)──▶ riai-framework/tokens/**  (SOURCE)
 *                                                        │
 *                                        style-dictionary + sd-transforms  (THIS FILE)
 *                                                        │
 *                                                        ▼
 *                                             src/styles/generated/*.css   (CONSUMED by globals.css)
 *
 * The token SOURCE lives at the framework root (riai-framework/tokens/), owned
 * by the Tokens Studio plugin — deliberately OUTSIDE this package so designers
 * update it without touching the UI library. @riai/canvas-ui is the sole
 * consumer: this config reads that source and writes the CSS below, which
 * globals.css imports and ThemeProvider exposes. Designers push variable
 * changes from Figma as PRs into riai-framework/tokens/; CI (or a dev) runs
 * `pnpm build:tokens`, which regenerates the CSS. Nothing else changes.
 *
 * Run: pnpm build:tokens   (or: node style-dictionary.config.mjs)
 */

import StyleDictionary from 'style-dictionary';
import { register } from '@tokens-studio/sd-transforms';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
// Token SOURCE lives at the framework root, outside this package (packages/ui/..)
const TOKENS = join(__dirname, '../../tokens');
const OUT = 'src/styles/generated/';

// Registers the Tokens Studio preprocessor + `tokens-studio` transformGroup
// (math evaluation, dimension→px, hex/rgba for CSS, etc.). This is what keeps
// us robust to whatever real Tokens Studio output the plugin pushes later.
register(StyleDictionary);

// ─── Custom name transform ──────────────────────────────────────────────────
// Tailwind v4 convention: `--text-xs` / `--text-xs--line-height`.
// Figma exports font-size and line-height with an extra `text-` group prefix
// (font-size.text-xs, line-height.text-xs) — strip it so we get clean names.
StyleDictionary.registerTransform({
  name: 'name/riai',
  type: 'name',
  transform: (token) => {
    const p = token.path;
    // font-size.text-xs → --text-xs  |  font-size.display-xs → --text-display-xs
    if (p[0] === 'font-size') return `text-${p.slice(1).join('-').replace(/^text-/, '')}`;
    // line-height.text-xs → --text-xs--line-height
    if (p[0] === 'line-height') return `text-${p.slice(1).join('-').replace(/^text-/, '')}--line-height`;
    return p.join('-');
  },
});

// ─── Font-weight numeric transform ──────────────────────────────────────────
// Figma exports font-weight as named strings ("Semibold"). CSS needs numerics.
const WEIGHT_MAP = {
  thin: '100', extralight: '200', light: '300',
  regular: '400', normal: '400',
  medium: '500', semibold: '600', bold: '700',
  extrabold: '800', heavy: '800', black: '900',
};
StyleDictionary.registerTransform({
  name: 'fontWeight/numeric',
  type: 'value',
  filter: (token) => token.path[0] === 'font-weight',
  transform: (token) => {
    const raw = String(token.$value ?? token.value);
    const key = raw.toLowerCase().replace(/\s+italic$/, '').trim();
    return WEIGHT_MAP[key] ?? raw;
  },
});

// ─── Gradient token transform ────────────────────────────────────────────────
// Gradient tokens (written by `pnpm figma:sync`) carry a string $value like:
//   "linear-gradient(90deg, {color.brand.400} 0%, {color.gold.500} 100%)"
// Style Dictionary doesn't resolve {refs} inside strings automatically, so we
// do it here: replace every {a.b.c} reference with var(--a-b-c) so the CSS
// custom property stays themeable rather than baking in a concrete hex value.
StyleDictionary.registerTransform({
  name: 'gradient/css-vars',
  type: 'value',
  filter: (token) => (token.$type ?? token.type) === 'gradient',
  transform: (token) =>
    String(token.$value ?? token.value).replace(
      /\{([^}]+)\}/g,
      (_, path) => `var(--${path.split('.').join('-')})`,
    ),
});

StyleDictionary.registerFileHeader({
  name: 'riai/auto-generated',
  fileHeader: (defaultMessages = []) => [
    'AUTO-GENERATED — DO NOT EDIT',
    'Source of record: riai-framework/tokens/ (owned by the Tokens Studio Figma plugin)',
    'Regenerate:       pnpm build:tokens',
    ...defaultMessages,
  ],
});

// ─── Build targets (one output CSS file each) ────────────────────────────────
// `sources` are the token-set files loaded for this build. `only` (optional)
// restricts which tokens are *written*: the other sets stay loaded purely so
// that `outputReferences` can resolve {aliases} into var() references — this is
// how semantic tokens emit `var(--color-neutral-900)` instead of a baked hex,
// which is what makes runtime theme switching work.
//
// CORE vs CLIENT brands (product-agnostic law — see spec/design-tokens-figma-pipeline.md):
//   Only CORE brand palettes are bundled into @riai/canvas-ui. Reinvention is the
//   one Figma-sourced core brand (Accenture is hand-authored — no Figma tokens yet).
//   CLIENT brands (Takeda, future) are deliberately NOT built here — their JSON
//   stays in riai-framework/tokens/primitives/ as authoring + shareable source, and
//   consumers load them at runtime via generateTheme() + <ThemeProvider customThemes>.
//   Adding a client's palette to this list would leak their brand to every consumer.
const TARGETS = [
  // Primitive palettes — raw values, scoped per brand theme. CORE brands only.
  { sources: ['primitives/rai.json'], selector: '[data-theme="reinvention"]', out: 'primitives-reinvention.css' },

  // Semantic colour tokens — emit var() refs into the primitive palette.
  { sources: ['primitives/rai.json', 'semantic/light.json'], only: 'semantic/light.json', selector: ':root',       outputReferences: true, out: 'semantic-light.css' },
  { sources: ['primitives/rai.json', 'semantic/dark.json'],  only: 'semantic/dark.json',  selector: '.dark-mode',  outputReferences: true, out: 'semantic-dark.css' },

  // Theme-agnostic dimension / typography sets.
  { sources: ['radius.json'],     selector: ':root', out: 'radius.css' },
  { sources: ['spacing.json'],    selector: ':root', out: 'spacing.css' },
  { sources: ['widths.json'],     selector: ':root', out: 'widths.css' },
  { sources: ['containers.json'], selector: ':root', out: 'containers.css' },
  { sources: ['typography.json'], selector: ':root', typography: true, out: 'typography.css' },

  // Gradient paint styles — only present after `pnpm figma:sync` has run and
  // found GRADIENT_LINEAR fills in the Figma file. Stop colors are token refs
  // ({color.brand.400}) resolved to var() by the gradient/css-vars transform,
  // keeping gradients themeable per client rather than hardcoded hex.
  ...(existsSync(join(TOKENS, 'gradients.json'))
    ? [{ sources: ['primitives/rai.json', 'gradients.json'], only: 'gradients.json', selector: ':root', gradient: true, out: 'gradients.css' }]
    : []),
];

function configFor(target) {
  const onlyPath = target.only ? join(TOKENS, target.only) : null;
  const extraTransforms = [
    ...(target.gradient ? ['gradient/css-vars'] : []),
    ...(target.typography ? ['fontWeight/numeric'] : []),
  ];
  return {
    source: target.sources.map((s) => join(TOKENS, s)),
    preprocessors: ['tokens-studio'],
    platforms: {
      css: {
        transformGroup: 'tokens-studio',
        transforms: ['name/riai', ...extraTransforms],
        buildPath: OUT,
        files: [
          {
            destination: target.out,
            format: 'css/variables',
            filter: onlyPath ? (token) => token.filePath === onlyPath : undefined,
            options: {
              selector: target.selector,
              outputReferences: Boolean(target.outputReferences),
              fileHeader: 'riai/auto-generated',
            },
          },
        ],
      },
    },
  };
}

let count = 0;
for (const target of TARGETS) {
  const sd = new StyleDictionary(configFor(target), { verbosity: 'silent' });
  await sd.buildAllPlatforms();
  console.log(`✓  ${target.out}`);
  count++;
}
console.log(`\nDone. ${count} files written to ${OUT}`);
