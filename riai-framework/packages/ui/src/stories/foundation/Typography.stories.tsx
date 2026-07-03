import React from 'react';
import type { Meta } from '@storybook/react';

const meta: Meta = {
  title: 'Foundation/Typography',
  parameters: { layout: 'padded' },
};

export default meta;

// ─── Type scale ───────────────────────────────────────────────────────────────

const typeScale = [
  { name: 'display-2xl', cssVar: '--text-display-2xl', label: 'Display 2XL', sample: 'The quick brown fox' },
  { name: 'display-xl',  cssVar: '--text-display-xl',  label: 'Display XL',  sample: 'The quick brown fox' },
  { name: 'display-lg',  cssVar: '--text-display-lg',  label: 'Display LG',  sample: 'The quick brown fox' },
  { name: 'display-md',  cssVar: '--text-display-md',  label: 'Display MD',  sample: 'The quick brown fox' },
  { name: 'display-sm',  cssVar: '--text-display-sm',  label: 'Display SM',  sample: 'The quick brown fox jumps' },
  { name: 'display-xs',  cssVar: '--text-display-xs',  label: 'Display XS',  sample: 'The quick brown fox jumps over' },
  { name: 'xl',          cssVar: '--text-xl',          label: 'Text XL',     sample: 'The quick brown fox jumps over the lazy dog' },
  { name: 'lg',          cssVar: '--text-lg',          label: 'Text LG',     sample: 'The quick brown fox jumps over the lazy dog' },
  { name: 'md',          cssVar: '--text-md',          label: 'Text MD',     sample: 'The quick brown fox jumps over the lazy dog. Paragraphs and UI labels.' },
  { name: 'sm',          cssVar: '--text-sm',          label: 'Text SM',     sample: 'The quick brown fox jumps over the lazy dog. Supporting copy, captions, form hints.' },
  { name: 'xs',          cssVar: '--text-xs',          label: 'Text XS',     sample: 'The quick brown fox jumps over the lazy dog. Meta text, badges, legal copy.' },
];

export const TypeScale = {
  name: 'Type Scale',
  render: () => (
    <div>
      <p
        style={{
          fontSize: 13,
          color: 'var(--color-text-secondary)',
          marginBottom: 32,
          lineHeight: 1.6,
          maxWidth: 600,
        }}
      >
        The Untitled UI Pro type scale. Font sizes are defined as CSS custom properties
        (<code style={{ fontFamily: 'monospace', fontSize: 12 }}>--text-*</code>) and compiled into
        Tailwind utility classes (<code style={{ fontFamily: 'monospace', fontSize: 12 }}>text-xs</code>,{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>text-display-2xl</code>, etc.).
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {typeScale.map(({ name, cssVar, label, sample }) => (
          <div
            key={name}
            style={{
              display: 'grid',
              gridTemplateColumns: '120px 1fr',
              gap: 24,
              alignItems: 'baseline',
              padding: '16px 0',
              borderBottom: '1px solid var(--color-border-secondary)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--color-text-tertiary)',
                  fontFamily: 'monospace',
                }}
              >
                {label}
              </span>
              <code
                style={{
                  fontSize: 10,
                  color: 'var(--color-text-quaternary)',
                  fontFamily: 'monospace',
                }}
              >
                {cssVar}
              </code>
            </div>
            <span
              style={{
                fontSize: `var(${cssVar})`,
                lineHeight: `var(${cssVar}--line-height, 1.4)`,
                color: 'var(--color-text-primary)',
                fontWeight: name.startsWith('display') ? 600 : 400,
              }}
            >
              {sample}
            </span>
          </div>
        ))}
      </div>
    </div>
  ),
};

// ─── Font weights ─────────────────────────────────────────────────────────────

const weights = [
  { label: 'Regular', weight: 400 },
  { label: 'Medium',  weight: 500 },
  { label: 'Semibold', weight: 600 },
  { label: 'Bold',    weight: 700 },
];

export const FontWeights = {
  name: 'Font Weights',
  render: () => (
    <div>
      <p
        style={{
          fontSize: 13,
          color: 'var(--color-text-secondary)',
          marginBottom: 32,
          lineHeight: 1.6,
        }}
      >
        Untitled UI uses four weights. Used via Tailwind utilities:{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>font-normal</code>,{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>font-medium</code>,{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>font-semibold</code>,{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>font-bold</code>.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {weights.map(({ label, weight }) => (
          <div
            key={weight}
            style={{
              display: 'grid',
              gridTemplateColumns: '120px 1fr',
              gap: 24,
              alignItems: 'center',
              padding: '20px 0',
              borderBottom: '1px solid var(--color-border-secondary)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                {label}
              </span>
              <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)', fontFamily: 'monospace' }}>
                {weight}
              </span>
            </div>
            <span
              style={{
                fontSize: 'var(--text-lg)',
                fontWeight: weight,
                color: 'var(--color-text-primary)',
              }}
            >
              The quick brown fox jumps over the lazy dog
            </span>
          </div>
        ))}
      </div>
    </div>
  ),
};

// ─── Font families ────────────────────────────────────────────────────────────

export const FontFamilies = {
  name: 'Font Families',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {(
        [
          { cssVar: '--font-body', label: 'Body', utilityClass: 'font-body', usage: 'All UI text, form labels, copy' },
          { cssVar: '--font-display', label: 'Display', utilityClass: 'font-display', usage: 'Headings, hero text, marketing' },
          { cssVar: '--font-mono', label: 'Mono', utilityClass: 'font-mono', usage: 'Code snippets, tokens, technical labels' },
        ] as const
      ).map(({ cssVar, label, utilityClass, usage }) => (
        <div
          key={cssVar}
          style={{
            display: 'grid',
            gridTemplateColumns: '160px 1fr',
            gap: 24,
            alignItems: 'center',
            padding: '24px 0',
            borderBottom: '1px solid var(--color-border-secondary)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
              {label}
            </span>
            <code style={{ fontSize: 10, color: 'var(--color-text-tertiary)', fontFamily: 'monospace' }}>
              {cssVar}
            </code>
            <span style={{ fontSize: 11, color: 'var(--color-text-quaternary)', marginTop: 2 }}>
              {usage}
            </span>
          </div>
          <span
            style={{
              fontFamily: `var(${cssVar})`,
              fontSize: 'var(--text-xl)',
              color: 'var(--color-text-primary)',
            }}
          >
            The quick brown fox jumps over the lazy dog
          </span>
        </div>
      ))}
    </div>
  ),
};
