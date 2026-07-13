import { afterEach, describe, expect, it, vi } from 'vitest';

import type { VisualizationEditPermissionResponse } from '../../src/api/session-api';
import {
  fetchCanEditPermission,
  getCachedCanEditPermission,
  invalidateCanEditCache,
  parseCanEditPermissionResponse,
  refreshCanEditPermission,
  resetCanEditCacheForTests,
} from '../../src/utils/stepCollaboratorCanEditCache';

afterEach(() => {
  resetCanEditCacheForTests();
});

describe('stepCollaboratorCanEditCache', () => {
  it('parseCanEditPermissionResponse maps API collaborators', () => {
    const response = {
      step_id: 'step-1',
      can_edit: true,
      can_manage: true,
      edit_mode: 'collab',
      collaborators: [
        { user_id: 'user-2', name: 'Member', collab_status: 'invited' },
      ],
    } as VisualizationEditPermissionResponse;

    expect(parseCanEditPermissionResponse(response)).toEqual({
      canEdit: true,
      canManage: true,
      editMode: 'collab',
      collaborators: [
        { user_id: 'user-2', name: 'Member', collab_status: 'invited' },
      ],
    });
  });

  it('fetchCanEditPermission caches the resolved snapshot', async () => {
    const canEditVisualization = vi.fn().mockResolvedValue({
      step_id: 'step-1',
      can_edit: true,
      can_manage: true,
      edit_mode: 'collab',
      collaborators: [{ user_id: 'user-2', collab_status: 'uninvited' }],
    } as VisualizationEditPermissionResponse);

    const snapshot = await fetchCanEditPermission(
      'step-1:1',
      'step-1',
      canEditVisualization,
    );

    expect(snapshot.collaborators[0]?.collab_status).toBe('uninvited');
    expect(getCachedCanEditPermission('step-1:1')?.collaborators[0]?.collab_status).toBe(
      'uninvited',
    );
    expect(canEditVisualization).toHaveBeenCalledTimes(1);
  });

  it('refreshCanEditPermission invalidates stale cache and refetches', async () => {
    const canEditVisualization = vi
      .fn()
      .mockResolvedValueOnce({
        step_id: 'step-1',
        can_edit: true,
        can_manage: true,
        edit_mode: 'collab',
        collaborators: [{ user_id: 'user-2', collab_status: 'uninvited' }],
      } as VisualizationEditPermissionResponse)
      .mockResolvedValueOnce({
        step_id: 'step-1',
        can_edit: true,
        can_manage: true,
        edit_mode: 'collab',
        collaborators: [{ user_id: 'user-2', collab_status: 'invited' }],
      } as VisualizationEditPermissionResponse);

    await fetchCanEditPermission('step-1:1', 'step-1', canEditVisualization);
    expect(getCachedCanEditPermission('step-1:1')?.collaborators[0]?.collab_status).toBe(
      'uninvited',
    );

    const refreshed = await refreshCanEditPermission(
      'step-1:1',
      'step-1',
      canEditVisualization,
    );

    expect(refreshed.collaborators[0]?.collab_status).toBe('invited');
    expect(getCachedCanEditPermission('step-1:1')?.collaborators[0]?.collab_status).toBe(
      'invited',
    );
    expect(canEditVisualization).toHaveBeenCalledTimes(2);
  });

  it('invalidateCanEditCache clears cached results before refetch', async () => {
    const canEditVisualization = vi.fn().mockResolvedValue({
      step_id: 'step-1',
      can_edit: true,
      can_manage: true,
      edit_mode: 'collab',
      collaborators: [{ user_id: 'user-2', collab_status: 'uninvited' }],
    } as VisualizationEditPermissionResponse);

    await fetchCanEditPermission('step-1:1', 'step-1', canEditVisualization);
    invalidateCanEditCache('step-1:1');

    expect(getCachedCanEditPermission('step-1:1')).toBeUndefined();
  });

  it('dedupes in-flight fetchCanEditPermission requests', async () => {
    let resolveFetch:
      | ((value: VisualizationEditPermissionResponse) => void)
      | undefined;
    const canEditVisualization = vi.fn(
      () =>
        new Promise<VisualizationEditPermissionResponse>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const first = fetchCanEditPermission('step-1:1', 'step-1', canEditVisualization);
    const second = fetchCanEditPermission('step-1:1', 'step-1', canEditVisualization);

    resolveFetch?.({
      step_id: 'step-1',
      can_edit: true,
      can_manage: true,
      edit_mode: 'collab',
      collaborators: [{ user_id: 'user-2', collab_status: 'invited' }],
    } as VisualizationEditPermissionResponse);

    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toEqual(secondResult);
    expect(canEditVisualization).toHaveBeenCalledTimes(1);
  });
});
