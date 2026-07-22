import type { SidebarDataAdapter } from '@riai/canvas-contracts/sidebar';
import type { ChatEntry } from '@riai/canvas-contracts/api/chat';
import type { ProjectEntry } from '@riai/canvas-contracts/api/project';
import type { FavoriteEntry } from '@riai/canvas-contracts/api/favorites';
import { CHAT_ROUTES, PROJECT_ROUTES, FAVORITES_ROUTES } from '@riai/canvas-shell';

// Raw API shapes (before mapping to framework types)
interface ApiChatSession {
  chat_id: string;
  project_id: string | null;
  title?: string | null;
  status: string;
  created_from?: string | null;
  type?: string | null;
  journey_ids?: string[];
  journey_step_statuses?: unknown[];
  collaboration?: unknown[];
  created_at: string;
  last_activity_at: string;
}

interface ApiProjectItem {
  project_id: string;
  project_name: string;
  deleted_at?: string | null;
  updated_at?: string | null;
  created_at?: string;
  project_type?: string | null;
  client?: string | null;
  description?: string | null;
  status?: string | null;
  team_members?: Array<{ id: string; first_name: string; last_name: string; role: string }>;
  chat_sessions?: Array<{ chat_id: string; title?: string | null; last_accessed?: string | null }>;
}

interface ApiProjectsResponse {
  created_by_me: ApiProjectItem[];
  assigned_to_me: ApiProjectItem[];
}

/**
 * Options for RiaiSidebarAdapter constructor.
 */
export interface RiaiSidebarAdapterOptions {
  /**
   * Base URL for API calls.
   * Dev offline: '' (Vite proxy). Prod / bff-cookie: getApiBaseUrl() →
   * `/riai/canvas-backend` from runtime `__CANVAS_CONFIG__`.
   */
  baseUrl?: string;
  /**
   * Optional token provider for Bearer auth (dev/PKCE mode).
   * BFF cookie mode doesn't need this.
   */
  getToken?: () => string | null | undefined;
  /**
   * Called after a chat is successfully renamed.
   * Wire this to useChatSyncStore.setTitle() for tab sync.
   */
  onChatRenamed?: (chatId: string, title: string) => void;
  /**
   * Called after a chat is successfully deleted.
   * Wire this to useChatSyncStore.markDeleted() for tab sync.
   */
  onChatDeleted?: (chatId: string) => void;
}

/**
 * Implements SidebarDataAdapter against the RIAI backend.
 *
 * Auth modes:
 *   - BFF cookie (production): pass getApiBaseUrl() (`…/riai/canvas-backend`); credentials:'include'.
 *   - PKCE / Bearer token (dev): pass a `getToken` function; adapter adds Authorization header.
 *
 * In local offline/proxy mode, leave baseUrl empty so Vite proxies /v1/* (VITE_API_PROXY_TARGET).
 * In production, pass the runtime BFF URL — not import.meta.env (empty in the built image).
 */
export class RiaiSidebarAdapter implements SidebarDataAdapter {
  private readonly baseUrl: string;
  private readonly getToken?: () => string | null | undefined;

  // Lifecycle callbacks (SidebarDataAdapter interface)
  readonly onChatRenamed?: (chatId: string, title: string) => void;
  readonly onChatDeleted?: (chatId: string) => void;

  constructor(options: RiaiSidebarAdapterOptions = {}) {
    this.baseUrl = options.baseUrl ?? '';
    this.getToken = options.getToken;
    this.onChatRenamed = options.onChatRenamed;
    this.onChatDeleted = options.onChatDeleted;
  }

  private authHeaders(): Record<string, string> {
    const token = this.getToken?.();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  private async get<T>(path: string): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      credentials: 'include',
      headers: { Accept: 'application/json', ...this.authHeaders() },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json() as Promise<T>;
  }

