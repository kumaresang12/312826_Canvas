import type { ComponentType } from 'react';

/**
 * Runtime configuration injected at deploy time via window.__RIAI_CONFIG__.
 * Shared contract between shell and feature packages that read config keys.
 */
export interface RuntimeConfig {
  VITE_API_BASE_URL?: string;
  VITE_COLLAB_WS_URL?: string;
  VITE_NOTIFICATION_API_URL?: string;
  VITE_NOTIFICATION_WS_URL?: string;
  VITE_TOOLS_URL?: string;
  VITE_X_API_KEY?: string;
  VITE_TENANT_ID?: string;
  VITE_IH_TENANT_ID?: string;
  VITE_KEYCLOAK_URL?: string;
  VITE_KEYCLOAK_REALM?: string;
  VITE_KEYCLOAK_CLIENT_ID?: string;
  VITE_REDIRECT_URI?: string;
  VITE_KEYCLOAK_REDIRECT_URI?: string;
  VITE_POST_LOGOUT_REDIRECT_URI?: string;
  VITE_KEYCLOAK_POST_LOGOUT_REDIRECT_URI?: string;
  VITE_USE_PKCE?: string;
  VITE_KEYCLOAK_IDENTITY_PROVIDER?: string;
}

/** Sidebar / header navigation entry exposed by the shell. */
export interface ShellNavigationItem {
  label: string;
  path: string;
  icon?: ComponentType;
}

/**
 * Route metadata for configuration-based routing.
 * Uses React Router's built-in `handle` property.
 */
export interface ShellRouteHandle {
  /** When true, the route bypasses the standard layout wrapper. */
  bypassLayout?: boolean;
}

/** Chat session creation initiators known to the shell. */
export type ShellChatInitiator = 'new-tab' | 'home' | 'journey-page';

/** Callback contract when the shell creates a new chat session. */
export type ShellChatCreatedHandler = (
  chatId: string,
  initiator: ShellChatInitiator,
) => void;

/** Props contract for the application shell layout. */
export interface ShellLayoutProps {
  currentChatID?: string;
  activeChatIDs?: string[];
  onCurrentChatCreated?: ShellChatCreatedHandler;
}
