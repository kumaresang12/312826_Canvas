import sharedTailwindConfig from './library/tailwind.config.js';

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
      fontFamily: {
        sans: ['Inter', 'var(--font-family-primary)', 'sans-serif'],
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
      },
    },
  },
  plugins: [],
};
