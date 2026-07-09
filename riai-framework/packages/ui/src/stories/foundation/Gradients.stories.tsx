import React from 'react';
import type { Meta } from '@storybook/react';

/**
 * Visual catalogue of gradient tokens from riai-framework/tokens/gradients.json.
 * Brand and neutral gradients reference CSS vars — they update when the brand
 * palette changes via the Storybook toolbar. Linear palette gradients are fixed.
 * Regenerate after a Figma change: pnpm figma:sync && pnpm build:tokens
 */
const meta: Meta = {
  title: 'Foundation/Gradients',
  parameters: { layout: 'padded' },
};

export default meta;

// ─── Swatch ─────────────────────────────────────────────────────────────────

const Swatch = ({ name }: { name: string }) => (
  <div
    title={`var(--${name})`}
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      width: 120,
    }}
  >
    <div
      style={{
        height: 72,
        borderRadius: 8,
        background: `var(--${name})`,
        border: '1px solid var(--color-border-secondary)',
      }}
    />
    <span
      style={{
        fontSize: 9,
        fontFamily: 'monospace',
        color: 'var(--color-text-tertiary)',
        lineHeight: 1.4,
        wordBreak: 'break-all',
      }}
    >
      --{name}
    </span>
  </div>
);

const Section = ({ title, names }: { title: string; names: string[] }) => (
  <div style={{ marginBottom: 40 }}>
    <h3
      style={{
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: 'var(--color-text-tertiary)',
        marginBottom: 16,
      }}
    >
      {title}
    </h3>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      {names.map((n) => (
        <Swatch key={n} name={n} />
      ))}
    </div>
  </div>
);

// ─── Brand gradients (reference --color-brand-* → update with brand picker) ─

const BRAND_GRADIENTS = [
  'gradient-brand-600-500',
  'gradient-brand-700-600',
  'gradient-brand-800-700',
  'gradient-brand-800-600',
  'gradient-brand-900-700',
  'gradient-brand-900-600',
];

const NEUTRAL_GRADIENTS = [
  'gradient-neutral-900-700',
  'gradient-neutral-900-600',
  'gradient-neutral-800-700',
  'gradient-neutral-800-600',
  'gradient-neutral-700-600',
  'gradient-neutral-600-500',
  'gradient-neutral-200-100',
  'gradient-neutral-200-50',
  'gradient-neutral-100-50',
  'gradient-neutral-100-white',
  'gradient-neutral-50-100',
  'gradient-neutral-50-white',
  'gradient-neutral-white-50',
];

// A curated subset of the 80+ linear palette swatches — showing all would be noisy
const LINEAR_PALETTE_SAMPLE = [
  'gradient-linear-01', 'gradient-linear-02', 'gradient-linear-03', 'gradient-linear-04',
  'gradient-linear-05', 'gradient-linear-06', 'gradient-linear-07', 'gradient-linear-08',
  'gradient-linear-09', 'gradient-linear-10', 'gradient-linear-11', 'gradient-linear-12',
  'gradient-linear-43', 'gradient-linear-44', 'gradient-linear-45', 'gradient-linear-60',
  'gradient-linear-72', 'gradient-linear-78', 'gradient-linear-83', 'gradient-linear-91',
];

const ALL_LINEAR = Array.from({ length: 82 }, (_, i) => {
  // Figma numbered 01–91, some numbers skipped — generate sequentially
  const n = String(i + 1).padStart(2, '0');
  return `gradient-linear-${n}`;
}).filter((n) => {
  const skip = new Set(['gradient-linear-23', 'gradient-linear-28']);
  return !skip.has(n);
});

export const BrandGradients = {
  name: 'Brand Gradients',
  render: () => (
    <div>
      <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
        These gradients reference <code style={{ fontFamily: 'monospace' }}>--color-brand-*</code> tokens.
        Change the brand colour in the toolbar to see them update.
      </p>
      <Section title="Brand" names={BRAND_GRADIENTS} />
      <Section title="Neutral" names={NEUTRAL_GRADIENTS} />
      <Section title="Utility" names={['gradient-skeuemorphic-gradient-border']} />
    </div>
  ),
};

export const LinearPalette = {
  name: 'Linear Palette (sample)',
  render: () => (
    <div>
      <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
        Fixed decorative gradients from the Figma library. 80+ swatches total — showing a representative
        sample here. All are available as <code style={{ fontFamily: 'monospace' }}>var(--gradient-linear-NN)</code>.
      </p>
      <Section title="Sample" names={LINEAR_PALETTE_SAMPLE} />
    </div>
  ),
};

export const AllLinearGradients = {
  name: 'Linear Palette (all)',
  render: () => <Section title="All Linear Gradients" names={ALL_LINEAR} />,
};
