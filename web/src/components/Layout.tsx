import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';

import { useAuth } from '../auth/hooks/useAuth';
import { getConfig } from '../config/runtime';
import { formatDocumentTitle, resolveRouteTitleKey } from '../i18n/routeTitle';
import { ROUTE_PATHS } from '../router/paths';
import { clearCanvasTabPersistence } from '../stores/canvasSessionStore';
import { useNotificationStore } from '../stores/notificationStore';

import { useLegacyChromeContext } from '../contexts/LegacyChromeContext';
import { BackgroundGradient } from './BackgroundGradient';
import Header from './Header';
import { NotificationCenter } from './NotificationCenter';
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
const NOTIFICATION_EXPANDED_ROOT_ID = 'notification-expanded-root';

const Layout: React.FC<LayoutProps> = ({ app = false }) => {
  const { pathname } = useLocation();
  const { t } = useTranslation('navigation');
  const isExpanded = useNotificationStore((s) => s.isExpanded);
  const isHomeRoute = pathname === ROUTE_PATHS.HOME;
  const isPromptLibraryRoute = pathname === ROUTE_PATHS.PROMPT_LIBRARY;
  const isPlaygroundRoute = pathname === ROUTE_PATHS.PLAYGROUND;
  const isDashboardRoute = pathname === ROUTE_PATHS.DASHBOARD || pathname.endsWith('/dashboard');
  const isAmsIncidentsRoute =
    pathname === ROUTE_PATHS.AMS_INCIDENTS || pathname.endsWith('/ams-incidents');
  const isWorklistRoute = pathname === ROUTE_PATHS.WORKLIST || pathname.endsWith('/worklist');
  const supportRoutePath = `${ROUTE_PATHS.HOME}${ROUTE_PATHS.SUPPORT}`;
  const isSupportRoute = pathname === supportRoutePath;
  const [_isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState({ x: 0, y: 0 });
  const { logout } = useAuth();
  const { hideLegacyChrome } = useLegacyChromeContext();

  // Shell owns all chrome — drop every Layout wrapper and just render content.
  if (hideLegacyChrome) {
    return <Outlet />;
  }

  useEffect(() => {
    if (!app || isPublicRoute(pathname)) {
      return;
    }

    const routeTitleKey = resolveRouteTitleKey(pathname);
    document.title = formatDocumentTitle(routeTitleKey, t);
  }, [app, pathname, t]);

  // Public routes: Header (logo only, no right icons) + main content.
  // overflow-y-auto so content (e.g. AuthLogoutPage with min-h-screen) can scroll.
  if (!app && isPublicRoute(pathname)) {
    return (
      <div className="flex h-screen-dynamic flex-col bg-bg-canvas">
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
      <div className="flex h-screen-dynamic flex-col bg-bg-canvas">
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
    clearCanvasTabPersistence();
    logout();
  };

  const handleSettings = () => {
    setIsUserMenuOpen(false);
    console.info('Navigate to settings');
  };

  const handleAboutReinvention = () => {
    setIsUserMenuOpen(false);
    const micrositeUrl = getConfig('VITE_MICROSITE_URL').trim();
    if (!micrositeUrl) {
      console.warn('Missing VITE_MICROSITE_URL configuration for About Reinvention');
      return;
    }
    window.open(micrositeUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCloseUserMenu = () => {
    setIsUserMenuOpen(false);
  };

  const isMarketplace = pathname === ROUTE_PATHS.MARKETPLACE || pathname.endsWith('/marketplace');
  const isCollectionsRoute = pathname.endsWith('/collections');
  const isProjectsRoute =
    pathname === ROUTE_PATHS.PROJECTS ||
    pathname.endsWith('/projects') ||
    /\/(projects|archive)\/[^/]+/.test(pathname);

  const hasGradientBackground =
    isHomeRoute ||
    isPlaygroundRoute ||
    isPromptLibraryRoute ||
    isDashboardRoute ||
    isAmsIncidentsRoute ||
    isCollectionsRoute ||
    isProjectsRoute ||
    isWorklistRoute ||
    isSupportRoute;

  return (
    <div
      className={`layout-app h-full min-h-screen-dynamic flex flex-col overflow-hidden ${hasGradientBackground ? 'bg-transparent' : 'bg-bg-canvas'}`}
    >
      <div
        className={`app-layout-shell h-full flex flex-col min-h-0 overflow-hidden relative ${
          isHomeRoute ||
          isPromptLibraryRoute ||
          isMarketplace ||
          isDashboardRoute ||
          isAmsIncidentsRoute ||
          isCollectionsRoute ||
          isProjectsRoute ||
          isWorklistRoute
            ? 'pb-0'
            : 'pb-0'
        }`}
      >
        {(isHomeRoute ||
          isPlaygroundRoute ||
          isPromptLibraryRoute ||
          isMarketplace ||
          isDashboardRoute ||
          isAmsIncidentsRoute ||
          isCollectionsRoute ||
          isProjectsRoute ||
          isWorklistRoute ||
          isSupportRoute) && <BackgroundGradient />}
        <Header isFixed={false} showLogo showRightActions />
         <NotificationCenter />
        <div className="relative z-20 flex-1 flex min-h-0 overflow-hidden flex-row items-stretch">
          <div className="flex-shrink-0 overflow-visible min-h-0 self-stretch h-full">
            <Sidebar
              onToggle={handleSidebarToggle}
              onUserMenuToggle={handleUserMenuToggle}
              isUserMenuOpen={isUserMenuOpen}
            />
          </div>
          {/* Main content: hidden when notification expanded view is open (stays mounted so state is preserved). */}
          <main
            className={`flex-1 min-h-0 min-w-0 self-stretch ${
              isProjectsRoute || isSupportRoute ? 'overflow-y-auto' : 'overflow-hidden'
            } ${
              isHomeRoute
                ? 'p-0'
                : `py-spacing-xl pl-[32px] pr-[32px] ${isMarketplace || isDashboardRoute || isAmsIncidentsRoute || isCollectionsRoute || isProjectsRoute || isWorklistRoute || isSupportRoute ? 'pt-0 pb-0' : ''}`
            } ${isExpanded ? 'hidden' : ''}`}
          >
            <Outlet />
          </main>
          {/* Slot: 98% height so panel bottom aligns with sidebar (sidebar unchanged at 98%). */}
          <div
            id={NOTIFICATION_EXPANDED_ROOT_ID}
            className={`flex min-h-0 flex-1 min-w-0 flex-col overflow-hidden ${!isExpanded ? 'hidden' : ''} ${
              isExpanded ? 'h-[98%] max-h-[98%] self-start pl-[32px] pr-[32px]' : ''
            }`}
            aria-hidden={!isExpanded}
          />
        </div>
      </div>

      {isUserMenuOpen && (
        <UserMenu
          position={userMenuPosition}
          onClose={handleCloseUserMenu}
          onLogout={handleLogout}
          onSettings={handleSettings}
          onAboutReinvention={handleAboutReinvention}
        />
      )}
    </div>
  );
};

export default Layout;
