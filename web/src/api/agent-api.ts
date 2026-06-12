/**
 * Agent API client
 * Covers: build, status polling, list, sync execute, streaming chat, preview
 */

import { API_BASE_URL, authFetch } from "./auth-fetch";



export interface AgentTool {
  tool_id: string;
  tool_name: string;
}


export interface EnterpriseMemoryConfig {
  base_url: string;
  tenant_id: string;
  classification_context: string;
  language: string;
  similarity_percentage: number;
  chunk_limit: number;
  ingestion_ids: string[];
  em_token_audience: string;
}

export interface AgentKnowledgeFileMetadata {
  ingestion_id: string;
  filename?: string;
  content_type?: string;
  size_bytes?: number;
  object_path?: string;
  bucket?: string;
}

export interface AgentBuildPayload {
  name: string;
  description?: string;
  icon?: string;
  instructions?: string;
  instruction_template?: string;
  model: string;
  protocol: string;
  tools: AgentTool[];
  test_query: string;
  em_config?: EnterpriseMemoryConfig;
  knowledge_files_metadata?: AgentKnowledgeFileMetadata[];
  catalog_config?: Record<string, unknown>;
  // Agent identity (RIAI-6196)
  agent_type?: string;
  owner_id?: string;
  team?: string;
  permissions?: string[];
  expires_at?: string;
}

export interface AgentBuildResponse {
  agent_id: string;
  status: string;
  name: string;
  created_at: string;
}

export interface AgentStatusResponse {
  agent_id: string;
  status: "CREATING" | "PREPARING" | "PREPARED" | "NOT_PREPARED" | "FAILED" | "UPDATING" | "DELETING" | "PUBLISHED" | string;
  name: string;
  description?: string;
  icon?: string;
  model?: string;
  protocol?: string;
  instructions?: string;
  instruction_template?: string;
  build_id?: string;
  deploy_url?: string;
  runtime_config?: Record<string, unknown>;
  source_config?: {
    repo?: string;
    branch?: string;
    commit_sha?: string;
    github_url?: string;
    pushed_at?: string;
  };
  knowledge_files?: { ingestion_id?: string; filename?: string; content_type?: string; size_bytes?: number }[];
  test_result?: { query: string; response: string; passed: boolean };
  build_error?: string;
  catalog_config?: Record<string, unknown>;
  // Agent identity (RIAI-6196)
  public_id?: string;
  owner_id?: string;
  team?: string;
  agent_type?: string;
  permissions?: string[];
  expires_at?: string;
  lifecycle_status?: "active" | "suspended" | "decommissioned" | string;
  created_at: string;
  updated_at?: string;
}

export interface AgentExecuteResponse {
  agent_id: string;
  status: "success" | "failed";
  output: string;
  execution_time: number;
  error?: string;
}


export async function getEmConfig(): Promise<Omit<EnterpriseMemoryConfig, "ingestion_ids">> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/em-config`, {});
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json();
}


export interface AgentUpdatePayload {
  name?: string;
  description?: string;
  icon?: string;
  instructions?: string;
  instruction_template?: string;
  model?: string;
  protocol?: string;
  catalog_config?: Record<string, unknown>;
  knowledge_files?: AgentKnowledgeFileMetadata[];
  // Agent identity (RIAI-6196)
  agent_type?: string;
  team?: string;
  permissions?: string[];
  expires_at?: string;
}

export async function updateAgent(
  agentId: string,
  payload: AgentUpdatePayload,
): Promise<AgentStatusResponse> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentStatusResponse>;
}


export async function buildAgent(
  payload: AgentBuildPayload,
): Promise<AgentBuildResponse> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/build`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentBuildResponse>;
}

export async function rebuildAgent(agentId: string): Promise<AgentBuildResponse> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/rebuild`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentBuildResponse>;
}


export async function publishAgent(
  agentId: string,
): Promise<AgentStatusResponse> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/publish`, {
    method: "POST",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentStatusResponse>;
}


export async function getAgentStatus(
  agentId: string,
): Promise<AgentStatusResponse> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}`, {});
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentStatusResponse>;
}


export async function listAgents(): Promise<AgentStatusResponse[]> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents`, {});
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentStatusResponse[]>;
}


export async function deleteAgent(agentId: string): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
}

export async function executeAgent(
  agentId: string,
  message: string,
  sessionId?: string,
): Promise<AgentExecuteResponse> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, session_id: sessionId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentExecuteResponse>;
}


export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface StreamAgentChatOptions {
  a2aContextId?: string;
  onA2AContext?: (contextId: string) => void;
  history?: ChatHistoryMessage[];
}

/**
 * Stream a chat response from a deployed agent via SSE.
 * Pass `options.a2aContextId` to continue an A2A multi-turn conversation;
 * `options.onA2AContext` receives the contextId for the next turn.
 * Returns an AbortController so the caller can cancel.
 */
