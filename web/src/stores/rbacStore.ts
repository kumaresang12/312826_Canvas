/**
 * RBAC store — holds the current user's workspace scopes fetched from the
 * Control Plane `GET /v1/workspaces/{id}/my-access` endpoint.
 *
 * Populated by Header after workspace selection.
 * Consumed by `useCanPerform` at every gated UI call-site.
 */

import { create } from 'zustand';
import type { MyAccessRole } from '../api/rbac-api';

export interface RbacState {
  /**
   * The workspace the user has currently selected in the header dropdown.
   * Set immediately on selection — available before my-access resolves.
   * Use this anywhere you need to send `X-Workspace-Id` in API calls.
   */
  selectedWorkspaceId: string | null;

  /** Workspace whose permissions are currently loaded. */
  activeWorkspaceId: string | null;

  /** Roles the current user holds in the active workspace. */
  userRoles: MyAccessRole[];

  /**
   * Allowed action strings from `scopes.construct`.
   * An empty array means "no permissions loaded yet" or "access denied".
   */
  constructScopes: string[];

  /** True while the my-access fetch is in-flight. */
  isLoading: boolean;

  /** True once a my-access response (success or failure) has been received. */
  hasLoaded: boolean;

  // ── Setters ──────────────────────────────────────────────────────────────

  /** Set immediately when the user picks a workspace — before my-access resolves. */
  setSelectedWorkspaceId: (id: string | null) => void;

  setLoading: (loading: boolean) => void;

  setAccess: (opts: {
    workspaceId: string;
    userRoles: MyAccessRole[];
    constructScopes: string[];
  }) => void;

  /** Called when the workspace changes — clears stale permissions immediately. */
  clearAccess: () => void;
}

export const useRbacStore = create<RbacState>((set) => ({
  selectedWorkspaceId: null,
  activeWorkspaceId: null,
  userRoles: [],
  constructScopes: [],
  isLoading: false,
  hasLoaded: false,

  setSelectedWorkspaceId: (id) => set({ selectedWorkspaceId: id }),

  setLoading: (loading) => set({ isLoading: loading }),

  setAccess: ({ workspaceId, userRoles, constructScopes }) =>
    set({
      activeWorkspaceId: workspaceId,
      userRoles,
      constructScopes,
      isLoading: false,
      hasLoaded: true,
    }),

  clearAccess: () =>
    set({
      selectedWorkspaceId: null,
      activeWorkspaceId: null,
      userRoles: [],
      constructScopes: [],
      isLoading: false,
      hasLoaded: false,
    }),
}));
