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
 *   'page'    — everything else for content framing; the sidebar IS the primary nav.
 *               Home, Marketplace, Projects, Agents, Favorites use this.
 *
 * Tab bar is always mounted (not only in tabular routes). Unmounting it on
 * Favorites/Marketplace caused a race: opening a second favorite remounted the
 * tab manager after JourneyPage REPLACE'd to `/playground`, so the new chat
 * overwrote the previous playground tab instead of opening a new one.
 * AppTabBar already returns null when there are no tabs.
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
      tabBar={AppTabBar}
      contentChrome={isTabular ? 'tabular' : 'page'}
    />
  );
};
