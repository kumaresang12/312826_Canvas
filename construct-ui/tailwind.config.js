import sharedTailwindConfig from '../web/library/tailwind.config.js';

/**
 * Tailwind config for construct-ui.
 *
 * INTERIM: the legacy `web` app is referenced from ../web (the source of truth), so
 * Tailwind must scan ../web/src + ../web/library/components for classes, using the
 * same shared design-system preset the old app used. As pages are extracted into real
 * plugins, add their paths here too.
 *
 * @type {import('tailwindcss').Config}
 */
export default {
  presets: [sharedTailwindConfig],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    '../web/src/**/*.{js,ts,jsx,tsx}',
    '../web/library/components/**/*.{js,ts,jsx,tsx}',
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
