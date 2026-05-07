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
        cream: { 50: '#FAF8F3', 100: '#F5F1E8', 200: '#EDE6D5' },
        ink: {
          900: '#0A0A0A',
          700: '#2A2A2A',
          500: '#6B6B6B',
          400: '#9A9A9A',
          300: '#C7C7C7',
          200: '#E5E5E5',
          100: '#F0F0F0',
        },
      },
    },
  },
  plugins: [],
};
