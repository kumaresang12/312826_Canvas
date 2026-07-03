import React from 'react';
import type { Meta } from '@storybook/react';

const meta: Meta = {
  title: 'Foundation/Color Tokens',
  parameters: { layout: 'padded' },
};

export default meta;

// ─── Shared primitives ──────────────────────────────────────────────────────

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div style={{ marginBottom: 40 }}>
    <h2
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
    </h2>
    {children}
  </div>
);

const SwatchRow = ({ swatches }: { swatches: { label: string; cssVar: string }[] }) => (
  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
    {swatches.map(({ label, cssVar }) => (
      <div key={cssVar} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 56 }}>
        <div
          style={{
            height: 48,
            borderRadius: 8,
            background: `var(${cssVar})`,
            border: '1px solid var(--color-border-secondary)',
          }}
        />
        <span
          style={{
            fontSize: 10,
            color: 'var(--color-text-tertiary)',
            fontFamily: 'monospace',
            lineHeight: 1.3,
          }}
        >
          {label}
        </span>
      </div>
    ))}
  </div>
);

const SemanticRow = ({
  tokens,
}: {
  tokens: { name: string; cssVar: string; description: string }[];
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
    {tokens.map(({ name, cssVar, description }) => (
      <div
        key={cssVar}
        style={{
          display: 'grid',
          gridTemplateColumns: '32px 220px 1fr',
          alignItems: 'center',
          gap: 12,
          padding: '6px 0',
          borderBottom: '1px solid var(--color-border-secondary)',
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 6,
            background: `var(${cssVar})`,
            border: '1px solid var(--color-border-secondary)',
            flexShrink: 0,
          }}
        />
        <code style={{ fontSize: 12, color: 'var(--color-text-primary)', fontFamily: 'monospace' }}>
          {cssVar}
        </code>
        <span style={{ fontSize: 12, color: 'var(--color-text-tertiary)' }}>{description}</span>
      </div>
    ))}
  </div>
);

// ─── Brand palette ───────────────────────────────────────────────────────────

export const BrandPalette = {
  name: 'Brand Palette',
  render: () => (
    <div>
      <p
        style={{
          fontSize: 13,
          color: 'var(--color-text-secondary)',
          marginBottom: 24,
          maxWidth: 600,
          lineHeight: 1.6,
        }}
      >
        The brand palette changes per client theme. Use the{' '}
        <strong style={{ color: 'var(--color-text-primary)' }}>Client Theme</strong> selector in
        the toolbar to switch between Reinvention AI (teal) and Accenture (purple) — all 12 shades
        update automatically.
      </p>
      <Section title="Brand — 12 shades, themed per client">
        <SwatchRow
          swatches={[25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((shade) => ({
            label: `${shade}`,
            cssVar: `--color-brand-${shade}`,
          }))}
        />
      </Section>
    </div>
  ),
};

// ─── Neutral palette ─────────────────────────────────────────────────────────

export const NeutralPalette = {
  name: 'Neutral Palette',
  render: () => (
    <Section title="Neutral — universal across all themes">
      <SwatchRow
        swatches={[25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((shade) => ({
          label: `neutral-${shade}`,
          cssVar: `--color-neutral-${shade}`,
        }))}
      />
    </Section>
  ),
};

// ─── Status palettes ──────────────────────────────────────────────────────────

export const StatusPalettes = {
  name: 'Status Palettes',
  render: () => (
    <div>
      {(
        [
          { label: 'Error / Destructive', prefix: 'error' },
          { label: 'Warning / Caution', prefix: 'warning' },
          { label: 'Success / Positive', prefix: 'success' },
        ] as const
      ).map(({ label, prefix }) => (
        <Section key={prefix} title={label}>
          <SwatchRow
            swatches={[100, 200, 300, 400, 500, 600, 700].map((shade) => ({
              label: `${shade}`,
              cssVar: `--color-${prefix}-${shade}`,
            }))}
          />
        </Section>
      ))}
    </div>
  ),
};

// ─── Semantic tokens ──────────────────────────────────────────────────────────

export const SemanticText = {
  name: 'Semantic — Text',
  render: () => (
    <SemanticRow
      tokens={[
        { name: 'primary', cssVar: '--color-text-primary', description: 'Body copy, headings' },
        {
          name: 'secondary',
          cssVar: '--color-text-secondary',
          description: 'Supporting copy, labels',
        },
        {
          name: 'tertiary',
          cssVar: '--color-text-tertiary',
          description: 'Captions, meta text, hints',
        },
        {
          name: 'quaternary',
          cssVar: '--color-text-quaternary',
          description: 'Lowest priority / decorative',
        },
        {
          name: 'disabled',
          cssVar: '--color-text-disabled',
          description: 'Disabled state text',
        },
        {
          name: 'placeholder',
          cssVar: '--color-text-placeholder',
          description: 'Input placeholder',
        },
        {
          name: 'brand-primary',
          cssVar: '--color-text-brand-primary',
          description: 'Brand-coloured text (links, accents)',
        },
        {
          name: 'error-primary',
          cssVar: '--color-text-error-primary',
          description: 'Validation errors, destructive labels',
        },
        {
          name: 'warning-primary',
          cssVar: '--color-text-warning-primary',
          description: 'Warning messages',
        },
        {
          name: 'success-primary',
          cssVar: '--color-text-success-primary',
          description: 'Success messages, confirmations',
        },
        {
          name: 'primary_on-brand',
          cssVar: '--color-text-primary_on-brand',
          description: 'White text on brand-solid backgrounds',
        },
      ]}
    />
  ),
};

export const SemanticBackgrounds = {
  name: 'Semantic — Backgrounds',
  render: () => (
    <SemanticRow
      tokens={[
        { name: 'bg-primary', cssVar: '--color-bg-primary', description: 'Default page / card background' },
        {
          name: 'bg-primary_alt',
          cssVar: '--color-bg-primary_alt',
          description: 'Slightly off-white alternative',
        },
        { name: 'bg-secondary', cssVar: '--color-bg-secondary', description: 'Subtle fill, zebra rows' },
        { name: 'bg-tertiary', cssVar: '--color-bg-tertiary', description: 'Muted surfaces, tags' },
        {
          name: 'bg-brand-solid',
          cssVar: '--color-bg-brand-solid',
          description: 'Brand-coloured button fill',
        },
        {
          name: 'bg-brand-primary',
          cssVar: '--color-bg-brand-primary',
          description: 'Very subtle brand tint',
        },
        {
          name: 'bg-brand-secondary',
          cssVar: '--color-bg-brand-secondary',
          description: 'Slightly stronger brand tint',
        },
        {
          name: 'bg-error-primary',
          cssVar: '--color-bg-error-primary',
          description: 'Error / destructive surface',
        },
        {
          name: 'bg-warning-primary',
          cssVar: '--color-bg-warning-primary',
          description: 'Warning surface',
        },
        {
          name: 'bg-success-primary',
          cssVar: '--color-bg-success-primary',
          description: 'Success surface',
        },
        {
          name: 'bg-disabled',
          cssVar: '--color-bg-disabled',
          description: 'Disabled control background',
        },
        { name: 'bg-overlay', cssVar: '--color-bg-overlay', description: 'Modal / sheet backdrop' },
      ]}
    />
  ),
};

export const SemanticBorders = {
  name: 'Semantic — Borders',
  render: () => (
    <SemanticRow
      tokens={[
        {
          name: 'border-primary',
          cssVar: '--color-border-primary',
          description: 'Default dividers, card outlines',
        },
        {
          name: 'border-secondary',
          cssVar: '--color-border-secondary',
          description: 'Subtle separators',
        },
        {
          name: 'border-brand',
          cssVar: '--color-border-brand',
          description: 'Brand-colour border (focus rings, active tabs)',
        },
        { name: 'border-error', cssVar: '--color-border-error', description: 'Input error state' },
        {
          name: 'border-warning',
          cssVar: '--color-border-warning',
          description: 'Input warning state',
        },
        {
          name: 'border-success',
          cssVar: '--color-border-success',
          description: 'Input success state',
        },
        {
          name: 'border-disabled',
          cssVar: '--color-border-disabled',
          description: 'Disabled control border',
        },
      ]}
    />
  ),
};
