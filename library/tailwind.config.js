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
        // Hero / Display
        hero: ['5.2rem', { lineHeight: '5.1rem', fontWeight: '200' }], // 83.2px / 81.6px
        // Page Headings
        h1: ['1.949375rem', { lineHeight: '2.653125rem', fontWeight: '300' }], // 31.19px / 42.45px
        h2: ['1.875rem', { lineHeight: '1', fontWeight: '300' }], // 30px / 100%
        h3: ['1.125rem', { lineHeight: '1.25rem', fontWeight: '500' }], // 18px / 20px
        // Subheadings / Labels
        subheading: ['0.95rem', { lineHeight: '1.1875rem', fontWeight: '400' }], // 15.2px / 19px
        // Body Text
        'body-lg': ['0.875rem', { lineHeight: '1.25rem', fontWeight: '400' }], // 14px / 20px
        'body-md': ['0.875rem', { lineHeight: '1', fontWeight: '400' }], // 14px / 100%
        'body-sm': ['0.75rem', { lineHeight: '1.25rem', fontWeight: '400' }], // 12px / 20px
        // Helper / Caption
        caption: ['0.875rem', { lineHeight: '1.125rem', fontWeight: '400' }], // 14px / 18px
        helper: ['0.75rem', { lineHeight: '1', fontWeight: '400' }], // 12px / 100%
      },
      fontWeight: {
        // Graphik font weights
        extralight: '200',
        light: '300',
        regular: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
      },
      letterSpacing: {
        // Typography letter spacing
        hero: '-0.04em', // -4%
        h1: '-0.04em', // -4%
        h3: '-0.01em', // -1%
        subheading: '0.32em', // 32%
        'body-lg': '-0.01em', // -1%
        'body-sm': '-0.01em', // -1%
      },
      textColor: {
        // Gradient text colors
        'gradient-primary': 'transparent',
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
        // Hero/Brand accent colors
        accent: {
          teal: '#46AFB8',
          'teal-light': '#96CFD4',
          'teal-pale': '#9FDCE1',
          gold: '#E5C990',
          'gold-dark': '#C3AA7A',
          'gold-light': '#E1D2B4',
          'gold-pale': '#EFE3CB',
        },
        // Text colors (from Figma specs)
        text: {
          primary: '#000000', // h1, h3
          secondary: '#1A2842', // h2
          tertiary: '#1D163D', // subheading, body-lg, body-sm, helper, placeholder
          caption: '#74777A', // caption, chat icons
          footer: '#808283', // footer text
          hero: 'transparent', // hero uses gradient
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
          light: '#DFE7E8', // Light teal border for icon circles
          special: 'var(--color-border-special)',
        },
        // Pagination/Navigation colors
        pagination: {
          inactive: '#DFE7E8', // Inactive dot color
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
      // Container max widths for layout
      maxWidth: {
        'container-xs': '20rem', // 320px - small cards
        'container-sm': '24rem', // 384px - small forms
        'container-md': '32rem', // 512px - medium forms/cards
        'container-lg': '48rem', // 768px - large content
        'container-xl': '80rem', // 1280px - page container
        'container-2xl': '96rem', // 1536px - max page width
        'form-card': '36rem', // 576px - login form optimal width
      },
      // Spacing tokens for consistent gaps
      spacing: {
        default: '2rem', // 32px - default spacing
        large: '4rem', // 64px - large spacing
        xlarge: '6rem', // 96px - extra large spacing
      },
      // Border radius tokens for glass effects
      borderRadius: {
        'glass-sm': '1.5rem', // 24px
        'glass-md': '2rem', // 32px
        'glass-lg': '2.5rem', // 40px
        'glass-xl': '3rem', // 48px
        'glass-2xl': '4rem', // 64px
        'glass-3xl': '5rem', // 80px
      },
      // Backdrop blur values
      backdropBlur: {
        glass: '20px',
        'glass-strong': '30px',
      },
    },
  },
};
