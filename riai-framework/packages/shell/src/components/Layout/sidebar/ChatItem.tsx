import React, { useEffect, useRef, useState } from 'react';
import { SidebarListItem, ChatIcon } from '@riai/canvas-ui';
import type { ChatEntry } from '@riai/canvas-contracts';
import { SidebarContextMenu } from './SidebarContextMenu';

interface ChatItemProps {
  chat: ChatEntry;
  isActive?: boolean;
  indent?: boolean;
  /** Whether this chat is currently in the user's favorites. */
  isFavorited?: boolean;
  onAddToFavorites?: (chatId: string, add: boolean) => Promise<void>;
  onRename?: (chatId: string, title: string) => Promise<void>;
  onDelete?: (chatId: string) => Promise<void>;
  onClick?: (chatId: string) => void;
}

/**
 * Reusable chat list row. Used by RecentChatsSection, ServiceNowChatsSection,
 * CollabChatsSection, and nested chat rows inside ProjectsSection.
 */
export const ChatItem: React.FC<ChatItemProps> = ({
  chat,
  isActive,
  indent,
  isFavorited,
  onAddToFavorites,
  onRename,
  onDelete,
  onClick,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(chat.title ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (renaming) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [renaming]);

  const submitRename = async () => {
    const trimmed = renameValue.trim();
    if (trimmed && onRename) {
      await onRename(chat.chat_id, trimmed);
    }
    setRenaming(false);
  };

  const cancelRename = () => {
    setRenaming(false);
    setRenameValue(chat.title ?? '');
  };

  const menuItems = [
    // Add to Favorites / Remove from Favorites
    ...(onAddToFavorites
      ? [
          {
            label: isFavorited ? 'Remove from Favorites' : 'Add to Favorites',
            onClick: () => void onAddToFavorites(chat.chat_id, !isFavorited),
          },
        ]
      : []),
    // Rename
    ...(onRename ? [{ label: 'Rename', onClick: () => setRenaming(true) }] : []),
    // Share (always disabled for now — feature not yet implemented)
    { label: 'Share', onClick: () => {}, disabled: true },
    // Delete
    ...(onDelete ? [{ label: 'Delete', onClick: () => void onDelete(chat.chat_id), muted: true }] : []),
  ];

  const label = renaming ? (
    <input
      ref={inputRef}
      className="sidebar-project-rename-input"
      value={renameValue}
      onChange={(e) => setRenameValue(e.target.value)}
      onBlur={() => void submitRename()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') void submitRename();
        if (e.key === 'Escape') cancelRename();
        e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
    />
  ) : (
    chat.title || 'Untitled'
  );

  return (
    <SidebarListItem
      icon={<ChatIcon size={14} />}
      label={label}
      isActive={isActive}
      indent={indent}
      menuOpen={menuOpen}
      onClick={renaming ? undefined : () => onClick?.(chat.chat_id)}
      trailing={
        menuItems.length > 0 ? (
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="canvas-sidebar-list-item__menu-trigger"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              aria-label="More options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              ⋯
            </button>
            {menuOpen && (
              <SidebarContextMenu items={menuItems} onClose={() => setMenuOpen(false)} />
            )}
          </div>
        ) : undefined
      }
    />
  );
};
