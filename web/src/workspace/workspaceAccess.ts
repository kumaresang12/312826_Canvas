import { getConfig } from '../config/runtime';
import { mapScopesToActions } from './actionScopeMapping';

export interface TenantMenuItem {
  id: string;
  label: string;
  section: 'tenant' | 'workspace';
}

interface WorkspacesMyResponse {
  workspaces?: Array<{
    id?: string;
    name?: string;
    workspace_type?: string;
  }>;
}

interface AuthMeResponse {
  user?: {
    email?: string;
    preferred_username?: string;
  } | null;
}

interface WorkspaceAccessResponse {
  user_roles?: Array<{
    role_id?: string;
    role_name?: string;
  }>;
  scopes?: {
    construct?: string[];
  };
}

export interface WorkspaceSelectionSnapshot {
  menuItems: TenantMenuItem[];
  selectedWorkspaceId: string | null;
  userEmail: string | null;
  roleId: string | null;
  userRoles: Array<{
    role_id?: string;
    role_name?: string;
  }>;
  scopes: string[];
  workspaceAccess: WorkspaceAccessResponse | null;
  allowedActions: Set<string>;
}

const API_BASE_URL = getConfig('VITE_API_BASE_URL').trim().replace(/\/$/, '');
const SELECTED_WORKSPACE_STORAGE_KEY = 'canvas:selected-workspace-id';

let cachedWorkspaceMenuItems: TenantMenuItem[] = [];
let selectedWorkspaceId: string | null = null;
let currentUserEmail: string | null = null;
let currentRoleId: string | null = null;
let currentWorkspaceAccess: WorkspaceAccessResponse | null = null;
let currentAllowedActions: Set<string> = new Set();
let initializePromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('canvas-workspace-changed', {
      detail: getWorkspaceSelectionSnapshot(),
    }));
  }
}

function readStoredWorkspaceId(): string | null {
  if (typeof window === 'undefined') return null;
  const value = window.localStorage.getItem(SELECTED_WORKSPACE_STORAGE_KEY);
  return value && value.trim() ? value.trim() : null;
}

