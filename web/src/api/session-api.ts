/**
 * API Service Layer
 * Handles all backend API calls for projects and chat sessions
 */

import { useCallback } from "react";

import { getAccessToken, getCurrentUser } from "../auth/authUtils";
import { useAuth } from "../auth/hooks/useAuth";
import { getConfig } from "../config/runtime";
import { API_BASE_URL, authFetch as baseAuthFetch } from "./auth-fetch";
import type { SSEMessage } from "../hooks/useSSE";
import { useCanvasSessionStore } from "../stores/canvasSessionStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { useFlowKindStore } from "../stores/useFlowKindStore";
import { useStrategyFlowStore } from "../stores/strategyFlowStore";
import { syncJourneyDraftDirtyFromResponse } from "../stores/useJourneyDraftDirtyStore";
import {
  isJourneyDetailsListResponse,
  journeyDetailsApiResponseToStrategyFlowDocument,
} from "../utils/journeyFlowFromApi";
import type { StrategyFlowDocument } from "../utils/journeyFlowTypes";
import { isUuid, normalizeStrategyFlowDocument } from "../utils/journeyFlowTypes";
import { resolveChatModelForSession } from "../utils/resolveChatModel";
import {
  buildPublishedCodeTree,
  normalizePublishedCodePath,
  type PublishedCodeFileContentResponse,
  type PublishedCodeTreeFileRecord,
  type PublishedCodeTreeResponse,
  wrapPublishedCodeTreeUnderTopLevelDirectory,
} from "../utils/publishedCodeExplorer";

export { API_BASE_URL };

const authFetch = (
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> => {
  const headers = new Headers(init.headers ?? undefined);
  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", "en");
  }
  return baseAuthFetch(input, { ...init, headers });
};

const publishedCodeTreeResponseCache = new Map<
  string,
  ReturnType<typeof buildPublishedCodeTree>
>();
const publishedCodeTreeRequestCache = new Map<
  string,
  Promise<ReturnType<typeof buildPublishedCodeTree>>
>();

export type PublishedCodeSource = "minio" | "gitlab" | "github";

export interface PublishedCodeTreeRequest {
  source: PublishedCodeSource;
  folderPath?: string;
  repoId?: string;
  ref?: string;
  /** step_id used by the backend to resolve PAT for GitHub repos */
  stepId?: string;
}

export interface PublishedCodeFileContentRequest {
  source: PublishedCodeSource;
  filePath: string;
  repoId?: string;
  ref?: string;
  /** step_id used by the backend to resolve PAT for GitHub repos */
  stepId?: string;
}

const decodeBase64ToText = (value: string): string => {
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return value;
  }
};

const tryParseJson = (value: string): unknown => {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
};

/** Normalize FastAPI/JSON error `detail` (string | validation array | object) for display. */
export function stringifyApiErrorDetail(detail: unknown): string {
  if (detail == null) return "";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (item && typeof item === "object" && "msg" in item) {
          return String((item as { msg: unknown }).msg);
        }
        return typeof item === "string" ? item : JSON.stringify(item);
      })
      .filter(Boolean)
      .join(" ");
  }
  if (typeof detail === "object" && "msg" in (detail as object)) {
    return String((detail as { msg: unknown }).msg);
  }
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}

// ============================================================================
// PUBLISHED CODE API
// ============================================================================

export async function fetchPublishedCodeTree(
  folderPath: string,
): Promise<ReturnType<typeof buildPublishedCodeTree>>;
export async function fetchPublishedCodeTree(
  request: PublishedCodeTreeRequest,
): Promise<ReturnType<typeof buildPublishedCodeTree>>;
export async function fetchPublishedCodeTree(
  folderPathOrRequest: string | PublishedCodeTreeRequest,
) {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const requestConfig: PublishedCodeTreeRequest =
    typeof folderPathOrRequest === "string"
      ? { source: "minio", folderPath: folderPathOrRequest }
      : folderPathOrRequest;

  const normalizedSource = requestConfig.source;
  const normalizedFolderPath = requestConfig.folderPath
    ? normalizePublishedCodePath(requestConfig.folderPath)
    : "";
  const normalizedRepoId = requestConfig.repoId?.trim() ?? "";
  const normalizedRef = requestConfig.ref?.trim() ?? "";

  if (normalizedSource === "minio" && !normalizedFolderPath) {
    throw new Error("folderPath is required when source=minio");
  }
  if (normalizedSource === "gitlab" && !normalizedRepoId) {
    throw new Error("repoId is required when source=gitlab");
  }
  if (normalizedSource === "gitlab" && !normalizedRef) {
    throw new Error("ref is required when source=gitlab");
  }
  if (normalizedSource === "github" && !normalizedRepoId) {
    throw new Error("repoId is required when source=github");
  }
  if (normalizedSource === "github" && !normalizedRef) {
    throw new Error("ref is required when source=github");
  }

  const normalizedStepId = requestConfig.stepId?.trim() ?? "";

  const cacheKey =
    normalizedSource === "minio"
      ? `minio:${normalizedFolderPath}`
      : normalizedSource === "github"
        ? `github:${normalizedRepoId}:${normalizedRef}`
        : `gitlab:${normalizedRepoId}:${normalizedRef}`;

  const cachedResponse = publishedCodeTreeResponseCache.get(cacheKey);
  if (cachedResponse) {
    return cachedResponse;
  }

  const inFlightRequest = publishedCodeTreeRequestCache.get(cacheKey);
  if (inFlightRequest) {
    return inFlightRequest;
  }

  const params = new URLSearchParams();
  params.set("source", normalizedSource);
  if (normalizedSource === "minio") {
    params.set("folder_path", normalizedFolderPath);
  } else if (normalizedSource === "github") {
    params.set("repo_id", normalizedRepoId);
    params.set("ref", normalizedRef);
    if (normalizedStepId) params.set("step_id", normalizedStepId);
  } else {
    // gitlab
    params.set("repo_id", normalizedRepoId);
    params.set("ref", normalizedRef);
    if (normalizedStepId) params.set("step_id", normalizedStepId);
  }

  const request = (async () => {
    try {
      const response = await authFetch(
        `${API_BASE_URL}/v1/files/tree?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = (await response.json()) as
        | PublishedCodeTreeResponse
        | PublishedCodeTreeFileRecord[];
      const files = Array.isArray(data)
        ? data
        : Array.isArray((data as PublishedCodeTreeResponse).files)
          ? (data as PublishedCodeTreeResponse).files
          : [];
      const builtTree = buildPublishedCodeTree(
        files as PublishedCodeTreeFileRecord[],
      );
      const tree =
        normalizedSource === "gitlab" || normalizedSource === "github"
          ? wrapPublishedCodeTreeUnderTopLevelDirectory(builtTree)
          : builtTree;
      publishedCodeTreeResponseCache.set(cacheKey, tree);
      return tree;
    } finally {
      publishedCodeTreeRequestCache.delete(cacheKey);
    }
  })();

  publishedCodeTreeRequestCache.set(cacheKey, request);
  return request;
}

export async function fetchPublishedCodeFileContent(
  filePath: string,
): Promise<PublishedCodeFileContentResponse>;
export async function fetchPublishedCodeFileContent(
  request: PublishedCodeFileContentRequest,
): Promise<PublishedCodeFileContentResponse>;
export async function fetchPublishedCodeFileContent(
  filePathOrRequest: string | PublishedCodeFileContentRequest,
): Promise<PublishedCodeFileContentResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const requestConfig: PublishedCodeFileContentRequest =
    typeof filePathOrRequest === "string"
      ? { source: "minio", filePath: filePathOrRequest }
      : filePathOrRequest;

  const params = new URLSearchParams();
  params.set("source", requestConfig.source);
  params.set("file_path", normalizePublishedCodePath(requestConfig.filePath));
  if (requestConfig.source === "gitlab") {
    if (!requestConfig.repoId?.trim()) {
      throw new Error("repoId is required when source=gitlab");
    }
    if (!requestConfig.ref?.trim()) {
      throw new Error("ref is required when source=gitlab");
    }
    params.set("repo_id", requestConfig.repoId.trim());
    params.set("ref", requestConfig.ref.trim());
    if (requestConfig.stepId?.trim()) {
      params.set("step_id", requestConfig.stepId.trim());
    }
  } else if (requestConfig.source === "github") {
    if (!requestConfig.repoId?.trim()) {
      throw new Error("repoId is required when source=github");
    }
    if (!requestConfig.ref?.trim()) {
      throw new Error("ref is required when source=github");
    }
    params.set("repo_id", requestConfig.repoId.trim());
    params.set("ref", requestConfig.ref.trim());
    if (requestConfig.stepId?.trim()) {
      params.set("step_id", requestConfig.stepId.trim());
    }
  }

  const response = await authFetch(
    `${API_BASE_URL}/v1/files/content?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const blob = await response.blob();
  const rawText = await blob.text();
  const parsed = tryParseJson(rawText);

  if (parsed && typeof parsed === "object") {
    const responseObject = parsed as {
      file_name?: unknown;
      file_path?: unknown;
      encoding?: unknown;
      content?: unknown;
      language?: unknown;
    };
    const contentValue =
      typeof responseObject.content === "string"
        ? responseObject.content
        : rawText;
    const normalizedContent =
      String(responseObject.encoding ?? "").toLowerCase() === "base64"
        ? decodeBase64ToText(contentValue)
        : contentValue;

    return {
      path:
        typeof responseObject.file_path === "string"
          ? responseObject.file_path
          : normalizePublishedCodePath(requestConfig.filePath),
      content: normalizedContent,
      language:
        typeof responseObject.language === "string"
          ? responseObject.language
          : null,
    };
  }

  return {
    path: normalizePublishedCodePath(requestConfig.filePath),
    content: rawText,
    language: null,
  };
}

// ============================================================================
// PROJECT API
// ============================================================================

export interface CreateProjectResponse {
  project_id: string;
  em_project_id?: string;
  chat_sessions?: ProjectChatSessionInfo[];
}

/**
 * Create a new project (simple form-data call).
 * POST /v1/projects
 *
 * The backend endpoint accepts multipart/form-data with Form(...) fields,
 * so we build a FormData payload instead of JSON.
 */
export function useCreateProject() {
  const { user } = useAuth();

  return async (
    body?: Record<string, unknown>,
  ): Promise<CreateProjectResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const formData = new FormData();
    if (body) {
      for (const [key, value] of Object.entries(body)) {
        if (value !== null && value !== undefined && value !== "") {
          formData.append(
            key,
            typeof value === "string" ? value : JSON.stringify(value),
          );
        }
      }
    }

    const requestInit: RequestInit = {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    };

    const response = await authFetch(
      `${API_BASE_URL}/v1/projects`,
      requestInit,
    );

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: CreateProjectResponse = await response.json();
    return data;
  };
}

// ── List user projects ────────────────────────────────────────────────
/** Team member object returned by the backend. */
export interface ProjectTeamMemberItem {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
}

/** Attachment object returned by the backend. */
export interface ProjectAttachmentItem {
  filename: string;
  size?: number | null;
  uploaded_at?: string | null;
  last_modified?: number | null;
}

export interface ProjectContextPayloadItem {
  title: string;
  description: string;
  attachments: string[];
  em_document_id: string;
  status: boolean;
}

/** Chat session info for a project (from /v1/projects/ and GET /v1/projects/{id}) */
export interface ProjectChatSessionInfo {
  chat_id: string;
  title?: string | null;
  last_accessed?: string | null;
}

/** Single item returned by GET /v1/projects/ */
export interface ListProjectItem {
  project_id: string;
  tenant_id?: string;
  chat_sessions?: ProjectChatSessionInfo[];
  journey_id?: string | null;
  /** Short display label when distinct from `project_name` (dashboard: bold left of |). */
  title?: string | null;
  project_name: string;
  services_in_scope?: string | null;
  client?: string | null;
  industry?: string[] | null;
  team_members?: ProjectTeamMemberItem[];
  models?: string[] | null;
  agent_selection_policy?: string | null;
  description?: string | null;
  attachments?: ProjectAttachmentItem[];
  purpose?: string | null;
  classification?: string | null;
  project_start_date?: string | null;
  project_end_date?: string | null;
  /** e.g. `Opportunity` â€” used to split dashboard lists from one GET /v1/projects/ response. */
  project_type?: string | null;
  status?: string | null;
  current_version?: number;
  created_at?: string;
  updated_at?: string | null;
  deleted_at?: string | null;
}

/** Response structure returned by GET /v1/projects/ */
export interface ListProjectsResponse {
  created_by_me: ListProjectItem[];
  assigned_to_me: ListProjectItem[];
}

/**
 * Fetch projects for the authenticated user.
 * GET /v1/projects/
 * Returns projects with metadata indicating if they were created by or assigned to the user.
 */
export interface ListProjectItemWithMetadata extends ListProjectItem {
  createdByMe: boolean;
  assignedToMe: boolean;
}

/** Matches backend `FavoriteResponse` (GET/POST /v1/favorites) and marketplace favorites. */
export type FavoriteEntityType =
  | "project"
  | "chat_session"
  | "agent"
  | "tool"
  | "marketplace";

export interface FavoriteResponse {
  id?: string | null;
  entity_type: FavoriteEntityType | string;
  project_id?: string | null;
  chat_session_id?: string | null;
  agent_id?: string | null;
  tool_id?: string | null;
  user_id: string;
  is_favorite: boolean;
  /** Legacy field if an older API version returned it */
  created_at?: string | null;
  entity_created_at?: string | null;
  entity_updated_at?: string | null;
  favorite_created_at?: string | null;
  title?: string | null;
  description?: string | null;
  client_name?: string | null;
  project_name?: string | null;
  agent_name?: string | null;
  tool_name?: string | null;
  rating?: string | null;
  price?: string | null;
}

export interface SetFavoriteRequest {
  entity_type: FavoriteEntityType;
  project_id?: string;
  chat_session_id?: string;
  agent_id?: string;
  tool_id?: string;
  flag: boolean;
}

/** Single GET /v1/projects/ response: merged list for sidebar plus raw arrays for dashboard sections. */
export interface ListProjectsFetchResult {
  all: ListProjectItemWithMetadata[];
  created_by_me: ListProjectItem[];
  assigned_to_me: ListProjectItem[];
}

/** Optional `project_type` query for GET /v1/projects/ (e.g. dashboard Active Opportunities). */
export const PROJECT_TYPE_OPPORTUNITY = "Opportunity";
export const PROJECT_TYPE_PRE_OPPORTUNITY = "Pre Opportunity";

/** Plain async fetch for GET /v1/projects/ — usable from Zustand and hooks. */
export async function fetchListProjects(options?: {
  projectType?: string | null;
}): Promise<ListProjectsFetchResult> {
  const params = new URLSearchParams();
  if (options?.projectType) {
    params.set("project_type", options.projectType);
  }
  const query = params.toString();
  const url = `${API_BASE_URL}/v1/projects/${query ? `?${query}` : ""}`;

  const response = await authFetch(url, {
    method: "GET",
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      // BFF auth: backend validates cookie-backed session.
    }
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data: ListProjectsResponse = await response.json();

  const createdByMeIds = new Set(
    (data.created_by_me || []).map((p) => p.project_id),
  );
  const assignedToMeIds = new Set(
    (data.assigned_to_me || []).map((p) => p.project_id),
  );

  const allProjects = [
    ...(data.created_by_me || []),
    ...(data.assigned_to_me || []),
  ];

  const projectMap = new Map<string, ListProjectItemWithMetadata>();

  for (const project of allProjects) {
    if (!projectMap.has(project.project_id)) {
      projectMap.set(project.project_id, {
        ...project,
        createdByMe: createdByMeIds.has(project.project_id),
        assignedToMe: assignedToMeIds.has(project.project_id),
      });
    }
  }

  const all = Array.from(projectMap.values());

  return {
    all,
    created_by_me: data.created_by_me ?? [],
    assigned_to_me: data.assigned_to_me ?? [],
  };
}

export function useListProjects() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ListProjectsFetchResult> => {
    if (!user) {
      // BFF auth: backend validates cookie-backed session.
    }
    return fetchListProjects();
  }, [user]);
}

/** Plain async fetch for GET /v1/projects/archived â€” usable from Zustand and hooks. */
export async function fetchGetArchiveProjects(): Promise<ListProjectItem[]> {
  const response = await authFetch(`${API_BASE_URL}/v1/projects/archived`, {
    method: "GET",
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      // BFF auth: backend validates cookie-backed session.
    }
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data: ListProjectItem[] = await response.json();
  return data;
}

/**
 * Fetch archived projects for the authenticated user.
 * GET /v1/projects/archived
 */
export function useGetArchiveProjects() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ListProjectItem[]> => {
    if (!user) {
      // BFF auth: backend validates cookie-backed session.
    }
    return fetchGetArchiveProjects();
  }, [user]);
}
/**
 * GET /v1/favorites â€” optional `entity_type` query: `project` | `chat_session` | `agent` | `tool`.
 * Omit to return all favourites for the authenticated user (full enriched rows).
 *
 * If the JSON only contains id / entity_type / project_id / user_id / is_favorite / created_at,
 * the server you are calling is an older contract; the canvas backend in this repo enriches rows
 * with project_name, description, client_name, favorite_created_at, etc. (see FavoriteResponse).
 */
export async function fetchFavorites(
  entityType?: FavoriteEntityType,
): Promise<FavoriteResponse[]> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const params = new URLSearchParams();
  if (entityType) {
    params.set("entity_type", entityType);
  }

  const endpoint = `${API_BASE_URL}/v1/favorites${params.toString() ? `?${params.toString()}` : ""}`;
  const response = await authFetch(endpoint, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data: FavoriteResponse[] = await response.json();
  return data;
}

export function useListFavorites() {
  const { user } = useAuth();

  return useCallback(
    async (entityType?: FavoriteEntityType): Promise<FavoriteResponse[]> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return fetchFavorites(entityType);
    },
    [user],
  );
}

