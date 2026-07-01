import type { Meta, StoryObj } from '@storybook/react';
import { NotificationConfigProvider } from '../context/NotificationConfigContext';
import { useRiaiNotificationStore } from '../store/notificationStore';
import { MOCK_NOTIFICATIONS } from '../mocks/notificationFixtures';
import { RiaiNotificationItem } from './RiaiNotificationItem';

const STORY_CONFIG = {
  getAuthToken: () => null,
  mock: true,
  navigateToTask: (chatId: string) => { window.location.assign(`/playground/${chatId}`); },
};

function withProvider(Story: React.FC) {
  // Seed one notification into the store so store reads inside the component don't throw.
  useRiaiNotificationStore.getState().setConfig(STORY_CONFIG);
  return (
    <NotificationConfigProvider config={STORY_CONFIG}>
      <div style={{ width: 420 }}>
        <Story />
      </div>
    </NotificationConfigProvider>
  );
}

const meta: Meta<typeof RiaiNotificationItem> = {
  title: 'Notifications/RiaiNotificationItem',
  component: RiaiNotificationItem,
  parameters: { layout: 'centered' },
  decorators: [withProvider],
};
export default meta;
type Story = StoryObj<typeof RiaiNotificationItem>;

const taskNotification = MOCK_NOTIFICATIONS.find((n) => n.type === 'task_assigned') ?? MOCK_NOTIFICATIONS[0];
const exportNotification = MOCK_NOTIFICATIONS.find((n) => n.type === 'tool_completed');
const inviteNotification = MOCK_NOTIFICATIONS.find((n) => n.type === 'collaboration_invited');

export const TaskUnread: Story = {
  name: 'Task — unread',
  args: { notification: taskNotification },
};

export const TaskRead: Story = {
  name: 'Task — read',
  args: { notification: { ...taskNotification, status: 'read' } },
};

export const TaskSelected: Story = {
  name: 'Task — selected (expanded view)',
  args: { notification: taskNotification, isSelected: true },
};

export const ExportDownload: Story = {
  name: 'Export — download action',
  args: { notification: exportNotification ?? taskNotification },
};

export const CollabInvite: Story = {
  name: 'Collab invite — accept/decline',
  args: { notification: inviteNotification ?? taskNotification },
};