function persistWorkspaceId(workspaceId: string | null): void {
  if (typeof window === 'undefined') return;
  if (!workspaceId) {
    window.localStorage.removeItem(SELECTED_WORKSPACE_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(SELECTED_WORKSPACE_STORAGE_KEY, workspaceId);
}

function getAuthMeUrl(): string {
  if (!API_BASE_URL) {
    throw new Error('Missing VITE_API_BASE_URL for /v1/auth/me');
  }
  return `${API_BASE_URL}/v1/auth/me`;
}

function getWorkspacesMyUrl(): string {
  if (!API_BASE_URL) {
    throw new Error('Missing VITE_API_BASE_URL for BFF /v1/workspaces/my');
  }
  return `${API_BASE_URL}/v1/workspaces/my`;
}

function getWorkspaceAccessUrl(workspaceId: string, userEmail: string): string {
  if (!API_BASE_URL) {
    throw new Error('Missing VITE_API_BASE_URL for BFF workspace access lookup');
  }
  return `${API_BASE_URL}/v1/workspaces/${encodeURIComponent(workspaceId)}/my-access/${encodeURIComponent(userEmail)}`;
}

function getPrimaryRoleId(payload: WorkspaceAccessResponse | null): string | null {
  const userRoles = Array.isArray(payload?.user_roles) ? payload.user_roles : [];
  for (const userRole of userRoles) {
    const roleId = typeof userRole?.role_id === 'string' ? userRole.role_id.trim() : '';
    if (roleId) {
      return roleId;
    }
  }
  return null;
}

function normalizeWorkspaceMenuItems(payload: WorkspacesMyResponse): TenantMenuItem[] {
  const workspaces = Array.isArray(payload.workspaces) ? payload.workspaces : [];
  return workspaces
    .map((workspace) => {
      const name = typeof workspace.name === 'string' ? workspace.name.trim() : '';
      const id = typeof workspace.id === 'string' ? workspace.id.trim() : '';
      const workspaceType =
        typeof workspace.workspace_type === 'string'
          ? workspace.workspace_type.trim().toLowerCase()
          : '';

      if (!name || !id) return null;
      if (workspaceType !== 'tenant' && workspaceType !== 'workspace') return null;

      return {
        id,
        label: name,
        section: workspaceType,
      } as TenantMenuItem;
    })
    .filter((item): item is TenantMenuItem => item !== null);
}

function chooseDefaultWorkspaceId(items: TenantMenuItem[]): string | null {
  if (items.length === 0) return null;
  const stored = readStoredWorkspaceId();
  if (stored && items.some((item) => item.id === stored)) {
    return stored;
  }
  const firstTenant = items.find((item) => item.section === 'tenant');
  return (firstTenant ?? items[0]).id;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Skip-Sso-Redirect': '1',
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

async function refreshWorkspaceAccessForSelection(workspaceId: string | null): Promise<void> {
  selectedWorkspaceId = workspaceId;
  persistWorkspaceId(workspaceId);

  if (!workspaceId || !currentUserEmail) {
    currentRoleId = null;
    currentWorkspaceAccess = null;
    currentAllowedActions = new Set();
    notifyListeners();
    return;
  }

  currentWorkspaceAccess = await fetchJson<WorkspaceAccessResponse>(
    getWorkspaceAccessUrl(workspaceId, currentUserEmail),
  );
  currentRoleId = getPrimaryRoleId(currentWorkspaceAccess);
  
  // Map CP scope.construct to web UI actions
  currentAllowedActions = mapScopesToActions(currentWorkspaceAccess?.scopes?.construct);
  
  notifyListeners();
}

export async function initializeWorkspaceAccess(): Promise<void> {
  if (initializePromise) {
    return initializePromise;
  }

  initializePromise = (async () => {
    if (!API_BASE_URL) {
      return;
    }

    const [authMe, workspaces] = await Promise.all([
      fetchJson<AuthMeResponse>(getAuthMeUrl()),
      fetchJson<WorkspacesMyResponse>(getWorkspacesMyUrl()),
    ]);

    currentUserEmail =
      authMe.user?.email?.trim().toLowerCase() ||
      authMe.user?.preferred_username?.trim().toLowerCase() ||
      null;
    cachedWorkspaceMenuItems = normalizeWorkspaceMenuItems(workspaces);
    await refreshWorkspaceAccessForSelection(chooseDefaultWorkspaceId(cachedWorkspaceMenuItems));
  })();

  try {
    await initializePromise;
  } finally {
    initializePromise = null;
  }
}

export async function setSelectedWorkspaceId(workspaceId: string): Promise<void> {
  const normalizedId = workspaceId.trim();
  if (!normalizedId) return;
  if (!cachedWorkspaceMenuItems.some((item) => item.id === normalizedId)) {
    await initializeWorkspaceAccess();
  }
  await refreshWorkspaceAccessForSelection(normalizedId);
}

export function getSelectedWorkspaceId(): string | null {
  return selectedWorkspaceId ?? readStoredWorkspaceId();
}

export function getSelectedWorkspaceRoleId(): string | null {
  return currentRoleId;
}

/**
 * Get the set of allowed actions for the currently selected workspace.
 * Actions are computed from CP scope.construct response and enable/disable UI features.
 * 
 * @returns Set of action names that are enabled by the current workspace's scope
 */
export function getAllowedActionsForWorkspace(): Set<string> {
  return new Set(currentAllowedActions);
}

export function getWorkspaceSelectionSnapshot(): WorkspaceSelectionSnapshot {
  const userRoles = Array.isArray(currentWorkspaceAccess?.user_roles)
    ? [...currentWorkspaceAccess.user_roles]
    : [];
  const scopes = Array.isArray(currentWorkspaceAccess?.scopes?.construct)
    ? [...currentWorkspaceAccess.scopes.construct]
    : [];

  return {
    menuItems: [...cachedWorkspaceMenuItems],
    selectedWorkspaceId: getSelectedWorkspaceId(),
    userEmail: currentUserEmail,
    roleId: currentRoleId,
    userRoles,
    scopes,
    workspaceAccess: currentWorkspaceAccess,
    allowedActions: new Set(currentAllowedActions),
  };
}

export function subscribeToWorkspaceAccess(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}