/**
 * Add or remove a favorite for the authenticated user.
 * POST /v1/favorites
 */
export function useSetFavorite() {
  const { user } = useAuth();

  return useCallback(
    async (body: SetFavoriteRequest): Promise<FavoriteResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(`${API_BASE_URL}/v1/favorites`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: FavoriteResponse = await response.json();
      return data;
    },
    [user],
  );
}

export interface UserItem {
  user_id: string;
  tenant_id?: string;
  name: string;
  email: string;
  preferred_username?: string;
  given_name?: string;
  family_name?: string;
  roles?: string[];
  email_verified?: boolean;
  region?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ShareRecipient {
  user_id: string;
  name: string | null;
  email: string | null;
}

export interface SessionShareStreamEvent {
  type: string;
  metadata?: Record<string, unknown>;
}

/** Start the recipient-copy pipeline and surface its SSE progress to the caller. */
export async function shareChatSession(
  chatId: string,
  recipientUserIds: string[],
  onEvent?: (event: SessionShareStreamEvent) => void,
): Promise<void> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}/share/stream`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({ recipient_user_ids: recipientUserIds }),
    },
  );
  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.detail ?? `HTTP error ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  while (true) {
    const { value, done } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    // SSE frames may be normalized to CRLF by an ingress/proxy, while local
    // FastAPI usually uses LF. Accept both delimiters so progress events are
    // not silently left in the pending buffer.
    const records = pending.split(/\r?\n\r?\n/);
    pending = records.pop() ?? "";
    for (const record of records) {
      const data = record
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (!data) continue;
      try {
        onEvent?.(JSON.parse(data) as SessionShareStreamEvent);
      } catch {
        // Ignore malformed intermediary SSE records; terminal errors arrive as JSON events.
      }
    }
    if (done) break;
  }
}

/**
 * Fetch all users in the tenant.
 * GET /v1/users
 */
export function useListUsers() {
  const { user } = useAuth();

  return useCallback(async (): Promise<UserItem[]> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }
    const response = await authFetch(`${API_BASE_URL}/v1/users`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }
    const data: UserItem[] = await response.json();
    return data;
  }, [user]);
}

/**
 * Model item as returned by GET /v1/ih-models
 * The backend may return either strings or objects; callers should handle both.
 */
export type ModelItemFromApi =
  | string
  | { id?: string; label?: string; value?: string };

/**
 * Fetch available models from the backend.
 * GET /v1/ih-models
 */
export async function fetchIhModels(): Promise<ModelItemFromApi[]> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
    "X-Skip-Sso-Redirect": "1",
  };

  const response = await authFetch(`${API_BASE_URL}/v1/ih-models`, {
    method: "GET",
    headers,
  });

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const responseData = await response.json();
  // IH API returns { object: "list", data: [...] }, extract the data array
  const items = Array.isArray(responseData)
    ? responseData
    : (responseData?.data ?? []);
  return items as ModelItemFromApi[];
}

export interface WorklistTaskItem {
  task_id: string;
  chat_id: string;
  project_id: string;
  journey_id: string;
  step_id: string;
  project_name: string;
  client_name: string;
  step_name: string;
  task_type: string;
  /** Some API responses use `task_status` (preferred), others use `status` */
  status?: string;
  task_status?: string;
  assigned_at: string;
  completed_at: string | null;
}

export interface ListWorklistTasksResponse {
  tasks: WorklistTaskItem[];
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
  total_tasks: number;
  /** Optional status filter: pending, in_progress, or completed */
  status?: "pending" | "in_progress" | "completed";
  total_completed_task?: number;
  total_pending_task?: number;
}

export interface ServiceNowIncidentStateCount {
  state: string;
  count: number;
}

export interface ServiceNowIncidentStateRawCount {
  code: string;
  label: string;
  count: number;
}

export interface ServiceNowIncidentsSummaryResponse {
  total: number;
  by_state: ServiceNowIncidentStateCount[];
  by_state_raw: ServiceNowIncidentStateRawCount[];
  delta_pct_vs_last_week: number;
}

export interface ServiceNowIncidentsMttrSeriesPoint {
  date: string;
  hours: number;
  incidents: number;
}

export interface ServiceNowIncidentsMttrResponse {
  avg_hours: number;
  delta_pct_vs_last_week: number | null;
  series: ServiceNowIncidentsMttrSeriesPoint[];
  window_days: number;
  metric: string;
  sample_size: number;
}

export interface ServiceNowIncidentsByPriorityItem {
  priority: string;
  code: string;
  count: number;
  pct: number;
}

export interface ServiceNowIncidentsByPriorityResponse {
  total: number;
  items: ServiceNowIncidentsByPriorityItem[];
}

export interface ServiceNowDashboardTicketItem {
  id: string;
  sys_id: string;
  summary: string;
  status: string;
  application: string;
  application_category: string;
  assigned_to_name: string;
  assigned_to_title: string;
  priority: string;
  completion_pct: number;
  last_updated: string;
  chat_id: string | null;
  journey_id: string | null;
  journey_status: string | null;
  created_by: string | null;
  created_by_first_name: string | null;
  created_by_last_name: string | null;
}

/** Response from `POST /v1/servicenow/incidents/{id}/remediate`. */
export interface RemediateStreamMeta {
  chat_id: string | null;
  project_id?: string | null;
  incident_id?: string | null;
  chat_title?: string | null;
}

export interface RemediateStreamHandlers {
  onOpen?: (meta: RemediateStreamMeta) => void;
  onEvent?: (data: string) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
  signal?: AbortSignal;
}
export interface TemplateApproverWorklistTaskItem {
  task_id: string;
  template_id: string | null;
  template_name: string;
  source_type: string | null;
  type: string | null;
  creator_id?: string | null;
  created_by: string | null;
  created_on: string | null;
  status: string | null;
  approver_comments?: string | null;
  creator_comments?: string | null;
  task_type: string;
}

export interface ListTemplateApproverWorklistTasksResponse {
  tasks: TemplateApproverWorklistTaskItem[];
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface ListTemplateApproverWorklistTasksParams {
  limit?: number;
  offset?: number;
  q?: string;
  source_types?: string[];
  types?: string[];
  statuses?: string[];
  sort_by?:
    | "template_name"
    | "source_type"
    | "type"
    | "created_by"
    | "created_on"
    | "status";
  sort_order?: "asc" | "desc";
}

export interface ListWorklistTasksParams {
  limit?: number;
  offset?: number;
  /** Comma-separated project IDs to filter by, e.g. ["id1","id2"] â†’ ?project_ids=id1,id2 */
  /** Use `project_titles` query param name (backend expects alias `project_titles`) â€” values are project names */
  project_titles?: string[];
  /** Comma-separated client names to filter by, e.g. ["Acme","Globex"] â†’ ?clients=Acme,Globex */
  clients?: string[];
  /** Comma-separated task types to filter by, e.g. ["Review","Approval"] â†’ ?task_types=Review,Approval */
  task_types?: string[];
  /** Full-text search query â†’ ?q=atlas */
  q?: string;
  /** Field to sort by, e.g. client_name, project_name, step_name, task_type */
  sort_by?: string;
  /** Sort direction */
  sort_order?: "asc" | "desc";
}

/** GET /v1/worklist/tasks â€” same contract as `useListWorklistTasks` (dashboard, etc.). */
export async function fetchListWorklistTasks(
  params?: ListWorklistTasksParams,
): Promise<ListWorklistTasksResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const searchParams = new URLSearchParams();
  if (typeof params?.limit === "number") {
    searchParams.set("limit", String(params.limit));
  }
  if (typeof params?.offset === "number") {
    searchParams.set("offset", String(params.offset));
  }
  if (params?.project_titles && params.project_titles.length > 0) {
    // Backend expects query param name `project_titles`
    searchParams.set("project_titles", params.project_titles.join(","));
  }
  if (params?.clients && params.clients.length > 0) {
    searchParams.set("clients", params.clients.join(","));
  }
  if (params?.task_types && params.task_types.length > 0) {
    searchParams.set("task_types", params.task_types.join(","));
  }
  if (params?.q && params.q.trim().length > 0) {
    searchParams.set("q", params.q.trim());
  }
  if (params?.sort_by) {
    searchParams.set("sort_by", params.sort_by);
  }
  if (params?.sort_order) {
    searchParams.set("sort_order", params.sort_order);
  }
  const query = searchParams.toString();
  const url = `${API_BASE_URL}/v1/worklist/tasks${query ? `?${query}` : ""}`;

  const response = await authFetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data: ListWorklistTasksResponse = await response.json();
  return data;
}

/**
 * Fetch tasks assigned to the authenticated user.
 * GET /v1/worklist/tasks
 */
export function useListWorklistTasks() {
  const { user } = useAuth();

  return useCallback(
    async (
      params?: ListWorklistTasksParams,
    ): Promise<ListWorklistTasksResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return fetchListWorklistTasks(params);
    },
    [user],
  );
}

/** GET /v1/worklist/tasks/template-approvals. */
export async function fetchListTemplateApproverWorklistTasks(
  params?: ListTemplateApproverWorklistTasksParams,
): Promise<ListTemplateApproverWorklistTasksResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const searchParams = new URLSearchParams();
  if (typeof params?.limit === "number") {
    searchParams.set("limit", String(params.limit));
  }
  if (typeof params?.offset === "number") {
    searchParams.set("offset", String(params.offset));
  }
  if (params?.q && params.q.trim().length > 0) {
    searchParams.set("q", params.q.trim());
  }
  if (params?.source_types && params.source_types.length > 0) {
    searchParams.set("source_types", params.source_types.join(","));
  }
  if (params?.types && params.types.length > 0) {
    searchParams.set("types", params.types.join(","));
  }
  if (params?.statuses && params.statuses.length > 0) {
    searchParams.set("statuses", params.statuses.join(","));
  }
  if (params?.sort_by) {
    searchParams.set("sort_by", params.sort_by);
  }
  if (params?.sort_order) {
    searchParams.set("sort_order", params.sort_order);
  }

  const query = searchParams.toString();
  const url = `${API_BASE_URL}/v1/worklist/tasks/template-approvals${query ? `?${query}` : ""}`;

  const response = await authFetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data: ListTemplateApproverWorklistTasksResponse = await response.json();
  return data;
}

/** Fetch template-approval tasks assigned to the authenticated approver. */
export function useListTemplateApproverWorklistTasks() {
  const { user } = useAuth();

  return useCallback(
    async (
      params?: ListTemplateApproverWorklistTasksParams,
    ): Promise<ListTemplateApproverWorklistTasksResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return fetchListTemplateApproverWorklistTasks(params);
    },
    [user],
  );
}

/**
 * Fetch ServiceNow incidents summary for AMS dashboard card.
 * GET /v1/servicenow/incidents/summary
 */
export async function fetchServiceNowIncidentsSummary(): Promise<ServiceNowIncidentsSummaryResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const response = await authFetch(
    `${API_BASE_URL}/v1/servicenow/incidents/summary`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as ServiceNowIncidentsSummaryResponse;
  return {
    total: Number(data?.total ?? 0),
    by_state: Array.isArray(data?.by_state) ? data.by_state : [],
    by_state_raw: Array.isArray(data?.by_state_raw) ? data.by_state_raw : [],
    delta_pct_vs_last_week: Number(data?.delta_pct_vs_last_week ?? 0),
  };
}

/**
 * Get ServiceNow incidents summary callback for UI components.
 */
export function useGetServiceNowIncidentsSummary() {
  return useCallback(async (): Promise<ServiceNowIncidentsSummaryResponse> => {
    // BFF auth: backend validates cookie-backed session via authFetch.
    return fetchServiceNowIncidentsSummary();
  }, []);
}

/**
 * Fetch ServiceNow incidents MTTR for AMS dashboard card.
 * GET /v1/servicenow/incidents/mttr?days=5
 */
export async function fetchServiceNowIncidentsMttr(
  days: number = 5,
): Promise<ServiceNowIncidentsMttrResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const params = new URLSearchParams();
  params.set("days", String(days));

  const response = await authFetch(
    `${API_BASE_URL}/v1/servicenow/incidents/mttr?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as ServiceNowIncidentsMttrResponse;
  return {
    avg_hours: Number(data?.avg_hours ?? 0),
    delta_pct_vs_last_week:
      data?.delta_pct_vs_last_week == null
        ? null
        : Number(data.delta_pct_vs_last_week),
    series: Array.isArray(data?.series)
      ? data.series.map((item) => ({
          date: String(item?.date ?? ""),
          hours: Number(item?.hours ?? 0),
          incidents: Number(item?.incidents ?? 0),
        }))
      : [],
    window_days: Number(data?.window_days ?? days),
    metric: String(data?.metric ?? ""),
    sample_size: Number(data?.sample_size ?? 0),
  };
}

/**
 * Get ServiceNow incidents MTTR callback for UI components.
 */
export function useGetServiceNowIncidentsMttr() {
  return useCallback(
    async (days: number = 5): Promise<ServiceNowIncidentsMttrResponse> => {
      // BFF auth: backend validates cookie-backed session via authFetch.
      return fetchServiceNowIncidentsMttr(days);
    },
    [],
  );
}

/**
 * Fetch ServiceNow incidents grouped by priority for AMS dashboard card.
 * GET /v1/servicenow/incidents/by-priority
 */
export async function fetchServiceNowIncidentsByPriority(): Promise<ServiceNowIncidentsByPriorityResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const response = await authFetch(
    `${API_BASE_URL}/v1/servicenow/incidents/by-priority`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as ServiceNowIncidentsByPriorityResponse;
  return {
    total: Number(data?.total ?? 0),
    items: Array.isArray(data?.items)
      ? data.items.map((item) => ({
          priority: String(item?.priority ?? ""),
          code: String(item?.code ?? ""),
          count: Number(item?.count ?? 0),
          pct: Number(item?.pct ?? 0),
        }))
      : [],
  };
}

/**
 * Get ServiceNow incidents by-priority callback for UI components.
 */
export function useGetServiceNowIncidentsByPriority() {
  return useCallback(async (): Promise<ServiceNowIncidentsByPriorityResponse> => {
    // BFF auth: backend validates cookie-backed session via authFetch.
    return fetchServiceNowIncidentsByPriority();
  }, []);
}

/**
 * Fetch ServiceNow dashboard ticket list for table.
 * GET /v1/servicenow/tickets/dashboard/list?limit=20&offset=0
 */
export interface ServiceNowDashboardTicketListResponse {
  total: number;
  items: ServiceNowDashboardTicketItem[];
}

export async function fetchServiceNowDashboardTickets(
  limit: number = 20,
  offset: number = 0,
): Promise<ServiceNowDashboardTicketListResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const params = new URLSearchParams();
  params.set("limit", String(limit));
  params.set("offset", String(offset));

  const response = await authFetch(
    `${API_BASE_URL}/v1/servicenow/tickets/dashboard/list?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as { total?: number; items?: unknown[] };
  const rawItems = Array.isArray(data.items) ? data.items : [];

  return {
    total: typeof data.total === "number" ? data.total : 0,
    items: (rawItems as ServiceNowDashboardTicketItem[]).map((item) => ({
      id: String(item?.id ?? ""),
      sys_id: String(item?.sys_id ?? ""),
      summary: String(item?.summary ?? ""),
      status: String(item?.status ?? ""),
      application: String(item?.application ?? ""),
      application_category: String(item?.application_category ?? ""),
      assigned_to_name: String(item?.assigned_to_name ?? ""),
      assigned_to_title: String(item?.assigned_to_title ?? ""),
      priority: String(item?.priority ?? ""),
      completion_pct: Number(item?.completion_pct ?? 0),
      last_updated: String(item?.last_updated ?? ""),
      chat_id: item?.chat_id ? String(item.chat_id) : null,
      journey_id: item?.journey_id ? String(item.journey_id) : null,
      journey_status: item?.journey_status ? String(item.journey_status) : null,
      created_by: item?.created_by ? String(item.created_by) : null,
      created_by_first_name: item?.created_by_first_name
        ? String(item.created_by_first_name)
        : null,
      created_by_last_name: item?.created_by_last_name
        ? String(item.created_by_last_name)
        : null,
    })),
  };
}

/**
 * Kick off an ITSM remediation journey for a ServiceNow incident and stream
 * the IH events back. Returns when the stream closes (or rejects on transport
 * failure / non-2xx response).
 *
 * POST /v1/servicenow/incidents/{incident_id}/remediate → JSON (starts background task)
 * GET  /v1/servicenow/chats/{chat_id}/remediate/stream  → SSE (live + replay buffer)
 */