export function streamAgentChat(
  agentId: string,
  message: string,
  sessionId: string | undefined,
  onChunk: (text: string) => void,
  onDone: () => void,
  onError: (err: string) => void,
  options?: StreamAgentChatOptions,
): AbortController {
  const controller = new AbortController();

  (async () => {
    try {
      const body: Record<string, unknown> = { message, session_id: sessionId };
      if (options?.a2aContextId) {
        body.a2a_context_id = options.a2aContextId;
      }
      if (options?.history?.length) {
        body.history = options.history;
      }

      const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        onError(`HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") {
            onDone();
            return;
          }
          try {
            const data = JSON.parse(raw) as { type: string; content?: string; context_id?: string };
            if (data.type === "content" && data.content) onChunk(data.content);
            if (data.type === "error") onError(data.content ?? "Stream error");
            if (data.type === "a2a_context" && data.context_id && options?.onA2AContext) {
              options.onA2AContext(data.context_id);
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }
      onDone();
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        onError((err as Error).message);
      }
    }
  })();

  return controller;
}


/**
 * Ping the agent's Lambda URL to check if the container is warm.
 * Any HTTP response from the Lambda means it is ready to handle chat requests.
 * Returns {ready: true} when warm; {ready: false, reason} if still cold-starting.
 */
export async function pingAgentWarmup(agentId: string): Promise<{ ready: boolean; reason?: string }> {
  try {
    const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/warmup`, {});
    if (!res.ok) return { ready: false, reason: "http_error" };
    return res.json() as Promise<{ ready: boolean; reason?: string }>;
  } catch {
    return { ready: false, reason: "network_error" };
  }
}


export type BuildStatusEvent =
  | { type: "status"; status?: string; step?: string; message: string }
  | { type: "ready"; status: string; deploy_url?: string }
  | { type: "failed"; status: string; error: string }
  | { type: "heartbeat" };

/**
 * Opens an SSE stream to GET /v1/agents/{agentId}/build-stream.
 * Calls onEvent for each incoming event, onDone on terminal event, onError on failure.
 * Returns an AbortController so the caller can cancel early.
 */
export function streamBuildStatus(
  agentId: string,
  onEvent: (event: BuildStatusEvent) => void,
  onDone: () => void,
  onError: (err: string) => void,
): AbortController {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/build-stream`, {
        headers: {
          Accept: "text/event-stream",
        },
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        onError(`HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let receivedTerminal = false;

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          try {
            const event = JSON.parse(raw) as BuildStatusEvent;
            onEvent(event);
            if (event.type === "ready" || event.type === "failed") {
              receivedTerminal = true;
              onDone();
              return;
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }

      // Stream closed without a terminal event — signal error so the caller falls back to polling.
      if (!receivedTerminal && !controller.signal.aborted) {
        onError("Connection lost — build status unknown");
      } else {
        onDone();
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        onError((err as Error).message);
      }
    }
  })();

  return controller;
}

// ── Streaming preview (SSE) ───────────────────────────────────────────────────

export interface AgentPreviewMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Opens an SSE stream to POST /v1/agents/preview.
 * Uses agent instructions + selected model to power the preview chat.
 */
export function streamAgentPreview(
  message: string,
  model: string,
  instructions: string | undefined,
  history: AgentPreviewMessage[],
  onChunk: (text: string) => void,
  onDone: () => void,
  onError: (err: string) => void,
): AbortController {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/v1/agents/preview`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ message, model, instructions, history }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        onError(`HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") {
            onDone();
            return;
          }
          try {
            const data = JSON.parse(raw) as { type: string; content?: string };
            if (data.type === "content" && data.content) onChunk(data.content);
            if (data.type === "error") onError(data.content ?? "Stream error");
          } catch {
            // ignore malformed chunks
          }
        }
      }
      onDone();
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        onError((err as Error).message);
      }
    }
  })();

  return controller;
}

// ── Knowledge File Upload ─────────────────────────────────────────────────

export interface KnowledgeFileUploadResponse {
  file_name: string;
  ingestion_id: string;
  object_path: string;
  bucket: string;
  size: number;
  content_type: string;
  em_response: Record<string, unknown>;
}

export async function uploadKnowledgeFile(
  file: File,
): Promise<KnowledgeFileUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await authFetch(`${API_BASE_URL}/v1/agents/upload-knowledge-file`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<KnowledgeFileUploadResponse>;
}

// ── Agent identity lifecycle & credentials (RIAI-6196) ────────────────────────

async function postLifecycle(
  agentId: string,
  action: "suspend" | "reinstate" | "decommission",
  reason?: string,
): Promise<AgentStatusResponse> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentStatusResponse>;
}

export function suspendAgent(agentId: string, reason?: string): Promise<AgentStatusResponse> {
  return postLifecycle(agentId, "suspend", reason);
}

export function reinstateAgent(agentId: string, reason?: string): Promise<AgentStatusResponse> {
  return postLifecycle(agentId, "reinstate", reason);
}

export function decommissionAgent(agentId: string, reason?: string): Promise<AgentStatusResponse> {
  return postLifecycle(agentId, "decommission", reason);
}

export interface AgentCredential {
  cred_id: string;
  agent_id: string;
  key_prefix?: string;
  status: "active" | "revoked" | string;
  created_at: string;
  expires_at?: string;
  revoked_at?: string;
  revoke_reason?: string;
  // Present only in the response to issue/rotate — shown once, never retrievable.
  raw_key?: string;
  secret_id?: string;
}

export async function issueAgentCredential(
  agentId: string,
  ttlHours?: number,
): Promise<AgentCredential> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/credentials`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ttl_hours: ttlHours }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentCredential>;
}

export async function rotateAgentCredential(
  agentId: string,
  graceMinutes?: number,
): Promise<AgentCredential> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/credentials/rotate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grace_minutes: graceMinutes }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentCredential>;
}

export async function listAgentCredentials(agentId: string): Promise<AgentCredential[]> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/credentials`, {});
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<AgentCredential[]>;
}

export async function revokeAgentCredentials(
  agentId: string,
  reason?: string,
): Promise<{ agent_id: string; revoked_count: number }> {
  const res = await authFetch(`${API_BASE_URL}/v1/agents/${agentId}/credentials`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<{ agent_id: string; revoked_count: number }>;
}
