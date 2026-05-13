/**
 * UMP API client for Canvas web.
 *
 * Reads UMP_API_URL from runtime config (VITE_UMP_API_URL).
 * Falls back to http://localhost:8002 for local dev.
 * Auth is deferred to 0.2 — these calls include the Keycloak token via the
 * Authorization header when present, but the UMP API doesn't validate it yet.
 */

import { getAccessToken } from '../auth/authUtils';
import { getConfig } from '../config/runtime';
import type { Brief } from '../types/brief';

function umpBase(): string {
  try {
    return getConfig('VITE_UMP_API_URL') || 'http://localhost:8002';
  } catch {
    return import.meta.env.VITE_UMP_API_URL || 'http://localhost:8002';
  }
}

function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function umpFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${umpBase()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`UMP ${init?.method ?? 'GET'} ${path} failed ${res.status}: ${text}`);
  }
  return res;
}

export async function createBrief(prompt: string, projectId: string): Promise<Brief> {
  const res = await umpFetch('/v1/briefs', {
    method: 'POST',
    body: JSON.stringify({ prompt, projectId }),
  });
  return res.json() as Promise<Brief>;
}

export async function getBrief(id: string): Promise<Brief> {
  const res = await umpFetch(`/v1/briefs/${id}`);
  return res.json() as Promise<Brief>;
}

export async function patchBrief(id: string, updates: Partial<Brief>): Promise<Brief> {
  const res = await umpFetch(`/v1/briefs/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return res.json() as Promise<Brief>;
}

export async function submitBrief(id: string): Promise<{ id: string; state: 'InReview' }> {
  const res = await umpFetch(`/v1/briefs/${id}/submit`, { method: 'POST' });
  return res.json() as Promise<{ id: string; state: 'InReview' }>;
}

export async function listProjectBriefs(projectId: string): Promise<Brief[]> {
  const res = await umpFetch(`/v1/projects/${projectId}/briefs`);
  return res.json() as Promise<Brief[]>;
}

/**
 * SC-2: Submit clarifying answer when NLP confidence < 0.70.
 * Updates brief.type to the confirmed type and raises typeConfidence to 0.95.
 *
 * ⚠️  Backend dependency — POST /v1/briefs/{id}/clarify does not yet exist on any
 * deployed UMP branch (checked: dev, feat/RIAI-4389, feat/RIAI-4425, feat/RIAI-4131).
 * The call site (UmpBriefNewPage.handleProceed) wraps this in try/catch and
 * continues on failure, so a 404 is non-fatal: the brief proceeds with the
 * NLP-classified type. Will activate automatically once the UMP endpoint lands.
 *
 * UMP follow-up: add POST /v1/briefs/{id}/clarify to briefs.py with payload
 * { answer: string, selectedType: 'Campaign Brief' | 'Creative Brief' | 'Media Brief' }.
 */
export async function clarifyBrief(
  id: string,
  answer: string,
  selectedType: Brief['type'],
): Promise<Brief> {
  const res = await umpFetch(`/v1/briefs/${id}/clarify`, {
    method: 'POST',
    body: JSON.stringify({ answer, selectedType }),
  });
  return res.json() as Promise<Brief>;
}
