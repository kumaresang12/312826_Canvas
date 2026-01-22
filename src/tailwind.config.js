/**
 * Shared Tailwind Configuration
 *
 * This config defines the design system tokens and is consumed by
 * applications via Tailwind presets.
 *
 * DO NOT override Tailwind defaults - only extend the theme.
 */

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}', '../web/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Graphik as default sans-serif with system font fallbacks
        sans: [
          'Graphik',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
      },
      fontSize: {
        // Headings
        h1: ['3.5rem', { lineHeight: '4rem', fontWeight: '700' }], // text-5xl
        h2: ['2.75rem', { lineHeight: '3.25rem', fontWeight: '700' }], // text-4xl
        h3: ['2.25rem', { lineHeight: '2.75rem', fontWeight: '700' }], // text-3xl
        h4: ['1.75rem', { lineHeight: '2.25rem', fontWeight: '700' }], // text-2xl
        // Subheading
        subheading: ['1.375rem', { lineHeight: '2rem', fontWeight: '600' }], // text-xl
        // Body Text
        'body-lg': ['1.125rem', { lineHeight: '1.75rem', fontWeight: '400' }], // text-lg
        'body-md': ['1rem', { lineHeight: '1.5rem', fontWeight: '400' }], // text-base
        'body-sm': ['0.875rem', { lineHeight: '1.25rem', fontWeight: '400' }], // text-sm
        // Helper / Caption
        caption: ['0.75rem', { lineHeight: '1rem', fontWeight: '400' }], // text-xs
        helper: ['0.625rem', { lineHeight: '0.875rem', fontWeight: '400' }], // text-xxs
      },
      fontWeight: {
        // Graphik font weights
        light: '300',
        regular: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
      },
      colors: {
        // Brand colors
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          light: 'var(--color-primary-light)',
        },
        secondary: {
          DEFAULT: 'var(--color-secondary)',
          hover: 'var(--color-secondary-hover)',
        },
        // Text colors
        text: {
          primary: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          tertiary: 'var(--color-text-tertiary)',
          inverse: 'var(--color-text-inverse)',
          accent: 'var(--color-text-accent)',
        },
        // Background / Surface colors
        bg: {
          default: 'var(--color-bg-default)',
          muted: 'var(--color-bg-muted)',
          elevated: 'var(--color-bg-elevated)',
          overlay: 'var(--color-bg-overlay)',
        },
        // Border colors
        border: {
          default: 'var(--color-border-default)',
          muted: 'var(--color-border-muted)',
          focus: 'var(--color-border-focus)',
          special: 'var(--color-border-special)',
        },
        // Status colors
        success: {
          DEFAULT: 'var(--color-success)',
          light: 'var(--color-success-light)',
          text: 'var(--color-success-text)',
        },
        warning: {
          DEFAULT: 'var(--color-warning)',
          light: 'var(--color-warning-light)',
          text: 'var(--color-warning-text)',
        },
        danger: {
          DEFAULT: 'var(--color-danger)',
          light: 'var(--color-danger-light)',
          text: 'var(--color-danger-text)',
        },
        info: {
          DEFAULT: 'var(--color-info)',
          light: 'var(--color-info-light)',
          text: 'var(--color-info-text)',
        },
        // Gradient colors
        gradient: {
          start: 'var(--color-gradient-start)',
          end: 'var(--color-gradient-end)',
        },
      },
    },
  },
  plugins: [],
};
