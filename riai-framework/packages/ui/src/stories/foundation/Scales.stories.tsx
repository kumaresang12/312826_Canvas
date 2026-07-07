import React from 'react';
import type { Meta } from '@storybook/react';

/**
 * Visual baseline for the Figma-generated dimension tokens (radius / spacing).
 * Use this to eyeball changes when adopting Figma values — notably the flagged
 * radius shift (radius-xs 2px → 4px). See spec/design-tokens-figma-pipeline.md.
 */
const meta: Meta = {
  title: 'Foundation/Scales',
  parameters: { layout: 'padded' },
};

export default meta;

const RADII = ['none', 'xxs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl'];
const SPACES = ['xxs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl'];

const Label = ({ children }: { children: React.ReactNode }) => (
  <span style={{ fontSize: 10, fontFamily: 'monospace', color: 'var(--color-text-tertiary)' }}>
    {children}
  </span>
);

export const Radius = {
  name: 'Radius',
  render: () => (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
      {RADII.map((r) => (
        <div key={r} style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
          <div
            style={{
              width: 72,
              height: 72,
              background: 'var(--color-bg-brand-solid)',
              borderRadius: `var(--radius-${r})`,
            }}
          />
          <Label>radius-{r}</Label>
        </div>
      ))}
    </div>
  ),
};

export const Spacing = {
  name: 'Spacing',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {SPACES.map((s) => (
        <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Label>spacing-{s}</Label>
          <div
            style={{
              height: 16,
              width: `var(--spacing-${s})`,
              background: 'var(--color-bg-brand-solid)',
              borderRadius: 2,
            }}
          />
        </div>
      ))}
    </div>
  ),
};
