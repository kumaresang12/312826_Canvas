import type { ChatEntry, CreateChatResponse } from '../api/chat';
import type { ProjectEntry } from '../api/project';
import type { FavoriteEntry } from '../api/favorites';

/**
 * Product-specific data + mutation layer for the sidebar.
 *
 * Implement this interface in your product and pass it to CanvasProvider:
 *
 *   <CanvasProvider sidebar={{ adapter: new MyAdapter(apiClient) }}>
 *
 * The shell's headless hooks (useSidebarData, useSidebarActions) consume the adapter.
 * The shell's default <Sidebar /> component is powered by these hooks automatically.
 *
 * Consumers wanting a fully custom sidebar UI can use '@riai/canvas-shell/sidebar'
 * hooks directly, without using the default <Sidebar /> component.
 *
 * See spec/sidebar-shell-migration.md for the full contract.
 */
export interface SidebarDataAdapter {
  // ── Reads ──────────────────────────────────────────────────────────────────
  fetchRecentChats(): Promise<ChatEntry[]>;
  fetchProjects(): Promise<ProjectEntry[]>;
  fetchArchivedProjects(): Promise<ProjectEntry[]>;
  fetchFavorites(): Promise<FavoriteEntry[]>;

  // ── Chat mutations ─────────────────────────────────────────────────────────
  createChat(opts?: {
    projectId?: string;
    journeyIds?: string[];
    createdFrom?: string;
  }): Promise<CreateChatResponse>;
  renameChat(chatId: string, title: string): Promise<void>;
  deleteChat(chatId: string): Promise<void>;

  // ── Project mutations ──────────────────────────────────────────────────────
  renameProject(projectId: string, name: string): Promise<void>;
  archiveProject(projectId: string): Promise<void>;
  restoreProject(projectId: string): Promise<void>;

  // ── Favorites ──────────────────────────────────────────────────────────────
  /** flag=true adds to favorites, flag=false removes. */
  toggleFavorite(
    entityType: 'project' | 'chat_session',
    id: string,
    flag: boolean,
  ): Promise<void>;

  // ── Lifecycle callbacks (optional) ─────────────────────────────────────────
  /**
   * Called after a chat is successfully renamed via useSidebarActions.
   * Products can use this to sync external state (e.g. update tab labels).
   */
  onChatRenamed?: (chatId: string, title: string) => void;

  /**
   * Called after a chat is successfully deleted via useSidebarActions.
   * Products can use this to sync external state (e.g. close corresponding tab).
   */
  onChatDeleted?: (chatId: string) => void;
}
