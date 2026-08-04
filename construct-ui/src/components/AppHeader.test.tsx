import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const togglePanel = vi.fn();
const refreshUnreadCount = vi.fn().mockResolvedValue(undefined);

vi.mock('@/stores/notificationStore', () => ({
  useNotificationStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({
      unreadCount: 3,
      togglePanel,
      refreshUnreadCount,
      currentUser: { id: 'user-1' },
    }),
}));

vi.mock('@riai/canvas-shell', () => ({
  HeaderBrand: () => <div data-testid="header-brand" />,
  useBranding: () => ({ support: { href: '/home/support' } }),
}));

vi.mock('@riai/canvas-ui', () => ({
  HeaderBar: ({ left, right }: { left: React.ReactNode; right: React.ReactNode }) => (
    <div>
      {left}
      <div data-testid="header-actions">{right}</div>
    </div>
  ),
  SupportIcon: () => <span>support-icon</span>,
  ThemeToggleButton: ({ onToggle }: { onToggle: () => void }) => (
    <button type="button" onClick={onToggle}>
      theme
    </button>
  ),
  NotificationBell: ({
    unreadCount,
    onClick,
    disabled,
  }: {
    unreadCount?: number;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      aria-label="Notifications"
      disabled={disabled}
      data-unread={unreadCount}
      onClick={onClick}
    >
      bell
    </button>
  ),
  useTheme: () => ({ mode: 'light' as const, setMode: vi.fn() }),
}));

vi.mock('./TenantWorkspaceMenu', () => ({
  TenantWorkspaceMenu: () => (
    <button type="button" aria-label="Select tenant and workspace">
      Select workspace
    </button>
  ),
}));

import { AppHeader } from './AppHeader';

describe('AppHeader', () => {
  beforeEach(() => {
    togglePanel.mockClear();
    refreshUnreadCount.mockClear();
  });

  it('wires the notification bell to togglePanel with unread count', () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );

    const bell = screen.getByRole('button', { name: 'Notifications' });
    expect(bell).not.toBeDisabled();
    expect(bell).toHaveAttribute('data-unread', '3');

    fireEvent.click(bell);
    expect(togglePanel).toHaveBeenCalledTimes(1);
  });

  it('renders the tenant/workspace menu trigger alongside support and theme', () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('button', { name: /select tenant and workspace/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /support/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /theme/i })).toBeInTheDocument();
  });
});
