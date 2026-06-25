import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Home01 } from '@untitledui/icons';
import { FeaturedIcon } from './featured-icon';

const meta: Meta<typeof FeaturedIcon> = {
  title: 'Components/Display/Featured Icon',
  component: FeaturedIcon,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    icon: Home01,
    color: 'brand',
    theme: 'light',
    size: 'md',
  },
};

export default meta;
type Story = StoryObj<typeof FeaturedIcon>;

export const Default: Story = {};

export const Themes: Story = {
  name: 'All themes',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {(
        [
          ['light', 'Soft background, coloured icon'],
          ['gradient', 'Layered gradient with solid core'],
          ['dark', 'Solid background, white icon'],
          ['modern', 'White with skeuomorphic ring'],
          ['modern-neue', 'Elevated tile variant'],
          ['outline', 'Icon with concentric rings'],
        ] as const
      ).map(([theme, description]) => (
        <div key={theme} style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <FeaturedIcon icon={Home01} color="brand" theme={theme} size="lg" />
          <div>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>
              {theme}
            </span>
            <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--color-text-tertiary)' }}>
              — {description}
            </span>
          </div>
        </div>
      ))}
    </div>
  ),
};

export const Colors: Story = {
  name: 'All colors',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {(
        [
          ['brand', 'Primary brand colour'],
          ['gray', 'Neutral / secondary'],
          ['error', 'Destructive / danger'],
          ['warning', 'Caution'],
          ['success', 'Positive confirmation'],
        ] as const
      ).map(([color, label]) => (
        <div key={color} style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <FeaturedIcon icon={Home01} color={color} theme="light" size="lg" />
          <FeaturedIcon icon={Home01} color={color} theme="gradient" size="lg" />
          <FeaturedIcon icon={Home01} color={color} theme="dark" size="lg" />
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginLeft: 8 }}>
            {color} — {label}
          </span>
        </div>
      ))}
    </div>
  ),
};

export const Sizes: Story = {
  name: 'All sizes',
  render: () => (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20 }}>
      {(['sm', 'md', 'lg', 'xl'] as const).map((size) => (
        <div key={size} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <FeaturedIcon icon={Home01} color="brand" theme="gradient" size={size} />
          <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)', fontFamily: 'monospace' }}>
            {size}
          </span>
        </div>
      ))}
    </div>
  ),
};

export const AllCombinations: Story = {
  name: 'Theme × Color grid',
  parameters: { layout: 'padded' },
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 12, marginBottom: 4 }}>
        <span style={{ width: 90, fontSize: 11, color: 'var(--color-text-tertiary)' }} />
        {(['brand', 'gray', 'error', 'warning', 'success'] as const).map((c) => (
          <span
            key={c}
            style={{
              width: 48,
              fontSize: 11,
              color: 'var(--color-text-tertiary)',
              textAlign: 'center',
              fontFamily: 'monospace',
            }}
          >
            {c}
          </span>
        ))}
      </div>
      {(['light', 'gradient', 'dark', 'modern'] as const).map((theme) => (
        <div key={theme} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              width: 90,
              fontSize: 11,
              color: 'var(--color-text-tertiary)',
              fontFamily: 'monospace',
            }}
          >
            {theme}
          </span>
          {(['brand', 'gray', 'error', 'warning', 'success'] as const).map((color) => (
            <div key={color} style={{ width: 48, display: 'flex', justifyContent: 'center' }}>
              <FeaturedIcon icon={Home01} color={color} theme={theme} size="md" />
            </div>
          ))}
        </div>
      ))}
    </div>
  ),
};
