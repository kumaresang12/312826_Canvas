/**
 * Create agent — POST /v1/agents (multipart/form-data).
 *
 * Required fields: name, desc, icon, instruction, instruction_template, protocol, model
 * Optional: kf_count, tools (JSON string), knowledge_files (File[])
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

export type CreateAgentTool = {
  tool_id: string;
  tool_name: string;
};

export type CreateAgentPayload = {
  name: string;
  /** Form field `desc` */
  desc: string;
  icon: string;
  /** Form field `instruction` */
  instruction: string;
  instruction_template: string;
  protocol: string;
  model: string;
  /** Number of knowledge files being uploaded (default 0). */
  kf_count?: number;
  /** JSON-encoded on the wire as form field `tools`. */
  tools?: CreateAgentTool[];
  /** Optional file uploads (repeated form field `knowledge_files`). */
  knowledge_files?: File[];
};

/** Response shape from POST /v1/agents (backend AgentResponse). */
export type CreateAgentResponse = {
  agent_id: string;
  tenant_id?: string;
  user_id?: string;
  name?: string;
  icon?: string | null;
  description?: string | null;
  instructions?: string | null;
  instruction_template?: string | null;
  protocol?: string | null;
  model?: string | null;
  knowledge_files?: unknown[];
  tools?: unknown[];
  collection_id?: string | null;
  collection_status?: string | null;
  status?: string;
  created_at?: string;
  updated_at?: string | null;
};

async function readErrorDetail(response: Response, fallback: string): Promise<string> {
  const text = await response.text().catch(() => '');
  if (!text.trim()) return fallback;
  try {
    const err = JSON.parse(text) as { detail?: string };
    if (typeof err.detail === 'string' && err.detail.trim()) return err.detail;
  } catch {
    // not JSON — use raw text
  }
  return text;
}

/**
 * Creates an agent via POST /v1/agents (multipart/form-data).
 */
export async function createAgent(payload: CreateAgentPayload): Promise<CreateAgentResponse> {
  const files = payload.knowledge_files ?? [];
  const kfCount = payload.kf_count ?? files.length;

  const form = new FormData();
  form.append('name', payload.name);
  form.append('desc', payload.desc);
  form.append('icon', payload.icon);
  form.append('instruction', payload.instruction);
  form.append('instruction_template', payload.instruction_template);
  form.append('protocol', payload.protocol);
  form.append('model', payload.model);
  form.append('kf_count', String(kfCount));

  if (payload.tools !== undefined) {
    form.append('tools', JSON.stringify(payload.tools));
  }

  for (const file of files) {
    form.append('knowledge_files', file);
  }

  const res = await fetch(`${getApiBaseUrl()}/v1/agents`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Accept-Language': 'en',
    },
    body: form,
  });

  if (!res.ok) {
    throw new Error(await readErrorDetail(res, `Failed to create agent (${res.status})`));
  }

  return (await res.json()) as CreateAgentResponse;
}