export async function remediateServiceNowIncidentStream(
  incidentId: string,
  handlers: RemediateStreamHandlers = {},
): Promise<RemediateStreamMeta> {
  const { onOpen, onError, signal } = handlers;
  const token = getAccessToken();

  // Step 1 — POST to start the background task and get chat_id immediately.
  let postResponse: Response;
  try {
    postResponse = await authFetch(
      `${API_BASE_URL}/v1/servicenow/incidents/${encodeURIComponent(incidentId)}/remediate`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        signal,
      },
    );
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    onError?.(error);
    throw error;
  }

  if (!postResponse.ok) {
    let errorMessage = `HTTP error ${postResponse.status}`;
    try {
      const errorData = await postResponse.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = postResponse.statusText || errorMessage;
    }
    const error = new Error(errorMessage);
    onError?.(error);
    throw error;
  }

  let responseData: Record<string, unknown>;
  try {
    responseData = await postResponse.json();
  } catch {
    const error = new Error("Failed to parse remediation response");
    onError?.(error);
    throw error;
  }

  const meta: RemediateStreamMeta = {
    chat_id: (responseData.chat_id as string | null) ?? null,
    project_id: (responseData.project_id as string | null) ?? null,
    incident_id: (responseData.incident_id as string | null) ?? null,
    chat_title: (responseData.chat_title as string | null) ?? null,
  };
  onOpen?.(meta);

  if (!meta.chat_id) {
    handlers.onComplete?.();
    return meta;
  }

  // Step 2 — Connect to the SSE subscribe endpoint.
  return subscribeRemediationStream(meta.chat_id, meta, handlers);
}

/**
 * Subscribe to a remediation SSE stream for a known chat_id.
 *
 * Replays all buffered events first (so reconnects after a page refresh
 * catch up instantly), then streams live events until the stream finishes.
 * Heartbeat events are filtered out before calling onEvent.
 *
 * Safe to call multiple times — each call gets a fresh connection.
 */
export async function subscribeRemediationStream(
  chatId: string,
  meta: RemediateStreamMeta = { chat_id: chatId },
  handlers: RemediateStreamHandlers = {},
): Promise<RemediateStreamMeta> {
  const { onEvent, onComplete, onError, signal } = handlers;
  const token = getAccessToken();

  let streamResponse: Response;
  try {
    streamResponse = await authFetch(
      `${API_BASE_URL}/v1/servicenow/chats/${encodeURIComponent(chatId)}/remediate/stream`,
      {
        method: "GET",
        headers: {
          Accept: "text/event-stream",
          Authorization: `Bearer ${token}`,
        },
        signal,
      },
    );
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    onError?.(error);
    throw error;
  }

  if (!streamResponse.ok) {
    let errorMessage = `HTTP error ${streamResponse.status}`;
    try {
      const errorData = await streamResponse.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = streamResponse.statusText || errorMessage;
    }
    const error = new Error(errorMessage);
    onError?.(error);
    throw error;
  }

  if (!streamResponse.body) {
    onComplete?.();
    return meta;
  }

  const reader = streamResponse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let sepIdx: number;
      while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
        const rawEvent = buffer.slice(0, sepIdx);
        buffer = buffer.slice(sepIdx + 2);
        const dataLines: string[] = [];
        for (const line of rawEvent.split("\n")) {
          if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).replace(/^\s/, ""));
          }
        }
        if (dataLines.length > 0) {
          const data = dataLines.join("\n");
          // Drop backend heartbeats — they are connection keep-alives only.
          try {
            const parsed = JSON.parse(data);
            if (parsed?.type === "heartbeat") continue;
          } catch {
            // not JSON, pass through
          }
          onEvent?.(data);
        }
      }
    }
    onComplete?.();
    return meta;
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    onError?.(error);
    throw error;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
}

export function useRemediateServiceNowIncident() {
  const { user } = useAuth();
  return useCallback(
    async (
      incidentId: string,
      handlers?: RemediateStreamHandlers,
    ): Promise<RemediateStreamMeta> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return remediateServiceNowIncidentStream(incidentId, handlers ?? {});
    },
    [user],
  );
}

/** POST /v1/journeys/execute/step — fire-and-drain; Ask AI hydration handles the UI. */
export async function executeJourneyAllSteps(
  params: {
    chatId: string;
    journeyId: string;
    stepIds: string[];
    model?: string;
  },
  signal?: AbortSignal,
): Promise<void> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/journeys/execute/step`,
    {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: params.chatId,
        journey_id: params.journeyId,
        steps: [],
        model: resolveChatModelForSession(params.chatId, params.model),
      }),
      signal,
    }
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  if (response.body) {
    const reader = response.body.getReader();
    void (async () => {
      try {
        while (true) {
          const { done } = await reader.read();
          if (done) break;
        }
      } catch {
        // drain errors are non-fatal
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // ignore
        }
      }
    })();
  }
}

export function useExecuteJourneyAllSteps() {
  const { user } = useAuth();
  return useCallback(
    async (params: {
      chatId: string;
      journeyId: string;
      stepIds: string[];
      model?: string;
    }) => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return executeJourneyAllSteps(params);
    },
    [user],
  );
}

/**
 * Get ServiceNow dashboard tickets callback for UI components.
 */
export function useGetServiceNowDashboardTickets() {
  return useCallback(
    async (
      limit: number = 20,
      offset: number = 0,
    ): Promise<ServiceNowDashboardTicketListResponse> => {
      // BFF auth: backend validates cookie-backed session via authFetch.
      return fetchServiceNowDashboardTickets(limit, offset);
    },
    [],
  );
}

/**
 * Update a worklist task status.
 * PATCH /v1/worklist/tasks/{task_id}/status
 */
export function useUpdateWorklistTask() {
  const { user } = useAuth();

  return useCallback(
    async (
      taskId: string,
      payload: Record<string, unknown>,
    ): Promise<Record<string, unknown>> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/worklist/tasks/${encodeURIComponent(taskId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      return data;
    },
    [user],
  );
}

/* â”€â”€ Create Worklist Task â”€â”€ */

export interface CreateWorklistTaskAssignee {
  user_id: string;
  task_type: string;
  status: string;
  due_date?: string;
  message: string;
  completed: boolean;
  completed_at: string | null;
  task_id?: string;
}

export interface CreateWorklistTaskPhase {
  phase_id?: string;
  phase_name?: string;
  [key: string]: unknown;
}

export interface CreateWorklistTaskRequest {
  project_id: string;
  project_name: string;
  journey_id: string;
  phase: CreateWorklistTaskPhase;
  step_id: string;
  chat_id: string;
  step_name: string;
  task_type?: string;
  due_date: string;
  assignees: CreateWorklistTaskAssignee[];
}

/**
 * Create a new worklist task with assigned members.
 * POST /v1/worklist/tasks
 */
export function useCreateWorklistTask() {
  const { user } = useAuth();

  return useCallback(
    async (payload: CreateWorklistTaskRequest): Promise<unknown> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(`${API_BASE_URL}/v1/worklist/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return response.json();
    },
    [user],
  );
}

export interface WorklistFiltersResponse {
  project_names: string[];
  client_names: string[];
  task_types: string[];
  total: number;
}

/**
 * Fetch available filter options for the worklist.
 * GET /v1/worklist/filters
 */
export function useGetWorklistFilters() {
  const { user } = useAuth();

  return useCallback(async (): Promise<WorklistFiltersResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/worklist/filters`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: WorklistFiltersResponse = await response.json();
    return data;
  }, [user]);
}

/* â”€â”€ List Worklist Assignees â”€â”€ */

export interface WorklistAssigneeItem {
  user_id: string;
  name?: string;
  email?: string;
  task_type: string;
  status?: string;
  due_date?: string;
}

/**
 * Fetch the existing assignees for a specific step.
 * GET /v1/worklists/assignee?phase=<phase>&step_id=<step_id>
 */
export function useListWorklistAssignees() {
  const { user } = useAuth();

  return useCallback(
    async (phase: string, step_id: string): Promise<WorklistAssigneeItem[]> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }
      const params = new URLSearchParams({ phase, step_id });
      const response = await authFetch(
        `${API_BASE_URL}/v1/worklist/assignee?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );
      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
      const data: WorklistAssigneeItem[] = await response.json();
      return data;
    },
    [user],
  );
}

export interface ProjectAttachmentRequest {
  name: string;
  size: number;
  type: string;
  last_modified: number;
}

export interface CreateProjectCreateTeamMember {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
}

/** GitHub creds for ITSM projects; backend stores as project_context (status='itsm'). */
export interface ItsmConfigPayload {
  github_url: string;
  github_branch: string;
  github_token: string;
}

export interface CreateProjectCreateRequest {
  project_name: string;
  project_type: string;
  chat_session_id: string | null;
  client: string;
  industry: string;
  team_members: CreateProjectCreateTeamMember[];
  context?: ProjectContextPayloadItem[];
  models: string;
  agent_selection_policy: string;
  description: string;
  attachments: ProjectAttachmentRequest[];
  project_start_date: string | null;
  project_end_date: string | null;
  itsm_config?: ItsmConfigPayload | null;
}

export interface CreateProjectCreateResponse {
  project_id: string;
  em_project_id?: string;
  chat_sessions?: ProjectChatSessionInfo[];
}

/** Context item for POST /v1/projects/context (matches curl format) */
export interface CreateBatchContextItem {
  name: string;
  desc: string;
  files: string; // comma-separated file indices e.g. "0" or "1,2"
}

export interface CreateBatchContextsResponse {
  project_id: string;
  ingestion_id: string;
  message: string;
}

/**
 * Create batch contexts with file uploads.
 * POST /v1/projects/context (multipart/form-data)
 * Matches: --form project_id=... --form contexts='[{"name":"Context 1","desc":"...","files":"0"},...]' --form files=@...
 */
export function useCreateBatchContexts() {
  const { user } = useAuth();

  return useCallback(
    async (params: {
      project_id: string;
      contexts: CreateBatchContextItem[];
      files: File[];
    }): Promise<CreateBatchContextsResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }
      if (!params.contexts.length || !params.files.length) {
        throw new Error("At least one context and one file are required");
      }

      const formData = new FormData();
      formData.append("project_id", params.project_id);
      formData.append("contexts", JSON.stringify(params.contexts));
      for (const file of params.files) {
        formData.append("files", file, file.name);
      }

      const headers: Record<string, string> = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };
      const xApiKey = getConfig("VITE_X_API_KEY");
      if (xApiKey) {
        headers["x-api-key"] = xApiKey;
      }

      const response = await authFetch(`${API_BASE_URL}/v1/projects/context`, {
        method: "POST",
        headers,
        body: formData,
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return response.json();
    },
    [user],
  );
}

/**
 * Edit a project context (multipart/form-data).
 * PUT /v1/projects/context/edit/{context_id}
 * Form fields: project_id, context_title, context_description, document_list (JSON string), files
 */
export function useEditProjectContext() {
  const { user } = useAuth();

  return useCallback(
    async (
      contextId: string,
      params: {
        project_id: string;
        context_title?: string;
        context_description?: string;
        document_list: Array<{
          filename: string;
          document_id?: string;
          status?: string;
        }>;
        files: File[];
      },
    ): Promise<Record<string, unknown>> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const formData = new FormData();
      formData.append("project_id", params.project_id);
      if (params.context_title !== undefined) {
        formData.append("context_title", params.context_title);
      }
      if (params.context_description !== undefined) {
        formData.append("context_description", params.context_description);
      }
      formData.append("document_list", JSON.stringify(params.document_list));
      for (const file of params.files) {
        formData.append("files", file, file.name);
      }

      const headers: Record<string, string> = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };
      const xApiKey = getConfig("VITE_X_API_KEY");
      if (xApiKey) {
        headers["x-api-key"] = xApiKey;
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/context/edit/${encodeURIComponent(
          contextId,
        )}`,
        {
          method: "PUT",
          headers,
          body: formData,
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return response.json();
    },
    [user],
  );
}

export interface ChatHistoryContextToggleRequest {
  contextTitle?: string;
  contextDescription?: string;
  markdownFile?: File;
}

export interface ChatHistoryContextToggleResponse {
  context_id: string;
  project_id: string;
  chat_id: string;
  boundary_message_id: string;
  messages_included: number;
  is_active: boolean;
}

export interface ChatHistoryContextRemoveResponse {
  success: boolean;
  context_id: string;
  project_id: string;
  chat_id: string;
  removed_at: string;
}

/**
 * Add chat history up to a message boundary as project context.
 * POST /v1/projects/{project_id}/context/from-chat/{chat_id}/{message_id}
 */
export function useAddChatHistoryProjectContext() {
  const { user } = useAuth();

  return useCallback(
    async (
      projectId: string,
      chatId: string,
      messageId: string,
      payload?: ChatHistoryContextToggleRequest,
    ): Promise<ChatHistoryContextToggleResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/${encodeURIComponent(projectId)}/context/from-chat/${encodeURIComponent(chatId)}/${encodeURIComponent(messageId)}`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: (() => {
            const formData = new FormData();
            if (payload?.contextTitle) {
              formData.append("context_title", payload.contextTitle);
            }
            if (payload?.contextDescription) {
              formData.append(
                "context_description",
                payload.contextDescription,
              );
            }
            if (payload?.markdownFile) {
              formData.append(
                "file",
                payload.markdownFile,
                payload.markdownFile.name,
              );
            }
            return formData;
          })(),
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return response.json();
    },
    [user],
  );
}

/**
 * Remove chat-history context for a chat from a project.
 * DELETE /v1/projects/{project_id}/context/from-chat/{chat_id}
 */
export function useRemoveChatHistoryProjectContext() {
  const { user } = useAuth();

  return useCallback(
    async (
      projectId: string,
      chatId: string,
    ): Promise<ChatHistoryContextRemoveResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/${encodeURIComponent(projectId)}/context/from-chat/${encodeURIComponent(chatId)}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return response.json();
    },
    [user],
  );
}

/**
 * Delete a project context by context_id.
 * DELETE /v1/projects/{project_id}/context/{context_id}
 */
export function useDeleteProjectContext() {
  const { user } = useAuth();

  return useCallback(
    async (projectId: string, contextId: string): Promise<void> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/${encodeURIComponent(projectId)}/context/${encodeURIComponent(contextId)}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (response.status === 404) {
        return;
      }

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
    },
    [user],
  );
}

/**
 * Create a new project.
 * POST /v1/projects (multipart/form-data)
 * Payload: project_name, chat_session_id, client, industry, team_members (JSON),
 * models, agent_selection_policy, description, project_start_date, project_end_date.
 * Context is not sent; add via POST /v1/projects/{id}/context after creation.
 */
export function useCreateProjectCreate() {
  const { user } = useAuth();

  return useCallback(
    async (
      body: CreateProjectCreateRequest,
    ): Promise<CreateProjectCreateResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const formData = new FormData();
      formData.append("project_name", body.project_name);
      formData.append("project_type", body.project_type ?? "");
      if (body.chat_session_id) {
        formData.append("chat_session_id", body.chat_session_id);
      }
      if (body.client) {
        formData.append("client", body.client);
      }
      if (body.industry) {
        formData.append("industry", body.industry);
      }
      // Always send JSON array so POST /v1/projects persists team_members (including empty [])
      formData.append("team_members", JSON.stringify(body.team_members ?? []));
      if (body.models) {
        formData.append("models", body.models);
      }
      if (body.agent_selection_policy) {
        formData.append("agent_selection_policy", body.agent_selection_policy);
      }
      if (body.description) {
        formData.append("project_description", body.description);
      }
      if (body.project_start_date) {
        formData.append("project_start_date", body.project_start_date);
      }
      if (body.project_end_date) {
        formData.append("project_end_date", body.project_end_date);
      }
      if (body.itsm_config && body.project_type?.toLowerCase() === "itsm") {
        formData.append("itsm_config", JSON.stringify(body.itsm_config));
      }
      const requestInit: RequestInit = {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      };

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects`,
        requestInit,
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: CreateProjectCreateResponse = await response.json();
      return data;
    },
    [user],
  );
}

// â”€â”€ Project dropdown APIs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export interface ProjectClientOption {
  client_id: number;
  client_name: string;
}

export type ProjectTypeOption =
  | string
  | {
      id?: number | string;
      key?: string;
      value?: string;
      label?: string;
      name?: string;
      project_type?: string;
      description?: string;
      is_active?: boolean;
    };

/**
 * Fetch available project types for the project type dropdown.
 * GET /v1/projects/type
 */
export function useGetProjectTypes() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ProjectTypeOption[]> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/projects/type`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: ProjectTypeOption[] = await response.json();
    return data;
  }, [user]);
}

/**
 * Fetch available clients for the project client dropdown.
 * GET /v1/projects/clients
 */
export function useGetProjectClients() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ProjectClientOption[]> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/projects/clients`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: ProjectClientOption[] = await response.json();
    return data;
  }, [user]);
}

export interface ProjectIndustryOption {
  id: number;
  key: string;
  value: string;
  description: string;
  code: string;
  is_active: boolean;
}

/**
 * Fetch available industries for the project industry dropdown.
 * GET /v1/projects/industries
 */
export function useGetProjectIndustries() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ProjectIndustryOption[]> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/projects/industries`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: ProjectIndustryOption[] = await response.json();
    return data;
  }, [user]);
}

