/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './components/**/*.{js,ts,jsx,tsx}', '../shell/src/**/*.{js,ts,jsx,tsx}'],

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
        'body-md-large': 'var(--font-size-body-md-large)',
        'dashboard-display': [
          'var(--font-size-dashboard-display)',
          {
            lineHeight: 'var(--font-line-height-dashboard-display)',
            letterSpacing: 'var(--font-letter-spacing-dashboard-display)',
          },
        ],
        'caption-sm': 'var(--font-size-caption-sm)',
        'sidebar-section': 'var(--font-size-sidebar-section)',
        'sidebar-item': 'var(--font-size-sidebar-item)',
        'heading-section': [
          'var(--font-size-heading-section)',
          {
            lineHeight: 'var(--font-line-height-heading-section)',
            letterSpacing: 'var(--font-letter-spacing-heading-section)',
          },
        ],
        'tag-label': [
          'var(--font-size-tag-label)',
          {
            lineHeight: 'var(--font-line-height-tag-label)',
            letterSpacing: 'var(--font-letter-spacing-tag-label)',
          },
        ],
        'phase-label': [
          'var(--font-size-phase-label)',
          {
            lineHeight: 'var(--font-line-height-phase-label)',
            letterSpacing: 'var(--font-letter-spacing-phase-label)',
          },
        ],
        'phase-title': [
          'var(--font-size-phase-title)',
          {
            lineHeight: 'var(--font-line-height-phase-title)',
            letterSpacing: 'var(--font-letter-spacing-phase-title)',
          },
        ],
        'document-title-first': [
          'var(--font-size-document-title-first)',
          {
            lineHeight: 'var(--font-line-height-document-title-first)',
            letterSpacing: 'var(--font-letter-spacing-document-title-first)',
          },
        ],
        'notification-title': [
          'var(--font-notification-title)',
          { lineHeight: 'var(--font-notification-line-height)', letterSpacing: 'var(--font-notification-letter-spacing)' },
        ],
        'notification-body': [
          'var(--font-notification-body)',
          { lineHeight: 'var(--font-notification-line-height)', letterSpacing: 'var(--font-notification-letter-spacing)' },
        ],
        'notification-caption': [
          'var(--font-notification-caption)',
          { lineHeight: 'var(--font-notification-line-height)', letterSpacing: 'var(--font-notification-letter-spacing)' },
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
          'muted-alt': 'var(--color-bg-muted-alt)',
          elevated: 'var(--color-bg-elevated)',
          overlay: 'var(--color-bg-overlay)',
          hover: 'var(--color-bg-hover)',
          'hover-light': 'var(--color-bg-hover-light)',
          accordion: 'var(--color-bg-accordion)',
          panel: 'var(--color-bg-panel)',
          white: 'var(--color-bg-white)',
        },

        border: {
          default: 'var(--color-border-default)',
          'default-alt': 'var(--color-border-default-alt)',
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

        white: 'var(--color-white)',
        black: 'var(--color-black)',

        brand: {
          teal: 'var(--color-brand-teal)',
          'teal-hover': 'var(--color-brand-teal-hover)',
          'teal-light': 'var(--color-brand-teal-light)',
          'teal-pale': 'var(--color-brand-teal-pale)',
          gold: 'var(--color-brand-gold)',
          'gold-dark': 'var(--color-brand-gold-dark)',
          'gold-light': 'var(--color-brand-gold-light)',
          'gold-pale': 'var(--color-brand-gold-pale)',
        },

        shadow: {
          weak: 'var(--color-shadow-weak)',
          'feature-card': 'var(--color-shadow-feature-card)',
        },

        gradient: {
          start: 'var(--color-gradient-start)',
          end: 'var(--color-gradient-end)',
          'reinvent-start': 'var(--color-reinvent-gradient-start)',
          'reinvent-end': 'var(--color-reinvent-gradient-end)',
        },
      },

      /* =====================================================
         BACKGROUNDS
         ===================================================== */
      backgroundImage: {
        'gradient-horizontal': 'var(--gradient)',
        'reinvent-gradient': 'var(--gradient-reinvent)',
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
        'spacing-2xs': 'var(--spacing-2xs)',
        'spacing-sm': 'var(--spacing-sm)',
        'spacing-md': 'var(--spacing-md)',
        'spacing-lg': 'var(--spacing-lg)',
        'spacing-xl': 'var(--spacing-xl)',
        'spacing-xxl': 'var(--spacing-xxl)',
        'spacing-3xl': 'var(--spacing-3xl)',
        default: 'var(--spacing-default)',
        large: 'var(--spacing-large)',
        xlarge: 'var(--spacing-xlarge)',
        'chat-message-padding-x': 'var(--spacing-chat-message-padding-x)',
        'chat-message-padding-y': 'var(--spacing-chat-message-padding-y)',
      },

      /* =====================================================
         LAYOUT
         ===================================================== */
      maxWidth: {
        'login-card': 'var(--login-card-width)',
        'login-left': 'var(--login-left-section-max-width)',
      },

      maxHeight: {
        'notification-panel': 'var(--size-notification-panel-max-height)',
        'notification-list': 'var(--size-notification-list-max-height)',
        'dashboard-project-list': 'var(--size-dashboard-project-list-max-height)',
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
        'notification-panel': 'var(--size-notification-panel-width)',
        'size-header-logo': 'var(--size-header-logo)',
        'size-header-action-button': 'var(--size-header-action-button)',
        'size-header-action-icon': 'var(--size-header-action-icon)',
        'size-header-height': 'var(--size-header-height)',
        'size-sidebar-collapsed': 'var(--size-sidebar-collapsed)',
        'size-sidebar-expanded': 'var(--size-sidebar-expanded)',
        'size-right-panel-width': 'var(--size-right-panel-width)',
        'size-sidebar-pill-radius': 'var(--size-sidebar-pill-radius)',
        'size-sidebar-item-collapsed': 'var(--size-sidebar-item-collapsed)',
        'size-sidebar-icon-bg': 'var(--size-sidebar-icon-bg)',
        'size-sidebar-icon': 'var(--size-sidebar-icon)',
        'size-sidebar-icon-font': 'var(--size-sidebar-icon-font)',
        'size-sidebar-avatar': 'var(--size-sidebar-avatar)',
        'size-sidebar-status': 'var(--size-sidebar-status)',
        'size-sidebar-collapse': 'var(--size-sidebar-collapse)',
        'size-sidebar-collapse-icon': 'var(--size-sidebar-collapse-icon)',
        'size-sidebar-collapse-offset': 'var(--size-sidebar-collapse-offset)',
        'size-user-menu-avatar': 'var(--size-user-menu-avatar)',
        'size-user-menu-status': 'var(--size-user-menu-status)',
        'size-user-menu-width': 'var(--size-user-menu-width)',
        'size-user-menu-gap': 'var(--size-user-menu-gap)',
        'size-user-menu-offset-y': 'var(--size-user-menu-offset-y)',
        'size-user-menu-card-width': 'var(--size-user-menu-card-width)',
        'size-avatar-outer': 'var(--size-avatar-outer)',
        'size-avatar-ring': 'var(--size-avatar-ring)',
        'size-avatar-inner': 'var(--size-avatar-inner)',
        'size-hairline': 'var(--size-hairline)',
        'size-sidebar-avatar-collapsed-offset-y': 'var(--size-sidebar-avatar-collapsed-offset-y)',
        'notification-search': 'var(--size-notification-search-height)',
        'notification-badge': 'var(--size-notification-badge-height)',
      },

      minWidth: {
        'notification-badge': 'var(--size-notification-badge-min-width)',
      },

      minHeight: {
        'dashboard-side-widget': 'var(--size-dashboard-side-widget-min-height)',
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
        'size-header-logo': 'var(--size-header-logo)',
        'size-header-action-button': 'var(--size-header-action-button)',
        'size-header-action-icon': 'var(--size-header-action-icon)',
        'size-header-height': 'var(--size-header-height)',
        'size-sidebar-collapsed': 'var(--size-sidebar-collapsed)',
        'size-sidebar-expanded': 'var(--size-sidebar-expanded)',
        'size-sidebar-pill-radius': 'var(--size-sidebar-pill-radius)',
        'size-sidebar-item-collapsed': 'var(--size-sidebar-item-collapsed)',
        'size-sidebar-icon-bg': 'var(--size-sidebar-icon-bg)',
        'size-sidebar-icon': 'var(--size-sidebar-icon)',
        'size-sidebar-icon-font': 'var(--size-sidebar-icon-font)',
        'size-sidebar-avatar': 'var(--size-sidebar-avatar)',
        'size-sidebar-status': 'var(--size-sidebar-status)',
        'size-sidebar-collapse': 'var(--size-sidebar-collapse)',
        'size-sidebar-collapse-icon': 'var(--size-sidebar-collapse-icon)',
        'size-sidebar-collapse-offset': 'var(--size-sidebar-collapse-offset)',
        'size-user-menu-avatar': 'var(--size-user-menu-avatar)',
        'size-user-menu-status': 'var(--size-user-menu-status)',
        'size-user-menu-width': 'var(--size-user-menu-width)',
        'size-user-menu-gap': 'var(--size-user-menu-gap)',
        'size-user-menu-offset-y': 'var(--size-user-menu-offset-y)',
        'size-avatar-outer': 'var(--size-avatar-outer)',
        'size-avatar-ring': 'var(--size-avatar-ring)',
        'size-avatar-inner': 'var(--size-avatar-inner)',
        'size-hairline': 'var(--size-hairline)',
        'size-sidebar-avatar-collapsed-offset-y': 'var(--size-sidebar-avatar-collapsed-offset-y)',
        'notification-search': 'var(--size-notification-search-height)',
        'notification-badge': 'var(--size-notification-badge-height)',
      },

      /* =====================================================
         BORDER RADIUS (theme-driven where applicable)
         ===================================================== */
      borderRadius: {
        sm: 'var(--radius-sm)',
        'notification-panel': 'var(--size-notification-panel-radius)',
        'notification-card': 'var(--size-notification-card-radius)',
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
        'notification-tag': 'var(--radius-notification-tag)',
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
        'modal-backdrop': 'var(--z-modal-backdrop)',
        modal: 'var(--z-modal)',
        popover: 'var(--z-popover)',
        tooltip: 'var(--z-tooltip)',
      },
    },
  },

  plugins: [],
};
