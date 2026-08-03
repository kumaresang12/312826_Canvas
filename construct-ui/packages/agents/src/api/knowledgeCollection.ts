/**
 * Agent knowledge collection APIs — BFF cookie auth.
 *
 * POST /v1/agents/upload-knowledge-file (multipart/form-data)
 *   file        — required, repeat for multiple files
 *   agent_id    — required
 *   agent_name  — optional
 *   policy_ids  — optional JSON array string, default []
 *
 * Response:
 *   { collection_id, upload_id, agent_id, collection_status, bucket, files[] }
 *
 * - GET  /v1/agents/collections/{collection_id}/agents/{agent_id}/status
 * - DELETE /v1/agents/collections/{collection_id}/uploads/{upload_id}/files/{file_id}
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

async function readErrorDetail(response: Response): Promise<string> {
  try {
    const err: unknown = await response.json();
    const fromBody = parseKnowledgeApiErrorBody(err);
    if (fromBody) return fromBody;
  } catch {
    // ignore non-JSON body
  }
  return (response.statusText || '').trim();
}

/**
 * Parse FastAPI / BFF error JSON from upload-knowledge-file (and related) responses.
 *
 * Backend shapes for POST /v1/agents/upload-knowledge-file:
 * - 400 `{ "detail": "<ValueError message>" }` e.g.
 *   - "Too many files uploaded. Maximum allowed files per request is N."
 *   - "File type '…' is not allowed for file '…'. Allowed types: …"
 *   - "File exceeds the maximum allowed size of N bytes."
 *   - "Uploaded file is empty"
 *   - "File content does not match the declared type '…'."
 *   - "Invalid policy_ids: …"
 * - 401 `{ "detail": "<auth message>" }`
 * - 422 `{ "detail": [ { "msg": "…" }, … ] }` (FastAPI validation, e.g. missing agent_id/file)
 * - 500 `{ "detail": "Knowledge file upload failed." }`
 *
 * Per-file failure on 200 / status GET uses `files[].failure_reason` (not HTTP detail).
 */
export function parseKnowledgeApiErrorBody(err: unknown): string | null {
  if (!isRecord(err)) return null;

  const detail = err.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail.trim();
  }
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => {
        if (typeof item === 'string' && item.trim()) return item.trim();
        if (isRecord(item)) {
          if (typeof item.msg === 'string' && item.msg.trim()) return item.msg.trim();
          if (typeof item.message === 'string' && item.message.trim()) return item.message.trim();
        }
        return null;
      })
      .filter((p): p is string => Boolean(p));
    if (parts.length) return parts.join(' ');
  }
  if (isRecord(detail) && typeof detail.msg === 'string' && detail.msg.trim()) {
    return detail.msg.trim();
  }
  if (typeof err.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }
  return null;
}

export type KnowledgeUploadFileMeta = {
  file_name: string;
  object_path: string;
  size: number;
  content_type: string;
  file_id?: string | null;
  status?: string | null;
  failure_reason?: string | null;
};

export type CollectionFileStatus = {
  file_id?: string | null;
  upload_id?: string | null;
  file_name?: string | null;
  status?: string | null;
  failure_reason?: string | null;
};

export type CollectionStatusResponse = {
  agent_id: string;
  collection_id: string;
  collection_status?: string | null;
  files: CollectionFileStatus[];
};

/** Canonical POST /v1/agents/upload-knowledge-file response. */
export type KnowledgeFileUploadResponse = {
  collection_id: string;
  upload_id: string;
  agent_id: string;
  collection_status: string;
  bucket: string;
  files: KnowledgeUploadFileMeta[];
  /**
   * False when the payload was a legacy single-file shape
   * (`file_name` + `ingestion_id` + `em_response`) — no collection status/delete APIs.
   */
  supportsCollectionApis?: boolean;
  /**
   * Result of GET /v1/agents/collections/{collection_id}/agents/{agent_id}/status
   * fetched immediately after upload 200 (when collection_id is present).
   */
  polled_status?: CollectionStatusResponse | null;
  /** Backend detail if the immediate status poll failed (upload itself succeeded). */
  status_error?: string | null;
};

