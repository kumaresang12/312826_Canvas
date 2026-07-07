import type { VisualizationEditPermissionResponse } from '../api/session-api';
import { resolveCollaboratorCollabId } from './collaboratorIdentity';

export type VisualizationEditMode = 'collab' | 'non-collab' | null;

export type StepCollaborator = {
  collab_id?: string;
  user_id?: string;
  user_name?: string;
  name?: string;
  collab_status?: string;
  [key: string]: unknown;
};

export type CanEditPermissionSnapshot = {
  canEdit: boolean;
  canManage: boolean;
  editMode: VisualizationEditMode;
  collaborators: StepCollaborator[];
};

const canEditPermissionCache = new Map<string, boolean>();
const canManagePermissionCache = new Map<string, boolean>();
const canEditModeCache = new Map<string, VisualizationEditMode>();
const canEditCollaboratorsCache = new Map<string, StepCollaborator[]>();
const canEditPermissionRequests = new Map<string, Promise<CanEditPermissionSnapshot>>();

export function parseCanEditPermissionResponse(
  response: VisualizationEditPermissionResponse,
): CanEditPermissionSnapshot {
  return {
    canEdit: Boolean(response.can_edit),
    canManage: Boolean(response.can_manage),
    editMode:
      response.edit_mode === 'collab' || response.edit_mode === 'non-collab'
        ? response.edit_mode
        : null,
    collaborators: Array.isArray(response.collaborators)
      ? response.collaborators.map((collaborator) => {
          const raw = collaborator as StepCollaborator & {
            user_name?: string;
            collab_id?: string | null;
            id?: string | null;
          };
          const collabId = resolveCollaboratorCollabId(raw);
          const displayName =
            (typeof raw.user_name === 'string' ? raw.user_name : undefined) ||
            (typeof raw.name === 'string' ? raw.name : undefined);
          return {
            ...raw,
            collab_id: collabId,
            user_name: displayName,
            name: displayName,
          };
        })
      : [],
  };
}

export function getCachedCanEditPermission(
  cacheKey: string,
): CanEditPermissionSnapshot | undefined {
  const canEdit = canEditPermissionCache.get(cacheKey);
  if (typeof canEdit !== 'boolean') {
    return undefined;
  }

  return {
    canEdit,
    canManage: canManagePermissionCache.get(cacheKey) ?? false,
    editMode: canEditModeCache.get(cacheKey) ?? null,
    collaborators: canEditCollaboratorsCache.get(cacheKey) ?? [],
  };
}

export function setCachedCanEditPermission(
  cacheKey: string,
  snapshot: CanEditPermissionSnapshot,
): void {
  canEditPermissionCache.set(cacheKey, snapshot.canEdit);
  canManagePermissionCache.set(cacheKey, snapshot.canManage);
  canEditModeCache.set(cacheKey, snapshot.editMode);
  canEditCollaboratorsCache.set(cacheKey, snapshot.collaborators);
}

export function invalidateCanEditCache(cacheKey: string): void {
  canEditPermissionCache.delete(cacheKey);
  canManagePermissionCache.delete(cacheKey);
  canEditModeCache.delete(cacheKey);
  canEditCollaboratorsCache.delete(cacheKey);
  canEditPermissionRequests.delete(cacheKey);
}

/** Clears cached results only; preserves in-flight requests for remount deduping. */
export function clearCachedCanEditResults(cacheKey: string): void {
  canEditPermissionCache.delete(cacheKey);
  canManagePermissionCache.delete(cacheKey);
  canEditModeCache.delete(cacheKey);
  canEditCollaboratorsCache.delete(cacheKey);
}

export async function fetchCanEditPermission(
  cacheKey: string,
  stepId: string,
  canEditVisualization: (
    stepId: string,
  ) => Promise<VisualizationEditPermissionResponse>,
): Promise<CanEditPermissionSnapshot> {
  const inFlight = canEditPermissionRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const requestPromise = canEditVisualization(stepId)
    .then(parseCanEditPermissionResponse, () => ({
      canEdit: false,
      canManage: false,
      editMode: null as VisualizationEditMode,
      collaborators: [] as StepCollaborator[],
    }))
    .then((snapshot) => {
      setCachedCanEditPermission(cacheKey, snapshot);
      canEditPermissionRequests.delete(cacheKey);
      return snapshot;
    })
    .catch((error) => {
      canEditPermissionRequests.delete(cacheKey);
      throw error;
    });

  canEditPermissionRequests.set(cacheKey, requestPromise);
  return requestPromise;
}

export async function refreshCanEditPermission(
  cacheKey: string,
  stepId: string,
  canEditVisualization: (
    stepId: string,
  ) => Promise<VisualizationEditPermissionResponse>,
): Promise<CanEditPermissionSnapshot> {
  invalidateCanEditCache(cacheKey);
  return fetchCanEditPermission(cacheKey, stepId, canEditVisualization);
}

/** Test-only helper to reset module state between unit tests. */
export function resetCanEditCacheForTests(): void {
  canEditPermissionCache.clear();
  canManagePermissionCache.clear();
  canEditModeCache.clear();
  canEditCollaboratorsCache.clear();
  canEditPermissionRequests.clear();
}