export interface ProjectModelOption {
  id: number;
  key: string;
  value: string;
  provider: string;
  description: string;
  max_tokens: number;
  is_active: boolean;
}

/**
 * Fetch available models for the project models dropdown.
 * GET /v1/projects/models
 */
export function useGetProjectModels() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ProjectModelOption[]> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/projects/models`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: ProjectModelOption[] = await response.json();
    return data;
  }, [user]);
}

export interface ProjectAgentSelectionPolicyOption {
  id: number;
  key: string;
  value: string;
  description: string;
}

export interface ProjectRoleOption {
  role_id: number;
  role_name: string;
  description: string;
}

/**
 * Fetch available project roles for team member role dropdowns.
 * GET /v1/projects/roles
 */
export function useGetProjectRoles() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ProjectRoleOption[]> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/projects/roles`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: ProjectRoleOption[] = await response.json();
    return data;
  }, [user]);
}

/**
 * Fetch available agent selection policies for the dropdown.
 * GET /v1/projects/agent_selection_policies
 */
export function useGetAgentSelectionPolicies() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ProjectAgentSelectionPolicyOption[]> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(
      `${API_BASE_URL}/v1/projects/agent_selection_policies`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: ProjectAgentSelectionPolicyOption[] = await response.json();
    return data;
  }, [user]);
}

export interface CreateChatSessionResponse {
  chat_id: string;
  project_id?: string | null;
  created_from?: string | null;
  type?: string | null;
}

export interface CreateChatSessionRequest {
  project_id?: string;
  /** Optional journey ids to seed the new chat session */
  journey_ids?: string[] | string;
  /** Marker for special creation sources (e.g. worklist). */
  created_from?: string;
}

/** Step execution status from GET /v1/chat-sessions (per-session). */
export interface JourneyStepStatusFromApi {
  step_uuid: string;
  step_id: string;
  step_index: number;
  step_name: string;
  status: string;
}

export interface CollabStepAccessFromApi {
  collab_id: string;
  step_id: string | null;
  collab_role?: string | null;
  collab_status?: string | null;
}

export interface ChatSessionResponse {
  chat_id: string;
  project_id: string | null;
  tenant_id: string;
  user_id: string;
  title?: string | null;
  status: string;
  created_from?: string | null;
  type?: string | null;
  memory_id: string | null;
  /** Journey IDs linked to this chat, ordered by recency. */
  journey_ids?: string[];
  /** Journey status: journey_started, journey_completed, etc. */
  journey_status?: string;
  /** Step execution statuses for this chat session (used to show badges when opening recent session). */
  journey_step_statuses?: JourneyStepStatusFromApi[];
  /** Per-step collaboration access for collab chats. */
  collaboration?: CollabStepAccessFromApi[];
  /** Set when this chat's backing journey belongs to a journey template. */
  template_id?: string | null;
  created_at: string;
  last_activity_at: string;
}

/**
 * Create a chat session (project + chat session in one call).
 * Use this for "Ask Anything" so the projects API is not called directly.
 * POST /v1/chat-sessions
 *
 * When `payload.project_id` is provided the backend links the new session to
 * that project so subsequent queries carry the project context.
 */
export function useCreateChatSession() {
  const { user } = useAuth();

  return async (
    payload?: CreateChatSessionRequest,
  ): Promise<CreateChatSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const url = `${API_BASE_URL}/v1/chat-sessions`;
    const response = await authFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload ?? {}),
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      console.error("[API] POST /v1/chat-sessions -> failed", {
        status: response.status,
        message: errorMessage,
      });
      throw new Error(errorMessage);
    }

    const data: CreateChatSessionResponse = await response.json();
    useTabContentStore.getState().triggerSessionListRefresh();
    return data;
  };
}

/**
 * Get chat session by id (validates session exists). Returns full chat session details.
 * GET /v1/chat-sessions/{chat_session_id}
 */
export function useGetChatSessionById() {
  return useCallback(
    async (chatSessionId: string): Promise<ChatSessionResponse> => {
      const token = getAccessToken();
      if (!token || !getCurrentUser()) {
        // BFF auth: backend validates cookie-backed session.
      }

      const url = `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatSessionId)}`;
      const response = await authFetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        console.error("[API] GET /v1/chat-sessions/:id -> failed", {
          status: response.status,
          chatId: chatSessionId,
          message: errorMessage,
        });
        throw new Error(errorMessage);
      }

      const data: ChatSessionResponse = await response.json();
      return data;
    },
    [],
  );
}

/**
 * Get archived chat session by id. Returns full chat session details.
 * GET /v1/chat-sessions/archived/{chat_id}
 */
export function useGetArchivedChatSessionById() {
  const { user } = useAuth();

  return async (chatSessionId: string): Promise<ChatSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const url = `${API_BASE_URL}/v1/chat-sessions/archived/${encodeURIComponent(chatSessionId)}`;
    const response = await authFetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      console.error("[API] GET /v1/chat-sessions/archived/:id -> failed", {
        status: response.status,
        chatId: chatSessionId,
        message: errorMessage,
      });
      throw new Error(errorMessage);
    }

    const data: ChatSessionResponse = await response.json();
    return data;
  };
}

export interface RenameChatSessionRequest {
  title: string;
}

/**
 * Rename chat session.
 * PUT /v1/chat-sessions/rename/{chat_id}
 */
export function useRenameChatSession() {
  const { user } = useAuth();

  return useCallback(
    async (
      chatId: string,
      body: RenameChatSessionRequest,
    ): Promise<ChatSessionResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/chat-sessions/rename/${encodeURIComponent(chatId)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: ChatSessionResponse = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Delete chat session.
 * DELETE /v1/chat-sessions/{chat_id}
 */
export function useDeleteChatSession() {
  const { user } = useAuth();

  return useCallback(
    async (chatId: string): Promise<void> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
    },
    [user],
  );
}

/** Single message in GET /v1/chat-sessions/{chat_id}/history response */
export interface ChatSessionHistoryMessage {
  message_id: string;
  chat_id: string;
  project_id: string | null;
  tenant_id: string;
  user_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  type?: string;
  /** For type "document": source type (e.g. "url") or the download URL (legacy) */
  source?: string;
  /** For type "document": display file name (legacy) */
  file_name?: string;
  /** For type "document": download URL when source is "url" (legacy) */
  url?: string;
  /** For type "document": MinIO bucket name (e.g. "canvas-bucket") */
  minio_bucket_name?: string;
  /** For type "document": path in bucket (e.g. "eng-sandbox1/.../file.xlsx"); file name is last segment */
  document_path?: string;
  system_event?: Record<string, unknown>;
  ask_mode?: boolean | null;
  /** Legacy field retained for backward compatibility with older history rows. */
  chatMode?: string | null;
  model_used?: string | null;
  token_count?: number | null;
  /** Legacy key name; backend now stores elapsed time in seconds. */
  time_taken_ms?: number | null;
  created_at: string;
  eventSource?: string;
  /**
   * Some history payloads embed MCP UI JSON alongside `content` (same shape as streaming mcp-ui).
   * May appear as `mcp-ui` (API) or `mcp_ui` depending on serializer.
   */
  "mcp-ui"?: string;
  mcp_ui?: string;
  /**
   * Reasoning / thinking thread stored for system_generated messages.
   * Each entry maps to a reasoning_content_subject + reasoning_content pair from the stream.
   */
  chain_of_thought?: Array<{
    subject: string;
    content: string;
    kind?: "journey_source";
  }>;
  /** Version UUID this message belongs to (null for OC messages). */
  version_id?: string | null;
  /** True when this message is a draft (not yet committed to a version). */
  is_draft?: boolean;
  /** Version tag associated with this message. */
  version_tag?: string | null;
  /** Message sequence number used for lineage-aware ordering. */
  msg_seq?: number | null;
}

export interface ChatSessionHistoryResponse {
  messages: ChatSessionHistoryMessage[];
  boundary_message_id?: string | null;
}

/**
 * Get chat session history (messages) by chat id. Used to hydrate conversation when resuming.
 * GET /v1/chat-sessions/{chat_id}/history
 */
export function useGetChatSessionHistory() {
  const { user } = useAuth();

  return useCallback(
    async (chatId: string): Promise<ChatSessionHistoryResponse> => {
      if (!isUuid(chatId)) {
        return { messages: [], boundary_message_id: null };
      }

      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}/history`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: ChatSessionHistoryResponse = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Get archived chat session history (messages) by chat id.
 * GET /v1/chat-sessions/archived/{chat_id}/history
 */
export function useGetArchivedChatSessionHistory() {
  const { user } = useAuth();

  return useCallback(
    async (chatId: string): Promise<ChatSessionHistoryResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/chat-sessions/archived/${encodeURIComponent(chatId)}/history`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: ChatSessionHistoryResponse = await response.json();
      return data;
    },
    [user],
  );
}

/** Response from GET /v1/artifact/presigned-url */
export interface PresignedArtifactUrlResponse {
  presigned_url: string;
  object_name: string;
}

/** Params for presigned context attachment URL */
export interface PresignedContextAttachmentUrlParams {
  project_id: string;
  context_id: string;
  object_path: string;
}

/**
 * Get a short-lived presigned download URL for a canvas-only context attachment.
 * GET /v1/projects/{project_id}/context/{context_id}/attachment-url?object_path=...
 */
export function useGetContextAttachmentUrl() {
  const { user } = useAuth();

  return useCallback(
    async (
      params: PresignedContextAttachmentUrlParams,
    ): Promise<PresignedArtifactUrlResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }
      const searchParams = new URLSearchParams({
        object_path: params.object_path,
      });
      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/${encodeURIComponent(params.project_id)}/context/${encodeURIComponent(params.context_id)}/attachment-url?${searchParams.toString()}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );
      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
      return response.json() as Promise<PresignedArtifactUrlResponse>;
    },
    [user],
  );
}

/** Params for presigned artifact URL (chat_id is mandatory) */
export interface PresignedArtifactUrlParams {
  chat_id: string;
  bucket_name: string;
  document_path: string;
  project_id?: string;
}

/**
 * Get presigned URL for artifact/document download.
 * GET /v1/artifact/presigned-url?chat_id=...&bucket_name=...&document_path=...
 */
export function useGetPresignedArtifactUrl() {
  const { user } = useAuth();

  return useCallback(
    async (
      params: PresignedArtifactUrlParams,
    ): Promise<PresignedArtifactUrlResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }
      const searchParams = new URLSearchParams();
      searchParams.set("chat_id", params.chat_id);
      searchParams.set("bucket_name", params.bucket_name);
      searchParams.set("document_path", params.document_path);
      if (params.project_id != null && params.project_id !== "") {
        searchParams.set("project_id", params.project_id);
      }
      const response = await authFetch(
        `${API_BASE_URL}/v1/artifact/presigned-url?${searchParams.toString()}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );
      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
      const data: PresignedArtifactUrlResponse = await response.json();
      return data;
    },
    [user],
  );
}

/** Response from POST /v1/chat-sessions/{chat_id}/custom */
export interface CustomChatMessageResponse {
  status: boolean;
  detail: string;
}

/**
 * Add a custom message to conversation history (e.g. after agent assignment).
 * POST /v1/chat-sessions/{chat_id}/custom with body { "message": "..." }.
 * Does not trigger stream; message is stored and can be shown as user message in chat.
 */
export function usePostCustomChatMessage() {
  const { user } = useAuth();

  return useCallback(
    async (
      chatId: string,
      message: string,
    ): Promise<CustomChatMessageResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }
      const response = await authFetch(
        `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}/custom`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ message }),
        },
      );
      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
      const data: CustomChatMessageResponse = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Add a custom assistant message to conversation history.
 * POST /v1/chat-sessions/{chat_id}/custom-assistant with body { "message": "..." }.
 * Saved with role "Assistant" so it persists and rehydrates as an assistant bubble.
 */
export function usePostCustomAssistantMessage() {
  const { user } = useAuth();

  return useCallback(
    async (
      chatId: string,
      message: string,
    ): Promise<CustomChatMessageResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }
      const response = await authFetch(
        `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}/custom-assistant`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ message }),
        },
      );
      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
      const data: CustomChatMessageResponse = await response.json();
      return data;
    },
    [user],
  );
}

export interface GetProjectTeamMember {
  /** Keycloak / user id (preferred on round-trip). */
  id?: string;
  /** Same as id when reading stored JSONB from the API. */
  user_id?: string;
  first_name: string;
  last_name: string;
  role?: string | null;
  email?: string | null;
}

export interface ProjectCapabilities {
  can_view?: boolean;
  can_edit?: boolean;
  can_manage_members?: boolean;
  can_archive?: boolean;
  can_delete?: boolean;
  can_restore?: boolean;
  can_create_session?: boolean;
  can_create_journey?: boolean;
  can_view_all_journeys?: boolean;
}

export interface ProjectPermissionsBlock {
  role: string;
  capabilities: ProjectCapabilities;
}

export interface GetProjectResponse {
  project_id: string;
  tenant_id?: string;
  chat_sessions?: ProjectChatSessionInfo[];
  journey_id?: string | null;
  project_name: string;
  project_type?: string | null;
  client?: string | null;
  industry?: string[] | string | null;
  team_members?: GetProjectTeamMember[];
  context?: ProjectContextPayloadItem[] | ProjectContextPayloadItem | null;
  models?: string[] | string | null;
  agent_selection_policy?: string | null;
  description?: string | null;
  attachments?: Array<Record<string, unknown> | string>;
  purpose?: string | null;
  classification?: string | null;
  project_start_date?: string | null;
  project_end_date?: string | null;
  status?: string | null;
  current_version?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
  permissions?: ProjectPermissionsBlock | null;
  external_config?: {
    itsm?: {
      github_url?: string | null;
      github_branch?: string | null;
      github_token?: string | null;
      has_github_token?: boolean | null;
    } | null;
  } | null;
}

/**
 * Get project by ID
 * GET /v1/projects/{project_id}
 */
export function useGetProject() {
  const { user } = useAuth();

  return useCallback(
    async (projectId: string): Promise<GetProjectResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/${projectId}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const text = await response.text();
          if (text) {
            try {
              const errorData = JSON.parse(text) as Record<string, unknown>;
              const detail =
                errorData.detail ??
                errorData.message ??
                errorData.error ??
                (typeof errorData.details === "string"
                  ? errorData.details
                  : null);
              errorMessage = detail ? String(detail) : errorMessage;
              // For 500, append raw body in dev so you can see server error details
              if (
                response.status === 500 &&
                import.meta.env.DEV &&
                text.length < 500
              ) {
                errorMessage += ` â€” Server response: ${text}`;
              } else if (response.status === 500 && import.meta.env.DEV) {
                errorMessage += ` â€” Server response (first 500 chars): ${text.slice(0, 500)}`;
              }
            } catch {
              errorMessage += ` â€” ${text.slice(0, 200)}`;
            }
          }
        } catch {
          // If response is not JSON, use status text
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: GetProjectResponse = await response.json();
      return data;
    },
    [user],
  );
}

// â”€â”€ Update project â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export interface UpdateProjectRequest {
  project_name?: string;
  project_type?: string | null;
  project_description?: string | null;
  client?: string | null;
  industry?: string[] | null;
  team_members?: {
    id: string;
    first_name: string;
    last_name: string;
    role: string;
  }[];
  context?: ProjectContextPayloadItem[];
  models?: string[] | null;
  agent_selection_policy?: string | null;
  /** @deprecated prefer project_description */
  description?: string | null;
  attachments?: ProjectAttachmentItem[];
  purpose?: string | null;
  classification?: string | null;
  project_start_date?: string | null;
  project_end_date?: string | null;
  status?: string | null;
  itsm_config?: ItsmConfigPayload | null;
}

/**
 * Update an existing project.
 *  PUT /v1/projects/edit/{project_id}  (multipart/form-data â€” backend uses Form fields)
 */
export function useUpdateProject() {
  const { user } = useAuth();

  return useCallback(
    async (projectId: string, body: UpdateProjectRequest): Promise<void> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const formData = new FormData();
      if (body.project_name !== undefined) {
        formData.append("project_name", body.project_name ?? "");
      }
      if (body.project_type !== undefined) {
        formData.append("project_type", body.project_type ?? "");
      }
      const resolvedProjectDescription =
        body.project_description !== undefined
          ? body.project_description
          : body.description;
      if (resolvedProjectDescription !== undefined) {
        formData.append(
          "project_description",
          resolvedProjectDescription ?? "",
        );
      }
      if (body.client !== undefined) {
        formData.append("client", body.client ?? "");
      }
      if (body.industry !== undefined) {
        formData.append("industry", JSON.stringify(body.industry ?? []));
      }
      if (body.project_start_date !== undefined) {
        formData.append("project_start_date", body.project_start_date ?? "");
      }
      if (body.project_end_date !== undefined) {
        formData.append("project_end_date", body.project_end_date ?? "");
      }
      if (body.team_members !== undefined) {
        formData.append(
          "team_members",
          JSON.stringify(body.team_members ?? []),
        );
      }
      if (body.models !== undefined) {
        formData.append("models", JSON.stringify(body.models ?? []));
      }
      if (body.agent_selection_policy !== undefined) {
        formData.append(
          "agent_selection_policy",
          body.agent_selection_policy ?? "",
        );
      }
      if (body.itsm_config !== undefined && body.itsm_config !== null) {
        formData.append("itsm_config", JSON.stringify(body.itsm_config));
      }

      const hasAnyField = Array.from(formData.keys()).length > 0;
      if (!hasAnyField) {
        return;
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/edit/${projectId}`,
        {
          method: "PUT",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
    },
    [user],
  );
}

