import sharedTailwindConfig from '../library/tailwind.config.js';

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
    '../library/components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Graphik', 'var(--font-family-primary)', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
