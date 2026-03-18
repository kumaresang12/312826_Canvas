import { Typography } from '@reinvention-ai/canvas-core';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useListChatSessions, type ChatSessionData } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import { useProjects } from '../contexts/ProjectsContext';
import folderCheckIcon from '../icons/folder-check.svg';
import folderPlusIcon from '../icons/folder-plus.svg';
import { ROUTE_PATHS } from '../router/routes';
import { img } from '../utils/assets';

const AVATAR_IMAGE = img('user_avatar.svg');
const ELLIPSE_BORDER_IMAGE = img('user-ellipse.svg');

interface SidebarProps {
  onToggle?: (collapsed: boolean) => void;
  onUserMenuToggle?: (event: React.MouseEvent, position: { x: number; y: number }) => void;
  isUserMenuOpen?: boolean;
  disableScroll?: boolean;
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

const Sidebar: React.FC<SidebarProps> = ({
  onToggle,
  onUserMenuToggle,
  isUserMenuOpen,
  disableScroll = false,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [activeItem, setActiveItem] = useState('NewChat');
  const [isRecentChatsOpen, setIsRecentChatsOpen] = useState(false);
  const [recentChats, setRecentChats] = useState<ChatSessionData[]>([]);
  const [isLoadingRecentChats, setIsLoadingRecentChats] = useState(false);
  const [recentChatsError, setRecentChatsError] = useState<string | null>(null);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const { projects, refreshProjects } = useProjects();
  const { user } = useAuth();
  const listChatSessions = useListChatSessions();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const sidebarRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    if (pathname === ROUTE_PATHS.HOME) {
      setActiveItem('NewChat');
      return;
    }
    if (pathname === ROUTE_PATHS.PROMPT_LIBRARY) {
      setActiveItem('');
      return;
    }
    if (pathname === ROUTE_PATHS.MARKETPLACE || pathname.endsWith('/marketplace')) {
      setActiveItem('Marketplace');
      return;
    }
    if (pathname.endsWith('/collections')) {
      setActiveItem('Collection');
      return;
    }
    if (pathname.endsWith('/projects')) {
      setActiveItem('Projects');
      return;
    }
    if (pathname.endsWith('/dashboard')) {
      setActiveItem('Dashboard');
      return;
    }
    if (pathname === ROUTE_PATHS.WORKLIST || pathname.endsWith('/worklist')) {
      setActiveItem('Worklist');
    }
  }, [pathname]);

  const menuItems = [
    { id: 'NewChat', label: 'New chat', iconSrc: img('star.svg') },
    { id: 'Dashboard', label: 'Dashboard', iconSrc: img('home.svg') },
    { id: 'Worklist', label: 'Worklist', iconSrc: img('clipboard.svg') },
    // { id: 'Reinvent', label: 'Reinvent', iconSrc: img('lightbulb.svg') },
    // { id: 'Discover', label: 'Discover', iconSrc: img('compass.svg') },
    // { id: 'AI Build', label: 'AI Build', iconSrc: img('code-circle.svg') },
    { id: 'Marketplace', label: 'Marketplace', iconSrc: img('grid.svg') },
    { id: 'Projects', label: 'Projects', iconSrc: folderCheckIcon },
    { id: 'Collection', label: 'Collection', iconSrc: img('menu-collection.svg') },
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

  const handleMenuItemClick = (itemId: string) => {
    if (isCollapsed) {
      setIsCollapsed(false);
      onToggle?.(false);
    }

    setActiveItem(itemId);

    if (itemId === 'NewChat') {
      if (location.pathname !== ROUTE_PATHS.HOME) {
        navigate(ROUTE_PATHS.HOME, { replace: true });
      }
      return;
    }

    if (itemId === 'Marketplace') {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent('open-marketplace', {
            detail: { tabId: `marketplace-${Date.now()}` },
          })
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/marketplace`, { replace: true });
      }
    }

    if (itemId === 'Collection') {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent('open-collections', {
            detail: { tabId: `collections-${Date.now()}` },
          })
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/collections`, { replace: true });
      }
    }