/**
 * DELETE /v1/projects/{project_id}
 */
export function useDeleteProject() {
  const { user } = useAuth();

  return useCallback(
    async (projectId: string): Promise<void> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/${projectId}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
    },
    [user],
  );
}

/**
 * Restore an archived project.
 * POST /v1/projects/{project_id}/restore
 */
export function useRestoreProject() {
  const { user } = useAuth();

  return useCallback(
    async (projectId: string): Promise<Record<string, unknown> | null> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/${encodeURIComponent(projectId)}/restore`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      if (response.status === 204) {
        return null;
      }

      return (await response.json()) as Record<string, unknown>;
    },
    [user],
  );
}

/**
 * Get archived project by ID.
 * GET /v1/projects/archived/{project_id}
 */
export function useGetArchivedProjectDetail() {
  const { user } = useAuth();

  return useCallback(
    async (projectId: string): Promise<GetProjectResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/projects/archived/${encodeURIComponent(projectId)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: GetProjectResponse = await response.json();
      return data;
    },
    [user],
  );
}

// ============================================================================
// CHAT SESSION API (no project_id in paths or responses)
// ============================================================================

export interface ChatSessionData {
  chat_id: string | null;
  project_id: string | null;
  tenant_id: string;
  user_id: string;
  title?: string | null;
  status: string;
  created_from?: string | null;
  type?: string | null;
  memory_id: string | null;
  /** Journey IDs linked to this chat, ordered by recency. */
  journey_ids?: string[];
  /** Step execution statuses for this chat session. */
  journey_step_statuses?: JourneyStepStatusFromApi[];
  /** Per-step collaboration access for collab chats. */
  collaboration?: CollabStepAccessFromApi[];
  created_at: string;
  last_activity_at: string;
}

export type ChatSessionListResponse = ChatSessionData[];

export interface GetChatSessionResponse {
  data: ChatSessionData | null;
  found: boolean;
}

/**
 * Custom error class to include HTTP status and response data
 */
export class ApiError extends Error {
  status?: number;
  response?: { detail?: string; message?: string };

  constructor(
    message: string,
    status?: number,
    response?: { detail?: string; message?: string },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.response = response;
  }
}

/**
 * Get chat session for a project
 * GET /v1/projects/{project_id}/chat-session
 *
 * Returns: { data: ChatSessionData | null, found: boolean }
 * - If found: true, data contains the chat session
 * - If found: false, data is null (chat session doesn't exist)
 */
export function useGetChatSession() {
  const { user } = useAuth();

  return async (projectId: string): Promise<GetChatSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(
      `${API_BASE_URL}/v1/projects/${projectId}/chat-session`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      let errorData: { detail?: string; message?: string } | undefined =
        undefined;
      try {
        errorData = await response.json();
        errorMessage = errorData?.detail || errorData?.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new ApiError(errorMessage, response.status, errorData);
    }

    const data: GetChatSessionResponse = await response.json();
    return data;
  };
}

// ============================================================================
// ADD TO FAVORITE FROM sTANDALONE CHATS API
// ============================================================================

/**
 * add to favorite chats
 * POST /v1/favorites
 */

export function addtoFavoriteChat() {
  const { user } = useAuth();

  return async (params: {
    entity_type: "chat_session" | "project" | "agent" | string;
    chat_session_id?: string;
    project_id?: string | null;
    flag?: boolean;
    mark_favorite?: boolean;
    [key: string]: unknown;
  }): Promise<unknown> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/favorites`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: unknown = await response.json();
    return data;
  };
}

export interface UpdateProjectChatSessionRequest {
  status: string;
  memory_id: string;
}

export interface UpdateProjectChatSessionResponse {
  chat_id: string;
}

/**
 * Create or update chat session for a project
 * PUT /v1/projects/{project_id}/chat-session
 */
export function useUpdateProjectChatSession() {
  const { user } = useAuth();

  return async (
    projectId: string,
  ): Promise<UpdateProjectChatSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(
      `${API_BASE_URL}/v1/projects/${projectId}/chat-session`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      },
    );

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: UpdateProjectChatSessionResponse = await response.json();
    return data;
  };
}

// ============================================================================
// LIST CHAT SESSIONS API
// ============================================================================

/**
 * List chat sessions
 * GET /v1/chat-sessions
 */
export function useListChatSessions() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ChatSessionListResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/chat-sessions`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: ChatSessionListResponse = await response.json();
    return data;
  }, [user]);
}

/** Plain async fetch for GET /v1/chat-sessions/archived â€” usable from Zustand and hooks. */
export async function fetchArchivedChatSessions(): Promise<ChatSessionListResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const response = await authFetch(
    `${API_BASE_URL}/v1/chat-sessions/archived`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data: ChatSessionListResponse = await response.json();
  return data;
}

/**
 * List archived chat sessions
 * GET /v1/chat-sessions/archived
 */
export function useListArchivedChatSessions() {
  const { user } = useAuth();

  return useCallback(async (): Promise<ChatSessionListResponse> => {
    if (!user) {
      // BFF auth: backend validates cookie-backed session.
    }

    return fetchArchivedChatSessions();
  }, [user]);
}

// ============================================================================
// CHAT HISTORY API
// ============================================================================

/** Single message from GET /v1/chat-sessions/{chat_id}/history */
export interface ConversationHistoryMessage {
  message_id: string;
  chat_id: string;
  project_id: string | null;
  tenant_id: string;
  user_id: string;
  role: string;
  content: string;
  type: string;
  system_event: Record<string, unknown> | null;
  model_used: string | null;
  token_count: number | null;
  /** Legacy key name; backend now stores elapsed time in seconds. */
  time_taken_ms?: number | null;
  created_at: string;
}

export interface ConversationHistoryResponse {
  messages: ConversationHistoryMessage[];
}

/**
 * Get conversation history for a chat session.
 * GET /v1/chat-sessions/{chat_id}/history
 */
export function useGetChatHistory() {
  const { user } = useAuth();

  return useCallback(
    async (chatId: string): Promise<ConversationHistoryResponse> => {
      if (!isUuid(chatId)) {
        return { messages: [] };
      }

      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}/history`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        if (response.status === 404) {
          return { messages: [] };
        }
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: ConversationHistoryResponse = await response.json();
      return data;
    },
    [user],
  );
}

// ============================================================================
// JOURNEY API (for chat â†’ canvas: fetch journey details by id)
// ============================================================================

export interface AgentSkillResponse {
  id?: string;
  name?: string;
  description?: string;
  inputModes?: string[];
  outputModes?: string[];
  examples?: string[];
}

export interface AgentCardResponse {
  name?: string;
  description?: string;
  provider?: string;
  version?: string;
  model?: {
    name?: string;
    version?: string;
    type?: string;
    contextWindow?: number;
    maxOutputTokens?: number;
    supportedLanguages?: string[];
  };
  capabilities?: Record<string, boolean>;
  pricing?: {
    model?: string;
    currency?: string;
    ratePerRequest?: number;
    ratePerToken?: number;
    freeTrialAvailable?: boolean;
    [key: string]: unknown;
  };
  industry?: string[];
  region?: string[];
  skills?: AgentSkillResponse[];
  defaultInputModes?: string[];
  defaultOutputModes?: string[];
  [key: string]: unknown;
}

/** Response shape from GET /v1/integration-hub/agents/{agent_id} (agent details). */
export interface AgentDetailsResponse {
  agent_id: string;
  agent_name?: string;
  display_name?: string;
  agent_type?: string;
  provider?: string;
  description?: string;
  version?: string;
  tags?: string[];
  skills?: AgentSkillResponse[];
  supported_input_modes?: string[];
  supported_output_modes?: string[];
  agent_card?: AgentCardResponse;
  marketplace_info?: {
    description?: string;
    capabilities?: string[];
    integration?: string[];
    roiAndValue?: Record<string, unknown>;
    usecases?: Array<{ title?: string; description?: string }>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Fetch agent details by id.
 * GET /v1/integration-hub/agents/{agent_id}
 */
export async function fetchAgentById(
  agentId: string,
): Promise<AgentDetailsResponse> {
  const token = getAccessToken();
  if (!token) {
    // BFF auth: backend validates cookie-backed session.
  }

  const trimmedAgentId = agentId.trim();
  if (!trimmedAgentId) {
    throw new Error("Agent id is required");
  }

  const response = await authFetch(
    `${API_BASE_URL}/v1/integration-hub/agents/${encodeURIComponent(trimmedAgentId)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as AgentDetailsResponse;
}

export function useGetAgentById() {
  const { user } = useAuth();

  return useCallback(
    async (agentId: string): Promise<AgentDetailsResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return fetchAgentById(agentId);
    },
    [user],
  );
}

/** Response shape from GET /v1/journeys/{journey_id}/draft */
export interface JourneyDraftApiResponse {
  draft_id: string;
  journey_id: string;
  project_id: string;
  flow_json: Record<string, unknown>;
  flow_metadata?: Record<string, unknown>;
  version?: number;
  status?: string;
  /** Uncommitted canvas snapshot after the active version. */
  is_draft?: boolean;
  [key: string]: unknown;
}

function applyDefaultStepStatusesForDraft(
  doc: StrategyFlowDocument,
): StrategyFlowDocument {
  const steps = Array.isArray(doc.steps) ? doc.steps : [];
  if (steps.length === 0) return doc;

  type StepWithIndex = {
    idx: number;
    orderKey: number;
  };

  const orderedSteps: StepWithIndex[] = steps.map((step, idx) => {
    const order = typeof step.order === "number" ? step.order : Number.NaN;
    const stepIndex =
      typeof step.stepIndex === "number" ? step.stepIndex : Number.NaN;
    const orderKey = Number.isFinite(order)
      ? order
      : Number.isFinite(stepIndex)
        ? stepIndex
        : idx + 1;
    return { idx, orderKey };
  });

  orderedSteps.sort((a, b) => a.orderKey - b.orderKey || a.idx - b.idx);

  const updatedSteps = steps.map((step) => {
    const currentStatus =
      typeof step.status === "string" ? step.status.trim() : "";
    const resolvedStatus =
      currentStatus.length > 0 || currentStatus === "pending"
        ? currentStatus
        : "ready";
    const isReviewStatus = resolvedStatus.toLowerCase() === "review";

    const needsStatusUpdate = currentStatus !== resolvedStatus;
    const hasAgent = typeof step.agent === "object" && step.agent !== null;

    if (!needsStatusUpdate && !(isReviewStatus && hasAgent)) {
      return step;
    }

    const nextStep = {
      ...step,
      status: resolvedStatus,
    };

    if (isReviewStatus && hasAgent) {
      nextStep.agent = null;
    }

    return nextStep;
  });

  return {
    ...doc,
    steps: updatedSteps,
  };
}

/**
 * Fetch journey draft (flow_json) from GET /v1/journeys/{journey_id}/draft.
 * Use when loading the canvas from the backend draft.
 */
const journeyDraftRequestInFlight = new Map<
  string,
  Promise<StrategyFlowDocument>
>();

export function useGetJourneyDraft() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string): Promise<StrategyFlowDocument> => {
      const existingRequest = journeyDraftRequestInFlight.get(journeyId);
      if (existingRequest) {
        return existingRequest;
      }

      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const request = (async () => {
        const endpoint = `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/draft`;

        const response = await authFetch(endpoint, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          let errorMessage = `HTTP error ${response.status}`;
          try {
            const errorData = await response.json();
            errorMessage =
              errorData.detail || errorData.message || errorMessage;
          } catch {
            errorMessage = response.statusText || errorMessage;
          }
          throw new Error(errorMessage);
        }

        const data = (await response.json()) as JourneyDraftApiResponse;
        if (data?.draft_id) {
          useCanvasSessionStore.getState().setDraftId(data.draft_id);
        }
        syncJourneyDraftDirtyFromResponse(data);
        // Hydrate flow_name from persisted flow_metadata so the AMS workspace
        // shows on session resume without waiting for a fresh journey_source event.
        const flowNameFromMeta =
          data?.flow_metadata && typeof data.flow_metadata === "object"
            ? (data.flow_metadata as Record<string, unknown>).flow_name
            : undefined;
        if (typeof flowNameFromMeta === "string" && flowNameFromMeta) {
          useFlowKindStore.getState().setFlowName(flowNameFromMeta);
        }
        const raw = data?.flow_json ?? data;
        // Skip list-response flattening when flow_json already has hierarchical phases with subPhases
        const rawObj =
          raw != null && typeof raw === "object"
            ? (raw as Record<string, unknown>)
            : null;
        const hasHierarchicalPhases =
          Array.isArray(rawObj?.phases) &&
          (rawObj!.phases as Array<Record<string, unknown>>).some((p) =>
            Array.isArray(p?.subPhases),
          );
        const doc: StrategyFlowDocument =
          !hasHierarchicalPhases && isJourneyDetailsListResponse(raw)
            ? journeyDetailsApiResponseToStrategyFlowDocument(raw)
            : (raw as unknown as StrategyFlowDocument);
        const normalized = normalizeStrategyFlowDocument(doc);
        const withDefaultStatuses =
          applyDefaultStepStatusesForDraft(normalized);
        return withDefaultStatuses;
      })();

      journeyDraftRequestInFlight.set(journeyId, request);
      try {
        return await request;
      } finally {
        journeyDraftRequestInFlight.delete(journeyId);
      }
    },
    [user],
  );
}

/** A persisted canvas MCP UI item returned by GET /v1/visualization/canvas/{journey_id}. */
export interface CanvasMcpUiItem {
  visualization_id: string;
  step_id: string | null;
  ui: Record<string, unknown>;
  raw_output: Record<string, unknown> | null;
  created_at: string | null;
}

/**
 * Fetch all persisted ``mcp-ui`` canvas views for a journey, oldest first.
 * Used by the AMS workspace to hydrate ``useCanvasStore`` on session resume.
 */
export async function fetchCanvasMcpUiForJourney(
  journeyId: string,
): Promise<CanvasMcpUiItem[]> {
  const token = getAccessToken();
  const endpoint = `${API_BASE_URL}/v1/visualization/canvas/${encodeURIComponent(journeyId)}`;
  const response = await authFetch(endpoint, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token ?? ""}`,
    },
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch canvas mcp-ui: HTTP ${response.status}`);
  }
  const data = (await response.json()) as { items?: CanvasMcpUiItem[] };
  return Array.isArray(data?.items) ? data.items : [];
}

/**
 * Fetch journey and load into canvas: calls GET /v1/journeys/{journeyId}/draft.
 * journeyId comes from the trigger, e.g. triggerJourneyEvent({ type: 'journey_created', journeyId: '1b6931e3-ad07-4298-aa19-4cf25845f117' }).
 */
export function useGetJourneyDetails() {
  const getJourneyDraft = useGetJourneyDraft();
  return async (
    journeyId: string,
    _projectId?: string,
  ): Promise<StrategyFlowDocument> => {
    return getJourneyDraft(journeyId);
  };
}

export interface JourneyExecutionTimingResponse {
  journey_id: string;
  status?: string | null;
  source_type?: string | null;
  execution_source?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  execution_started_at?: string | null;
  execution_ended_at?: string | null;
  time_elapsed?: number | null;
  step_execution?: Array<{
    step_id: string;
    status?: string | null;
    execution_started_at?: string | null;
    execution_ended_at?: string | null;
    updated_at?: string | null;
    time_elapsed?: number | null;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

/**
 * Fetch journey-level execution timing from GET /v1/journeys/{journey_id}.
 * Used by JourneyElapsedTimer for live/completed duration rendering.
 */
export function useGetJourneyExecutionTiming() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string): Promise<JourneyExecutionTimingResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as JourneyExecutionTimingResponse;
    },
    [user],
  );
}

/** POST /v1/journeys/{journey_id}/stream/reconnect */
export async function reconnectJourneyStream(
  journeyId: string,
  source: "canvas" | "chat_panel",
  signal?: AbortSignal,
): Promise<Response> {
  return authFetch(
    `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/stream/reconnect`,
    {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({ source }),
      signal,
    },
  );
}

export function useReconnectJourneyStream() {
  const { user } = useAuth();
  return useCallback(
    (
      journeyId: string,
      source: "canvas" | "chat_panel",
      signal?: AbortSignal,
    ) => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return reconnectJourneyStream(journeyId, source, signal);
    },
    [user],
  );
}

/** Request body for PUT /v1/journeys/{journey_id}/draft */
export interface UpdateJourneyDraftRequest {
  flow_json: Record<string, unknown>;
  flow_metadata?: Record<string, unknown>;
  model: string;
}

/** Response shape from PUT /v1/journeys/{journey_id}/draft when returning JSON (legacy). */
export type UpdateJourneyDraftResponse = JourneyDraftApiResponse;

/** Options for draft update when consuming stream response. */
export interface UpdateJourneyDraftStreamHandlers {
  processSSEMessage: (event: SSEMessage) => void;
  startUploadStream: () => void;
  clearUploadStreaming: () => void;
  failUploadStream: () => void;
}

async function consumeDraftPutStream(
  response: Response,
  handlers: UpdateJourneyDraftStreamHandlers,
): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) {
    handlers.clearUploadStreaming();
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let didFail = false;

  handlers.startUploadStream();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.trim() || !line.startsWith("data: ")) continue;
        if (line.trim() === "data: [DONE]") break;

        try {
          const jsonStr = line.slice(6);
          const data = JSON.parse(jsonStr) as SSEMessage;

          if (
            data.type === "stream_end" ||
            (data as { type: string }).type === "strem_end"
          )
            break;
          if (data.type === "error") {
            didFail = true;
            handlers.failUploadStream();
            return;
          }

          handlers.processSSEMessage(data);
        } catch {
          // skip parse errors
        }
      }
    }
  } catch {
    didFail = true;
    handlers.failUploadStream();
    return;
  } finally {
    if (!didFail) handlers.clearUploadStreaming();
  }
}

/**
 * Update journey draft via PUT /v1/journeys/{journey_id}/draft.
 * Backend returns text/event-stream; stream is fed to chat panel when handlers are provided.
 * After PUT succeeds, calls GET /draft and updates the strategy flow store with the server response.
 */
export function useUpdateJourneyDraft() {
  const { user } = useAuth();
  const getJourneyDraft = useGetJourneyDraft();
  const setDocument = useStrategyFlowStore((s) => s.setDocument);

  return async (
    journeyId: string,
    flowJson: Record<string, unknown>,
    flowMetadata?: Record<string, unknown>,
    streamHandlers?: UpdateJourneyDraftStreamHandlers,
    model?: string,
  ): Promise<void> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const body: UpdateJourneyDraftRequest = {
      flow_json: flowJson,
      flow_metadata: flowMetadata ?? {},
      model: resolveChatModelForSession(
        useCanvasSessionStore.getState().chatId,
        model,
      ),
    };

    const response = await authFetch(
      `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/draft`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      if (streamHandlers) streamHandlers.failUploadStream();
      throw new Error(errorMessage);
    }

    const contentType = response.headers.get("content-type") ?? "";
    const isStream =
      contentType.includes("text/event-stream") ||
      contentType.includes("application/stream");

    if (isStream && streamHandlers) {
      await consumeDraftPutStream(response, streamHandlers);
    } else if (isStream && !streamHandlers) {
      // Drain stream when no handlers to close connection
      const reader = response.body?.getReader();
      if (reader) {
        while (true) {
          const { done } = await reader.read();
          if (done) break;
        }
      }
    }

    // Refetch draft from server and update store (e.g. for newly assigned step IDs)
    try {
      const doc = await getJourneyDraft(journeyId);
      setDocument(doc);
    } catch (err) {
      console.warn(
        "[useUpdateJourneyDraft] Failed to refetch draft after PUT:",
        err,
      );
    }
  };
}

// ============================================================================
// JOURNEY VERSIONS API (GET /v1/journeys/{journeyId}/versions)
// ============================================================================

/** Single version entry returned by GET /v1/journeys/{journeyId}/versions */
export interface JourneyVersionItem {
  journey_version_id: string;
  journey_id: string;
  version_seq: number;
  snapshot_json?: Record<string, unknown> | null;
  parent_version_id?: string | null;
  created_by?: string | null;
  created_at: string;
  label?: string | null;
  anchor_msg_seq?: number | null;
  /** Whether this version has uncommitted draft messages (backend field — pending). */
  has_draft?: boolean;
  [key: string]: unknown;
}

export interface JourneyVersionsResponse {
  versions: JourneyVersionItem[];
}

/**
 * Minimal representation of a Journey entity as returned by GET /v1/journeys/{journey_id}.
 * Only the fields relevant to versioning are declared; the rest are allowed via index signature.
 */
export interface JourneyEntityResponse {
  journey_id: string;
  active_version_id?: string | null;
  active_version_label?: string | null;
  [key: string]: unknown;
}

/**
 * Fetch a journey entity by ID.
 * GET /v1/journeys/{journeyId}
 * Used during session resume to read active_version_id (Phase 11).
 */
export function useGetJourneyById() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string): Promise<JourneyEntityResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return response.json() as Promise<JourneyEntityResponse>;
    },
    [user],
  );
}

/**
 * Fetch all versions for a journey.
 * GET /v1/journeys/{journeyId}/versions
 */
export function useGetJourneyVersions() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string): Promise<JourneyVersionsResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/versions`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const raw: unknown = await response.json();
      // API may return an array directly or wrapped in { versions: [...] }
      const data: JourneyVersionsResponse = Array.isArray(raw)
        ? { versions: raw as JourneyVersionItem[] }
        : (raw as JourneyVersionsResponse);
      return data;
    },
    [user],
  );
}

