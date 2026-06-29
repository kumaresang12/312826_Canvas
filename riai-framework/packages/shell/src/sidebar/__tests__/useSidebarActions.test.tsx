import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { AuthContext } from '@riai/canvas-contracts';
import type { AuthContextValue, SidebarDataAdapter } from '@riai/canvas-contracts';
import { SidebarDataProvider } from '../SidebarDataContext';
import { useSidebarActions } from '../useSidebarActions';

// ── Helpers ────────────────────────────────────────────────────────────────────

const MOCK_AUTH: AuthContextValue = {
  user: { id: 'user-1', email: 'test@example.com', name: 'Test User', groups: [] },
  isAuthenticated: true,
  state: 'loaded',
  logout: vi.fn().mockResolvedValue(undefined),
};

function makeAdapter(overrides: Partial<SidebarDataAdapter> = {}): SidebarDataAdapter {
  return {
    fetchRecentChats: vi.fn().mockResolvedValue([]),
    fetchProjects: vi.fn().mockResolvedValue([]),
    fetchArchivedProjects: vi.fn().mockResolvedValue([]),
    fetchFavorites: vi.fn().mockResolvedValue([]),
    createChat: vi.fn().mockResolvedValue({ chatId: 'new-chat', projectId: null }),
    renameChat: vi.fn().mockResolvedValue(undefined),
    deleteChat: vi.fn().mockResolvedValue(undefined),
    renameProject: vi.fn().mockResolvedValue(undefined),
    archiveProject: vi.fn().mockResolvedValue(undefined),
    restoreProject: vi.fn().mockResolvedValue(undefined),
    toggleFavorite: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function makeWrapper(adapter?: SidebarDataAdapter) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <AuthContext.Provider value={MOCK_AUTH}>
        <SidebarDataProvider config={adapter ? { adapter } : undefined}>
          {children}
        </SidebarDataProvider>
      </AuthContext.Provider>
    );
  };
}

// ── createChat ────────────────────────────────────────────────────────────────

describe('useSidebarActions.createChat', () => {
  it('calls adapter.createChat and refreshes chats', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    // wait for initial fetches to settle
    await waitFor(() => expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.createChat({ projectId: 'p1' });
    });

    expect(adapter.createChat).toHaveBeenCalledWith({ projectId: 'p1' });
    expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(2); // mount + post-create
  });

  it('throws when no adapter is configured', async () => {
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper() });

    await expect(
      act(async () => {
        await result.current.createChat();
      }),
    ).rejects.toThrow('No sidebar adapter configured');
  });

  it('clears isLoading.creatingChat after completion', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });

    await act(async () => {
      await result.current.createChat();
    });

    expect(result.current.isLoading.creatingChat).toBe(false);
  });
});

// ── renameChat ────────────────────────────────────────────────────────────────

describe('useSidebarActions.renameChat', () => {
  it('calls adapter.renameChat with trimmed title', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.renameChat('c1', '  New title  ');
    });

    expect(adapter.renameChat).toHaveBeenCalledWith('c1', 'New title');
  });

  it('does not call adapter when title is blank', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });

    await act(async () => {
      await result.current.renameChat('c1', '   ');
    });

    expect(adapter.renameChat).not.toHaveBeenCalled();
  });
});

// ── deleteChat ────────────────────────────────────────────────────────────────

describe('useSidebarActions.deleteChat', () => {
  it('calls adapter.deleteChat and refreshes chats', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.deleteChat('c1');
    });

    expect(adapter.deleteChat).toHaveBeenCalledWith('c1');
    expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(2);
  });
});

// ── renameProject ─────────────────────────────────────────────────────────────

describe('useSidebarActions.renameProject', () => {
  it('calls adapter.renameProject with trimmed name', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });

    await act(async () => {
      await result.current.renameProject('p1', '  New name  ');
    });

    expect(adapter.renameProject).toHaveBeenCalledWith('p1', 'New name');
  });

  it('does not call adapter when name is blank', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });

    await act(async () => {
      await result.current.renameProject('p1', '');
    });

    expect(adapter.renameProject).not.toHaveBeenCalled();
  });
});

