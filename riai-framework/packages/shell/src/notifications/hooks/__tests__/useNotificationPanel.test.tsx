import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import type { NotificationAdapter } from '@riai/canvas-contracts';
import { NotificationProvider } from '../../context/NotificationProvider';
import { useNotificationPanel } from '../useNotificationPanel';

function makeAdapter(overrides: Partial<NotificationAdapter> = {}): NotificationAdapter {
  return {
    unreadCount: 3,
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
    ...overrides,
  };
}

function wrapper(adapter: NotificationAdapter) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(NotificationProvider, { adapter }, children);
}

describe('useNotificationPanel', () => {
  let adapter: NotificationAdapter;

  beforeEach(() => { adapter = makeAdapter(); });

  it('returns unreadCount and isOpen from the adapter', () => {
    const { result } = renderHook(() => useNotificationPanel(), {
      wrapper: wrapper(adapter),
    });
    expect(result.current.unreadCount).toBe(3);
    expect(result.current.isOpen).toBe(false);
  });

  it('calls adapter.toggle when toggle is invoked', () => {
    const { result } = renderHook(() => useNotificationPanel(), {
      wrapper: wrapper(adapter),
    });
    act(() => { result.current.toggle(); });
    expect(adapter.toggle).toHaveBeenCalledOnce();
  });

  it('calls adapter.open and adapter.close', () => {
    const { result } = renderHook(() => useNotificationPanel(), {
      wrapper: wrapper(adapter),
    });
    act(() => { result.current.open(); });
    act(() => { result.current.close(); });
    expect(adapter.open).toHaveBeenCalledOnce();
    expect(adapter.close).toHaveBeenCalledOnce();
  });

  it('throws when used outside NotificationProvider', () => {
    expect(() => renderHook(() => useNotificationPanel())).toThrow(
      'Notification hooks must be used inside <NotificationProvider>',
    );
  });
});
