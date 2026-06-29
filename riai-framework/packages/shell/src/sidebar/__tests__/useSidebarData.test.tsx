import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { AuthContext } from '@riai/canvas-contracts';
import type { AuthContextValue, SidebarDataAdapter, SidebarConfig } from '@riai/canvas-contracts';
import { SidebarDataProvider } from '../SidebarDataContext';
import { useSidebarData } from '../useSidebarData';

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
    createChat: vi.fn().mockResolvedValue({ chatId: 'new-chat' }),
    renameChat: vi.fn().mockResolvedValue(undefined),
    deleteChat: vi.fn().mockResolvedValue(undefined),
    renameProject: vi.fn().mockResolvedValue(undefined),
    archiveProject: vi.fn().mockResolvedValue(undefined),
    restoreProject: vi.fn().mockResolvedValue(undefined),
    toggleFavorite: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function makeWrapper(config?: SidebarConfig) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <AuthContext.Provider value={MOCK_AUTH}>
        <SidebarDataProvider config={config}>
          {children}
        </SidebarDataProvider>
      </AuthContext.Provider>
    );
  };
}

// ── No adapter ────────────────────────────────────────────────────────────────

describe('useSidebarData — no adapter', () => {
  it('does not throw when no adapter is provided', () => {
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper() });
    expect(result.error).toBeUndefined();
  });

  it('returns empty arrays and isLoading false when no adapter', () => {
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper() });
    expect(result.current.recentChats).toHaveLength(0);
    expect(result.current.projects).toHaveLength(0);
    expect(result.current.archivedProjects).toHaveLength(0);
    expect(result.current.favorites).toHaveLength(0);
    expect(result.current.isLoading.chats).toBe(false);
    expect(result.current.isLoading.projects).toBe(false);
  });
});

// ── With adapter ──────────────────────────────────────────────────────────────

describe('useSidebarData — with adapter', () => {
  let adapter: SidebarDataAdapter;

  beforeEach(() => {
    adapter = makeAdapter({
      fetchRecentChats: vi.fn().mockResolvedValue([
        { chat_id: 'c1', project_id: null, title: 'Regular', created_from: null, type: null, journey_ids: [], created_at: '', last_activity_at: '' },
        { chat_id: 'c2', project_id: null, title: 'AMS chat', created_from: 'servicenow_remediate', type: null, journey_ids: [], created_at: '', last_activity_at: '' },
        { chat_id: 'c3', project_id: null, title: 'Collab', created_from: null, type: 'collab-chat', journey_ids: [], created_at: '', last_activity_at: '' },
        { chat_id: 'c4', project_id: null, title: 'Worklist', created_from: 'worklist', type: null, journey_ids: [], created_at: '', last_activity_at: '' },
      ]),
      fetchProjects: vi.fn().mockResolvedValue([
        { project_id: 'p1', project_name: 'Alpha', deleted_at: null, updated_at: null, team_members: [{ id: 'user-1', first_name: 'T', last_name: 'U', role: 'owner' }] },
        { project_id: 'p2', project_name: 'Beta', deleted_at: null, updated_at: null, team_members: [{ id: 'user-1', first_name: 'T', last_name: 'U', role: 'editor' }] },
      ]),
    });
  });

  it('calls all fetch methods on mount', async () => {
    renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => {
      expect(adapter.fetchRecentChats).toHaveBeenCalledTimes(1);
      expect(adapter.fetchProjects).toHaveBeenCalledTimes(1);
      expect(adapter.fetchArchivedProjects).toHaveBeenCalledTimes(1);
      expect(adapter.fetchFavorites).toHaveBeenCalledTimes(1);
    });
  });

  it('separates chats into recentChats, serviceNowChats, collabChats and hides worklist', async () => {
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.recentChats).toHaveLength(1));

    expect(result.current.recentChats[0].chat_id).toBe('c1');
    expect(result.current.serviceNowChats).toHaveLength(1);
    expect(result.current.serviceNowChats[0].chat_id).toBe('c2');
    expect(result.current.collabChats).toHaveLength(1);
    expect(result.current.collabChats[0].chat_id).toBe('c3');

    // worklist chat hidden from all sections
    const allVisible = [
      ...result.current.recentChats,
      ...result.current.serviceNowChats,
      ...result.current.collabChats,
    ];
    expect(allVisible.some((c) => c.chat_id === 'c4')).toBe(false);
  });

  it('returns projects list', async () => {
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.projects).toHaveLength(2));
  });
});

// ── Permission helpers ────────────────────────────────────────────────────────

describe('useSidebarData — permission helpers', () => {
  it('canArchiveProject returns true for owner', async () => {
    const adapter = makeAdapter({
      fetchProjects: vi.fn().mockResolvedValue([
        { project_id: 'p1', project_name: 'A', deleted_at: null, updated_at: null, team_members: [{ id: 'user-1', first_name: 'T', last_name: 'U', role: 'owner' }] },
      ]),
    });
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.projects).toHaveLength(1));
    expect(result.current.canArchiveProject('p1')).toBe(true);
  });

  it('canArchiveProject returns false for editor', async () => {
    const adapter = makeAdapter({
      fetchProjects: vi.fn().mockResolvedValue([
        { project_id: 'p1', project_name: 'A', deleted_at: null, updated_at: null, team_members: [{ id: 'user-1', first_name: 'T', last_name: 'U', role: 'editor' }] },
      ]),
    });
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.projects).toHaveLength(1));
    expect(result.current.canArchiveProject('p1')).toBe(false);
  });

  it('canRenameProject returns true for editor', async () => {
    const adapter = makeAdapter({
      fetchProjects: vi.fn().mockResolvedValue([
        { project_id: 'p1', project_name: 'A', deleted_at: null, updated_at: null, team_members: [{ id: 'user-1', first_name: 'T', last_name: 'U', role: 'editor' }] },
      ]),
    });
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.projects).toHaveLength(1));
    expect(result.current.canRenameProject('p1')).toBe(true);
  });

  it('permission helpers return false for unknown projectId', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.isLoading.projects).toBe(false));
    expect(result.current.canArchiveProject('nonexistent')).toBe(false);
    expect(result.current.canRenameProject('nonexistent')).toBe(false);
  });
});

// ── Error handling ─────────────────────────────────────────────────────────────

describe('useSidebarData — error handling', () => {
  it('sets error state when fetchRecentChats rejects', async () => {
    const adapter = makeAdapter({
      fetchRecentChats: vi.fn().mockRejectedValue(new Error('Network failure')),
    });
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.errors.chats).toBe('Network failure'));
    expect(result.current.recentChats).toHaveLength(0);
  });

  it('falls back to generic message for non-Error rejections', async () => {
    const adapter = makeAdapter({
      fetchProjects: vi.fn().mockRejectedValue('string error'),
    });
    const { result } = renderHook(() => useSidebarData(), { wrapper: makeWrapper({ adapter }) });
    await waitFor(() => expect(result.current.errors.projects).toBe('Failed to load projects'));
  });
});
