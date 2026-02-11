/**
 * API Service Layer
 * Handles all backend API calls for projects and chat sessions
 */

import { getAccessToken } from '../auth/authUtils';
import { useAuth } from '../auth/hooks/useAuth';
import type { StrategyFlowDocument } from '../utils/strategyFlowTypes';
import {
  isJourneyDetailsListResponse,
  journeyDetailsApiResponseToStrategyFlowDocument,
} from '../utils/strategyFlowFromApi';

// In development, Vite proxy will forward /v1/* requests to http://localhost:8000
// In production, use environment variable VITE_API_BASE_URL if needed
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

// ============================================================================
// PROJECT API
// ============================================================================

export interface CreateProjectResponse {
  project_id: string;
}

/**
 * Create a new project
 * POST /v1/projects/
 */
export function useCreateProject() {
  const { user } = useAuth();

  return async (): Promise<CreateProjectResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/v1/projects/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: CreateProjectResponse = await response.json();
    return data;
  };
}

export interface GetProjectResponse {
  project_id: string;
  chat_session_id: string | null;
}

/**
 * Get project by ID
 * GET /v1/projects/{project_id}
 */
export function useGetProject() {
  const { user } = useAuth();

  return async (projectId: string): Promise<GetProjectResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/v1/projects/${projectId}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: GetProjectResponse = await response.json();
    return data;
  };
}

// ============================================================================
// CHAT SESSION API
// ============================================================================

export interface ChatSessionData {
  chat_id: string | null;
  project_id: string;
  tenant_id: string;
  user_id: string;
  status: string;
  memory_id: string;
  created_at: string;
  last_activity_at: string;
}

export interface GetChatSessionResponse {
  data: ChatSessionData | null;
  found: boolean;
}

/**
 * Custom error class to include HTTP status and response data
 */
export class ApiError extends Error {
  status?: number;
  response?: { detail?: string; message?: string };

  constructor(message: string, status?: number, response?: { detail?: string; message?: string }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.response = response;
  }
}

/**
 * Get chat session for a project
 * GET /v1/projects/{project_id}/chat-session
 *
 * Returns: { data: ChatSessionData | null, found: boolean }
 * - If found: true, data contains the chat session
 * - If found: false, data is null (chat session doesn't exist)
 */
export function useGetChatSession() {
  const { user } = useAuth();

  return async (projectId: string): Promise<GetChatSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/v1/projects/${projectId}/chat-session`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      let errorData: { detail?: string; message?: string } | undefined = undefined;
      try {
        errorData = await response.json();
        errorMessage = errorData?.detail || errorData?.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new ApiError(errorMessage, response.status, errorData);
    }

    const data: GetChatSessionResponse = await response.json();
    return data;
  };
}

export interface CreateChatSessionRequest {
  status: string;
  memory_id: string;
}

export interface CreateChatSessionResponse {
  chat_id: string;
}

/**
 * Create or update chat session for a project
 * PUT /v1/projects/{project_id}/chat-session
 */
export function useCreateChatSession() {
  const { user } = useAuth();

  return async (projectId: string): Promise<CreateChatSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/v1/projects/${projectId}/chat-session`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: CreateChatSessionResponse = await response.json();
    return data;
  };
}

// ============================================================================
// JOURNEY API (for chat → canvas: fetch journey details by id)
// ============================================================================

/** Local mock: use journeyId "mock" in dev – fetches /strategy-flow.json so the request appears in Network tab. */
const JOURNEY_MOCK_ID = 'mock';

export function useGetJourneyDetails() {
  const { user } = useAuth();

  return async (journeyId: string, projectId?: string): Promise<StrategyFlowDocument> => {
    if (import.meta.env.DEV && journeyId === JOURNEY_MOCK_ID) {
      const response = await fetch('/strategy-flow.json', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`Mock journey fetch failed: ${response.status}`);
      const data = await response.json();
      return (data.strategyFlow ?? data) as StrategyFlowDocument;
    }

    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const url = projectId
      ? `${API_BASE_URL}/v1/projects/${projectId}/journeys/${encodeURIComponent(journeyId)}`
      : `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    // Backend may return { strategyFlow: ... }, the document directly, or { steps: JourneyStepFromApi[], ... }
    const raw = data.strategyFlow ?? data;
    if (isJourneyDetailsListResponse(raw)) {
      return journeyDetailsApiResponseToStrategyFlowDocument(raw);
    }
    return raw as StrategyFlowDocument;
  };
}

// ============================================================================
// LEGACY SESSION API (for backward compatibility)
// ============================================================================

export interface CreateSessionRequest {
  context: string;
}

export interface CreateSessionResponse {
  session_id: string;
}
