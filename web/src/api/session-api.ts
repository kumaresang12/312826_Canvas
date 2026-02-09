/**
 * Session API - HTTP client for Session backend
 */

import { getAccessToken } from '../auth/authUtils';
import { useAuth } from '../auth/hooks/useAuth';

export interface CreateSessionRequest {
  context: string;
}

export interface CreateSessionResponse {
  session_id: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

/**
 * Hook to create session with auth context
 */
export function useCreateSession() {
  const { user } = useAuth();

  return async (context: string): Promise<CreateSessionResponse> => {
    const token = getAccessToken();
    if (!token || !user) {
      throw new Error('User not authenticated');
    }

    const requestBody: CreateSessionRequest = {
      context,
    };

    const response = await fetch(`${API_BASE_URL}/v1/chat/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const text = await response.text();
        if (text) {
          try {
            const errorData = JSON.parse(text) as Record<string, unknown>;
            const detail =
              errorData.detail ??
              errorData.message ??
              errorData.error ??
              (typeof errorData.details === 'string' ? errorData.details : null);
            errorMessage = detail ? String(detail) : errorMessage;
            // For 500, append raw body in dev so you can see server error details
            if (response.status === 500 && import.meta.env.DEV && text.length < 500) {
              errorMessage += ` — Server response: ${text}`;
            } else if (response.status === 500 && import.meta.env.DEV) {
              errorMessage += ` — Server response (first 500 chars): ${text.slice(0, 500)}`;
            }
          } catch {
            errorMessage += ` — ${text.slice(0, 200)}`;
          }
        }
      } catch {
        // ignore
      }
      throw new Error(errorMessage);
    }

    const data: CreateSessionResponse = await response.json();
    return data;
  };
}

export interface CreateProjectResponse {
  project_id: string;
}

/**
 * Hook to create a new project
 * POST /v1/project/ with empty payload
 * Currently using mock response until API is ready
 */
export function useCreateProject() {
  // const { user } = useAuth();

  return async (): Promise<CreateProjectResponse> => {
    // TODO: Uncomment when API is ready
    // const token = getAccessToken();
    // if (!token || !user) {
    //   throw new Error('User not authenticated');
    // }

    // const response = await fetch(`${API_BASE_URL}/v1/project/`, {
    //   method: 'POST',
    //   headers: {
    //     'Content-Type': 'application/json',
    //     Accept: 'application/json',
    //     Authorization: `Bearer ${token}`,
    //   },
    //   body: JSON.stringify({}),
    // });

    // if (!response.ok) {
    //   let errorMessage = `HTTP error ${response.status}`;
    //   try {
    //     const errorData = await response.json();
    //     errorMessage = errorData.detail || errorData.message || errorMessage;
    //   } catch {
    //     // If response is not JSON, use status text
    //     errorMessage = response.statusText || errorMessage;
    //   }
    //   throw new Error(errorMessage);
    // }

    // const data: CreateProjectResponse = await response.json();
    // return data;

    // Mock API call - simulate network delay
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Return mock response with dummy project_id
    return {
      project_id: 'acc825ca-c8d5-4f94-a6b8-df31c0115cf2',
    };
  };
}
