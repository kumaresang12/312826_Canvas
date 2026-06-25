import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Avatar } from './avatar';

const meta: Meta<typeof Avatar> = {
  title: 'Components/Display/Avatar',
  component: Avatar,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    initials: 'BC',
    size: 'md',
  },
};

export default meta;
type Story = StoryObj<typeof Avatar>;

export const Default: Story = {};

export const WithImage: Story = {
  args: {
    initials: undefined,
    src: 'https://i.pravatar.cc/150?img=3',
    alt: 'User avatar',
  },
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      {(['xs', 'sm', 'md', 'lg', 'xl', '2xl'] as const).map((size) => (
        <div key={size} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <Avatar initials="BC" size={size} />
          <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)', fontFamily: 'monospace' }}>{size}</span>
        </div>
      ))}
    </div>
  ),
};

export const StatusIndicators: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <Avatar initials="BC" size="lg" status="online" />
        <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>online</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <Avatar initials="BC" size="lg" status="offline" />
        <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>offline</span>
      </div>
    </div>
  ),
};

export const Verified: Story = {
  args: { size: 'lg', verified: true },
};

export const WithCount: Story = {
  args: { size: 'xl', count: 3 },
};

export const WithBorder: Story = {
  args: { size: 'lg', border: true },
};

export const Square: Story = {
  args: { size: 'lg', rounded: false },
};

export const Placeholder: Story = {
  args: { initials: undefined, size: 'lg' },
};
