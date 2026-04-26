import { getAccessToken } from '../auth/authUtils';
import { getConfig } from '../config/runtime';

import type { SupportTabId } from '../pages/helpSupportData';

export interface HelpAssetSummary {
  key: string;
  name: string;
  size: number;
  size_mb: number;
  modified: string;
  content_type: string;
}

export interface HelpAssetMetadata extends HelpAssetSummary {
  thumbnail_url?: string;
}

interface HelpAssetsResponse {
  status: string;
  assets: Partial<Record<SupportTabId, HelpAssetSummary[]>>;
}

interface HelpAssetMetadataResponse {
  status: string;
  key: string;
  name: string;
  size: number;
  size_mb: number;
  modified: string;
  content_type: string;
  thumbnail_url?: string;
}

interface HelpPreviewUrlResponse {
  status: string;
  url: string;
}

const normalizeSignedAssetUrl = (url: string, inline?: boolean): string => {
  if (!inline) {
    return url;
  }

  try {
    const normalizedUrl = new URL(url);
    const contentDisposition = normalizedUrl.searchParams.get('response-content-disposition');

    if (!contentDisposition) {
      return url;
    }

    normalizedUrl.searchParams.set(
      'response-content-disposition',
      contentDisposition.replace(/^attachment/i, 'inline')
    );

    return normalizedUrl.toString();
  } catch {
    return url;
  }
};

const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');

const helpApiUrl = (path: string, params?: URLSearchParams): string => {
  const query = params && params.toString() ? `?${params.toString()}` : '';
  return `${API_BASE_URL}/v1/help${path}${query}`;
};

const buildHeaders = (): HeadersInit => {
  const token = getAccessToken();

  return {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

async function fetchHelpJson<T>(path: string, params?: URLSearchParams): Promise<T> {
  const response = await fetch(helpApiUrl(path, params), {
    method: 'GET',
    headers: buildHeaders(),
  });

  if (!response.ok) {
    let message = `HTTP error ${response.status}`;

    try {
      const errorData = (await response.json()) as { detail?: string; message?: string };
      message = errorData.detail || errorData.message || message;
    } catch {
      message = response.statusText || message;
    }

    throw new Error(message);
  }

  return (await response.json()) as T;
}

export async function listHelpAssets(folder?: string): Promise<Partial<Record<SupportTabId, HelpAssetSummary[]>>> {
  const params = new URLSearchParams();
  if (folder) {
    params.set('folder', folder);
  }

  const response = await fetchHelpJson<HelpAssetsResponse>('/assets', params);
  return response.assets ?? {};
}

export async function getHelpAssetPreviewUrl(
  objectKey: string,
  options?: { expirationHours?: number; inline?: boolean }
): Promise<string> {
  const params = new URLSearchParams();
  params.set('object_key', objectKey);
  if (options?.expirationHours != null) {
    params.set('expiration_hours', String(options.expirationHours));
  }
  if (options?.inline != null) {
    params.set('inline', String(options.inline));
  }

  const response = await fetchHelpJson<HelpPreviewUrlResponse>('/assets/preview-url', params);
  return normalizeSignedAssetUrl(response.url, options?.inline);
}

export function getHelpAssetStreamUrl(objectKey: string): string {
  const params = new URLSearchParams({ object_key: objectKey });
  return helpApiUrl('/stream', params);
}

/**
 * Build a same-origin stream URL for use directly in a <video> src attribute.
 * Appends the current access token as ?token= so the backend can authenticate
 * the request without the video element needing to send an Authorization header.
 * This avoids blob: URLs (blocked by production CSP) and cross-origin signed
 * MinIO URLs (also blocked by the cluster's default-src 'self' policy).
 */
export function getHelpAssetVideoStreamUrl(objectKey: string): string {
  const token = getAccessToken();
  const params = new URLSearchParams({ object_key: objectKey });
  if (token) {
    params.set('token', token);
  }
  return helpApiUrl('/assets/stream', params);
}

async function fetchHelpAssetStream(objectKey: string): Promise<Response> {
  const params = new URLSearchParams({ object_key: objectKey });

  const response = await fetch(helpApiUrl('/assets/stream', params), {
    method: 'GET',
    headers: buildHeaders(),
  });

  if (!response.ok) {
    let message = `HTTP error ${response.status}`;

    try {
      const errorData = (await response.json()) as { detail?: string; message?: string };
      message = errorData.detail || errorData.message || message;
    } catch {
      message = response.statusText || message;
    }

    throw new Error(message);
  }

  return response;
}

export async function getHelpAssetStreamObjectUrl(objectKey: string): Promise<string> {
  const response = await fetchHelpAssetStream(objectKey);
  const streamBlob = await response.blob();
  return URL.createObjectURL(streamBlob);
}

export async function getHelpAssetStreamArrayBuffer(objectKey: string): Promise<ArrayBuffer> {
  const response = await fetchHelpAssetStream(objectKey);
  return response.arrayBuffer();
}

export async function getHelpVideoStreamObjectUrl(videoKey: string): Promise<string> {
  return getHelpAssetStreamObjectUrl(videoKey);
}

export async function getHelpAssetMetadata(objectKey: string): Promise<HelpAssetMetadata> {
  const params = new URLSearchParams({ object_key: objectKey });
  const response = await fetchHelpJson<HelpAssetMetadataResponse>('/metadata', params);

  return {
    key: response.key,
    name: response.name,
    size: response.size,
    size_mb: response.size_mb,
    modified: response.modified,
    content_type: response.content_type,
    thumbnail_url: response.thumbnail_url,
  };
}

export async function getHelpAssetThumbnail(objectKey: string): Promise<string> {
  const params = new URLSearchParams({ object_key: objectKey });

  const response = await fetch(helpApiUrl('/assets/thumbnail', params), {
    method: 'GET',
    headers: buildHeaders(),
  });

  if (!response.ok) {
    let message = `HTTP error ${response.status}`;

    try {
      const errorData = (await response.json()) as {
        detail?: string;
        message?: string;
        url?: string;
        thumbnail_url?: string;
      };
      message = errorData.detail || errorData.message || message;
    } catch {
      message = response.statusText || message;
    }

    throw new Error(message);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const payload = (await response.json()) as { url?: string; thumbnail_url?: string };
    if (payload.thumbnail_url) {
      return payload.thumbnail_url;
    }

    if (payload.url) {
      return payload.url;
    }
  }

  return response.url;
}