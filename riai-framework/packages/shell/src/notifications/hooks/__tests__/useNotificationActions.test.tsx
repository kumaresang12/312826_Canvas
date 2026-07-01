import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import type { NotificationAdapter } from '@riai/canvas-contracts';
import { NotificationProvider } from '../../context/NotificationProvider';
import { useNotificationActions } from '../useNotificationActions';

function makeAdapter(): NotificationAdapter {
  return {
    unreadCount: 0,
    isOpen: false,
    toggle: vi.fn(),
    open: vi.fn(),
    close: vi.fn(),
    loadNotifications: vi.fn().mockResolvedValue({ items: [], hasMore: false }),
    loadMore: vi.fn().mockResolvedValue(undefined),
    markRead: vi.fn().mockResolvedValue(undefined),
    markUnread: vi.fn().mockResolvedValue(undefined),
    markAllRead: vi.fn().mockResolvedValue(undefined),
    hide: vi.fn().mockResolvedValue(undefined),
  };
}

function wrapper(adapter: NotificationAdapter) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(NotificationProvider, { adapter }, children);
}

describe('useNotificationActions', () => {
  it('calls adapter.markRead with the correct id', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useNotificationActions(), { wrapper: wrapper(adapter) });
    await act(async () => { await result.current.markRead('notif-1'); });
    expect(adapter.markRead).toHaveBeenCalledWith('notif-1');
  });

  it('calls adapter.markUnread with the correct id', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useNotificationActions(), { wrapper: wrapper(adapter) });
    await act(async () => { await result.current.markUnread('notif-2'); });
    expect(adapter.markUnread).toHaveBeenCalledWith('notif-2');
  });

  it('calls adapter.markAllRead', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useNotificationActions(), { wrapper: wrapper(adapter) });
    await act(async () => { await result.current.markAllRead(); });
    expect(adapter.markAllRead).toHaveBeenCalledOnce();
  });

  it('calls adapter.hide with the correct id', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useNotificationActions(), { wrapper: wrapper(adapter) });
    await act(async () => { await result.current.hide('notif-3'); });
    expect(adapter.hide).toHaveBeenCalledWith('notif-3');
  });
});
