/**
 * Session Storage Utilities
 *
 * Handles persistence of session data for page refresh recovery
 */

const SESSION_STORAGE_KEY = 'reinvention_ai_active_sessions';
const SESSION_DATA_PREFIX = 'session_data_';

export interface StoredSession {
  sessionId: string;
  journeyId?: string;
  projectId?: string;
  timestamp: number;
}

/**
 * Store active session for page refresh recovery
 */
export const storeActiveSession = (session: StoredSession): void => {
  try {
    const sessions = getStoredSessions();
    const existingIndex = sessions.findIndex((s) => s.sessionId === session.sessionId);

    if (existingIndex >= 0) {
      sessions[existingIndex] = session;
    } else {
      sessions.push(session);
    }

    // eslint-disable-next-line no-undef
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions));
  } catch (error) {
    console.warn('Failed to store session in localStorage:', error);
  }
};

/**
 * Get all stored sessions
 */
export const getStoredSessions = (): StoredSession[] => {
  try {
    // eslint-disable-next-line no-undef
    const stored = localStorage.getItem(SESSION_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.warn('Failed to read sessions from localStorage:', error);
    return [];
  }
};

/**
 * Get stored session by ID
 */
export const getStoredSession = (sessionId: string): StoredSession | null => {
  const sessions = getStoredSessions();
  return sessions.find((s) => s.sessionId === sessionId) || null;
};

/**
 * Remove stored session
 */
export const removeStoredSession = (sessionId: string): void => {
  try {
    const sessions = getStoredSessions();
    const filtered = sessions.filter((s) => s.sessionId !== sessionId);
    // eslint-disable-next-line no-undef
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(filtered));

    // Also remove detailed session data if stored
    // eslint-disable-next-line no-undef
    localStorage.removeItem(`${SESSION_DATA_PREFIX}${sessionId}`);
  } catch (error) {
    console.warn('Failed to remove session from localStorage:', error);
  }
};

/**
 * Store detailed session data (messages, canvas state, etc.)
 */
export const storeSessionData = (sessionId: string, data: unknown): void => {
  try {
    // eslint-disable-next-line no-undef
    localStorage.setItem(`${SESSION_DATA_PREFIX}${sessionId}`, JSON.stringify(data));
  } catch (error) {
    console.warn('Failed to store session data in localStorage:', error);
  }
};

/**
 * Get detailed session data
 */
export const getSessionData = <T>(sessionId: string): T | null => {
  try {
    // eslint-disable-next-line no-undef
    const stored = localStorage.getItem(`${SESSION_DATA_PREFIX}${sessionId}`);
    return stored ? JSON.parse(stored) : null;
  } catch (error) {
    console.warn('Failed to read session data from localStorage:', error);
    return null;
  }
};

/**
 * Clear all stored sessions (cleanup)
 */
export const clearAllStoredSessions = (): void => {
  try {
    // eslint-disable-next-line no-undef
    localStorage.removeItem(SESSION_STORAGE_KEY);
    // Clear all session data entries
    // eslint-disable-next-line no-undef
    const keys = Object.keys(localStorage);
    keys.forEach((key) => {
      if (key.startsWith(SESSION_DATA_PREFIX)) {
        // eslint-disable-next-line no-undef
        localStorage.removeItem(key);
      }
    });
  } catch (error) {
    console.warn('Failed to clear sessions from localStorage:', error);
  }
};
