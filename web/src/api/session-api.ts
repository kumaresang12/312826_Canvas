/**
 * Session API - HTTP client for Session backend
 */

export interface CreateSessionRequest {
  context: string;
}

export interface CreateSessionResponse {
  session_id: string;
}

/**
 * Hook to create session with auth context
 * Currently using mock response until API is ready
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