/** Request body for POST /v1/journeys/{journeyId}/versions */
export interface CreateJourneyVersionRequest {
  draft_id?: string;
  label?: string | null;
  source_version_id?: string | null;
}

/**
 * Create a new version for a journey.
 * POST /v1/journeys/{journeyId}/versions
 */
export function useCreateJourneyVersion() {
  const { user } = useAuth();

  return useCallback(
    async (
      journeyId: string,
      body?: CreateJourneyVersionRequest,
    ): Promise<JourneyVersionItem> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/versions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body ?? {}),
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: JourneyVersionItem = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Fetch a single journey version by version ID.
 * GET /v1/journeys/{journeyId}/versions/{versionId}
 */
export function useGetJourneyVersion() {
  const { user } = useAuth();

  return useCallback(
    async (
      journeyId: string,
      versionId: string,
    ): Promise<JourneyVersionItem> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: JourneyVersionItem = await response.json();
      return data;
    },
    [user],
  );
}

/** Optional flags for version-scoped history/draft query-param GETs. */
export interface VersionScopedFetchOptions {
  /** When true, appends view=true (peek / read-only View mode). */
  view?: boolean;
}

/**
 * Fetch reconstructed history for a version via query params.
 * GET /v1/chat-sessions/{chatId}/history?version_id={versionId}[&view=true]
 * Returns the same ConversationHistoryResponse shape as useGetChatSessionHistory.
 */
export function useGetVersionHistory() {
  const { user } = useAuth();

  return useCallback(
    async (
      chatId: string,
      versionId: string,
      options?: VersionScopedFetchOptions,
    ): Promise<ChatSessionHistoryResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const url = new URL(
        `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}/history`,
      );
      url.searchParams.set("version_id", versionId);
      if (options?.view) {
        url.searchParams.set("view", "true");
      }

      const response = await authFetch(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: ChatSessionHistoryResponse = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Fetch the draft snapshot pinned to a version via query params.
 * GET /v1/journeys/{journeyId}/draft?version_id={versionId}[&view=true]
 */
export function useGetVersionDraft() {
  const { user } = useAuth();

  return useCallback(
    async (
      journeyId: string,
      versionId: string,
      options?: VersionScopedFetchOptions,
    ): Promise<JourneyDraftApiResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const url = new URL(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/draft`,
      );
      url.searchParams.set("version_id", versionId);
      if (options?.view) {
        url.searchParams.set("view", "true");
      }

      const response = await authFetch(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: JourneyDraftApiResponse = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Commit a version's draft messages into a new committed version.
 * POST /v1/journeys/{journeyId}/versions/{versionId}/commit
 */
export function useCommitVersionDraft() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string, versionId: string, label?: string | null): Promise<JourneyVersionItem> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}/commit`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: label != null ? JSON.stringify({ label }) : undefined,
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: JourneyVersionItem = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Discard a version's uncommitted draft changes.
 * DELETE /v1/journeys/{journeyId}/versions/{versionId}/discard
 */
export function useDiscardVersionChanges() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string, versionId: string): Promise<void> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}/discard`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
    },
    [user],
  );
}

/**
 * Set journey.active_version_id to the given version (persist version restore).
 * POST /v1/journeys/{journeyId}/versions/{versionId}/restore
 */
export function useRestoreActiveVersion() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string, versionId: string): Promise<void> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}/restore`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
    },
    [user],
  );
}

/**
 * Clear journey.active_version_id (revert to OC view on next load).
 * DELETE /v1/journeys/{journeyId}/versions/active
 */
export function useClearActiveVersion() {
  const { user } = useAuth();

  return useCallback(
    async (journeyId: string): Promise<void> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/versions/active`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok && response.status !== 204) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }
    },
    [user],
  );
}

// ============================================================================
// VISUALIZATION API (step_uuid → GET /v1/journeys/{journey_id}/visualization/{step_id})
// ============================================================================

/** Response shape from GET /v1/journeys/{journey_id}/visualization/{step_id} - single visualization object */
export interface VisualizationApiResponse {
  visualization_id: string;
  message_id?: string | null;
  journey_id?: string | null;
  step_id?: string | null;
  visualization_type: string;
  /** Version counter — incremented on each PUT /v1/visualization/{step_id} save */
  version?: number;
  /** Optional serialized Yjs document update (base64) for CRDT bootstrap. */
  yjs_state?: string | null;
  /** Optional audit metadata returned by newer collab-aware APIs. */
  last_modified_by?: string | null;
  last_modified_at?: string | null;
  edited_by?: string | null;
  data: Record<string, unknown>;
  raw_output: Record<string, unknown>;
  created_at: string;
  [key: string]: unknown;
}

export interface VisualizationEditPermissionResponse {
  step_id: string;
  can_edit: boolean;
  /** Edit mode returned by the can-edit API. Collab mode enables websocket flow. */
  edit_mode?: "collab" | "non-collab" | string;
  /** When true, the UI may show the Manage button. */
  can_manage?: boolean;
  /** Optional current persisted version for collaboration-aware clients. */
  version?: number;
  /** Optional serialized Yjs document update (base64) for CRDT bootstrap. */
  yjs_state?: string | null;
  /** Optional audit metadata returned by newer collab-aware APIs. */
  last_modified_by?: string | null;
  last_modified_at?: string | null;
  reason?: string | null;
  collaborators?: Array<{
    user_id?: string;
    user_name?: string;
    name?: string;
    collab_id?: string;
    collab_role?: string;
    collab_status?: string;
    [key: string]: unknown;
  }> | null;
}

/** Wrapper response from GET /v1/journeys/{journey_id}/visualization/{step_id} - list of visualizations (one per type) */
export interface VisualizationListApiResponse {
  visualizations: VisualizationApiResponse[];
}

/**
 * Fetch the markdown visualization for a step.
 * GET /v1/journeys/{journey_id}/visualization/{step_id}
 *
 * Authorization: enforced on the backend — caller must be the journey owner or an
 * accepted collaborator for the step.
 */
export function useGetMarkdownVisualizationByStepId() {
  return useCallback(
    async (stepId: string, journeyId: string): Promise<VisualizationApiResponse> => {
      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/visualization/${encodeURIComponent(stepId)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = (await response.json()) as
        | VisualizationApiResponse
        | VisualizationListApiResponse;

      // Backend returns a wrapper with list of visualizations (one per type).
      // Extract and return only the Markdown visualization.
      if ("visualizations" in data && Array.isArray(data.visualizations)) {
        const markdownVisualization = data.visualizations.find(
          (item) => item?.visualization_type === "markdown",
        );

        if (!markdownVisualization) {
          throw new Error("No markdown visualization found in response");
        }

        return markdownVisualization;
      }

      // Fallback for legacy single-object response (backward compatibility)
      return data as VisualizationApiResponse;
    },
    [],
  );
}

/**
 * Fetch ALL visualization types for a step in one call.
 * GET /v1/journeys/{journey_id}/visualization/{step_id}
 *
 * Returns the raw VisualizationListApiResponse so callers can check which
 * visualization types are present (e.g. both "markdown" and "source-code"
 * for reverse-engineering steps).
 */
export function useGetAllVisualizationsByStepId() {
  return useCallback(
    async (stepId: string, journeyId: string): Promise<VisualizationListApiResponse> => {
      const response = await authFetch(
        `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/visualization/${encodeURIComponent(stepId)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = (await response.json()) as
        | VisualizationApiResponse
        | VisualizationListApiResponse;

      // Normalise legacy single-object responses into the list wrapper shape.
      if ("visualizations" in data && Array.isArray(data.visualizations)) {
        return data as VisualizationListApiResponse;
      }
      return { visualizations: [data as VisualizationApiResponse] };
    },
    [],
  );
}

/* ── Invite step collaborators ── */

export interface CollabInvitee {
  /** User ID of the person to invite. */
  user_id: string;
  /** Role granted to the invitee. Defaults to "viewer". */
  collab_role?: string;
}

export interface CollabInviteResult {
  collab_id?: string | null;
  user_id: string;
  collab_role: string;
  /** "invited" | "already_invited" | "error" */
  collab_status: string;
  detail?: string | null;
}

export interface CollabInviteResponse {
  step_id: string;
  journey_id?: string | null;
  project_id?: string | null;
  invitees: CollabInviteResult[];
}

export interface CollabInviteDecisionRequest {
  response: "accept" | "decline";
}

export interface CollabInviteDecisionResponse {
  collab_id: string;
  step_id?: string | null;
  journey_id?: string | null;
  project_id?: string | null;
  user_id: string;
  collab_status: string;
  message: string;
}

export interface CollabRevokeResponse {
  collab_id: string;
  step_id?: string | null;
  journey_id?: string | null;
  project_id?: string | null;
  user_id: string;
  collab_status: string;
  chat_sessions_removed: number;
  message: string;
}

/** Response from POST /v1/visualization/{step_id}/collab/{collab_id}/leave */
export type CollabLeaveResponse = CollabRevokeResponse;

/**
 * Invite one or more users as collaborators for a step visualization.
 * POST /v1/visualization/{step_id}/collab/invite
 *
 * Body: { invitees: [{ user_id, collab_role? }] }
 * Response: { step_id, results: [{ user_id, collab_role, status, detail }] }
 *
 * - "invited"         → user successfully added as collaborator.
 * - "already_invited" → user was already a collaborator (not an error).
 * - "error"           → unexpected failure for that specific user.
 *
 * Authorization: the caller must be the journey owner or an existing collaborator.
 */
export function useInviteStepCollaborators() {
  return useCallback(
    async (
      stepId: string,
      invitees: CollabInvitee[],
    ): Promise<CollabInviteResponse> => {
      const response = await authFetch(
        `${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}/collab/invite`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            invitees: invitees.map((i) => ({
              user_id: i.user_id,
              collab_role: i.collab_role ?? "viewer",
            })),
          }),
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage =
            errorData.detail?.message ||
            errorData.detail ||
            errorData.message ||
            errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as CollabInviteResponse;
    },
    [],
  );
}

/**
 * Respond to an existing collaboration invite.
 * POST /v1/visualization/{step_id}/collab/{collab_id}/invite/response
 */
export function useRespondToCollabInvite() {
  return useCallback(
    async (
      stepId: string,
      collabId: string,
      responseValue: CollabInviteDecisionRequest["response"],
    ): Promise<CollabInviteDecisionResponse> => {
      const response = await authFetch(
        `${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}/collab/${encodeURIComponent(collabId)}/invite/response`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ response: responseValue }),
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage =
            errorData.detail?.message ||
            errorData.detail ||
            errorData.message ||
            errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as CollabInviteDecisionResponse;
    },
    [],
  );
}

/**
 * Revoke a collaborator's access to a step visualization.
 * DELETE /v1/visualization/{step_id}/collab/{collab_id}
 */
