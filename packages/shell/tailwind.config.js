import sharedTailwindConfig from '../reusable-components/tailwind.config.js';

/**
 * Tailwind Configuration for Canvas Shell
 *
 * Uses the shared design system preset from @riai/reusable-components.
 */

/** @type {import('tailwindcss').Config} */
export default {
  presets: [sharedTailwindConfig],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    '../reusable-components/components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'var(--font-family-primary)', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