  private async send<T>(
    method: string,
    path: string,
    body?: unknown,
    asFormData = false,
  ): Promise<T> {
    let init: RequestInit;
    if (asFormData && body) {
      const fd = new FormData();
      for (const [k, v] of Object.entries(body as Record<string, string>)) {
        if (v != null) fd.append(k, String(v));
      }
      init = { method, credentials: 'include', headers: { ...this.authHeaders() }, body: fd };
    } else {
      init = {
        method,
        credentials: 'include',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...this.authHeaders() },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      };
    }
    const res = await fetch(`${this.baseUrl}${path}`, init);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (res.status === 204 || res.headers.get('Content-Length') === '0') return undefined as T;
    return res.json() as Promise<T>;
  }

  async fetchRecentChats(): Promise<ChatEntry[]> {
    const data = await this.get<ApiChatSession[]>(CHAT_ROUTES.list);
    return data.map((s) => ({
      chat_id: s.chat_id,
      project_id: s.project_id,
      title: s.title ?? null,
      created_from: s.created_from ?? null,
      type: s.type ?? null,
      journey_ids: s.journey_ids ?? [],
      journey_step_statuses: s.journey_step_statuses,
      collaboration: s.collaboration,
      created_at: s.created_at,
      last_activity_at: s.last_activity_at,
      status: s.status,
    }));
  }

  async fetchProjects(): Promise<ProjectEntry[]> {
    const data = await this.get<ApiProjectsResponse>(PROJECT_ROUTES.list);
    // Merge created_by_me + assigned_to_me and deduplicate
    const all = [...(data.created_by_me ?? []), ...(data.assigned_to_me ?? [])];
    const seen = new Set<string>();
    const deduped: typeof all = [];
    for (const p of all) {
      if (!seen.has(p.project_id)) {
        seen.add(p.project_id);
        deduped.push(p);
      }
    }
    return deduped.map(mapProject);
  }

  async fetchArchivedProjects(): Promise<ProjectEntry[]> {
    const data = await this.get<ApiProjectItem[]>(PROJECT_ROUTES.archived);
    return data.map(mapProject);
  }

  async fetchFavorites(): Promise<FavoriteEntry[]> {
    // The /v1/favorites response shape matches FavoriteEntry exactly:
    //   { entity_type, project_id | null, chat_session_id | null, is_favorite }
    // No mapping required — verify against web/src/api/favorites.ts if the shape drifts.
    return this.get<FavoriteEntry[]>(FAVORITES_ROUTES.list);
  }

  async createChat(opts?: {
    projectId?: string;
    journeyIds?: string[];
    createdFrom?: string;
  }): Promise<{ chatId: string; projectId?: string | null }> {
    const body: Record<string, unknown> = {};
    if (opts?.projectId) body.project_id = opts.projectId;
    if (opts?.journeyIds) body.journey_ids = opts.journeyIds;
    if (opts?.createdFrom) body.created_from = opts.createdFrom;
    const data = await this.send<{ chat_id: string; project_id?: string | null }>(
      'POST',
      CHAT_ROUTES.create,
      body,
    );
    return { chatId: data.chat_id, projectId: data.project_id };
  }

  async renameChat(chatId: string, title: string): Promise<void> {
    await this.send('PUT', CHAT_ROUTES.rename(chatId), { title });
  }

  async deleteChat(chatId: string): Promise<void> {
    await this.send('DELETE', CHAT_ROUTES.delete(chatId));
  }

  async renameProject(projectId: string, name: string): Promise<void> {
    // Backend expects multipart/form-data for project edits
    await this.send('PUT', PROJECT_ROUTES.edit(projectId), { project_name: name }, true);
  }

  async archiveProject(projectId: string): Promise<void> {
    // DELETE soft-deletes the project (sets deleted_at)
    await this.send('DELETE', PROJECT_ROUTES.archive(projectId));
  }

  async restoreProject(projectId: string): Promise<void> {
    await this.send('POST', PROJECT_ROUTES.restore(projectId));
  }

  async toggleFavorite(
    entityType: 'project' | 'chat_session',
    id: string,
    flag: boolean,
  ): Promise<void> {
    await this.send('POST', FAVORITES_ROUTES.toggle, {
      entity_type: entityType,
      ...(entityType === 'project' ? { project_id: id } : { chat_session_id: id }),
      flag,
    });
  }
}

function mapProject(p: ApiProjectItem): ProjectEntry {
  return {
    project_id: p.project_id,
    project_name: p.project_name,
    deleted_at: p.deleted_at ?? null,
    updated_at: p.updated_at ?? null,
    created_at: p.created_at,
    project_type: p.project_type ?? null,
    client: p.client ?? null,
    description: p.description ?? null,
    status: p.status ?? null,
    team_members: (p.team_members ?? []).map((m) => ({
      id: m.id,
      first_name: m.first_name,
      last_name: m.last_name,
      role: m.role,
    })),
    chat_sessions: (p.chat_sessions ?? []).map((cs) => ({
      chat_id: cs.chat_id,
      title: cs.title ?? null,
      last_accessed: cs.last_accessed ?? null,
    })),
  };
}