    if (itemId === 'Projects') {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent('open-projects', {
            detail: { tabId: `projects-${Date.now()}` },
          })
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/projects`, { replace: true });
      }
    }

    if (itemId === 'Dashboard') {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent('open-dashboard', {
            detail: { tabId: `dashboard-${Date.now()}` },
          })
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/dashboard`, { replace: true });
      }
    }

    if (itemId === 'Worklist') {
      const isOnPlayground =
        location.pathname === ROUTE_PATHS.PLAYGROUND ||
        location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

      if (isOnPlayground) {
        window.dispatchEvent(
          new CustomEvent('open-worklist', {
            detail: { tabId: `worklist-${Date.now()}` },
          })
        );
      } else {
        navigate(`${ROUTE_PATHS.HOME}/worklist`, { replace: true });
      }
    }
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
    refreshProjects();

    return () => {
      isMounted = false;
    };
  }, [isCollapsed, listChatSessions, refreshProjects]);

  // Collapse sidebar when base route changes (e.g. /home -> /playground/...); do not close on outside click
  const prevBaseRouteRef = useRef<string | null>(null);
  useEffect(() => {
    const baseRoute = pathname.split('/').filter(Boolean)[0] ?? '';
    const prev = prevBaseRouteRef.current;
    prevBaseRouteRef.current = baseRoute;
    if (prev !== null && prev !== baseRoute) {
      setIsCollapsed(true);
      onToggle?.(true);
    }
  }, [pathname, onToggle]);

  const handleUserProfileClick = (event: React.MouseEvent) => {
    if (onUserMenuToggle) {
      const rect = event.currentTarget.getBoundingClientRect();
      const menuWidth = getCssVarPx(
        '--size-user-menu-card-width',
        getCssVarPx('--size-user-menu-width', 192)
      );
      const menuGap = getCssVarPx('--size-user-menu-gap', 10);
      const menuOffsetY = getCssVarPx('--size-user-menu-offset-y', 150);
      const position = {
        x: isCollapsed ? rect.right + menuGap : rect.right - menuWidth,
        y: rect.top - menuOffsetY,
      };
      onUserMenuToggle(event, position);
    }
  };

  const contentScrollClasses = disableScroll
    ? 'overflow-hidden'
    : 'overflow-y-auto overflow-x-visible [scrollbar-width:thin] [scrollbar-color:var(--color-border-default)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[var(--color-border-default)] [&::-webkit-scrollbar-thumb]:rounded-full';

  return (
    <div
      ref={sidebarRef}
      data-testid="sidebar-container"
      data-collapsed={isCollapsed}
      className={`
        sidebar-container group overflow-visible h-full min-h-0
        flex flex-col relative font-sans text-[var(--color-text-secondary)] box-border
        col-[1] row-[2] self-stretch
        transition-all duration-[var(--transition-slow)] ease-in-out
        ${
          isCollapsed
            ? 'w-[var(--size-sidebar-collapsed)] border-t border-r border-b border-[var(--color-border-light)] rounded-r-lg'
            : 'w-[var(--size-sidebar-expanded)] border-t border-r border-b border-[var(--color-border-light)] rounded-r-lg'
        }
      `}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-r-lg bg-bg-default opacity-50 backdrop-blur-md"
      />

      {/* Main Content */}
      <div
        className={`
          relative z-10 flex-1 flex flex-col transition-all duration-[var(--transition-slow)] min-h-0 h-full
          ${
            isCollapsed
              ? `w-[var(--size-sidebar-collapsed)] py-[var(--spacing-md)] mx-0 my-0 rounded-[var(--size-sidebar-pill-radius)] items-center overflow-visible`
              : 'pt-[var(--spacing-sm)] px-[var(--spacing-md)]'
          }
        `}
      >
        {/* Fixed menu items - not scrollable */}
        <div
          className={`
            flex-shrink-0 flex flex-col w-full p-[var(--spacing-sm)]
            ${isCollapsed ? 'overflow-visible' : ''}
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
                sidebar-nav-item flex items-center gap-[var(--spacing-sm)] rounded-[var(--radius-md)] cursor-pointer
                transition-colors duration-[var(--transition-base)] bg-transparent border-none text-left outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-border-focus)]
                ${isCollapsed ? 'justify-center p-0 self-center' : 'py-[calc(var(--spacing-sm)+var(--spacing-xs))] px-[var(--spacing-sm)]'}
                ${activeItem === item.id ? 'bg-transparent' : 'hover:bg-[var(--color-bg-muted)]'}
              `}
              onClick={() => handleMenuItemClick(item.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleMenuItemClick(item.id);
                }
              }}
            >
              <div
                className={`
                  flex items-center justify-center w-[var(--size-sidebar-icon-bg)] h-[var(--size-sidebar-icon-bg)] flex-shrink-0 p-[var(--size-xxs)]
                  transition-all duration-[var(--transition-base)] text-[var(--size-sidebar-icon-font)]
                  ${
                    activeItem === item.id
                      ? 'rounded-full sidebar-gradient-badge text-[var(--color-text-inverse)]'
                      : 'text-[var(--color-icon-default)]'
                  }
                `}
              >
                <img
                  src={item.iconSrc}
                  alt=""
                  className="svg-icon"
                  width={28}
                  height={28}
                  style={activeItem === item.id ? { filter: 'brightness(0) invert(1)' } : undefined}
                />
              </div>
              <span
                className={`
                  text-[var(--font-size-body-sm)] whitespace-nowrap transition-opacity duration-[var(--transition-base)]
                  ${activeItem === item.id ? 'font-medium text-[var(--color-black)]' : 'font-normal text-[var(--color-text-secondary)]'}
                  ${isCollapsed ? 'w-0 hidden' : 'opacity-100'}
                `}
              >
                {item.label}
              </span>
              {isCollapsed && <span className="sidebar-nav-item__tooltip">{item.label}</span>}
            </button>
          ))}
        </div>

        {/* Scrollable content - Projects & Recent Chats */}
        <div
          className={`
            flex-1 flex flex-col w-full min-h-0 px-[var(--spacing-sm)]
            ${isCollapsed ? 'overflow-visible' : contentScrollClasses}
          `}
        >
          {!isCollapsed && (
            <>
              <div className="mt-[var(--spacing-xs)] pt-[var(--spacing-sm)] pl-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className="flex items-center px-[var(--spacing-sm)] text-[length:length:var(--font-size-sidebar-section)] text-[color:color:var(--color-text-tertiary)] cursor-pointer w-full bg-transparent border-none text-left hover:text-[var(--color-text-primary)] transition-colors duration-[var(--transition-base)] py-[var(--spacing-xs)]"
                  onClick={handleRecentProjectsToggle}
                  aria-label="Toggle recent projects"
                  aria-expanded={isProjectsOpen}
                >
                  <span className="font-normal text-[16px] text-text-secondary leading-[1rem] pr-[6px]">
                    Projects
                  </span>
                  <svg
                    className={`svg-icon text-[var(--color-text-secondary)] transition-transform duration-[var(--transition-base)] !w-[var(--size-icon-sm)] !h-[var(--size-icon-sm)] relative top-[var(--size-sidebar-chevron-adjust)] ${
                      isProjectsOpen ? 'rotate-180' : ''
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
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
                  <div className="mt-[var(--spacing-xs)]">
                    {/* Create Project action */}
                    <div className="flex items-center gap-[var(--spacing-xs)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] w-full rounded-[var(--radius-md)] cursor-pointer">
                      <img
                        src={folderPlusIcon}
                        alt=""
                        className="flex-shrink-0"
                        width={14}
                        height={14}
                      />
                      <span className="font-normal text-[14px] text-text-secondary pl-[8px]">
                        Create Project
                      </span>
                    </div>
                    {/* Project list */}
                    <div className="flex flex-col gap-[var(--spacing-2xs)]">
                      {projects.map((project) => (
                        <div
                          key={project.project_id}
                          className="flex items-center gap-[var(--spacing-xs)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--font-size-body-sm)] text-[color:var(--color-text-secondary)] cursor-pointer rounded-[var(--radius-md)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] transition-colors duration-[var(--transition-base)]"
                        >
                          <img
                            src={folderCheckIcon}
                            alt=""
                            className="flex-shrink-0"
                            width={14}
                            height={14}
                          />
                          <span className="font-normal text-[var(--font-size-tag-label)] text-[var(--color-text-secondary)] truncate pl-[var(--spacing-sm)]">
                            {project.project_name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Chats Accordion */}
              <div className="mt-[var(--spacing-xs)] pt-[var(--spacing-sm)] pl-[var(--spacing-sm)] border-t border-[var(--color-border-light)]">
                <button
                  type="button"
                  className="flex items-center px-[var(--spacing-sm)] text-[length:var(--font-size-sidebar-section)] text-[color:var(--color-text-tertiary)] cursor-pointer w-full bg-transparent border-none text-left hover:text-[var(--color-text-primary)] transition-colors duration-[var(--transition-base)] py-[var(--spacing-xs)]"
                  onClick={handleRecentChatsToggle}
                  aria-label="Toggle recent chats"
                  aria-expanded={isRecentChatsOpen}
                >
                  <span className="font-normal text-[16px] text-text-secondary leading-[1rem] pr-[6px]">
                    Recent Sessions
                  </span>
                  <svg
                    className={`svg-icon text-[var(--color-text-secondary)] transition-transform duration-[var(--transition-base)] !w-[var(--size-icon-sm)] !h-[var(--size-icon-sm)] relative top-[var(--size-sidebar-chevron-adjust)] ${
                      isRecentChatsOpen ? 'rotate-180' : ''
                    }`}
                    viewBox="0 0 20 20"
                    width={18}
                    height={18}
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
                                if (!chat.chat_id) return;
                                navigate(ROUTE_PATHS.PLAYGROUND, {
                                  state: {
                                    sessionId: chat.chat_id,
                                    conversationTitle: chat.title,
                                    journey_ids: chat.journey_ids ?? [],
                                    project_id: chat.project_id ?? undefined,
                                    projectId: chat.project_id,
                                  },
                                });
                              }}
                            >
                              <span className="font-normal text-[12px] leading-[1rem] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap">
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

        <div
          className={`relative mt-auto pb-[var(--spacing-md)] ${
            isCollapsed ? 'translate-y-[var(--size-sidebar-avatar-collapsed-offset-y)]' : ''
          }`}
        >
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
                user_avatar flex items-center gap-[var(--spacing-sm)] p-[var(--spacing-xs)] px-[var(--spacing-sm)] rounded-[var(--radius-md)]
                transition-all duration-[var(--transition-base)] hover:bg-[var(--color-bg-muted)]
                ${isCollapsed ? 'justify-center p-0 w-[var(--size-avatar-outer)] h-[var(--size-avatar-outer)] rounded-[var(--size-avatar-ring)]' : 'w-full'}
              `}
            >
              <div
                className={`relative flex-shrink-0 ${isCollapsed ? 'w-[var(--size-avatar-outer)] h-[var(--size-avatar-outer)]' : ''}`}
              >
                <div
                  className="relative w-[var(--size-avatar-ring)] h-[var(--size-avatar-ring)] rounded-full border border-transparent box-border flex items-center justify-center"
                  style={{
                    backgroundImage:
                      'linear-gradient(var(--color-bg-default), var(--color-bg-default)), linear-gradient(rgb(183, 168, 249), rgb(255, 210, 212))',
                    backgroundOrigin: 'padding-box, border-box',
                    backgroundClip: 'padding-box, border-box',
                  }}
                >
                  <div
                    className="rounded-full flex items-center justify-center overflow-hidden"
                    style={{
                      width: 'var(--size-avatar-inner)',
                      height: 'var(--size-avatar-inner)',
                    }}
                  >
                    <img
                      src={AVATAR_IMAGE}
                      alt="User"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <img
                    src={ELLIPSE_BORDER_IMAGE}
                    alt=""
                    aria-hidden
                    className="absolute w-full h-full object-contain rounded-full pointer-events-none"
                  />
                </div>
                <div
                  className="absolute w-[var(--size-sidebar-status)] h-[var(--size-sidebar-status)] bg-[var(--color-success)] border-[length:length:var(--size-sidebar-status-border)] border-[color:var(--color-bg-canvas)] rounded-full z-10"
                  style={{
                    top: 0,
                    right: 0,
                  }}
                />
              </div>
              <div
                className={`
                  flex flex-col transition-opacity duration-[var(--transition-base)]
                  ${isCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}
                `}
              >
                <Typography
                  variant="body-sm"
                  className="font-medium text-[var(--color-text-primary)] whitespace-nowrap leading-[1rem]"
                  as="div"
                >
                  {user?.name || 'Matthew Hogger'}
                </Typography>
                <Typography
                  variant="caption"
                  className="text-[color:var(--color-text-tertiary)] whitespace-nowrap text-[length:var(--font-size-caption-sm)] leading-[1rem]"
                  as="div"
                >
                  Client Account Lead
                </Typography>
              </div>
            </div>
          </button>
        </div>
      </div>

      <button
        className={`
          collapse-toggle
          absolute top-1/2 right-0 translate-x-1/2 -translate-y-1/2 w-[var(--size-control-sm)] h-[var(--size-control-sm)] 
          bg-[var(--color-sidebar-toggle-bg)] border border-[var(--color-sidebar-toggle-border)]
          rounded-full flex items-center justify-center cursor-pointer overflow-hidden
          text-[var(--color-sidebar-toggle-icon)] shadow-md z-10
          transition-all duration-[var(--transition-base)] ease-in-out 
          hover:bg-[var(--color-sidebar-toggle-bg)] hover:text-[var(--color-sidebar-toggle-icon)] hover:shadow-md
          opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto
        `}
        onClick={handleToggle}
        aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        <img
          src={img('side-navbar-arrow.svg')}
          alt=""
          aria-hidden
          className={`w-full h-full object-contain box-border scale-125 ${isCollapsed ? '' : 'scale-x-[-1]'}`}
        />
      </button>
    </div>
  );
};

export default Sidebar;