export function useRevokeStepCollaborator() {
  return useCallback(
    async (
      stepId: string,
      collabId: string,
    ): Promise<CollabRevokeResponse> => {
      const response = await authFetch(
        `${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}/collab/${encodeURIComponent(collabId)}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          if (typeof errorData.detail === "string") {
            errorMessage = errorData.detail;
          } else if (
            errorData.detail &&
            typeof errorData.detail === "object" &&
            typeof errorData.detail.message === "string"
          ) {
            errorMessage = errorData.detail.message;
          } else if (typeof errorData.message === "string") {
            errorMessage = errorData.message;
          }
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as CollabRevokeResponse;
    },
    [],
  );
}

/**
 * Voluntarily leave a step collaboration.
 * POST /v1/visualization/{step_id}/collab/{collab_id}/leave
 */
export function useLeaveStepCollaborator() {
  return useCallback(
    async (
      stepId: string,
      collabId: string,
    ): Promise<CollabLeaveResponse> => {
      const response = await authFetch(
        `${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}/collab/${encodeURIComponent(collabId)}/leave`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          if (typeof errorData.detail === "string") {
            errorMessage = errorData.detail;
          } else if (
            errorData.detail &&
            typeof errorData.detail === "object" &&
            typeof errorData.detail.message === "string"
          ) {
            errorMessage = errorData.detail.message;
          } else if (typeof errorData.message === "string") {
            errorMessage = errorData.message;
          }
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as CollabLeaveResponse;
    },
    [],
  );
}

export function useCanEditVisualization() {
  const { user } = useAuth();

  return useCallback(
    async (stepId: string): Promise<VisualizationEditPermissionResponse> => {
      const response = await authFetch(
        `${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}/can-edit`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as VisualizationEditPermissionResponse;
    },
    [user],
  );
}

export interface SaveVisualizationRequest {
  content: string;
  version: number;
  journey_id?: string | null;
  message_id?: string | null;
  doc_state?: string | null;
  final_submit?: boolean;
}

export interface SaveVisualizationResponse {
  visualization_id: string;
  step_id: string;
  version?: number;
  edited_by?: string | null;
  created_at: string;
}

export function useSaveVisualization() {
  const { user } = useAuth();

  return useCallback(
    async (
      stepId: string,
      payload: SaveVisualizationRequest,
    ): Promise<SaveVisualizationResponse> => {
      const requestBody: Record<string, unknown> = {
        content: payload.content,
        version: payload.version,
        journey_id: payload.journey_id ?? null,
        message_id: payload.message_id ?? null,
        doc_state: payload.doc_state ?? null,
      };

      if (payload.final_submit === true) {
        requestBody.final_submit = true;
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(requestBody),
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as SaveVisualizationResponse;
    },
    [user],
  );
}

// ============================================================================
// JOURNEY TEMPLATES API
// ============================================================================

export interface JourneyTemplateItem {
  template_id: string;
  title?: string;
  template_name?: string;
  template_prompt?: string;
  template_description?: string;
  mode?: "ask" | "agent";
  template_type?: "journey" | "prompt";
  role: string[];
  visibility?: string;
  status?: string;
  version?: number | null;
  buyer_persona: Array<{
    group: string;
    cxo_level: string[];
    vp_level: string[];
  }>;
  industry: string[];
  chat_id?: string;
  new_journey_id?: string;
  source_journey_id?: string;
  source_type?: string | null;
  source_chat_id?: string;
  creator_id?: string | null;
  creator_name?: string;
  approver_id?: string | null;
  created_at?: string;
  approver_name?: string;
  approver_comments?: string;
  approved_journey_version_id?: string | null;
  pending_journey_version_id?: string | null;
  em_version_no?: number | null;
}

export interface JourneyTemplatesResponse {
  items: JourneyTemplateItem[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  applied_filters?: Record<string, unknown>;
}

export interface FetchJourneyTemplatesParams {
  templateType?: "journey" | "prompt";
  myTemplates?: boolean;
  page?: number;
  pageSize?: number;
  roles?: string[];
  industries?: string[];
  buyerPersonaGroup?: string;
  buyerPersonaGroups?: string[];
  cxoLevel?: string | string[];
  vpLevel?: string | string[];
  description?: string;
}

export interface JourneyTemplateDetailsResponse {
  template_id: string;
  template_name?: string;
  template_description?: string;
  template_status?: string;
  visibility?: string;
  template_type?: string;
  mode?: string;
  role?: string[];
  buyer_persona?: Array<Record<string, unknown>>;
  industry?: string[];
  tags?: string[];
  ticket_type?: string[];
  tower?: string[];
  sub_type?: string[];
  tech_cluster?: string[];
  compliance?: string[];
  environment?: string[];
  support_tier?: string[];
  criticality?: string[];
  geography?: string[];
  autonomy_gate?: string[];
  creator_id?: string | null;
  creator_name?: string | null;
  approver_id?: string | null;
  approver_name?: string | null;
  approver_comments?: string | null;
  approved_journey_version_id?: string | null;
  pending_journey_version_id?: string | null;
  source_journey_id?: string | null;
  source_type?: string | null;
  chat_id?: string | null;
  journey_id?: string | null;
  /** Immutable flow snapshot for the currently approved template version. */
  approved_flow_json?: Record<string, unknown> | null;
  /** Immutable flow snapshot currently submitted for template approval. */
  pending_flow_json?: Record<string, unknown> | null;
  flow_json?: Record<string, unknown>;
  execution_payload?: Record<string, unknown>;
  type?: string | null;
  has_unsubmitted_journey_changes?: boolean;
  chat_session_type?: string | null;
  created_at?: string | null;
  version?: number | null;
  em_version_no?: number | null;
}

export interface PromptLibraryBuyerPersona {
  group: string;
  cxo_level?: string[];
  vp_level?: string[];
}

export interface PromptLibraryItem {
  prompt_template_id: string;
  prompt_key: string;
  template_title: string;
  template_description: string;
  template_prompt: string;
  language: string;
  mode: string;
  role: string[];
  buyer_persona: PromptLibraryBuyerPersona[];
  industry: string[];
}

export interface PromptListResponse {
  items: PromptLibraryItem[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface FetchPromptsParams {
  page?: number;
  pageSize?: number;
  locale?: string;
  roles?: string[];
  industries?: string[];
  buyerPersonaGroups?: string[];
  cxoLevel?: string | string[];
  vpLevel?: string | string[];
  search?: string;
}

export async function getJourneyTemplateDetails(
  templateId: string,
): Promise<JourneyTemplateDetailsResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${encodeURIComponent(templateId)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Accept-Language": "en",
      },
    },
  );

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    const message =
      typeof body?.detail === "string"
        ? body.detail
        : `Failed to load template details (HTTP ${response.status})`;
    throw new Error(message);
  }

  return response.json() as Promise<JourneyTemplateDetailsResponse>;
}

export function useGetJourneyTemplateDetails() {
  const { user } = useAuth();

  return useCallback(
    async (templateId: string): Promise<JourneyTemplateDetailsResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return getJourneyTemplateDetails(templateId);
    },
    [user],
  );
}

export async function fetchPrompts(
  params?: FetchPromptsParams,
): Promise<PromptListResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const searchParams = new URLSearchParams();

  if (params?.page) {
    searchParams.set("page", params.page.toString());
  }
  if (params?.pageSize) {
    searchParams.set("page_size", params.pageSize.toString());
  }
  if (params?.roles && params.roles.length > 0) {
    params.roles.forEach((role) => searchParams.append("role", role));
  }
  if (params?.industries && params.industries.length > 0) {
    params.industries.forEach((industry) =>
      searchParams.append("industry", industry),
    );
  }
  if (params?.buyerPersonaGroups && params.buyerPersonaGroups.length > 0) {
    params.buyerPersonaGroups.forEach((group) =>
      searchParams.append("buyer_persona_group", group),
    );
  }

  const cxoLevels = params?.cxoLevel;
  if (Array.isArray(cxoLevels)) {
    cxoLevels.forEach((value) => searchParams.append("cxo_level", value));
  } else if (typeof cxoLevels === "string" && cxoLevels.trim().length > 0) {
    searchParams.append("cxo_level", cxoLevels.trim());
  }

  const vpLevels = params?.vpLevel;
  if (Array.isArray(vpLevels)) {
    vpLevels.forEach((value) => searchParams.append("vp_level", value));
  } else if (typeof vpLevels === "string" && vpLevels.trim().length > 0) {
    searchParams.append("vp_level", vpLevels.trim());
  }

  if (params?.search && params.search.trim().length > 0) {
    searchParams.set("search", params.search.trim());
  }

  const query = searchParams.toString();
  const localeHeader = params?.locale?.trim() || "en";
  const response = await authFetch(
    `${API_BASE_URL}/v1/journeys/template/static-prompts${query ? `?${query}` : ""}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Accept-Language": localeHeader,
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return response.json() as Promise<PromptListResponse>;
}

export async function fetchJourneyTemplates(
  params?: FetchJourneyTemplatesParams,
): Promise<JourneyTemplatesResponse> {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    // BFF auth: backend validates cookie-backed session.
  }

  const searchParams = new URLSearchParams();

  if (params?.page) {
    searchParams.set("page", params.page.toString());
  }
  if (params?.pageSize) {
    searchParams.set("page_size", params.pageSize.toString());
  }
  if (params?.templateType) {
    searchParams.set("template_type", params.templateType);
  }
  if (params?.myTemplates) {
    searchParams.set("my_templates", "true");
  }
  if (params?.roles && params.roles.length > 0) {
    params.roles.forEach((role) => searchParams.append("role", role));
  }
  if (params?.industries && params.industries.length > 0) {
    params.industries.forEach((industry) =>
      searchParams.append("industry", industry),
    );
  }
  if (params?.buyerPersonaGroups && params.buyerPersonaGroups.length > 0) {
    params.buyerPersonaGroups.forEach((group) =>
      searchParams.append("buyer_persona_group", group),
    );
  } else if (params?.buyerPersonaGroup) {
    searchParams.set("buyer_persona_group", params.buyerPersonaGroup);
  }
  const cxoLevels = params?.cxoLevel;
  if (Array.isArray(cxoLevels)) {
    cxoLevels.forEach((value) => searchParams.append("cxo_level", value));
  } else if (typeof cxoLevels === "string" && cxoLevels.trim().length > 0) {
    searchParams.append("cxo_level", cxoLevels.trim());
  }
  const vpLevels = params?.vpLevel;
  if (Array.isArray(vpLevels)) {
    vpLevels.forEach((value) => searchParams.append("vp_level", value));
  } else if (typeof vpLevels === "string" && vpLevels.trim().length > 0) {
    searchParams.append("vp_level", vpLevels.trim());
  }
  if (params?.description) {
    searchParams.set("description", params.description);
  }

  const query = searchParams.toString();

  const response = await authFetch(
    `${API_BASE_URL}/v1/template${query ? `?${query}` : ""}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Accept-Language": "en",
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as
    | JourneyTemplatesResponse
    | JourneyTemplateItem[];

  // Handle both paginated response { items: [...], page, page_size, total, total_pages }
  // and legacy array response
  if (Array.isArray(data)) {
    return {
      items: data,
      page: 1,
      page_size: data.length,
      total: data.length,
      total_pages: 1,
    };
  }

  // Normalize template fields if not present in response
  const items = (data.items ?? []).map((item) => ({
    ...item,
    template_type: item.template_type ?? params?.templateType,
    mode: item.mode ?? "agent",
  }));

  return {
    ...data,
    items,
  };
}

// ============================================================================
// JOURNEY DRAFT FROM TEMPLATE API
// ============================================================================

export interface CreateDraftFromTemplateRequest {
  template_id: string;
  chat_id: string;
  model: string;
}

/**
 * POST /v1/template/draft â€” Create a journey draft from a saved template.
 * Returns an SSE stream (same format as /stream).
 */
export function getDraftFromTemplateUrl(): string {
  return `${API_BASE_URL}/v1/template/draft`;
}

// ============================================================================
// LEGACY SESSION API (for backward compatibility)
// ============================================================================

export interface CreateSessionRequest {
  context: string;
}

export interface CreateSessionResponse {
  session_id: string;
}

/**
 * Hook to create session with auth context
 * POST /v1/chat/session
 */
export function useCreateSession() {
  const { user } = useAuth();

  return async (context: string): Promise<CreateSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const requestBody: CreateSessionRequest = {
      context,
    };

    const response = await authFetch(`${API_BASE_URL}/v1/chat/session`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const text = await response.text();
        if (text) {
          try {
            const errorData = JSON.parse(text) as Record<string, unknown>;
            const detail =
              errorData.detail ??
              errorData.message ??
              errorData.error ??
              (typeof errorData.details === "string"
                ? errorData.details
                : null);
            errorMessage = detail ? String(detail) : errorMessage;
            // For 500, append raw body in dev so you can see server error details
            if (
              response.status === 500 &&
              import.meta.env.DEV &&
              text.length < 500
            ) {
              errorMessage += ` â€” Server response: ${text}`;
            } else if (response.status === 500 && import.meta.env.DEV) {
              errorMessage += ` â€” Server response (first 500 chars): ${text.slice(0, 500)}`;
            }
          } catch {
            errorMessage += ` â€” ${text.slice(0, 200)}`;
          }
        }
      } catch {
        // ignore
      }
      throw new Error(errorMessage);
    }

    const data: CreateSessionResponse = await response.json();
    return data;
  };
}

// ============================================================================
// JOURNEY TEMPLATE API
// ============================================================================

export interface SaveJourneyTemplateRequest {
  draft_id: string;
  /** Immutable source journey version selected by the creator. */
  source_journey_version_id?: string | null;
  template_name: string;
  template_description: string;
  tags: string[];
  ticket_type?: string[] | null;
  tower?: string[] | null;
  sub_type?: string[] | null;
  tech_cluster?: string[] | null;
  compliance?: string[] | null;
  environment?: string[] | null;
  support_tier?: string[] | null;
  criticality?: string[] | null;
  geography?: string[] | null;
  autonomy_gate?: string[] | null;
  visibility: "private" | "public";
  approver_id?: string;
  approver_name?: string;
  template_type: string;
}

export interface SaveJourneyTemplateResponse {
  template_id: string;
  journey_id: string;
  project_id: string | null;
  project_name: string;
  execution_payload: Record<string, unknown>;
  flow_json: Record<string, unknown>;
}

// Generated by GitHub Copilot
export class DuplicateJourneyTemplateError extends Error {
  existingTemplateName: string;
  existingTemplateId?: string;

  constructor(
    existingTemplateName: string,
    message?: string,
    existingTemplateId?: string,
  ) {
    super(message ?? "A template for this journey already exists.");
    this.name = "DuplicateJourneyTemplateError";
    this.existingTemplateName = existingTemplateName;
    this.existingTemplateId = existingTemplateId;
  }
}

export async function saveJourneyTemplate(
  payload: SaveJourneyTemplateRequest,
): Promise<SaveJourneyTemplateResponse> {
  const response = await authFetch(`${API_BASE_URL}/v1/template/save`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  const responseBody = (await response.json().catch(() => null)) as {
    template_id?: string;
    detail?: unknown;
  } | null;

  if (!response.ok) {
    const detail = responseBody?.detail;
    let message: string | null = null;
    let duplicateTemplateName: string | null = null;
    let duplicateTemplateId: string | null = null;

    if (typeof detail === "string") {
      message = detail;
    } else if (Array.isArray(detail)) {
      message = detail
        .map((d) =>
          typeof d === "object" && d !== null && "msg" in d
            ? String((d as Record<string, unknown>).msg)
            : String(d),
        )
        .join("; ");
    } else if (detail && typeof detail === "object") {
      const detailObject = detail as Record<string, unknown>;
      if (typeof detailObject.message === "string") {
        message = detailObject.message;
      }
      if (typeof detailObject.existing_template_name === "string") {
        duplicateTemplateName = detailObject.existing_template_name;
      }
      if (typeof detailObject.existing_template_id === "string") {
        duplicateTemplateId = detailObject.existing_template_id;
      }
    }

    if (duplicateTemplateName) {
      throw new DuplicateJourneyTemplateError(
        duplicateTemplateName,
        message ||
          `Template \"${duplicateTemplateName}\" already exists for this journey.`,
        duplicateTemplateId ?? undefined,
      );
    }

    throw new Error(
      message || `Failed to publish template (HTTP ${response.status})`,
    );
  }

  return responseBody as unknown as SaveJourneyTemplateResponse;
}

export interface TemplateDuplicateCheckTagsPayload {
  ticket_type: string[];
  tower: string[];
  sub_type: string[];
  tech_cluster: string[];
  compliance: string[];
  environment: string[];
  support_tier: string[];
  criticality: string[];
  geography: string[];
  autonomy_gate: string[];
}

export interface TemplateDuplicateCheckPayload {
  template: {
    template_name: string;
    template_description: string;
    tags: TemplateDuplicateCheckTagsPayload;
  };
}

export interface TemplateDuplicateCheckResult {
  em_template_id?: string;
  template_name?: string;
  duplicate_found?: boolean;
  threshold?: number;
  scoring_mode?: string;
  candidates?: Array<{
    rank?: number;
    similarity_score?: number;
    version_id?: string;
    template_id?: string;
    em_template_id?: string;
    template_name?: string;
    version?: number;
    status?: string;
    scoring_source?: string;
  }>;
  metadata?: {
    templates_checked?: number;
    latency_ms?: number;
  };
  available?: boolean;
  reason?: string;
}

export async function checkTemplateDuplicate(
  payload: TemplateDuplicateCheckPayload,
): Promise<TemplateDuplicateCheckResult> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/duplicate-check`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) {
    const responseBody = await response.json().catch(() => null);
    const detail = responseBody?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : `Unable to check for duplicate templates (HTTP ${response.status}).`;
    throw new Error(message);
  }
  return response.json() as Promise<TemplateDuplicateCheckResult>;
}

export async function republishJourneyTemplate(
  currTemplateId: string,
): Promise<SaveJourneyTemplateResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${currTemplateId}/publish-for-review`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    },
  );

  const responseBody = (await response.json().catch(() => null)) as {
    template_id?: string;
    detail?: unknown;
  } | null;

  if (!response.ok) {
    const detail = responseBody?.detail;
    let message: string | null = null;
    let duplicateTemplateName: string | null = null;
    let duplicateTemplateId: string | null = null;

    if (typeof detail === "string") {
      message = detail;
    } else if (Array.isArray(detail)) {
      message = detail
        .map((d) =>
          typeof d === "object" && d !== null && "msg" in d
            ? String((d as Record<string, unknown>).msg)
            : String(d),
        )
        .join("; ");
    } else if (detail && typeof detail === "object") {
      const detailObject = detail as Record<string, unknown>;
      if (typeof detailObject.message === "string") {
        message = detailObject.message;
      }
      if (typeof detailObject.existing_template_name === "string") {
        duplicateTemplateName = detailObject.existing_template_name;
      }
      if (typeof detailObject.existing_template_id === "string") {
        duplicateTemplateId = detailObject.existing_template_id;
      }
    }

    if (duplicateTemplateName) {
      throw new DuplicateJourneyTemplateError(
        duplicateTemplateName,
        message ||
          `Template \"${duplicateTemplateName}\" already exists for this journey.`,
        duplicateTemplateId ?? undefined,
      );
    }

    throw new Error(
      message || `Failed to publish template (HTTP ${response.status})`,
    );
  }

  return responseBody as unknown as SaveJourneyTemplateResponse;
}

