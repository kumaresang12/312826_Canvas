import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearCachedWorkspaces,
  fetchWorkspacesOnce,
  getCachedWorkspaces,
  normalizeWorkspaceMenuItems,
} from './workspacesService';

describe('workspacesService', () => {
  afterEach(() => {
    clearCachedWorkspaces();
  });

  it('normalizes tenant and workspace items and drops invalid rows', () => {
    const items = normalizeWorkspaceMenuItems({
      workspaces: [
        { id: 't1', name: 'Master Tenant', workspace_type: 'tenant' },
        { id: 'w1', name: 'Supply Chain', workspace_type: 'workspace' },
        { id: '', name: 'Bad', workspace_type: 'tenant' },
        { id: 'x', name: 'Other', workspace_type: 'other' },
      ],
    });

    expect(items).toEqual([
      { id: 't1', label: 'Master Tenant', section: 'tenant' },
      { id: 'w1', label: 'Supply Chain', section: 'workspace' },
    ]);
  });

  it('caches a successful fetch and clears on logout', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        workspaces: [{ id: 't1', name: 'Tenant A', workspace_type: 'tenant' }],
      }),
    }));

    const first = await fetchWorkspacesOnce(fetchFn as never, 'https://cp/v1/workspaces/my');
    const second = await fetchWorkspacesOnce(fetchFn as never, 'https://cp/v1/workspaces/my');

    expect(first).toEqual([{ id: 't1', label: 'Tenant A', section: 'tenant' }]);
    expect(second).toEqual(first);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(getCachedWorkspaces()).toEqual(first);

    clearCachedWorkspaces();
    expect(getCachedWorkspaces()).toBeNull();
  });
});
