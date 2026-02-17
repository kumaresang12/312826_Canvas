import { Typography } from '@reinvention-ai/canvas-core';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useListChatSessions, type ChatSessionData } from '../api/session-api';
// Using static mock projects for sidebar to avoid runtime API errors
import { useAuth } from '../auth/hooks/useAuth';
import folderCheckIcon from '../icons/folder-check.svg';

const AVATAR_IMAGE = '/images/avatar.svg';

interface SidebarProps {
  onToggle?: (collapsed: boolean) => void;
  onUserMenuToggle?: (event: React.MouseEvent, position: { x: number; y: number }) => void;
  isUserMenuOpen?: boolean;
}

const getCssVarPx = (name: string, fallback: number) => {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (!value) return fallback;
  if (value.endsWith('rem')) {
    const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return parseFloat(value) * rootFontSize;
  }
  if (value.endsWith('px')) return parseFloat(value);
  const parsed = parseFloat(value);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const Sidebar: React.FC<SidebarProps> = ({ onToggle, onUserMenuToggle, isUserMenuOpen }) => {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [activeItem, setActiveItem] = useState('AI Starters');
  const [isRecentChatsOpen, setIsRecentChatsOpen] = useState(false);
  const [recentChats, setRecentChats] = useState<ChatSessionData[]>([]);
  const [isLoadingRecentChats, setIsLoadingRecentChats] = useState(false);
  const [recentChatsError, setRecentChatsError] = useState<string | null>(null);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const projects = [
    { project_id: '1', project_name: 'Nexas' },
    { project_id: '2', project_name: 'British Telecom' },
    { project_id: '3', project_name: 'Learning' },
  ];
  const { user } = useAuth();
  const listChatSessions = useListChatSessions();
  const navigate = useNavigate();

  const menuItems = [
    { id: 'AI Starters', label: 'AI Starters', iconSrc: '/images/star.svg' },
    { id: 'Dashboard', label: 'Dashboard', iconSrc: '/images/home.svg' },
    { id: 'Actions', label: 'Actions', iconSrc: '/images/clipboard.svg' },
    { id: 'Reinvent', label: 'Reinvent', iconSrc: '/images/lightbulb.svg' },
    { id: 'Discover', label: 'Discover', iconSrc: '/images/compass.svg' },
    { id: 'AI Build', label: 'AI Build', iconSrc: '/images/code-circle.svg' },
    { id: 'Agent Store', label: 'Agent Store', iconSrc: '/images/grid.svg' },
    { id: 'Start Chat', label: 'Start Chat', iconSrc: '/images/message-plus.svg' },
  ];

  const handleToggle = () => {
    const newCollapsedState = !isCollapsed;
    setIsCollapsed(newCollapsedState);
    onToggle?.(newCollapsedState);
  };

  const handleRecentProjectsToggle = () => {
    setIsProjectsOpen(!isProjectsOpen);
  };

  const handleRecentChatsToggle = () => {
    setIsRecentChatsOpen((prev) => !prev);
  };

  useEffect(() => {
    let isMounted = true;

    if (isCollapsed) {
      return () => {
        isMounted = false;
      };
    }

    const loadRecentChats = async () => {
      try {
        setIsLoadingRecentChats(true);
        setRecentChatsError(null);
        const sessions = await listChatSessions();
        if (!isMounted) return;
        setRecentChats(sessions || []);
      } catch (error) {
        if (!isMounted) return;
        const message = error instanceof Error ? error.message : 'Failed to load recent chats';
        setRecentChatsError(message);
      } finally {
        if (isMounted) {
          setIsLoadingRecentChats(false);
        }
      }
    };

    loadRecentChats();

    return () => {
      isMounted = false;
    };
  }, [isCollapsed, listChatSessions]);

  const handleUserProfileClick = (event: React.MouseEvent) => {
    if (onUserMenuToggle) {
      const rect = event.currentTarget.getBoundingClientRect();
      const menuWidth = getCssVarPx('--size-user-menu-width', 192);
      const menuGap = getCssVarPx('--size-user-menu-gap', 10);
      const menuOffsetY = getCssVarPx('--size-user-menu-offset-y', 150);
      const position = {
        x: isCollapsed ? rect.right + menuGap : rect.right - menuWidth,
        y: rect.top - menuOffsetY,
      };
      onUserMenuToggle(event, position);
    }
  };

  return (
    <div
      data-testid="sidebar-container"
      className={`
        sidebar-container group overflow-visible h-full min-h-0
        flex flex-col relative font-sans text-[var(--color-text-secondary)] box-border
        col-[1] row-[2] self-stretch
        transition-all duration-[var(--transition-slow)] ease-in-out
        ${
          isCollapsed
            ? 'w-[var(--size-sidebar-collapsed)] border-none bg-transparent'
            : 'w-[var(--size-sidebar-expanded)] bg-[var(--color-bg-canvas)] border-r border-[var(--color-border-light)]'
        }
      `}
    >
      {/* Main Content */}
      <div
        className={`
          flex-1 flex flex-col transition-all duration-[var(--transition-slow)] min-h-0 h-full
          ${
            isCollapsed
              ? 'py-[var(--spacing-md)] mx-[var(--spacing-md)] my-0 border border-[var(--color-border-special)] rounded-[var(--size-sidebar-pill-radius)] bg-[var(--color-bg-canvas)] items-center overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
              : 'px-[var(--spacing-lg)]'
          }
        `}
      >
        <div
          className={`
            flex-1 flex flex-col gap-[var(--spacing-2xs)] w-full min-h-0 overflow-y-auto overflow-x-hidden pr-[var(--spacing-2xs)]
            [scrollbar-width:thin] [scrollbar-color:var(--color-border-default)_transparent]
            [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent
            [&::-webkit-scrollbar-thumb]:bg-[var(--color-border-default)] [&::-webkit-scrollbar-thumb]:rounded-full
          `}
        >
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={0}
              aria-current={activeItem === item.id ? 'page' : undefined}
              data-active={activeItem === item.id}
              className={`
                flex items-center gap-[var(--spacing-sm)] rounded-[var(--radius-md)] cursor-pointer
                transition-all duration-[var(--transition-base)] bg-transparent border-none text-left
                ${isCollapsed ? 'justify-center p-[var(--spacing-xs)] w-[var(--size-sidebar-item-collapsed)] self-center' : 'px-[var(--spacing-sm)] py-[2px]'}
                ${activeItem === item.id ? 'bg-transparent' : 'hover:bg-[var(--color-bg-muted)]'}
              `}
              onClick={() => setActiveItem(item.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveItem(item.id);
                }
              }}
            >
              <div
                className={`
                  flex items-center justify-center w-[var(--size-sidebar-icon-bg)] h-[var(--size-sidebar-icon-bg)] flex-shrink-0
                  transition-all duration-[var(--transition-base)] text-[var(--size-sidebar-icon-font)]
                  ${
                    activeItem === item.id
                      ? 'rounded-full bg-[var(--color-accent-teal)] text-[var(--color-text-inverse)]'
                      : 'text-[var(--color-icon-default)]'
                  }
                `}
              >
                <img
                  src={item.iconSrc}
                  alt=""
                  className="svg-icon"
                  width={20}
                  height={20}
                  style={activeItem === item.id ? { filter: 'brightness(0) invert(1)' } : undefined}
                />
              </div>
              <span
                className={`
                  text-[var(--font-size-body-sm)] whitespace-nowrap transition-opacity duration-[var(--transition-base)]
                  ${activeItem === item.id ? 'font-normal text-[var(--color-text-primary)]' : 'font-normal text-[var(--color-text-secondary)]'}
                  ${isCollapsed ? 'w-0 hidden' : 'opacity-100'}
                `}
              >
                {item.label}
              </span>
            </button>
          ))}

          {!isCollapsed && (
            <>
              <div className="mt-[var(--spacing-xs)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className="flex justify-between items-center px-[var(--spacing-sm)] text-[var(--font-size-sidebar-section)] text-[var(--color-text-tertiary)] cursor-pointer w-full bg-transparent border-none text-left hover:text-[var(--color-text-primary)] transition-colors duration-[var(--transition-base)] py-[var(--spacing-xs)]"
                  onClick={handleRecentProjectsToggle}
                  aria-label="Toggle recent projects"
                  aria-expanded={isProjectsOpen}
                >
                  <span className="font-normal text-[var(--font-size-sidebar-section)] leading-tight">
                    Projects
                  </span>
                  <svg
                    className={`svg-icon text-[var(--color-text-secondary)] transition-transform duration-[var(--transition-base)] ${
                      isProjectsOpen ? 'rotate-180' : ''
                    }`}
                    viewBox="0 0 20 20"
                    width={20}
                    height={20}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isProjectsOpen && (
                  <div className="mt-[var(--spacing-xs)] pl-[var(--spacing-sm)]">
                    {projects.length > 0 ? (
                      <div className="flex flex-col gap-[var(--spacing-2xs)]">
                        {projects.map((project) => (
                          <div
                            key={project.project_id}
                            className="flex items-center gap-[var(--spacing-xs)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[var(--font-size-body-sm)] text-[var(--color-text-secondary)] cursor-pointer rounded-[var(--radius-md)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] transition-colors duration-[var(--transition-base)]"
                          >
                            <img
                              src={folderCheckIcon}
                              alt=""
                              className="flex-shrink-0"
                              width={16}
                              height={16}
                            />
                            <span className="font-normal truncate block text-[var(--font-size-sidebar-item)]">
                              {project.project_name}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[var(--font-size-body-sm)] text-[var(--color-text-tertiary)]">
                        No projects found
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Recent Chats Accordion */}
              <div className="mt-[var(--spacing-xs)] pt-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className="flex justify-between items-center px-[var(--spacing-sm)] text-[var(--font-size-sidebar-section)] text-[var(--color-text-tertiary)] cursor-pointer w-full bg-transparent border-none text-left hover:text-[var(--color-text-primary)] transition-colors duration-[var(--transition-base)] py-[var(--spacing-xs)]"
                  onClick={handleRecentChatsToggle}
                  aria-label="Toggle recent chats"
                  aria-expanded={isRecentChatsOpen}
                >
                  <span className="font-normal text-[var(--font-size-sidebar-section)] leading-tight">
                    Recent Chats
                  </span>
                  <svg
                    className={`svg-icon text-[var(--color-text-secondary)] w-[var(--font-size-body-lg)] h-[var(--font-size-body-lg)] transition-transform duration-[var(--transition-base)] ${
                      isRecentChatsOpen ? 'rotate-180' : ''
                    }`}
                    viewBox="0 0 20 20"
                    width={20}
                    height={20}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isRecentChatsOpen && (
                  <div className="mt-[var(--spacing-xs)] pl-[var(--spacing-sm)]">
                    {isLoadingRecentChats && (
                      <Typography
                        variant="caption"
                        className="text-[var(--color-text-tertiary)]"
                        as="div"
                      >
                        Loading...
                      </Typography>
                    )}
                    {!isLoadingRecentChats && recentChatsError && (
                      <Typography variant="caption" className="text-[var(--color-danger)]" as="div">
                        {recentChatsError}
                      </Typography>
                    )}
                    {!isLoadingRecentChats && !recentChatsError && recentChats.length === 0 && (
                      <Typography
                        variant="caption"
                        className="text-[var(--color-text-tertiary)]"
                        as="div"
                      >
                        No recent chats
                      </Typography>
                    )}
                    {!isLoadingRecentChats && !recentChatsError && recentChats.length > 0 && (
                      <div className="flex flex-col gap-[var(--spacing-2xs)]">
                        {recentChats
                          .filter((chat): chat is ChatSessionData & { chat_id: string } =>
                            Boolean(chat.chat_id)
                          )
                          .map((chat) => (
                            <button
                              key={chat.chat_id}
                              type="button"
                              className="flex flex-col items-start w-full px-[var(--spacing-xs)] py-[var(--spacing-2xs)] rounded-[var(--radius-sm)] hover:bg-[var(--color-bg-muted)] transition-colors duration-[var(--transition-base)] text-left"
                              onClick={() => {
                                if (!chat.project_id || !chat.chat_id) return;
                                navigate(`/playground/${chat.project_id}`, {
                                  state: {
                                    sessionId: chat.chat_id,
                                  },
                                });
                              }}
                            >
                              <span className="font-normal text-[var(--font-size-sidebar-item)] leading-tight block max-w-full overflow-hidden text-ellipsis whitespace-nowrap">
                                {chat.title || 'Untitled'}
                              </span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="relative mt-auto pb-[var(--spacing-md)]">
          <button
            type="button"
            className={`
              pt-[var(--spacing-sm)] w-full flex bg-transparent border-none text-left cursor-pointer
              ${isCollapsed ? 'justify-center' : 'justify-start'}
            `}
            onClick={handleUserProfileClick}
            aria-label="User profile"
            aria-expanded={isUserMenuOpen}
          >
            <div
              className={`
                flex items-center gap-[var(--spacing-sm)] p-[var(--spacing-xs)] px-[var(--spacing-sm)] rounded-[var(--radius-md)]
                transition-all duration-[var(--transition-base)] hover:bg-[var(--color-bg-muted)]
                ${isCollapsed ? 'justify-center p-0 w-auto' : 'w-full'}
              `}
            >
              <div className="w-[var(--size-sidebar-avatar)] h-[var(--size-sidebar-avatar)] rounded-full bg-[var(--color-bg-muted)] relative overflow-hidden flex-shrink-0">
                <img src={AVATAR_IMAGE} alt="User" className="svg-icon object-cover" width={20} height={20} />
                <div className="absolute bottom-0 right-0 w-[var(--size-sidebar-status)] h-[var(--size-sidebar-status)] bg-[var(--color-success)] border-[var(--size-sidebar-status-border)] border-[color:var(--color-bg-canvas)] rounded-full" />
              </div>
              <div
                className={`
                  flex flex-col transition-opacity duration-[var(--transition-base)]
                  ${isCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}
                `}
              >
                <Typography
                  variant="body-sm"
                  className="font-medium text-[var(--color-text-primary)] whitespace-nowrap leading-tight"
                  as="div"
                >
                  {user?.name || 'Matthew Hogger'}
                </Typography>
                <Typography
                  variant="caption"
                  className="text-[var(--color-text-tertiary)] whitespace-nowrap text-[var(--font-size-caption-sm)] leading-tight"
                  as="div"
                >
                  Solution Architect
                </Typography>
              </div>
            </div>
          </button>
        </div>
      </div>

      <button
        className={`
          collapse-toggle
          absolute top-1/2 -translate-y-1/2 w-[var(--size-sidebar-collapse)] h-[var(--size-sidebar-collapse)] 
          bg-[var(--color-bg-canvas)] border border-[var(--color-border-default)]
          rounded-full flex items-center justify-center cursor-pointer
          text-[var(--color-text-secondary)] shadow-md z-10
          transition-all duration-[var(--transition-base)] ease-in-out 
          hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] hover:shadow-lg
          ${isCollapsed ? '-right-[var(--size-sidebar-collapse-offset)]' : '-right-[var(--size-sidebar-collapse-offset)]'}
        `}
        onClick={handleToggle}
        aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {isCollapsed ? (
          <svg
            className="svg-icon"
            viewBox="0 0 20 20"
            width={20}
            height={20}
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M8 5L13 10L8 15"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg
            className="svg-icon"
            viewBox="0 0 20 20"
            width={20}
            height={20}
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 5L7 10L12 15"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
    </div>
  );
};

export default Sidebar;