export interface CancelTemplateReviewResponse {
  template_id: string;
  status: "published" | "rejected";
}

export async function cancelTemplateReview(
  templateId: string,
): Promise<CancelTemplateReviewResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${templateId}/cancel-review`,
    { method: "POST", headers: { Accept: "application/json" } },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    const detail = body?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : `Failed to cancel review (HTTP ${response.status})`;
    throw new Error(message);
  }

  return (await response.json()) as CancelTemplateReviewResponse;
}

export function useCancelTemplateReview() {
  const { user } = useAuth();

  return useCallback(
    async (templateId: string): Promise<CancelTemplateReviewResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return cancelTemplateReview(templateId);
    },
    [user],
  );
}

export interface PublishTemplateForReviewRequest {
  approver_id?: string;
  approver_name?: string;
}

export async function publishTemplateForReview(
  templateId: string,
  payload?: PublishTemplateForReviewRequest,
): Promise<ApproveJourneyTemplateResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${templateId}/publish-for-review`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload ?? {}),
    },
  );

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    const message =
      typeof body?.detail === "string"
        ? body.detail
        : `Failed to re-enable template (HTTP ${response.status})`;
    throw new Error(message);
  }

  return response.json() as Promise<ApproveJourneyTemplateResponse>;
}

export function usePublishTemplateForReview() {
  const { user } = useAuth();

  return useCallback(
    async (
      templateId: string,
      payload?: PublishTemplateForReviewRequest,
    ): Promise<ApproveJourneyTemplateResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return publishTemplateForReview(templateId, payload);
    },
    [user],
  );
}

export interface ApproveJourneyTemplateRequest {
  comment?: string;
}

export interface ApproveJourneyTemplateResponse {
  template_id: string;
  status: string;
  approved_journey_version_id?: string | null;
  pending_journey_version_id?: string | null;
  approver_comments?: string;
}

export async function approveJourneyTemplate(
  templateId: string,
  payload?: ApproveJourneyTemplateRequest,
): Promise<ApproveJourneyTemplateResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${templateId}/approve`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload ?? {}),
    },
  );

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    const message =
      typeof body?.detail === "string"
        ? body.detail
        : `Failed to approve template (HTTP ${response.status})`;
    throw new Error(message);
  }

  return response.json() as Promise<ApproveJourneyTemplateResponse>;
}

export interface DenyJourneyTemplateRequest {
  comment: string;
}

export async function denyJourneyTemplate(
  templateId: string,
  payload: DenyJourneyTemplateRequest,
): Promise<ApproveJourneyTemplateResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${templateId}/deny`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    const message =
      typeof body?.detail === "string"
        ? body.detail
        : `Failed to reject template (HTTP ${response.status})`;
    throw new Error(message);
  }

  return response.json() as Promise<ApproveJourneyTemplateResponse>;
}

export function useDenyJourneyTemplate() {
  const { user } = useAuth();

  return useCallback(
    async (
      templateId: string,
      payload: DenyJourneyTemplateRequest,
    ): Promise<ApproveJourneyTemplateResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return denyJourneyTemplate(templateId, payload);
    },
    [user],
  );
}

export function useApproveJourneyTemplate() {
  const { user } = useAuth();

  return useCallback(
    async (
      templateId: string,
      payload?: ApproveJourneyTemplateRequest,
    ): Promise<ApproveJourneyTemplateResponse> => {
      if (!user) {
        // BFF auth: backend validates cookie-backed session.
      }
      return approveJourneyTemplate(templateId, payload);
    },
    [user],
  );
}

export async function discardTemplate(templateId: string): Promise<void> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${templateId}/discard`,
    { method: "POST", headers: { Accept: "application/json" } },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    const detail = body?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : `Failed to discard template (HTTP ${response.status})`;
    throw new Error(message);
  }
}

export interface TemplateRemovalRequestResponse {
  template_id: string;
  status: string;
}

export async function requestTemplateRemoval(
  templateId: string,
  comment?: string,
): Promise<TemplateRemovalRequestResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/template/${templateId}/request-removal`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(comment ? { comment } : {}),
    },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    const detail = body?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : `Failed to request template removal (HTTP ${response.status})`;
    throw new Error(message);
  }

  return response.json() as Promise<TemplateRemovalRequestResponse>;
}

// ============================================================================
// AGENT PREVIEW API
// ============================================================================

/** Agent preview response â€“ same shape as VisualizationApiResponse for GET /v1/visualization/{step_id} */
export type AgentPreviewResponse = VisualizationApiResponse;

/**
 * Get agent preview HTML using the visualization endpoint GET /v1/visualization/{step_id}.
 * Returns the full response with data.visualization_output or data.html for the Preview component.
 */
export function useGetAgentPreview() {
  const getVisualizationByStepId = useGetVisualizationByStepId();

  return async (stepId?: string): Promise<AgentPreviewResponse> => {
    if (!stepId) {
      throw new Error("stepId is required to fetch visualization");
    }
    return getVisualizationByStepId(stepId);
  };
}

/**
 * Get agent preview Markdown using the visualization endpoint GET /v1/visualization/{step_id}.
 * Returns the full response with data.visualization_output or data.markdown for the Preview component.
 */
export function useGetAgentPreviewInMarkdown() {
  const getMarkdownVisualizationByStepId =
    useGetMarkdownVisualizationByStepId();

  return async (stepId?: string): Promise<AgentPreviewResponse> => {
    // console.log('useGetAgentPreviewInMarkdown called with stepId:', stepId);
    if (!stepId) {
      throw new Error("stepId is required to fetch visualization");
    }
    return getMarkdownVisualizationByStepId(stepId);
  };
}

/**
 * Get Marketplace agents using the endpoint GET /v1/marketplace/get-marketplace-agents.
 * Returns a list of agents available in the marketplace.
 */
export interface MarketplacePerformanceStat {
  label: string;
  value: string;
}

export interface MarketplaceIOItem {
  title: string;
  description: string;
  options: string[];
}

export interface MarketplaceAgentResponse {
  stepName: string;
  description: string;
  department: string;
  category: string;
  catalogPolicies: {
    metaData?: {
      summary?: string;
    };
  };
  categoryValue: string;
  about: string;
  capabilities: string[];
  useCases: string[];
  performanceStats: MarketplacePerformanceStat[];
  integrations: string[];
  provider: string;
  model: string;
  tag: string[];
  status: string;
  cost: string;
  Inputs: MarketplaceIOItem[];
  Outputs: MarketplaceIOItem[];
  /** When present, used for â€œnew in last 30 daysâ€ on the dashboard. */
  updated_at?: string | null;
  updatedAt?: string | null;
}

export interface GetMarketplaceAgentsResponse {
  result: MarketplaceAgentResponse[];
}

/**
 * Get Marketplace agents using the endpoint GET /v1/marketplace/get-marketplace-agents.
 * Returns a list of agents available in the marketplace.
 */
export function useGetMarketplaceAgents() {
  const { user } = useAuth();

  return useCallback(async (): Promise<GetMarketplaceAgentsResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(
      `${API_BASE_URL}/v1/marketplace/get-marketplace-agents`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: GetMarketplaceAgentsResponse = await response.json();
    return data;
  }, [user]);
}

// ============================================================================
// FAVORITES API
// ============================================================================

export interface FavoriteApiItem {
  id: string;
  entity_type: FavoriteEntityType;
  project_id: string | null;
  chat_session_id?: string | null;
  agent_id?: string | null;
  tool_id?: string | null;
  user_id: string;
  is_favorite: boolean;
  entity_created_at: string | null;
  entity_updated_at: string | null;
  favorite_created_at: string | null;
  title?: string | null;
  description?: string | null;
  client_name?: string | null;
  project_name?: string | null;
  agent_name?: string | null;
  tool_name?: string | null;
  rating?: string | null;
  price?: string | null;
}

export interface GetFavoritesEnvelopeResponse {
  result: FavoriteApiItem[];
}

export type GetFavoritesResponse = FavoriteApiItem[];

export type UnfavoritePayload =
  | {
      entity_type: "project";
      project_id: string;
      flag: false;
      chat_session_id?: never;
    }
  | {
      entity_type: "chat_session";
      chat_session_id: string;
      flag: false;
      project_id?: never;
    };

export type UnfavoriteResponse = Record<string, unknown> | null;

export function useGetFavorites() {
  const { user } = useAuth();

  return useCallback(async (): Promise<GetFavoritesResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      // BFF auth: backend validates cookie-backed session.
    }

    const response = await authFetch(`${API_BASE_URL}/v1/favorites`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: GetFavoritesResponse | GetFavoritesEnvelopeResponse =
      await response.json();

    // Handle both array response and envelope { result: [...] } response
    if (Array.isArray(data)) {
      return data;
    }
    return (data as GetFavoritesEnvelopeResponse).result ?? [];
  }, [user]);
}

/**
 * Remove an item from favorites.
 * PUT /v1/favorites
 *
 * Expected payload:
 * - entity_type
 * - project_id or chat_session_id (based on entity_type)
 * - flag: false
 */
export function useUnfavorite() {
  const { user } = useAuth();

  return useCallback(
    async (payload: UnfavoritePayload): Promise<UnfavoriteResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(`${API_BASE_URL}/v1/favorites`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      // Some successful mutation endpoints return 204 No Content.
      if (response.status === 204) {
        return null;
      }

      return (await response.json()) as UnfavoriteResponse;
    },
    [user],
  );
}

// ============================================================================
// AUDIT LOG API
// ============================================================================

export interface AuditLogEventData {
  message?: string;
  fields_audited?: Record<string, unknown>;
  [key: string]: unknown;
}

/** Single audit event from GET /v1/audit/events/{project_id} */
export interface AuditLogEvent {
  id: string;
  event_type: string;
  event_version: string;
  tenant_id: string;
  user_id: string | null;
  username: string | null;
  resource_type: string;
  resource_id: string;
  project_id: string | null;
  journey_id: string | null;
  step_id: string | null;
  event_data: AuditLogEventData;
  occurred_at: string;
  recorded_at: string;
  classification: string;
  trace_id: string | null;
  request_id: string | null;
}

export interface AuditLogListResponse {
  total: number;
  limit: number;
  offset: number;
  events: AuditLogEvent[];
}

export interface AuditLogGroupedEntry {
  message?: string;
  timestamp: string;
  username?: string | null;
}

export interface AuditLogGroupedResponse {
  project_id: string;
  audit_events: Record<string, AuditLogGroupedEntry[]>;
}

/** Response structure from GET /v1/audit/events/{project_id}. */
export type AuditLogResponse =
  | AuditLogListResponse
  | AuditLogEvent[]
  | AuditLogGroupedResponse;

export interface StepAuditLogAppliedFilters {
  query: string | null;
  sections: string[];
  actors: string[];
  activity_types: string[];
  start_date: string | null;
  end_date: string | null;
}

export interface StepAuditLogUser {
  user_id: string;
  username: string;
  active: boolean;
}

export interface StepAuditLogActor {
  type: string;
  actor_id: string | null;
  username: string | null;
  active: boolean | null;
  on_behalf_of: string | null;
}

export interface StepAuditLogEvent {
  event_id: string;
  summary: string;
  timestamp: string;
  event_type: string;
  sub_type: string;
  section: string | null;
  actor: StepAuditLogActor | null;
  content_link: string | null;
  content_metadata: Record<string, unknown> | null;
  trace: Record<string, unknown> | null;
}

export interface StepAuditLogResponse {
  project_id: string | null;
  journey_id: string | null;
  step_id: string;
  step_name: string | null;
  total: number;
  limit: number;
  offset: number;
  sort: string;
  applied_filters: StepAuditLogAppliedFilters;
  users: StepAuditLogUser[];
  events: StepAuditLogEvent[];
}

/**
 * Fetch audit log events for a project.
 * GET /v1/audit/events/{project_id}
 */
export function useGetAuditLog() {
  const { user } = useAuth();

  return useCallback(
    async (projectId: string): Promise<AuditLogResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      // const url = `${API_BASE_URL}/v1/audit/events/${encodeURIComponent(projectId)}`;
      const url = `${API_BASE_URL}/v1/projects/${encodeURIComponent(projectId)}/audit-events`;

      const response = await authFetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.detail || errorData.message || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: AuditLogResponse = await response.json();
      return data;
    },
    [user],
  );
}

/**
 * Fetch audit log events for a step.
 * GET /v1/steps/{step_id}/audit-events
 */
export function useGetStepAuditLog() {
  const { user } = useAuth();

  return useCallback(
    async (stepId: string): Promise<StepAuditLogResponse> => {
      const token = getAccessToken();
      if (!token || !user) {
        // BFF auth: backend validates cookie-backed session.
      }

      const response = await authFetch(
        `${API_BASE_URL}/v1/steps/${encodeURIComponent(stepId)}/audit-events`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData = (await response.json()) as Record<string, unknown>;
          const raw =
            errorData.detail ?? errorData.message ?? errorData.error ?? null;
          const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
          errorMessage = fromApi || errorMessage;
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data: StepAuditLogResponse = await response.json();
      return data;
    },
    [user],
  );
}

// ─── HITL ────────────────────────────────────────────────────────────────────

export type HitlUsecase = "art" | "ams";

export interface HitlResponsePayload {
  workflow_id?: string;
  request_id?: string;
  step_id?: string;
  /** Required for ART; omit or leave undefined for AMS (tool names are prompt-driven). */
  tool_name?: string;
  scenario?: string;
  decision?: string;
  comment?: string;
  /** Usecase tag — controls server-side validation. Defaults to "art" if omitted. */
  usecase?: HitlUsecase;
  [key: string]: unknown;
}

/**
 * POST /v1/hitl/response
 *
 * Sends a HITL decision/response to the BFF which forwards it to Integration Hub.
 * Pass a `file` to send as multipart (binary upload → MinIO presigned URL).
 * Omit `file` to send as JSON.
 *
 * For AMS workflows set `body.usecase = "ams"` — tool_name is then optional.
 */
export async function postHitlResponse(
  body: HitlResponsePayload,
  file?: File,
): Promise<void> {
  let requestInit: RequestInit;
  if (file) {
    const formData = new FormData();
    formData.append("payload", JSON.stringify(body));
    formData.append("file", file);
    requestInit = { method: "POST", body: formData };
  } else {
    requestInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    };
  }

  const res = await authFetch(`${API_BASE_URL}/v1/hitl/response`, requestInit);

  if (!res.ok) {
    let errorMessage = `HITL response failed: HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { detail?: string; message?: string };
      errorMessage = err.detail ?? err.message ?? errorMessage;
    } catch {
      errorMessage = res.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }
}

// ---------------------------------------------------------------------------
// Journey resume / backfill types and hooks
// ---------------------------------------------------------------------------

export interface IHJourneyStatusResponse {
  journey_id: string;
  status: string;
  current_step: string | null;
  steps_completed: number;
  steps_failed: number;
  steps_skipped: number;
  total_steps: number;
  awaiting_selection: boolean;
  awaiting_approval_for: string | null;
}

export interface BackfillCompletedStepsResponse {
  backfilled_steps: string[];
  remaining_steps: string[];
  ih_status: string;
}

export function useGetJourneyIHStatus() {
  return async (journeyId: string): Promise<IHJourneyStatusResponse> => {
    const res = await authFetch(
      `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/ih-status`,
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      },
    );

    if (!res.ok) {
      let errorMessage = `Failed to fetch IH journey status: HTTP ${res.status}`;
      try {
        const err = (await res.json()) as { detail?: string; message?: string };
        errorMessage = err.detail ?? err.message ?? errorMessage;
      } catch {
        errorMessage = res.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    return res.json() as Promise<IHJourneyStatusResponse>;
  };
}

export function useBackfillCompletedSteps() {
  return async (journeyId: string): Promise<BackfillCompletedStepsResponse> => {
    const res = await authFetch(
      `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/backfill-completed-steps`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      },
    );

    if (!res.ok) {
      let errorMessage = `Failed to backfill completed steps: HTTP ${res.status}`;
      try {
        const err = (await res.json()) as { detail?: string; message?: string };
        errorMessage = err.detail ?? err.message ?? errorMessage;
      } catch {
        errorMessage = res.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    return res.json() as Promise<BackfillCompletedStepsResponse>;
  };
}

// --- IH Journey Backfill ---
export async function backfillCompletedSteps(journeyId: string) {
  const token = getAccessToken();
  if (!token || !getCurrentUser()) {
    throw new Error("Not authenticated");
  }
  const response = await authFetch(
    `${API_BASE_URL}/v1/journeys/${journeyId}/backfill-completed-steps`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );
  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }
  return response.json();
}
