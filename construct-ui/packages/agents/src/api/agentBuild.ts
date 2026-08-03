/**
 * Agent build / rebuild / update / status stream / warmup — BFF cookie auth.
 * Mirrors web Simple builder Save & Finish pipeline.
 */

function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw =
    cfg.VITE_CANVAS_API_URL ??
    cfg.VITE_API_BASE_URL ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_CANVAS_API_URL : undefined) ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE_URL : undefined) ??
    '';
  return String(raw).replace(/\/$/, '');
}

async function readErrorDetail(response: Response, fallback: string): Promise<string> {
  const text = await response.text().catch(() => '');
  if (!text.trim()) return fallback;
  try {
    const err = JSON.parse(text) as { detail?: string };
    if (typeof err.detail === 'string' && err.detail.trim()) return err.detail;
  } catch {
    // not JSON
  }
  return text || fallback;
}

export type AgentKnowledgeFileMetadata = {
  ingestion_id: string;
  filename?: string;
  content_type?: string;
  size_bytes?: number;
  minio_bucket_name?: string;
  minio_object_path?: string;
  collection_id?: string;
};

export type AgentUserPayload = {
  name: string;
  user_id: string;
  permission: string;
  email?: string;
};

export type EnterpriseMemoryConfig = {
  base_url: string;
  tenant_id: string;
  classification_context: string;
  language: string;
  similarity_percentage: number;
  chunk_limit: number;
  ingestion_ids: string[];
  collection_id?: string;
  em_token_audience: string;
};

export type AgentBuildPayload = {
  /** When set, POST /build updates this agent in place instead of creating a new row. */
  agent_id?: string;
  name: string;
  description?: string;
  model: string;
  protocol: string;
  icon?: string;
  instructions?: string;
  instruction_template?: string;
  domain?: string;
  environment?: string;
  business_goal?: string;
  target_audience?: string;
  agent_pattern?: string;
  agent_users?: AgentUserPayload[];
  success_metrics?: string[];
  tone?: string;
  style?: string;
  tools: { tool_id: string; tool_name: string }[];
  test_query: string;
  em_config?: EnterpriseMemoryConfig;
  knowledge_files_metadata?: AgentKnowledgeFileMetadata[];
  catalog_config?: Record<string, unknown>;
};

export type AgentUpdatePayload = {
  name?: string;
  description?: string;
  icon?: string;
  instructions?: string;
  instruction_template?: string;
  model?: string;
  protocol?: string;
  domain?: string;
  environment?: string;
  business_goal?: string;
  target_audience?: string;
  agent_pattern?: string;
  agent_users?: AgentUserPayload[];
  success_metrics?: string[];
  tone?: string;
  style?: string;
  catalog_config?: Record<string, unknown>;
  knowledge_files?: AgentKnowledgeFileMetadata[];
};

export type AgentBuildResponse = {
  agent_id: string;
  status?: string;
  name?: string;
  created_at?: string;
};

export type AgentStatusResponse = {
  agent_id: string;
  status?: string;
  name?: string;
  description?: string;
  icon?: string;
  model?: string;
  protocol?: string;
  instructions?: string;
  instruction_template?: string;
  domain?: string;
  environment?: string;
  business_goal?: string;
  target_audience?: string;
  agent_pattern?: string;
  agent_users?: {
    name: string;
    user_id?: string;
    permission?: string;
    email?: string;
  }[];
  success_metrics?: string[];
  tone?: string;
  style?: string;
  deploy_url?: string;
  build_error?: string;
  knowledge_files?: AgentKnowledgeFileMetadata[];
  catalog_config?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
};

export type BuildStatusEvent =
  | { type: 'status'; status?: string; step?: string; message?: string }
  | { type: 'ready'; status: string; deploy_url?: string }
  | { type: 'failed'; status: string; error: string }
  | { type: 'heartbeat' };

export async function getEmConfig(): Promise<Omit<EnterpriseMemoryConfig, 'ingestion_ids'>> {
  const res = await fetch(`${getApiBaseUrl()}/v1/agents/em-config`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Accept-Language': 'en' },
  });
  if (!res.ok) {
    throw new Error(await readErrorDetail(res, `GET em-config failed: ${res.status}`));
  }
  return (await res.json()) as Omit<EnterpriseMemoryConfig, 'ingestion_ids'>;
}

export async function buildAgent(payload: AgentBuildPayload): Promise<AgentBuildResponse> {
  const res = await fetch(`${getApiBaseUrl()}/v1/agents/build`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await readErrorDetail(res, `POST /v1/agents/build failed: ${res.status}`));
  }
  return (await res.json()) as AgentBuildResponse;
}

export async function rebuildAgent(agentId: string): Promise<AgentBuildResponse> {
  const res = await fetch(
    `${getApiBaseUrl()}/v1/agents/${encodeURIComponent(agentId)}/rebuild`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Accept-Language': 'en',
      },
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorDetail(res, `POST rebuild failed: ${res.status}`));
  }
  return (await res.json()) as AgentBuildResponse;
}

export async function updateAgent(
  agentId: string,
  payload: AgentUpdatePayload,
): Promise<AgentStatusResponse> {
  const res = await fetch(`${getApiBaseUrl()}/v1/agents/${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await readErrorDetail(res, `PATCH agent failed: ${res.status}`));
  }
  return (await res.json()) as AgentStatusResponse;
}

export async function getAgentStatus(agentId: string): Promise<AgentStatusResponse> {
  const res = await fetch(`${getApiBaseUrl()}/v1/agents/${encodeURIComponent(agentId)}`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Accept-Language': 'en' },
  });
  if (!res.ok) {
    throw new Error(await readErrorDetail(res, `GET agent failed: ${res.status}`));
  }
  return (await res.json()) as AgentStatusResponse;
}

export async function publishAgent(agentId: string): Promise<AgentStatusResponse> {
  const res = await fetch(
    `${getApiBaseUrl()}/v1/agents/${encodeURIComponent(agentId)}/publish`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json', 'Accept-Language': 'en' },
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorDetail(res, `POST publish failed: ${res.status}`));
  }
  return (await res.json()) as AgentStatusResponse;
}

export async function pingAgentWarmup(
  agentId: string,
): Promise<{ ready: boolean; reason?: string }> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/v1/agents/${encodeURIComponent(agentId)}/warmup`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json', 'Accept-Language': 'en' },
      },
    );
    if (!res.ok) return { ready: false, reason: 'http_error' };
    return (await res.json()) as { ready: boolean; reason?: string };
  } catch {
    return { ready: false, reason: 'network_error' };
  }
}

/**
 * SSE GET /v1/agents/{id}/build-stream — returns AbortController.
 */
export function streamBuildStatus(
  agentId: string,
  onEvent: (event: BuildStatusEvent) => void,
  onDone: () => void,
  onError: (err: string) => void,
): AbortController {
  const controller = new AbortController();

  void (async () => {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/v1/agents/${encodeURIComponent(agentId)}/build-stream`,
        {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'text/event-stream', 'Accept-Language': 'en' },
          signal: controller.signal,
        },
      );

      if (!res.ok || !res.body) {
        onError(`HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedTerminal = false;

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          try {
            const event = JSON.parse(raw) as BuildStatusEvent;
            onEvent(event);
            if (event.type === 'ready' || event.type === 'failed') {
              receivedTerminal = true;
              onDone();
              return;
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }

      if (!receivedTerminal && !controller.signal.aborted) {
        onError('Connection lost — build status unknown');
      } else {
        onDone();
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        onError(err instanceof Error ? err.message : String(err));
      }
    }
  })();

  return controller;
}
