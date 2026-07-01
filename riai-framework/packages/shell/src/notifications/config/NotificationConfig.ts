import type { NotificationTaskContext } from '../types/riai-notifications';

/**
 * Injectable configuration for the RIAI notification system.
 *
 * Passed to <NotificationConfigProvider config={...}> in the host app (construct-ui App.tsx).
 * Keeps @riai/canvas-shell free of hard-coded backend URLs, auth tokens, and router imports.
 */
export interface TaskNavState {
  journeyIds?: string[];
  stepId?: string;
  taskId?: string;
  stepDisplayName?: string;
  projectId?: string;
}

export interface NotificationConfig {
  /**
   * Base URL for the notifications REST API.
   * Falls back to import.meta.env.VITE_NOTIFICATION_API_URL when omitted.
   */
  apiBaseUrl?: string;
  /**
   * WebSocket URL for real-time notification push.
   * Falls back to import.meta.env.VITE_NOTIFICATION_WS_URL, then derived from apiBaseUrl.
   */
  wsUrl?: string;
  /** Returns the current auth token used in the X-User-ID header. */
  getAuthToken(): string | null;
  /**
   * Navigate to a task notification's context (e.g. task_assigned → /playground/:chatId).
   * When not provided the "View Task" button is hidden.
   * Shell does NOT import react-router — navigation is always injected.
   */
  navigateToTask?(chatId: string, state: TaskNavState): void;
  /**
   * Full "View Task" handler — responsible for creating a chat session if needed and navigating.
   * When provided, takes precedence over navigateToTask. Falls back to navigateToTask when only
   * a chatId is available. Button is hidden when neither is provided.
   */
  handleViewTask?(context: NotificationTaskContext): Promise<void>;
  /**
   * Respond to a collaboration invite. Called when user clicks Accept/Decline.
   * When not provided, accept/decline buttons are hidden.
   */
  respondToCollabInvite?(
    stepId: string,
    collabId: string,
    action: 'accept' | 'decline',
  ): Promise<{ collab_status: string; message?: string }>;
  /**
   * Open a download URL for tool_completed artifact exports.
   * Defaults to window.open(url, '_blank') when not provided.
   */
  openArtifactUrl?(url: string): void;
  /**
   * Use MOCK_NOTIFICATIONS instead of hitting the real API.
   * Automatically true when VITE_NOTIFICATION_API_URL is not set.
   */
  mock?: boolean;
}