/** Legacy deployed response — one file, no `files[]`. */
type LegacyKnowledgeUploadResponse = {
  file_name: string;
  ingestion_id: string;
  object_path: string;
  bucket: string;
  size: number;
  content_type: string;
  em_response?: {
    ingestion_id?: string;
    ingestion_status?: string;
    documents?: Array<{
      document_id?: string;
      filename?: string;
      file_size?: number;
      status?: string;
    }>;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeUploadFileMeta(raw: unknown): KnowledgeUploadFileMeta | null {
  if (!isRecord(raw) || typeof raw.file_name !== 'string' || !raw.file_name) return null;
  return {
    file_name: raw.file_name,
    object_path: asString(raw.object_path),
    size: asNumber(raw.size),
    content_type: asString(raw.content_type),
    file_id: typeof raw.file_id === 'string' ? raw.file_id : null,
    status: typeof raw.status === 'string' ? raw.status : null,
    failure_reason: typeof raw.failure_reason === 'string' ? raw.failure_reason : null,
  };
}

function unwrapUploadPayload(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  // Some gateways wrap as { data: {...} } or { result: {...} }
  for (const key of ['data', 'result', 'payload'] as const) {
    const inner = raw[key];
    if (
      isRecord(inner) &&
      (typeof inner.collection_id === 'string' ||
        Array.isArray(inner.files) ||
        typeof inner.ingestion_id === 'string')
    ) {
      return inner;
    }
  }
  return raw;
}

function isCollectionUploadResponse(raw: unknown): raw is Record<string, unknown> {
  return (
    isRecord(raw) &&
    typeof raw.collection_id === 'string' &&
    raw.collection_id.length > 0
  );
}

function isLegacyUploadResponse(raw: unknown): raw is LegacyKnowledgeUploadResponse {
  return (
    isRecord(raw) &&
    typeof raw.file_name === 'string' &&
    typeof raw.ingestion_id === 'string' &&
    raw.ingestion_id.length > 0 &&
    !Array.isArray(raw.files)
  );
}

/**
 * Normalize upload-knowledge-file JSON into the collection response shape.
 * Prefer the current collection contract; fall back to legacy ingestion payloads.
 */
export function normalizeKnowledgeUploadResponse(
  raw: unknown,
  agentId: string,
): KnowledgeFileUploadResponse {
  const payload = unwrapUploadPayload(raw);

  if (isCollectionUploadResponse(payload)) {
    const files = Array.isArray(payload.files)
      ? (payload.files as unknown[])
          .map(normalizeUploadFileMeta)
          .filter((f): f is KnowledgeUploadFileMeta => Boolean(f))
      : [];

    return {
      collection_id: asString(payload.collection_id),
      upload_id: asString(payload.upload_id),
      agent_id: asString(payload.agent_id, agentId),
      collection_status: asString(payload.collection_status, 'Processing'),
      bucket: asString(payload.bucket),
      files,
      supportsCollectionApis: true,
    };
  }

  if (isLegacyUploadResponse(payload)) {
    const docs = payload.em_response?.documents ?? [];
    const doc =
      docs.find((d) => d.filename === payload.file_name) ??
      (docs.length > 0 ? docs[0] : undefined);
    const status =
      doc?.status ?? payload.em_response?.ingestion_status ?? 'PENDING';

    return {
      collection_id: '',
      upload_id: payload.ingestion_id,
      agent_id: agentId,
      collection_status: status,
      bucket: payload.bucket,
      supportsCollectionApis: false,
      files: [
        {
          file_name: payload.file_name,
          object_path: payload.object_path,
          size: typeof payload.size === 'number' ? payload.size : Number(payload.size) || 0,
          content_type: payload.content_type,
          file_id: doc?.document_id ?? null,
          status,
          failure_reason: null,
        },
      ],
    };
  }

  throw new Error(
    'Unexpected upload-knowledge-file response: expected collection `files[]` or legacy `ingestion_id`.',
  );
}

/**
 * Pair local upload rows with API `files[]` in upload order (index-first).
 * Falls back to unused same-name entries when lengths differ.
 */
export function matchUploadFileMetas<T extends { name: string }>(
  localFiles: T[],
  filesMeta: KnowledgeUploadFileMeta[],
): Array<{ local: T; meta: KnowledgeUploadFileMeta | null }> {
  const used = new Set<number>();
  return localFiles.map((local, index) => {
    if (filesMeta[index] && !used.has(index)) {
      used.add(index);
      return { local, meta: filesMeta[index] };
    }
    const byName = filesMeta.findIndex(
      (f, i) => !used.has(i) && f.file_name === local.name,
    );
    if (byName >= 0) {
      used.add(byName);
      return { local, meta: filesMeta[byName] };
    }
    return { local, meta: null };
  });
}

export type UploadKnowledgeFilesParams = {
  files: File[];
  agentId: string;
  agentName?: string;
  policyIds?: string[];
};

/**
 * Upload one or more knowledge files (multipart).
 * On HTTP 200, immediately GET
 * /v1/agents/collections/{collection_id}/agents/{agent_id}/status
 * using collection_id/agent_id from the raw response body.
 */
export async function uploadKnowledgeFiles(
  params: UploadKnowledgeFilesParams,
): Promise<KnowledgeFileUploadResponse> {
  if (!params.agentId.trim()) {
    throw new Error('agent_id is required for upload-knowledge-file.');
  }
  if (!params.files.length) {
    throw new Error('At least one file is required for upload-knowledge-file.');
  }

  const formData = new FormData();
  for (const file of params.files) {
    formData.append('file', file);
  }
  formData.append('agent_id', params.agentId);
  if (params.agentName?.trim()) {
    formData.append('agent_name', params.agentName.trim());
  }
  formData.append('policy_ids', JSON.stringify(params.policyIds ?? []));

  const response = await fetch(`${getApiBaseUrl()}/v1/agents/upload-knowledge-file`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Accept-Language': 'en',
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await readErrorDetail(response));
  }

  const raw: unknown = await response.json();
  const payload = unwrapUploadPayload(raw);

  // Prefer IDs from the raw 200 body so status fires even if normalize is partial.
  const rawCollectionId =
    isRecord(payload) && typeof payload.collection_id === 'string'
      ? payload.collection_id.trim()
      : '';
  const rawAgentId =
    isRecord(payload) && typeof payload.agent_id === 'string' && payload.agent_id.trim()
      ? payload.agent_id.trim()
      : params.agentId.trim();

  // Kick off status GET immediately after upload 200 (before normalize work).
  const statusPromise =
    rawCollectionId && rawAgentId
      ? getCollectionStatus(rawCollectionId, rawAgentId)
      : null;

  const upload = normalizeKnowledgeUploadResponse(payload, params.agentId);
  const collectionId = upload.collection_id?.trim() || rawCollectionId;
  const statusAgentId = (upload.agent_id || rawAgentId || params.agentId).trim();

  if (statusPromise) {
    try {
      const polled = await statusPromise;
      return {
        ...upload,
        collection_id: collectionId || upload.collection_id,
        agent_id: statusAgentId || upload.agent_id,
        polled_status: polled,
        status_error: null,
        collection_status: polled.collection_status || upload.collection_status,
      };
    } catch (err) {
      const status_error = err instanceof Error ? err.message.trim() : '';
      return {
        ...upload,
        collection_id: collectionId || upload.collection_id,
        agent_id: statusAgentId || upload.agent_id,
        polled_status: null,
        status_error: status_error || null,
      };
    }
  }

  // Fallback: collection_id only available after normalize (should be rare).
  if (collectionId && statusAgentId) {
    try {
      const polled = await getCollectionStatus(collectionId, statusAgentId);
      return {
        ...upload,
        polled_status: polled,
        status_error: null,
        collection_status: polled.collection_status || upload.collection_status,
      };
    } catch (err) {
      const status_error = err instanceof Error ? err.message.trim() : '';
      return {
        ...upload,
        polled_status: null,
        status_error: status_error || null,
      };
    }
  }

  return { ...upload, polled_status: null, status_error: null };
}

/** GET /v1/agents/collections/{collection_id}/agents/{agent_id}/status */
export async function getCollectionStatus(
  collectionId: string,
  agentId: string,
): Promise<CollectionStatusResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/v1/agents/collections/${encodeURIComponent(collectionId)}/agents/${encodeURIComponent(agentId)}/status`,
    {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    },
  );

  if (!response.ok) {
    throw new Error(await readErrorDetail(response));
  }

  const raw: unknown = await response.json();
  if (!isRecord(raw)) {
    return {
      agent_id: agentId,
      collection_id: collectionId,
      collection_status: null,
      files: [],
    };
  }
  const files = Array.isArray(raw.files) ? raw.files : [];
  return {
    agent_id: asString(raw.agent_id, agentId),
    collection_id: asString(raw.collection_id, collectionId),
    collection_status:
      typeof raw.collection_status === 'string' ? raw.collection_status : null,
    files: files.filter(isRecord).map((f) => ({
      file_id: typeof f.file_id === 'string' ? f.file_id : null,
      upload_id: typeof f.upload_id === 'string' ? f.upload_id : null,
      file_name: typeof f.file_name === 'string' ? f.file_name : null,
      status: typeof f.status === 'string' ? f.status : null,
      failure_reason: typeof f.failure_reason === 'string' ? f.failure_reason : null,
    })),
  };
}

/**
 * DELETE /v1/agents/collections/{collection_id}/uploads/{upload_id}/files/{file_id}
 * 204 No Content on success; 401 / 400 / 500 raise with backend detail.
 */
export async function deleteCollectionFile(
  collectionId: string,
  uploadId: string,
  fileId: string,
): Promise<void> {
  const response = await fetch(
    `${getApiBaseUrl()}/v1/agents/collections/${encodeURIComponent(collectionId)}/uploads/${encodeURIComponent(uploadId)}/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        'Accept-Language': 'en',
      },
    },
  );

  if (response.status === 204 || response.ok) {
    return;
  }
  throw new Error(await readErrorDetail(response));
}
