import React, { useState } from 'react';
import { SidebarSection, SidebarListItem, FolderIcon, ConfirmModal, FeaturedIcon, useToast, AlertTriangleIcon, ArchiveIcon } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions } from '../../../sidebar';
import { useSidebarContext } from '../../../sidebar/SidebarDataContext';
import { useDeleteConfirmation } from '../../../hooks';
import type { ProjectEntry } from '@riai/canvas-contracts';
import { ChatItem } from './ChatItem';
import { SidebarContextMenu } from './SidebarContextMenu';
import type { ContextMenuItem } from './SidebarContextMenu';

export const ProjectsSection: React.FC = () => {
  const {
    projects,
    isLoading,
    canArchiveProject,
    canRenameProject,
  } = useSidebarData();
  const { renameProject, archiveProject, renameChat, deleteChat } = useSidebarActions();
  const { config } = useSidebarContext();
  const hasAdapter = !!config?.adapter;
  const toast = useToast();

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValues, setRenameValues] = useState<Record<string, string>>({});

  // Archive project confirmation
  const archiveConfirmation = useDeleteConfirmation<{ id: string; title?: string }>(
    async (target) => {
      await archiveProject(target.id);
    },
    {
      onSuccess: (target) => {
        toast.success(`"${target.title || 'Project'}" archived`);
      },
      onError: (_target, error) => {
        toast.error(error instanceof Error ? error.message : "Couldn't archive project");
      },
    }
  );

  // Delete chat confirmation (for nested chats within projects)
  const chatDeleteConfirmation = useDeleteConfirmation<{ id: string; title?: string }>(
    async (target) => {
      await deleteChat(target.id);
    },
    {
      onSuccess: (target) => {
        toast.success(`"${target.title || 'Chat'}" deleted`);
      },
      onError: (_target, error) => {
        toast.error(error instanceof Error ? error.message : "Couldn't delete chat");
      },
    }
  );

  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const startRename = (project: ProjectEntry) => {
    setRenamingId(project.project_id);
    setRenameValues((v) => ({ ...v, [project.project_id]: project.project_name }));
    setMenuOpenId(null);
  };

  const submitRename = async (projectId: string) => {
    const value = renameValues[projectId]?.trim();
    if (value) await renameProject(projectId, value);
    setRenamingId(null);
  };

  return (
    <SidebarSection title="Projects" defaultOpen={false}>
      {isLoading.projects && (
        <>
          {[60, 75].map((w, i) => (
            <div key={i} className="canvas-sidebar-skeleton-row">
              <div className="canvas-sidebar-skeleton-icon" />
              <div className="canvas-sidebar-skeleton-text" style={{ width: `${w}%` }} />
            </div>
          ))}
        </>
      )}
      {!isLoading.projects && projects.length === 0 && (
        <p className="canvas-sidebar__empty">
          {hasAdapter ? 'No projects' : 'No adapter configured'}
        </p>
      )}
      {projects.map((project) => {
        const expanded = expandedIds.has(project.project_id);
        const isMenuOpen = menuOpenId === project.project_id;
        const isRenaming = renamingId === project.project_id;

        const menuItems: ContextMenuItem[] = [
          ...(canRenameProject(project.project_id)
            ? [{ label: 'Rename', onClick: () => startRename(project) }]
            : []),
          ...(canArchiveProject(project.project_id)
            ? [{ label: 'Archive', onClick: () => archiveConfirmation.requestConfirmation({ id: project.project_id, title: project.project_name }), muted: true }]
            : []),
        ];

        const label = isRenaming ? (
          <input
            className="sidebar-project-rename-input"
            value={renameValues[project.project_id] ?? project.project_name}
            onChange={(e) =>
              setRenameValues((v) => ({ ...v, [project.project_id]: e.target.value }))
            }
            onBlur={() => void submitRename(project.project_id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitRename(project.project_id);
              if (e.key === 'Escape') setRenamingId(null);
              e.stopPropagation();
            }}
            onClick={(e) => e.stopPropagation()}
            autoFocus
          />
        ) : (
          project.project_name
        );

        return (
          <React.Fragment key={project.project_id}>
            <SidebarListItem
              icon={<FolderIcon size={14} />}
              label={label}
              menuOpen={isMenuOpen}
              onClick={() => !isRenaming && toggleExpand(project.project_id)}
              trailing={
                menuItems.length > 0 ? (
                  <div style={{ position: 'relative' }}>
                    <button
                      type="button"
                      className="canvas-sidebar-list-item__menu-trigger"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpenId(isMenuOpen ? null : project.project_id);
                      }}
                      aria-label="Project options"
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                    >
                      ⋯
                    </button>
                    {isMenuOpen && (
                      <SidebarContextMenu
                        items={menuItems}
                        onClose={() => setMenuOpenId(null)}
                      />
                    )}
                  </div>
                ) : undefined
              }
            />
            {expanded &&
              (project.chat_sessions ?? []).map((cs) => (
                <ChatItem
                  key={cs.chat_id}
                  chat={{
                    chat_id: cs.chat_id,
                    title: cs.title,
                    project_id: project.project_id,
                    created_from: null,
                    type: null,
                    journey_ids: [],
                    created_at: cs.last_accessed ?? '',
                    last_activity_at: cs.last_accessed ?? '',
                  }}
                  indent
                  onRename={(id, title) => renameChat(id, title)}
                  onDelete={async (id) => {
                    chatDeleteConfirmation.requestConfirmation({ id, title: cs.title ?? undefined });
                  }}
                />
              ))}
          </React.Fragment>
        );
      })}

      {/* Archive project confirmation modal */}
      <ConfirmModal
        isOpen={archiveConfirmation.isOpen}
        onOpenChange={(open) => !open && archiveConfirmation.cancel()}
        title="Archive project?"
        description="It is in a shared state, and associated steps and tasks will also be affected. This action can be undone later."
        icon={<FeaturedIcon icon={ArchiveIcon} color="warning" size="lg" />}
        cancelLabel="No, Cancel"
        confirmLabel="Yes, Proceed"
        confirmVariant="destructive"
        isLoading={archiveConfirmation.isDeleting}
        onConfirm={() => void archiveConfirmation.confirm()}
      />

      {/* Delete chat confirmation modal (for nested chats) */}
      <ConfirmModal
        isOpen={chatDeleteConfirmation.isOpen}
        onOpenChange={(open) => !open && chatDeleteConfirmation.cancel()}
        title="Are you sure?"
        description="This action cannot be undone. This will permanently delete the chat and all associated data."
        icon={<FeaturedIcon icon={AlertTriangleIcon} color="warning" size="lg" />}
        cancelLabel="No, Cancel"
        confirmLabel="Yes, Proceed"
        confirmVariant="destructive"
        isLoading={chatDeleteConfirmation.isDeleting}
        onConfirm={() => void chatDeleteConfirmation.confirm()}
      />
    </SidebarSection>
  );
};
