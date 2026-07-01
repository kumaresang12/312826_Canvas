import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { NotificationBell } from './NotificationBell';

const meta: Meta<typeof NotificationBell> = {
  title: 'Shell Frame/NotificationBell',
  component: NotificationBell,
  parameters: { layout: 'centered' },
};

export default meta;
type Story = StoryObj<typeof NotificationBell>;

export const Inert: Story = {
  args: { unreadCount: 0 },
  parameters: { docs: { description: { story: 'Default state — no adapter wired, bell is disabled.' } } },
};

export const WithBadge: Story = {
  args: { unreadCount: 5, onClick: () => alert('toggle panel') },
};

export const HighCount: Story = {
  args: { unreadCount: 99, onClick: () => {} },
};

export const Toggle: Story = {
  render: () => {
    const [open, setOpen] = React.useState(false);
    const [count] = React.useState(3);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <NotificationBell unreadCount={count} onClick={() => setOpen(o => !o)} />
        <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
          Panel: {open ? 'open' : 'closed'}
        </span>
      </div>
    );
  },
};
