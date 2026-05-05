/**
 * Artifacts API client for exporting and downloading artifacts.
 * Handles PPT downloads and other document exports.
 */

import { getAccessToken } from '../auth/authUtils';
import { getConfig } from '../config/runtime';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ExportOptions {
  format: 'json' | 'ppt' | 'pdf' | 'docx';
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

function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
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
    format: exportOptions.format,
    options: exportOptions.options || {
      watermark: true,
      include_metadata: true,
    },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders(),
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
    const response = await fetch(signedUrl);
    if (!response.ok) {
      throw new Error(`Download failed: ${response.status}`);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || 'download';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
    console.log(`Exporting artifact: ${artifactId}`);
    const exportResp = await exportArtifact(artifactId, exportOptions);
    
    console.log(`Export complete, downloading from signed URL`);
    await downloadFromSignedUrl(exportResp.signed_url, fileName);
  } catch (error) {
    console.error('Export and download failed:', error);
    throw error;
  }
}
