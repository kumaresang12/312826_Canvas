import React from 'react';
import { useLocation } from 'react-router-dom';
import { Layout } from '@riai/canvas-shell';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { AppTabBar } from './AppTabBar';
import { AppNotificationHost } from './AppNotificationHost';
import { useNotificationStore } from '@/stores/notificationStore';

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
  const isExpanded = useNotificationStore((s) => s.isExpanded);

  return (
    <>
      <AppNotificationHost />
      {/* Keep Layout mounted while expanded so playground/session state is preserved. */}
      <div
        style={{
          display: isExpanded ? 'none' : 'contents',
        }}
        aria-hidden={isExpanded}
      >
        <Layout
          header={AppHeader}
          sidebar={AppSidebar}
          tabBar={AppTabBar}
          contentChrome={isTabular ? 'tabular' : 'page'}
        />
      </div>
      {/* When expanded, keep the shell header so minimize/close stay reachable. */}
      {isExpanded ? <AppHeader /> : null}
    </>
  );
};
