import React from 'react';
import { useLocation } from 'react-router-dom';
import { Layout } from '@riai/canvas-shell';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { AppTabBar } from './AppTabBar';

/**
 * RIAI-specific shell layout. Decides the chrome template per route:
 *
 *   'tabular' — routes where the shell owns the tab bar as a workspace concept:
 *               - /home/dashboard and sub-paths: dashboard multi-pane workspace
 *               - /playground and sub-paths: chat/canvas workspace
 *
 *   'page'    — everything else. No tab bar; the sidebar IS the navigation.
 *               Home, Marketplace, Projects, Agents, Favorites all use this.
 */
function isTabularContext(pathname: string): boolean {
  return (
    pathname === '/home/dashboard' ||
    pathname.startsWith('/home/dashboard/') ||
    pathname === '/playground' ||
    pathname.startsWith('/playground/')
  );
}

export const AppLayout: React.FC = () => {
  const { pathname } = useLocation();
  const isTabular = isTabularContext(pathname);

  return (
    <Layout
      header={AppHeader}
      sidebar={AppSidebar}
      tabBar={isTabular ? AppTabBar : undefined}
      contentChrome={isTabular ? 'tabular' : 'page'}
    />
  );
};
