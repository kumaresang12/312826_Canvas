/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}', '../web/src/**/*.{js,ts,jsx,tsx}'],

  theme: {
    extend: {
      /* =====================================================
         TYPOGRAPHY
         ===================================================== */
      fontFamily: {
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
        hero: ['5.2rem', { lineHeight: '5.1rem', fontWeight: '200', letterSpacing: '-0.04em' }],
        h1: [
          '1.949375rem',
          { lineHeight: '2.653125rem', fontWeight: '300', letterSpacing: '-0.04em' },
        ],
        h2: ['1.875rem', { lineHeight: '1', fontWeight: '300' }],
        h3: ['1.125rem', { lineHeight: '1.25rem', fontWeight: '500', letterSpacing: '-0.01em' }],
        subheading: [
          '0.95rem',
          { lineHeight: '1.1875rem', fontWeight: '400', letterSpacing: '0.32em' },
        ],
        'body-lg': [
          '0.875rem',
          { lineHeight: '1.25rem', fontWeight: '400', letterSpacing: '-0.01em' },
        ],
        'body-md': ['0.875rem', { lineHeight: '1', fontWeight: '400' }],
        'body-sm': [
          '0.75rem',
          { lineHeight: '1.25rem', fontWeight: '400', letterSpacing: '-0.01em' },
        ],
        caption: ['0.875rem', { lineHeight: '1.125rem', fontWeight: '400' }],
        helper: ['0.75rem', { lineHeight: '1', fontWeight: '400' }],
      },

      /* =====================================================
         COLORS — SEMANTIC ONLY
         ===================================================== */
      colors: {
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          light: 'var(--color-primary-light)',
        },

        secondary: {
          DEFAULT: 'var(--color-secondary)',
          hover: 'var(--color-secondary-hover)',
        },

        accent: {
          teal: 'var(--color-accent-teal)',
          'teal-light': 'var(--color-accent-teal-light)',
          'teal-pale': 'var(--color-accent-teal-pale)',
          gold: 'var(--color-accent-gold)',
          'gold-dark': 'var(--color-accent-gold-dark)',
          'gold-light': 'var(--color-accent-gold-light)',
          'gold-pale': 'var(--color-accent-gold-pale)',
        },

        text: {
          primary: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          tertiary: 'var(--color-text-tertiary)',
          caption: 'var(--color-text-caption)',
          inverse: 'var(--color-text-inverse)',
          accent: 'var(--color-accent-teal)',
        },

        bg: {
          default: 'var(--color-bg-default)',
          canvas: 'var(--color-bg-canvas)',
          muted: 'var(--color-bg-muted)',
          elevated: 'var(--color-bg-elevated)',
          overlay: 'var(--color-bg-overlay)',
          hover: 'var(--color-bg-hover)',
        },

        border: {
          default: 'var(--color-border-default)',
          light: 'var(--color-border-light)',
          muted: 'var(--color-border-muted)',
          focus: 'var(--color-border-focus)',
          special: 'var(--color-border-special)',
        },

        /* Login aliases (semantic wrappers only) */
        login: {
          'card-border': 'var(--color-login-card-border)',
          'card-bg': 'var(--color-login-card-bg)',
          'btn-bg': 'var(--color-login-btn-bg)',
          'btn-text': 'var(--color-login-btn-text)',
        },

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
      },

      /* =====================================================
         BACKGROUNDS
         ===================================================== */
      backgroundImage: {
        'gradient-horizontal': 'var(--gradient)',
        'login-glow': 'var(--color-bg-glow)',
      },

      /* =====================================================
         SPACING
         ===================================================== */
      spacing: {
        'spacing-xs': 'var(--spacing-xs)',
        'spacing-sm': 'var(--spacing-sm)',
        'spacing-md': 'var(--spacing-md)',
        'spacing-lg': 'var(--spacing-lg)',
        'spacing-xl': 'var(--spacing-xl)',
        'spacing-xxl': 'var(--spacing-xxl)',
        'spacing-3xl': 'var(--spacing-3xl)',
        default: 'var(--spacing-default)',
        large: 'var(--spacing-large)',
        xlarge: 'var(--spacing-xlarge)',
      },

      /* =====================================================
         LAYOUT
         ===================================================== */
      maxWidth: {
        'login-card': 'var(--login-card-width)',
        'login-left': 'var(--login-left-section-max-width)',
      },

      /* =====================================================
         BORDER RADIUS
         ===================================================== */
      borderRadius: {
        'glass-sm': 'var(--radius-glass-sm)',
        'glass-md': 'var(--radius-glass-md)',
        'glass-lg': 'var(--radius-glass-lg)',
        'glass-3xl': 'var(--radius-3xl)',
        full: 'var(--radius-full)',
      },

      /* =====================================================
         SHADOWS
         ===================================================== */
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
        card: 'var(--shadow-card)',
        dropdown: 'var(--shadow-dropdown)',
      },

      /* =====================================================
         Z-INDEX
         ===================================================== */
      zIndex: {
        dropdown: 'var(--z-dropdown)',
        sticky: 'var(--z-sticky)',
        fixed: 'var(--z-fixed)',
        modal: 'var(--z-modal)',
        popover: 'var(--z-popover)',
        tooltip: 'var(--z-tooltip)',
      },
    },
  },

  plugins: [],
};
