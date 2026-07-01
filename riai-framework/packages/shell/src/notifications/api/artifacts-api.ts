import type { NotificationConfig } from '../config/NotificationConfig';
import type { NotificationExportContext } from '../types/riai-notifications';

export type ExportFormat = NonNullable<NotificationExportContext['exportFormat']>;

export interface ArtifactExportOptions {
  format: ExportFormat;
  options?: { watermark?: boolean; include_metadata?: boolean };
}

export interface ArtifactExportResponse {
  export_id: string;
  artifact_id: string;
  format: string;
  signed_url: string;
  expires_at: string;
  export_size_bytes: number;
}

// ── Download helper (browser only) ───────────────────────────────────────────

async function downloadBlob(url: string, fileName?: string): Promise<void> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName || url.split('/').pop()?.split('?')[0] || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

function extractTenant(artifactId: string): string {
  try {
    return artifactId.replace('artifact://', '').split('/')[0] || 'acme';
  } catch {
    return 'acme';
  }
}

function shellFetch(url: string, config: NotificationConfig, init: RequestInit = {}): Promise<Response> {
  const token = config.getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return fetch(url, { ...init, headers });
}

// ── API functions ─────────────────────────────────────────────────────────────

export async function exportArtifact(
  artifactId: string,
  exportOptions: ArtifactExportOptions,
  config: NotificationConfig,
): Promise<ArtifactExportResponse> {
  const base = (config.apiBaseUrl ?? '').replace(/\/$/, '');
  const tenantId = extractTenant(artifactId);
  const params = new URLSearchParams({ artifact_id: artifactId, tenant_id: tenantId });
  const url = `${base}/v1/tools/artifact-export?${params}`;

  const res = await shellFetch(url, config, {
    method: 'POST',
    body: JSON.stringify({
      format: 'json' as const,
      options: exportOptions.options ?? { watermark: true, include_metadata: true },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`exportArtifact: ${res.status} - ${text}`);
  }
  return res.json() as Promise<ArtifactExportResponse>;
}

/**
 * Downloads an artifact from a notification's exportContext.
 * Prefers the canvas-backend presigned URL endpoint when bucket+storageKey are set.
 * Falls back to the export API otherwise.
 */
export async function downloadNotificationArtifact(opts: {
  artifactId: string;
  fileName: string;
  exportFormat: ExportFormat;
  bucket?: string;
  storageKey?: string;
  config: NotificationConfig;
}): Promise<void> {
  const { artifactId, fileName, exportFormat, bucket, storageKey, config } = opts;
  const base = (config.apiBaseUrl ?? '').replace(/\/$/, '');

  if (bucket && storageKey) {
    const params = new URLSearchParams({ bucket_name: bucket, document_path: storageKey });
    const res = await shellFetch(`${base}/v1/artifact/presigned-url?${params}`, config);
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`presigned URL failed: ${res.status} - ${text}`);
    }
    const data = await res.json() as { presigned_url: string };
    await downloadBlob(data.presigned_url, fileName);
    return;
  }

  const exportResp = await exportArtifact(artifactId, { format: exportFormat }, config);
  await downloadBlob(exportResp.signed_url, fileName);
}
