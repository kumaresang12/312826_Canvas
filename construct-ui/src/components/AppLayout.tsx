import React from 'react';
import { useLocation } from 'react-router-dom';
import { Layout } from '@riai/canvas-shell';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { AppTabBar } from './AppTabBar';
import { AppNotificationHost } from './AppNotificationHost';
import { useNotificationStore } from '@/stores/notificationStore';
import { useHomeShellFill } from './useHomeShellFill';
import './app-layout-home.css';
/* Tabular PageLayout (.canvas-page) height fill + canvas host sizing (Fix 7). */
import '../../packages/canvas/src/canvas-shell.css';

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
 * `/home` → useHomeShellFill marks <html data-riai-home-fill> so CSS can give
 * shell `page` chrome a full-height main (shell only does that for tabular/card).
 *
 * Tab bar is always mounted (not only in tabular routes). Unmounting it on
 * Favorites/Marketplace caused a race: opening a second favorite remounted the
 * tab manager after JourneyPage REPLACE'd to `/playground`, so the new chat
 * overwrote the previous playground tab instead of opening a new one.
 * AppTabBar already returns null when there are no tabs.
 *
 * Expanded notifications mirror legacy AppShell: header + sidebar stay visible;
 * only the main content is replaced by `#notification-expanded-root`. Layout
 * stays mounted (hidden) so playground/session state is preserved. The portal
 * target stays mounted (only visibility/styles change) so expand does not
 * detach an in-flight portal.
 */
function isTabularContext(pathname: string): boolean {
  return (
    pathname === '/home/dashboard' ||
    pathname.startsWith('/home/dashboard/') ||
    pathname === '/playground' ||
    pathname.startsWith('/playground/')
  );
}

/** Match .app-shell__notification-expanded so the portaled panel fills the main slot. */
const expandedRootStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  flex: '1 1 auto',
  minHeight: 0,
  minWidth: 0,
  overflow: 'hidden',
  boxSizing: 'border-box',
  marginRight: 20,
  marginBottom: 20,
  padding: '0 32px',
};

export const AppLayout: React.FC = () => {
  const { pathname } = useLocation();
  const isTabular = isTabularContext(pathname);
  const isExpanded = useNotificationStore((s) => s.isExpanded);
  useHomeShellFill(pathname);

  return (
    <div
      style={
        isExpanded
          ? {
              display: 'flex',
              flexDirection: 'column',
              height: '100vh',
              minHeight: 0,
              width: '100%',
              overflow: 'hidden',
              background: 'var(--color-bg-default)',
            }
          : { display: 'contents' }
      }
    >
      <AppNotificationHost />

      {/* Same chrome as shell Layout / legacy AppShell: header + sidebar beside main. */}
      {isExpanded ? <AppHeader /> : null}

      <div
        style={
          isExpanded
            ? {
                flex: 1,
                display: 'flex',
                flexDirection: 'row',
                minHeight: 0,
                gap: 20,
              }
            : { display: 'contents' }
        }
      >
        {isExpanded ? <AppSidebar /> : null}

        <div
          id="notification-expanded-root"
          className="app-shell__notification-expanded"
          style={isExpanded ? expandedRootStyle : { display: 'none' }}
          aria-hidden={!isExpanded}
        />
      </div>

      {/* Keep Layout mounted while expanded so playground/session state is preserved. */}
      <div
        style={{ display: isExpanded ? 'none' : 'contents' }}
        aria-hidden={isExpanded}
      >
        <Layout
          header={AppHeader}
          sidebar={AppSidebar}
          tabBar={AppTabBar}
          contentChrome={isTabular ? 'tabular' : 'page'}
        />
      </div>
    </div>
  );
};
