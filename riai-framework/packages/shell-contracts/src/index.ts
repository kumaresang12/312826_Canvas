export type { AuthAdapter, AuthUser, AuthContextValue } from './auth';
export type { RouteDefinition, RouteManifest } from './routes';
export type { PluginModule, PluginConfig, LoadedPlugin } from './plugin';
export type { RuntimeConfig, GetConfig } from './config';
export type { TenantContextValue } from './tenant';

// ── API domain types ───────────────────────────────────────────────────────────
// These are entity types and route constants for the RIAI backend API.
// Import from the specific domain module for better tree-shaking and discoverability:
//   import type { ChatEntry, CHAT_ROUTES } from '@riai/canvas-contracts/api/chat'
// Or import from the root for convenience:
export type { ChatEntry, CreateChatPayload, CreateChatResponse, RenameChatPayload } from './api/chat';
export { CHAT_ROUTES } from './api/chat';
export type { ProjectEntry, ProjectTeamMember, ProjectChatRef, UpdateProjectPayload } from './api/project';
export { PROJECT_ROUTES } from './api/project';
export type { FavoriteEntry, ToggleFavoritePayload } from './api/favorites';
export { FAVORITES_ROUTES } from './api/favorites';

// ── Sidebar ────────────────────────────────────────────────────────────────────
export type { SidebarDataAdapter } from './sidebar/adapter';
export type { SidebarConfig, SidebarSectionKey } from './sidebar/config';

export { AuthContext } from './AuthContext';
export { PluginRegistryContext } from './PluginRegistryContext';
export { FlagsContext } from './FlagsContext';
export { useAuth, usePlugins, useFeatureFlag, useFlags } from './hooks';
