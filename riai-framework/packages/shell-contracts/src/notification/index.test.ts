import { describe, it, expectTypeOf } from 'vitest';
import type {
  ShellNotification,
  NotificationPage,
  NotificationAdapter,
  NotificationStatus,
  NotificationPriority,
} from './index';

describe('notification contracts', () => {
  it('ShellNotification has required fields', () => {
    const n: ShellNotification = {
      id: '1',
      title: 'Test',
      createdAt: new Date().toISOString(),
      status: 'unread',
    };
    expectTypeOf(n).toMatchTypeOf<ShellNotification>();
  });

  it('NotificationPage wraps an array of ShellNotification', () => {
    const page: NotificationPage = { items: [], hasMore: false };
    expectTypeOf(page).toMatchTypeOf<NotificationPage>();
  });

  it('NotificationAdapter interface is satisfied by a plain object', () => {
    const adapter: NotificationAdapter = {
      unreadCount: 0,
      isOpen: false,
      toggle: () => {},
      open: () => {},
      close: () => {},
      loadNotifications: async () => ({ items: [], hasMore: false }),
      loadMore: async () => {},
      markRead: async (_id: string) => {},
      markUnread: async (_id: string) => {},
      markAllRead: async () => {},
      hide: async (_id: string) => {},
    };
    expectTypeOf(adapter).toMatchTypeOf<NotificationAdapter>();
  });

  it('NotificationStatus is a string union', () => {
    expectTypeOf<NotificationStatus>().toEqualTypeOf<'read' | 'unread'>();
  });

  it('NotificationPriority is a string union', () => {
    expectTypeOf<NotificationPriority>().toEqualTypeOf<'high' | 'medium' | 'low'>();
  });

  it('products can extend ShellNotification', () => {
    interface ProductNotification extends ShellNotification {
      type: 'task_assigned' | 'project_completed';
      projectId: string;
    }
    const n: ProductNotification = {
      id: '1',
      title: 'Task assigned',
      createdAt: new Date().toISOString(),
      status: 'unread',
      type: 'task_assigned',
      projectId: 'proj-1',
    };
    expectTypeOf(n).toMatchTypeOf<ShellNotification>();
  });
});
