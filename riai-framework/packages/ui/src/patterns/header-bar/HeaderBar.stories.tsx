import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { HeaderBar } from './HeaderBar';

const meta: Meta<typeof HeaderBar> = {
  title: 'Patterns/Header Bar',
  component: HeaderBar,
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof HeaderBar>;

export const Default: Story = {
  args: {
    left: <strong style={{ fontSize: 14 }}>Reinvention AI</strong>,
    right: (
      <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Actions here</span>
    ),
  },
};

export const WithCenter: Story = {
  args: {
    left: <strong style={{ fontSize: 14 }}>Reinvention AI</strong>,
    center: (
      <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Breadcrumbs</span>
    ),
    right: (
      <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Actions here</span>
    ),
  },
};
