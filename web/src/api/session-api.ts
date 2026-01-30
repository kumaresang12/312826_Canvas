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

    const response = await fetch(`${API_BASE_URL}/v1/chat/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorData.message || errorMessage;
      } catch {
        // If response is not JSON, use status text
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data: CreateSessionResponse = await response.json();
    return data;
  };
}
