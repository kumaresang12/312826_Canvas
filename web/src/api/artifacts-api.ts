/**
 * Artifacts API client for exporting and downloading artifacts.
 * Handles PPT downloads and other document exports.
 */

import { getConfig } from '../config/runtime';
import { authFetch } from './auth-fetch';
import { downloadFile } from '../utils/downloadFile';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ExportOptions {
  format: 'pdf' | 'markdown' | 'json' | 'yaml' | 'csv' | 'zip' | 'ppt' | 'pptx' | 'doc' | 'docx';
  options?: {
    watermark?: boolean;
    include_metadata?: boolean;
  };
}

export interface ExportResponse {
  export_id: string;
  artifact_id: string;
  format: string;
  signed_url: string;
  expires_at: string;
  export_size_bytes: number;
  watermark_applied?: boolean;
  policy_decision_id?: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function getToolsBaseUrl(): string {
  const toolsUrl = getConfig('VITE_TOOLS_URL')?.trim();
  if (!toolsUrl) {
    console.warn('VITE_TOOLS_URL not configured, export functionality may not work');
    return '';
  }
  return toolsUrl;
}

/**
 * Extract tenant ID from artifact ID.
 * Format: artifact://tenant/type/name
 * Example: artifact://acme/structured_json/angular-to-react-migration-executive-briefing-04052026-134454-1795a1dbe857
 */
function extractTenantFromArtifactId(artifactId: string): string {
  try {
    const parts = artifactId.replace('artifact://', '').split('/');
    return parts[0] || 'acme';
  } catch {
    return 'acme';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// API Functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Request artifact export and get a signed URL for download.
 * Calls: POST {TOOLS_URL}/v1/artifacts/{artifactId}:export?tenant_id={tenantId}
 * Response includes a signed_url that can be used to download the file directly.
 */
export async function exportArtifact(
  artifactId: string,
  exportOptions: ExportOptions
): Promise<ExportResponse> {
  const baseUrl = getToolsBaseUrl();
  if (!baseUrl) {
    throw new Error('Tools URL not configured. Cannot export artifact.');
  }

  const tenantId = extractTenantFromArtifactId(artifactId);
  const url = `${baseUrl}/v1/artifacts/${encodeURIComponent(artifactId)}:export?tenant_id=${encodeURIComponent(tenantId)}`;

  const payload = {
    // Keep export format fixed to json until additional formats are officially supported end-to-end.
    format: 'json' as const,
    options: exportOptions.options || {
      watermark: true,
      include_metadata: true,
    },
  };

  const response = await authFetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to export artifact: ${response.status} - ${errorText}`);
  }

  const data = await response.json() as ExportResponse;
  return data;
}

/**
 * Download file from the signed URL obtained from exportArtifact.
 * This initiates a browser download of the file.
 */
export async function downloadFromSignedUrl(signedUrl: string, fileName?: string): Promise<void> {
  try {
    await downloadFile(signedUrl, fileName);
  } catch (error) {
    console.error('Download error:', error);
    throw error;
  }
}

/**
 * Complete export and download workflow:
 * 1. Request artifact export
 * 2. Download file using the signed URL
 */
export async function exportAndDownloadArtifact(
  artifactId: string,
  fileName: string,
  exportOptions: ExportOptions
): Promise<void> {
  try {
    const exportResp = await exportArtifact(artifactId, exportOptions);
    await downloadFromSignedUrl(exportResp.signed_url, fileName);
  } catch (error) {
    console.error('Export and download failed:', error);
    throw error;
  }
}

/**
 * Download a notification artifact via the canvas-backend presigned URL endpoint.
 * Uses bucket + storageKey from the notification key_details — no VITE_TOOLS_URL needed.
 * Falls back to exportAndDownloadArtifact when bucket/storageKey are unavailable.
 */
export async function downloadNotificationArtifact(opts: {
  artifactId: string;
  fileName: string;
  exportFormat: ExportOptions['format'];
  bucket?: string;
  storageKey?: string;
}): Promise<void> {
  const { artifactId, fileName, exportFormat, bucket, storageKey } = opts;

  if (bucket && storageKey) {
    const apiBase = (getConfig('VITE_API_BASE_URL') ?? '').replace(/\/$/, '');
    const params = new URLSearchParams({ bucket_name: bucket, document_path: storageKey });
    const url = `${apiBase}/v1/artifact/presigned-url?${params.toString()}`;
    const response = await authFetch(url);
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to get presigned URL: ${response.status} - ${errorText}`);
    }
    const data = await response.json() as { presigned_url: string };
    await downloadFile(data.presigned_url, fileName);
    return;
  }

  await exportAndDownloadArtifact(artifactId, fileName, { format: exportFormat });
}
