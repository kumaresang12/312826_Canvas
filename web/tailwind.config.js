import sharedTailwindConfig from './library/tailwind.config.js';
// Single source of truth for Figma design tokens — see
// `web/src/styles/design-tokens.ts`. Importing here eliminates the
// previous "keep in sync" hex duplication that drift checks (e.g.
// commit 34430d5d) had to keep catching. (Sergio review on PR #486.)
//
// Note: tailwind.config.js is JS; design-tokens.ts is TS. Vite's
// configFile loader handles `.ts` extension imports at config-eval
// time, but if a future tooling change breaks this, the fallback is to
// rename design-tokens.ts -> .js or copy the literal back here.
import { tokens } from './src/styles/design-tokens.ts';

/**
 * Tailwind Configuration for Canvas Web Application
 *
 * Uses the shared design system preset from @reinvention-ai/canvas-core.
 * This ensures consistent styling across the app and shared components.
 */

/** @type {import('tailwindcss').Config} */
export default {
  presets: [sharedTailwindConfig],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    // Include shared components in content scanning
    './library/components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      // Values below are derived from `tokens` (design-tokens.ts) —
      // single source of truth aligned with Figma file
      // TOPXfvGf5IBw7JRnX5nkx9, Flow page.
      fontFamily: {
        sans: ['Inter', 'var(--font-family-primary)', 'sans-serif'],
        figma: tokens.font.family.split(',').map((s) => s.trim().replace(/^'|'$/g, '')),
      },
      fontSize: {
        'figma-2xs': tokens.font.size['2xs'],
        'figma-xs': tokens.font.size.xs,
        'figma-sm': tokens.font.size.sm,
        'figma-base': tokens.font.size.base,
        'figma-4xl': tokens.font.size['4xl'],
      },
      letterSpacing: {
        'figma-tight': tokens.font.letterSpacing.tight,
        'figma-tighter': tokens.font.letterSpacing.tighter,
        'figma-tightest': tokens.font.letterSpacing.tightest,
      },
      borderRadius: {
        'figma-sm': tokens.radius.sm,
        'figma-md': tokens.radius.md,
        'figma-lg': tokens.radius.lg,
        'figma-pill': tokens.radius.pill,
      },
      // UMP brief authoring pages use the storyboard's warm-cream aesthetic.
      // These tokens are scoped to the brief pages (bypassLayout: true) and
      // do not affect the main Canvas design system.
      colors: {
        // Surface scale for the UMP brief authoring pages. Aligned to the
        // Figma source ("Delivery - May 18th - V0.1" / page Flow `2:52`)
        // which uses cool light-neutral page surfaces against pure-white
        // section cards — see design references in
        // `312826_ump-productmanagement/design-references/RIAI-4963-brief-flow/`.
        // Token name retained as `cream` for component-API stability
        // (consumed by `UmpBriefEditPage.tsx`, `ChatPanel.tsx`, etc.).
        // Figma API was rate-limited during extraction; values picked to
        // match the screenshot bg vs. white-card contrast.
        cream: { 50: '#F4F5F7', 100: '#EEF0F3', 200: '#E5E8ED' },
        // Aligned to Figma design system (file TOPXfvGf5IBw7JRnX5nkx9
        // "UMP - White Label" variable collection, Light mode):
        // Content/Primary #1D1D1F, Content/Secondary #5A5D6E,
        // Content/Tertiary #64676F, Border/Secondary #D5D8DE,
        // Border/Primary #E8E9EE. Cool grays with subtle blue undertones —
        // replacing the warm neutral scale the brief pages shipped with.
        ink: {
          900: '#1D1D1F',
          700: '#2F2F35',
          500: '#5A5D6E',
          400: '#64676F',
          300: '#9FA8B8',
          200: '#D5D8DE',
          100: '#E8E9EE',
          50: '#F4F5F7',
        },
        // figma.* palette sourced from `tokens.colors` (single source of
        // truth — design-tokens.ts). Namespaced to avoid collision with
        // Tailwind defaults and the existing `ink-*` scale. Tailwind
        // accepts the DEFAULT key (used here to produce `border-figma-border`).
        figma: {
          surface: tokens.colors.surface,
          border: {
            DEFAULT: tokens.colors.border.default,
            subtle: tokens.colors.border.subtle,
            strong: tokens.colors.border.strong,
          },
          text: tokens.colors.text,
          status: tokens.colors.status,
        },
      },
    },
  },
  plugins: [],
};
