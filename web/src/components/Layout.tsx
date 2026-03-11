import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { useAuth } from '../auth/hooks/useAuth';
import { ROUTE_PATHS } from '../router/routes';

import { BackgroundGradient } from './BackgroundGradient';
import Header from './Header';
import Sidebar from './Sidebar';
import UserMenu from './UserMenu';

const isPublicRoute = (pathname: string): boolean =>
  pathname === ROUTE_PATHS.LOGIN ||
  pathname === ROUTE_PATHS.AUTH_CALLBACK ||
  pathname === ROUTE_PATHS.LOGOUT ||
  pathname === ROUTE_PATHS.UNAUTHORIZED;

interface LayoutProps {
  app?: boolean;
}

/**
 * Single Layout: Header with conditional right actions (hidden on public routes),
 * and either public content or app layout (sidebar + content).
 */
const Layout: React.FC<LayoutProps> = ({ app = false }) => {
  const { pathname } = useLocation();
  const isHomeRoute = pathname === ROUTE_PATHS.HOME;
  const isPromptLibraryRoute = pathname === ROUTE_PATHS.PROMPT_LIBRARY;
  const isPlaygroundRoute =
    pathname === ROUTE_PATHS.PLAYGROUND || pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);
  const isDashboardRoute = pathname === ROUTE_PATHS.DASHBOARD || pathname.endsWith('/dashboard');
  const isWorklistRoute = pathname === ROUTE_PATHS.WORKLIST || pathname.endsWith('/worklist');
  const [_isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState({ x: 0, y: 0 });
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { logout } = useAuth();

  // Public routes: Header (logo only, no right icons) + main content.
  // overflow-y-auto so content (e.g. AuthLogoutPage with min-h-screen) can scroll.
  if (!app && isPublicRoute(pathname)) {
    return (
      <div className="flex h-screen flex-col bg-bg-canvas">
        {pathname !== ROUTE_PATHS.LOGIN && <Header showLogo showRightActions={false} />}
        <main
          className={`flex-1 overflow-y-auto ${
            pathname !== ROUTE_PATHS.LOGIN ? 'pt-[var(--size-header-height)]' : ''
          }`}
        >
          <Outlet />
        </main>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="flex h-screen flex-col bg-bg-canvas">
        <Header showLogo showRightActions={false} />
        <main className="flex-1 overflow-hidden">
          <Outlet />
        </main>
      </div>
    );
  }

  const handleSidebarToggle = (collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed);
  };

  const handleUserMenuToggle = (_event: React.MouseEvent, position: { x: number; y: number }) => {
    setUserMenuPosition(position);
    setIsUserMenuOpen(!isUserMenuOpen);
  };

  const handleLogout = () => {
    setIsUserMenuOpen(false);
    logout();
  };

  const handleSettings = () => {
    setIsUserMenuOpen(false);
    console.info('Navigate to settings');
  };

  const handleHelpSupport = () => {
    setIsUserMenuOpen(false);
    console.info('Navigate to help & support');
  };

  const handleCloseUserMenu = () => {
    setIsUserMenuOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    if (isUserMenuOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isUserMenuOpen]);

  const isMarketplace = pathname === ROUTE_PATHS.MARKETPLACE || pathname.endsWith('/marketplace');
  const isCollectionsRoute = pathname.endsWith('/collections');

  const hasGradientBackground =
    isHomeRoute ||
    isPlaygroundRoute ||
    isPromptLibraryRoute ||
    isMarketplace ||
    isDashboardRoute ||
    isCollectionsRoute ||
    isWorklistRoute;
  // const mainContentClassName = isHomeRoute
  //   ? 'p-0'
  //   : isPromptLibraryRoute
  //     ? 'pt-spacing-sm pb-spacing-xl pl-spacing-md pr-spacing-md'
  //     : `py-spacing-xl pl-[32px] pr-[32px] ${isMarketplace ? 'pt-0' : ''}`;

  return (
    <div
      className={`h-full min-h-0 flex flex-col overflow-hidden ${hasGradientBackground ? 'bg-transparent' : 'bg-bg-canvas'}`}
    >
      <div
        className={`flex-1 flex flex-col min-h-0 overflow-hidden relative ${
          isHomeRoute ||
          isPromptLibraryRoute ||
          isMarketplace ||
          isDashboardRoute ||
          isCollectionsRoute ||
          isWorklistRoute
            ? 'pb-0'
            : 'pb-[80px]'
        }`}
      >
        {(isHomeRoute ||
          isPlaygroundRoute ||
          isPromptLibraryRoute ||
          isMarketplace ||
          isDashboardRoute ||
          isCollectionsRoute ||
          isWorklistRoute) && <BackgroundGradient />}
        <Header isFixed={false} showLogo showRightActions />
        <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden flex-row items-stretch">
          <div className="flex-shrink-0 overflow-visible min-h-0 self-stretch h-full">
            <Sidebar
              onToggle={handleSidebarToggle}
              onUserMenuToggle={handleUserMenuToggle}
              isUserMenuOpen={isUserMenuOpen}
            />
          </div>
          <main
            className={`flex-1 min-h-0 self-stretch overflow-hidden ${
              isHomeRoute
                ? 'p-0'
                : `py-spacing-xl pl-[32px] pr-[32px] ${isMarketplace || isDashboardRoute || isCollectionsRoute || isWorklistRoute ? 'pt-0 pb-0' : ''}`
            }`}
          >
            <Outlet />
          </main>
        </div>
      </div>

      {isUserMenuOpen && (
        <div ref={userMenuRef}>
          <UserMenu
            position={userMenuPosition}
            onClose={handleCloseUserMenu}
            onLogout={handleLogout}
            onSettings={handleSettings}
            onHelpSupport={handleHelpSupport}
          />
        </div>
      )}
    </div>
  );
};

export default Layout;
