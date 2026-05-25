/**
 * Canvas design tokens — Figma source of truth.
 *
 * Source: Figma file `TOPXfvGf5IBw7JRnX5nkx9`, page **Flow** (UMP brief flow,
 * RIAI-4963). Values mirror the variable collection "UMP - White Label"
 * (Light mode) plus per-frame inspected values used in the brief flow screens.
 *
 * To regenerate: re-run the extraction against the cached Figma JSON at
 * `312826_ump-productmanagement/design-references/RIAI-4963-brief-flow/figma-flow-data.json`
 * (the public Figma API is rate-limited; the cached JSON is the practical source).
 *
 * Wave 3a scope: additive only. Existing Tailwind `ink-*` scale and other
 * Canvas tokens remain unchanged. Consumers (SectionCard etc.) are not yet
 * migrated — that lands in Wave 4.
 */

export const tokens = {
  colors: {
    surface: {
      card: '#FFFFFF',
      muted: '#F4F4F6',
    },
    border: {
      default: '#D6D6DA',
      subtle: '#E5E5E8',
      strong: '#D4D4D4',
    },
    text: {
      primary: '#1D1D1F',
      secondary: '#3A3A3E',
      tertiary: '#5A5D6E',
      muted: '#B1B1B7',
      subtle: '#C0C2CA',
    },
    status: {
      done: '#52C36C',
      required: '#E57A2A',
      editing: '#9FA8B8',
      error: '#D0342C',
      clarifying: '#E5A82A',
    },
  },
  radius: {
    sm: '8px',
    md: '12px',
    lg: '16px',
    pill: '9999px',
  },
  spacing: {
    2: '8px',
    3: '12px',
    4: '16px',
    5: '20px',
    6: '24px',
    10: '40px',
  },
  font: {
    family: "'Graphik', 'Inter', sans-serif",
    size: {
      '2xs': '10px',
      xs: '12px',
      sm: '14px',
      base: '16px',
      '4xl': '40px',
    },
    weight: {
      regular: 400,
      medium: 500,
    },
    letterSpacing: {
      tight: '-0.16px',
      tighter: '-0.12px',
      tightest: '-0.1px',
    },
  },
} as const;

export type DesignTokens = typeof tokens;
