export type { AuthAdapter, AuthUser, AuthContextValue } from './auth';
export type { RouteDefinition, RouteManifest } from './routes';
export type { TabConfig } from './tab';
export type { PluginModule, PluginConfig, LoadedPlugin } from './plugin';
export type { RuntimeConfig, GetConfig } from './config';
export type { TenantContextValue } from './tenant';

// ── API domain types ───────────────────────────────────────────────────────────
// Entity types for the RIAI backend API. Import from the domain subpath for
// tree-shaking: import type { ChatEntry } from '@riai/canvas-contracts/api/chat'
// Route constants (CHAT_ROUTES etc.) live in @riai/canvas-shell — BFF routing
// is a shell concern, not an interface contract.
export type { ChatEntry, CreateChatPayload, CreateChatResponse, RenameChatPayload } from './api/chat';
export type { ProjectEntry, ProjectTeamMember, ProjectChatRef, UpdateProjectPayload } from './api/project';
export type { FavoriteEntry, ToggleFavoritePayload } from './api/favorites';

// ── Sidebar ────────────────────────────────────────────────────────────────────
export type { SidebarDataAdapter } from './sidebar/adapter';
export type { SidebarConfig, SidebarSectionKey } from './sidebar/config';

// ── Notifications ──────────────────────────────────────────────────────────────
export type {
  ShellNotification,
  NotificationPage,
  NotificationAdapter,
  NotificationStatus,
  NotificationPriority,
} from './notification';

export { AuthContext } from './AuthContext';
export { PluginRegistryContext } from './PluginRegistryContext';
export { FlagsContext } from './FlagsContext';
export { useAuth, usePlugins, useFeatureFlag, useFlags } from './hooks';
