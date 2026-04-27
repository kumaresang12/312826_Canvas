/**
 * REST helpers for the collaborative document endpoints.
 *
 * Backend routes (Module A / D from the Collaborative Document Flow README):
 *   GET  /v1/documents/{doc_id}        — load initial state
 *   POST /v1/documents/{doc_id}/save   — persist current content (manual save)
 */

import { getConfig } from '../config/runtime';
import type { DocumentLoadResponse, DocumentSaveResponse } from './types';

const API_BASE_URL = () => getConfig('VITE_API_BASE_URL');

function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { detail?: string; message?: string };
    return body.detail ?? body.message ?? `HTTP ${response.status}`;
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

/**
 * Load the initial document state for a given doc_id (= step_uuid).
 * Returns null if the document has not yet been created on the backend.
 */
export async function loadDocument(
  docId: string,
  token: string
): Promise<DocumentLoadResponse | null> {
  const response = await fetch(
    `${API_BASE_URL()}/v1/documents/${encodeURIComponent(docId)}`,
    {
      method: 'GET',
      headers: authHeaders(token),
    }
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json() as Promise<DocumentLoadResponse>;
}

/**
 * Save the current markdown content for a given doc_id.
 * Called on manual save (Save button click).
 */
export async function saveDocument(
  docId: string,
  content: string,
  token: string
): Promise<DocumentSaveResponse> {
  const response = await fetch(
    `${API_BASE_URL()}/v1/documents/${encodeURIComponent(docId)}/save`,
    {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ content }),
    }
  );

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json() as Promise<DocumentSaveResponse>;
}
