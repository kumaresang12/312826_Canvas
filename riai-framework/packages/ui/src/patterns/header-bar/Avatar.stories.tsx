import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Avatar } from './Avatar';

const meta: Meta<typeof Avatar> = {
  title: 'Patterns/Header Bar/User Avatar',
  component: Avatar,
  parameters: { layout: 'centered' },
  args: { name: 'Billy Criddle' },
};

export default meta;
type Story = StoryObj<typeof Avatar>;

export const Default: Story = {};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <Avatar name="Billy Criddle" size={24} />
      <Avatar name="Billy Criddle" size={32} />
      <Avatar name="Billy Criddle" size={40} />
      <Avatar name="Billy Criddle" size={56} />
    </div>
  ),
};
