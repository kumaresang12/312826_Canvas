/**
 * Create agent — POST /v1/agents (multipart/form-data).
 *
 * Required fields: name, desc, icon, instruction, instruction_template, protocol, model
 * Optional (filled / auto fields): domain, environment, business_goal, target_audience,
 * agent_pattern, agent_users, success_metrics, tone, style,
 * kf_count, tools, knowledge_files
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

export type CreateAgentUser = {
  name: string;
  user_id: string;
  permission: string;
  email?: string;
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
  /** Extended metadata — same fields as POST /build (optional Form fields). */
  domain?: string;
  environment?: string;
  business_goal?: string;
  target_audience?: string;
  agent_pattern?: string;
  agent_users?: CreateAgentUser[];
  success_metrics?: string[];
  tone?: string;
  style?: string;
};

/** Response shape from POST /v1/agents (backend AgentResponse). */
export type CreateAgentResponse = {
  agent_id: string;
  tenant_id?: string;
  user_id?: string;
  name?: string;
  icon?: string | null;
  description?: string | null;
  domain?: string | null;
  environment?: string | null;
  business_goal?: string | null;
  target_audience?: string | null;
  agent_pattern?: string | null;
  agent_users?: unknown[] | null;
  success_metrics?: string[] | null;
  instructions?: string | null;
  instruction_template?: string | null;
  tone?: string | null;
  style?: string | null;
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

function appendOptional(form: FormData, key: string, value: string | undefined): void {
  if (value !== undefined && value.trim()) {
    form.append(key, value);
  }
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

  appendOptional(form, 'domain', payload.domain);
  appendOptional(form, 'environment', payload.environment);
  appendOptional(form, 'business_goal', payload.business_goal);
  appendOptional(form, 'target_audience', payload.target_audience);
  appendOptional(form, 'agent_pattern', payload.agent_pattern);
  appendOptional(form, 'tone', payload.tone);
  appendOptional(form, 'style', payload.style);

  if (payload.agent_users !== undefined) {
    form.append('agent_users', JSON.stringify(payload.agent_users));
  }
  if (payload.success_metrics !== undefined) {
    form.append('success_metrics', JSON.stringify(payload.success_metrics));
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
