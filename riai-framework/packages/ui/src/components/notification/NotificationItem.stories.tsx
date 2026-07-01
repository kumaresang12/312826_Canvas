import type { Meta, StoryObj } from '@storybook/react';
import { NotificationItem } from './NotificationItem';
import type { NotificationItemData } from './NotificationItem';

const meta: Meta<typeof NotificationItem> = {
  title: 'Shell Frame/NotificationItem',
  component: NotificationItem,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div style={{ width: 380 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof NotificationItem>;

const base: NotificationItemData = {
  id: '1',
  title: 'Task assigned to you',
  description: 'You have been assigned a new task in the "Strategy Review" project.',
  createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  status: 'unread',
};

export const Unread: Story = {
  args: { notification: base },
};

export const Read: Story = {
  args: { notification: { ...base, status: 'read' } },
};

export const Selected: Story = {
  args: { notification: base, isSelected: true },
};

export const WithActions: Story = {
  args: {
    notification: base,
    renderActions: () => (
      <button
        type="button"
        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--color-text-tertiary)' }}
      >
        ⋯
      </button>
    ),
  },
};

export const LongContent: Story = {
  args: {
    notification: {
      ...base,
      title: 'A very long notification title that might overflow the container width',
      description:
        'This is a longer description that spans multiple lines to show how the component handles overflow and text clamping behaviour.',
    },
  },
};

export const NoDescription: Story = {
  args: { notification: { ...base, description: undefined } },
};
