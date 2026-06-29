import React from 'react';
import { SidebarSection, SidebarListItem, BookmarkIcon, FolderIcon, ChatIcon } from '@riai/canvas-ui';
import { useSidebarData } from '../../../sidebar';
import { useSidebarContext } from '../../../sidebar/SidebarDataContext';

const ENTITY_ICONS: Record<string, React.ReactElement> = {
  project: <FolderIcon size={14} />,
  chat_session: <ChatIcon size={14} />,
};

export const FavoritesSection: React.FC = () => {
  const { favorites, isLoading } = useSidebarData();
  const { config } = useSidebarContext();
  const hasAdapter = !!config?.adapter;

  const activeFavorites = favorites.filter((f) => f.is_favorite);

  if (!hasAdapter && activeFavorites.length === 0) return null;

  return (
    <SidebarSection title="Favourites" defaultOpen>
      {isLoading.favorites && (
        <>
          {[65, 80].map((w, i) => (
            <div key={i} className="canvas-sidebar-skeleton-row">
              <div className="canvas-sidebar-skeleton-icon" />
              <div className="canvas-sidebar-skeleton-text" style={{ width: `${w}%` }} />
            </div>
          ))}
        </>
      )}
      {!isLoading.favorites && activeFavorites.length === 0 && (
        <p className="canvas-sidebar__empty">No favourites yet</p>
      )}
      {activeFavorites.map((fav, i) => {
        const label = fav.project_name ?? fav.title ?? 'Untitled';
        const icon = ENTITY_ICONS[fav.entity_type] ?? <BookmarkIcon size={14} />;
        return (
          <SidebarListItem
            key={`${fav.entity_type}-${fav.project_id ?? fav.chat_session_id ?? i}`}
            icon={icon}
            label={label}
          />
        );
      })}
    </SidebarSection>
  );
};
