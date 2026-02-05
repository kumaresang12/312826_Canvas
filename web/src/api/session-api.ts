/**
 * API Service Layer
 * Handles all backend API calls for projects and chat sessions
 */

import { getAccessToken } from '../auth/authUtils';
import { useAuth } from '../auth/hooks/useAuth';

// Use relative path for development (proxied through Vite) or absolute URL from env
const API_BASE_URL = 'http://localhost:8000';

// ============================================================================
// PROJECT API
// ============================================================================

export interface CreateProjectResponse {
  project_id: string;
}

/**
 * Create a new project
 * POST /v1/project/
 */
export function useCreateProject() {
  const { user } = useAuth();

  return async (): Promise<CreateProjectResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/v1/project/`, {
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
 * GET /v1/project/{project_id}
 */
export function useGetProject() {
  const { user } = useAuth();

  return async (projectId: string): Promise<GetProjectResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/v1/project/${projectId}`, {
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

export interface CreateChatSessionRequest {
  project_id: string;
}

export interface CreateChatSessionResponse {
  chat_session_id: string;
}

/**
 * Create a new chat session for a project
 * POST /v1/chat-session
 */
export function useCreateChatSession() {
  const { user } = useAuth();

  return async (projectId: string): Promise<CreateChatSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/v1/chat-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ project_id: projectId }),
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
// LEGACY SESSION API (for backward compatibility)
// ============================================================================

export interface CreateSessionRequest {
  context: string;
}

export interface CreateSessionResponse {
  session_id: string;
}

/**
 * Hook to create session with auth context
 * Currently using mock response until API is ready
 * @deprecated Use useCreateProject and useCreateChatSession instead
 */
export function useCreateSession() {
  return async (_context: string): Promise<CreateSessionResponse> => {
    // Mock API call - simulate network delay
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Return mock response with dummy session_id
    return {
      session_id: '5829d38e-861b-4fef-80cb-8593049295ad',
    };
  };
}
