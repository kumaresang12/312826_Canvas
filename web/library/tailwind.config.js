/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}', '../web/src/**/*.{js,ts,jsx,tsx}'],

  theme: {
    extend: {
      fontFamily: {
        sans: [
          'var(--font-family-primary)',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: ['var(--font-family-monospace)', 'monospace'],
      },

      // Font size utilities set only size, line-height, letter-spacing.
      // Font weight is controlled by utility classes (font-light, font-extralight, etc.)
      // so that className overrides (e.g. font-light on "Reinvention") are not overridden.
      fontSize: {
        hero: [
          'var(--font-size-hero)',
          {
            lineHeight: 'var(--font-line-height-hero)',
            letterSpacing: '-0.04em',
          },
        ],
        h1: [
          'var(--font-size-h1)',
          {
            lineHeight: 'var(--font-line-height-h1)',
            letterSpacing: '-0.04em',
          },
        ],
        h2: [
          'var(--font-size-h2)',
          {
            lineHeight: 'var(--font-line-height-h2)',
          },
        ],
        h3: [
          'var(--font-size-h3)',
          {
            lineHeight: 'var(--font-line-height-h3)',
            letterSpacing: '-0.01em',
          },
        ],
        subheading: [
          'var(--font-size-subheading)',
          {
            lineHeight: 'var(--font-line-height-subheading)',
            letterSpacing: '0.32em',
          },
        ],
        'body-lg': [
          'var(--font-size-body-lg)',
          {
            lineHeight: 'var(--font-line-height-body-lg)',
            letterSpacing: '-0.01em',
          },
        ],
        'body-md': [
          'var(--font-size-body-md)',
          {
            lineHeight: 'var(--font-line-height-body-md)',
            letterSpacing: '-0.01em',
          },
        ],
        'body-sm': [
          'var(--font-size-body-sm)',
          {
            lineHeight: 'var(--font-line-height-body-sm)',
            letterSpacing: '-0.01em',
          },
        ],
        caption: [
          'var(--font-size-caption)',
          {
            lineHeight: 'var(--font-line-height-caption)',
          },
        ],
        helper: [
          'var(--font-size-helper)',
          {
            lineHeight: 'var(--font-line-height-helper)',
          },
        ],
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
          accent: 'var(--color-text-accent)',
        },

        icon: {
          default: 'var(--color-icon-default)',
          primary: 'var(--color-icon-primary)',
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
        'spacing-0': 'var(--spacing-0)',
        'spacing-4': 'var(--spacing-4)',
        'spacing-6': 'var(--spacing-6)',
        'spacing-8': 'var(--spacing-8)',
        'spacing-10': 'var(--spacing-10)',
        'spacing-12': 'var(--spacing-12)',
        'spacing-16': 'var(--spacing-16)',
        'spacing-20': 'var(--spacing-20)',
        'spacing-24': 'var(--spacing-24)',
        'spacing-32': 'var(--spacing-32)',
        'spacing-40': 'var(--spacing-40)',
        'spacing-48': 'var(--spacing-48)',
        'spacing-64': 'var(--spacing-64)',
        'spacing-80': 'var(--spacing-80)',
        'spacing-96': 'var(--spacing-96)',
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

      gap: {
        'login-section': 'var(--login-section-gap)',
      },

      /* =====================================================
         SIZES (width/height tokens)
         ===================================================== */
      width: {
        'size-4': 'var(--size-4)',
        'size-8': 'var(--size-8)',
        'size-16': 'var(--size-16)',
        'size-20': 'var(--size-20)',
        'size-32': 'var(--size-32)',
        'size-40': 'var(--size-40)',
        'size-48': 'var(--size-48)',
        'size-64': 'var(--size-64)',
        'size-80': 'var(--size-80)',
      },

      height: {
        'size-4': 'var(--size-4)',
        'size-8': 'var(--size-8)',
        'size-16': 'var(--size-16)',
        'size-20': 'var(--size-20)',
        'size-32': 'var(--size-32)',
        'size-40': 'var(--size-40)',
        'size-48': 'var(--size-48)',
        'size-64': 'var(--size-64)',
        'size-80': 'var(--size-80)',
      },

      /* =====================================================
         BORDER RADIUS (theme-driven where applicable)
         ===================================================== */
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        '2xl': 'var(--radius-2xl)',
        '3xl': 'var(--radius-3xl)',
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
