import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

export interface LayoutProps {
  /** Chrome component for the top bar. Defaults to the built-in Header. */
  header?: React.ComponentType;
  /** Chrome component for the side navigation. Defaults to the built-in Sidebar. */
  sidebar?: React.ComponentType;
}

/**
 * Shell chrome wrapper used as a React Router layout route element: a
 * full-width header on top, then the floating sidebar + the main content area
 * (where the route's PageLayout renders via <Outlet />).
 *
 * Three levels of swappability for an undecided UX:
 *   1. Whole chrome: pass a different `layout` to <AppRoutes/>.
 *   2. A single region: pass `header` / `sidebar` here (built-ins are defaults).
 *   3. Chrome atoms / page styles: swap the @riai/canvas-ui primitives, recompose
 *      the Header slots, or override a PageLayout variant via the registry.
 *
 * Page backgrounds: the per-page backdrop (centered hero image) is provided by
 * the route's PageLayout (@riai/canvas-ui), not here.
 *
 * Routes with bypassLayout: true render outside this component (at the Routes
 * root in routes.tsx), so they get a full-screen canvas with no chrome.
 */
export const Layout: React.FC<LayoutProps> = ({
  header: HeaderComponent = Header,
  sidebar: SidebarComponent = Sidebar,
}) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      overflow: 'hidden',
      background: 'var(--color-bg-default)',
    }}
  >
    {/* Full-width, transparent, borderless header (logo + actions) */}
    <HeaderComponent />

    {/* Below the header: floating sidebar + main content. <main> is a
        transparent container; the route's PageLayout owns padding + scroll
        (and the white card for 'standard' views). */}
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'row',
        minHeight: 0,
        overflow: 'hidden',
        // Gap between the floating sidebar and the content area
        gap: 'var(--spacing-20)',
      }}
    >
      <SidebarComponent />
      <main
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          background: 'transparent',
        }}
      >
        <Outlet />
      </main>
    </div>
  </div>
);
