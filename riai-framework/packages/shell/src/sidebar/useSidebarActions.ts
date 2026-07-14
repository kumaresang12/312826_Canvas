import { useState } from 'react';
import { useSidebarContext } from './SidebarDataContext';

/**
 * Mutation hook for sidebar actions — create/rename/delete chats, rename/archive/restore
 * projects, and toggle favorites.
 *
 * Each action refreshes the relevant data source after the adapter call resolves.
 * Import from '@riai/canvas-shell/sidebar' for use outside the shell package.
 */
export function useSidebarActions() {
  const ctx = useSidebarContext();
  const adapter = ctx.config?.adapter ?? null;

  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [isRenamingChat, setIsRenamingChat] = useState(false);
  const [isDeletingChat, setIsDeletingChat] = useState(false);
  const [isRenamingProject, setIsRenamingProject] = useState(false);
  const [isArchivingProject, setIsArchivingProject] = useState(false);
  const [isRestoringProject, setIsRestoringProject] = useState(false);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);

  async function createChat(opts?: {
    projectId?: string;
    journeyIds?: string[];
    createdFrom?: string;
  }) {
    if (!adapter) throw new Error('No sidebar adapter configured');
    setIsCreatingChat(true);
    try {
      const result = await adapter.createChat(opts);
      await ctx.refresh.chats();
      return result;
    } finally {
      setIsCreatingChat(false);
    }
  }

  async function renameChat(chatId: string, title: string): Promise<void> {
    if (!adapter) throw new Error('No sidebar adapter configured');
    const trimmed = title.trim();
    if (!trimmed) return;
    setIsRenamingChat(true);
    try {
      await adapter.renameChat(chatId, trimmed);
      adapter.onChatRenamed?.(chatId, trimmed);
      await ctx.refresh.chats();
    } finally {
      setIsRenamingChat(false);
    }
  }

  async function deleteChat(chatId: string): Promise<void> {
    if (!adapter) throw new Error('No sidebar adapter configured');
    setIsDeletingChat(true);
    try {
      await adapter.deleteChat(chatId);
      adapter.onChatDeleted?.(chatId);
      await ctx.refresh.chats();
    } finally {
      setIsDeletingChat(false);
    }
  }

  async function renameProject(projectId: string, name: string): Promise<void> {
    if (!adapter) throw new Error('No sidebar adapter configured');
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsRenamingProject(true);
    try {
      await adapter.renameProject(projectId, trimmed);
      await ctx.refresh.projects();
    } finally {
      setIsRenamingProject(false);
    }
  }

  async function archiveProject(projectId: string): Promise<void> {
    if (!adapter) throw new Error('No sidebar adapter configured');
    setIsArchivingProject(true);
    try {
      await adapter.archiveProject(projectId);
      await Promise.all([ctx.refresh.projects(), ctx.refresh.archived()]);
    } finally {
      setIsArchivingProject(false);
    }
  }

  async function restoreProject(projectId: string): Promise<void> {
    if (!adapter) throw new Error('No sidebar adapter configured');
    setIsRestoringProject(true);
    try {
      await adapter.restoreProject(projectId);
      await Promise.all([ctx.refresh.projects(), ctx.refresh.archived()]);
    } finally {
      setIsRestoringProject(false);
    }
  }

  async function toggleFavorite(
    entityType: 'project' | 'chat_session',
    id: string,
    flag: boolean,
  ): Promise<void> {
    if (!adapter) throw new Error('No sidebar adapter configured');
    setIsTogglingFavorite(true);
    try {
      await adapter.toggleFavorite(entityType, id, flag);
      await ctx.refresh.favorites();
    } finally {
      setIsTogglingFavorite(false);
    }
  }

  return {
    createChat,
    renameChat,
    deleteChat,
    renameProject,
    archiveProject,
    restoreProject,
    toggleFavorite,
    isLoading: {
      creatingChat: isCreatingChat,
      renamingChat: isRenamingChat,
      deletingChat: isDeletingChat,
      renamingProject: isRenamingProject,
      archivingProject: isArchivingProject,
      restoringProject: isRestoringProject,
      togglingFavorite: isTogglingFavorite,
    },
  };
}
