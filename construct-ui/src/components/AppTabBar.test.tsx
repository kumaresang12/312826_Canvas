import React from 'react';
import { render, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppTabBar } from './AppTabBar';
import { useChatSyncStore } from '../shared/stores/chatSyncStore';

// ── Mocks ────────────────────────────────────────────────────────────────────

const mockActivateTab = vi.fn();
const mockCloseTab = vi.fn();
const mockUpdateTabLabel = vi.fn();
const mockCreateChat = vi.fn();
const mockNavigate = vi.fn();

// Mutable tab list shared by the mock — reset in beforeEach.
// IDs use only hex chars + dashes to satisfy extractChatIdFromPath's [a-f0-9-] regex.
let mockTabs: Array<{ id: string; path: string; label: string }> = [];

// Mutable location shared by the mock — reset in beforeEach.
let mockLocation: { pathname: string; state: unknown } = {
  pathname: '/playground/aaaa-0001',
  state: null,
};

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => mockLocation,
}));

vi.mock('@riai/canvas-contracts', () => ({
  emitCanvasEvent: vi.fn(),
}));

vi.mock('@riai/canvas-shell', () => ({
  useTabManager: () => ({
    tabs: mockTabs,
    activeTabId: 'tab-1',
    activateTab: mockActivateTab,
    closeTab: mockCloseTab,
    updateTabLabel: mockUpdateTabLabel,
  }),
  useSidebarActions: () => ({
    createChat: mockCreateChat,
  }),
}));

vi.mock('@riai/canvas-ui', () => ({
  TabBar: ({ tabs }: { tabs: unknown[] }) =>
    React.createElement('div', { 'data-testid': 'tab-bar', 'data-tab-count': tabs.length }),
}));

// ── Constants ────────────────────────────────────────────────────────────────

// Real chat IDs only contain hex chars and dashes — matching extractChatIdFromPath's regex.
const CHAT_1 = 'aaaa-0001';
const CHAT_2 = 'bbbb-0002';

// ── Helpers ──────────────────────────────────────────────────────────────────

function resetStore() {
  useChatSyncStore.setState({ titleByChatId: {}, deletedChatIds: new Set(), version: 0 });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  resetStore();
  mockLocation = { pathname: `/playground/${CHAT_1}`, state: null };
  mockTabs = [
    { id: 'tab-1', path: `/playground/${CHAT_1}`, label: 'Chat One' },
    { id: 'tab-2', path: `/playground/${CHAT_2}`, label: 'Chat Two' },
  ];
});

describe('AppTabBar — rename sync', () => {
  it('calls updateTabLabel when a chat is renamed in the store', () => {
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().setTitle(CHAT_1, 'Renamed title');
    });

    expect(mockUpdateTabLabel).toHaveBeenCalledWith('tab-1', 'Renamed title');
  });

  it('does not call updateTabLabel when the label is already up to date', () => {
    mockTabs[0].label = 'Already this title';
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().setTitle(CHAT_1, 'Already this title');
    });

    expect(mockUpdateTabLabel).not.toHaveBeenCalled();
  });

  it('does not call updateTabLabel for a chatId that has no matching tab', () => {
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().setTitle('cccc-9999', 'Ghost rename');
    });

    expect(mockUpdateTabLabel).not.toHaveBeenCalled();
  });

  it('renames the correct tab when multiple tabs exist', () => {
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().setTitle(CHAT_2, 'Renamed second');
    });

    expect(mockUpdateTabLabel).toHaveBeenCalledWith('tab-2', 'Renamed second');
    expect(mockUpdateTabLabel).not.toHaveBeenCalledWith('tab-1', expect.anything());
  });
});

describe('AppTabBar — delete sync', () => {
  it('calls closeTab when a chat is marked deleted', () => {
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().markDeleted(CHAT_1);
    });

    expect(mockCloseTab).toHaveBeenCalledWith('tab-1');
  });

  it('does not call closeTab for a chatId that has no matching tab', () => {
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().markDeleted('cccc-9999');
    });

    expect(mockCloseTab).not.toHaveBeenCalled();
  });

  it('closes the correct tab when multiple tabs exist', () => {
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().markDeleted(CHAT_2);
    });

    expect(mockCloseTab).toHaveBeenCalledWith('tab-2');
    expect(mockCloseTab).not.toHaveBeenCalledWith('tab-1');
  });

  it('does not call closeTab again for a chatId already present in deletedChatIds', () => {
    render(<AppTabBar />);

    act(() => {
      useChatSyncStore.getState().markDeleted(CHAT_1);
    });
    const callsAfterFirst = mockCloseTab.mock.calls.length;

    // Second markDeleted for the same id — already in the Set, subscriber sees no diff
    act(() => {
      useChatSyncStore.getState().markDeleted(CHAT_1);
    });

    expect(mockCloseTab.mock.calls.length).toBe(callsAfterFirst);
  });
});