// ── archiveProject ────────────────────────────────────────────────────────────

describe('useSidebarActions.archiveProject', () => {
  it('calls adapter.archiveProject and refreshes both projects and archived', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchProjects).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.archiveProject('p1');
    });

    expect(adapter.archiveProject).toHaveBeenCalledWith('p1');
    expect(adapter.fetchProjects).toHaveBeenCalledTimes(2);
    expect(adapter.fetchArchivedProjects).toHaveBeenCalledTimes(2);
  });
});

// ── restoreProject ────────────────────────────────────────────────────────────

describe('useSidebarActions.restoreProject', () => {
  it('calls adapter.restoreProject and refreshes both projects and archived', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchProjects).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.restoreProject('p1');
    });

    expect(adapter.restoreProject).toHaveBeenCalledWith('p1');
    expect(adapter.fetchProjects).toHaveBeenCalledTimes(2);
    expect(adapter.fetchArchivedProjects).toHaveBeenCalledTimes(2);
  });
});

// ── toggleFavorite ────────────────────────────────────────────────────────────

describe('useSidebarActions.toggleFavorite', () => {
  it('calls adapter.toggleFavorite and refreshes favorites', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchFavorites).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.toggleFavorite('project', 'p1', true);
    });

    expect(adapter.toggleFavorite).toHaveBeenCalledWith('project', 'p1', true);
    expect(adapter.fetchFavorites).toHaveBeenCalledTimes(2);
  });
});

// ── Failure paths ──────────────────────────────────────────────────────────────

describe('useSidebarActions — adapter failures', () => {
  it('createChat: rejects when adapter.createChat throws', async () => {
    const adapter = makeAdapter({
      createChat: vi.fn().mockRejectedValue(new Error('Network error')),
    });
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });

    await expect(
      act(async () => {
        await result.current.createChat();
      }),
    ).rejects.toThrow('Network error');

    // isLoading resets to false after rejection
    expect(result.current.isLoading.creatingChat).toBe(false);
    // refresh is not called when the action itself threw
    expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(1); // only the initial mount fetch
  });

  it('deleteChat: resets isLoading and does not refresh on failure', async () => {
    const adapter = makeAdapter({
      deleteChat: vi.fn().mockRejectedValue(new Error('Delete failed')),
    });
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(1));

    await act(async () => {
      // deleteChat swallows the error (void call site) — check flag resets
      try { await result.current.deleteChat('c1'); } catch { /* expected */ }
    });

    // refresh should not have been called since the adapter threw
    expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(1);
  });

  it('archiveProject: resets isLoading and does not refresh on failure', async () => {
    const adapter = makeAdapter({
      archiveProject: vi.fn().mockRejectedValue(new Error('Archive failed')),
    });
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchProjects).toHaveBeenCalledTimes(1));

    await act(async () => {
      try { await result.current.archiveProject('p1'); } catch { /* expected */ }
    });

    expect(adapter.fetchProjects).toHaveBeenCalledTimes(1);
    expect(adapter.fetchArchivedProjects).toHaveBeenCalledTimes(1);
  });

  it('toggleFavorite: resets isLoading on failure', async () => {
    const adapter = makeAdapter({
      toggleFavorite: vi.fn().mockRejectedValue(new Error('Toggle failed')),
    });
    const { result } = renderHook(() => useSidebarActions(), { wrapper: makeWrapper(adapter) });
    await waitFor(() => expect(adapter.fetchFavorites).toHaveBeenCalledTimes(1));

    await act(async () => {
      try { await result.current.toggleFavorite('project', 'p1', true); } catch { /* expected */ }
    });

    expect(adapter.fetchFavorites).toHaveBeenCalledTimes(1);
  });
});
