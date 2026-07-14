import React, { useState } from 'react';
import { SidebarSection, SidebarListItem, FolderIcon } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions } from '../../../sidebar';
import { SidebarContextMenu } from './SidebarContextMenu';
import type { ContextMenuItem } from './SidebarContextMenu';

export const ArchivedSection: React.FC = () => {
  const { archivedProjects, isLoading, canRestoreProject } = useSidebarData();
  const { restoreProject } = useSidebarActions();
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  return (
    <SidebarSection title="Archive" defaultOpen={false}>
      {isLoading.archived && (
        <div className="canvas-sidebar-skeleton-row">
          <div className="canvas-sidebar-skeleton-icon" />
          <div className="canvas-sidebar-skeleton-text" style={{ width: '70%' }} />
        </div>
      )}
      {!isLoading.archived && archivedProjects.length === 0 && (
        <p className="canvas-sidebar__empty">No archived projects</p>
      )}
      {archivedProjects.map((project) => {
        const isMenuOpen = menuOpenId === project.project_id;
        const isOwner = canRestoreProject(project.project_id);
        const menuItems: ContextMenuItem[] = isOwner
          ? [{ label: 'Restore', onClick: () => void restoreProject(project.project_id) }]
          : [];

        return (
          <SidebarListItem
            key={project.project_id}
            icon={<FolderIcon size={14} />}
            label={project.project_name}
            muted={!isOwner}
            menuOpen={isMenuOpen}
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
        );
      })}
    </SidebarSection>
  );
};
