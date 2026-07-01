import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

/**
 * Controls how the content area is framed:
 *
 * 'tabular' — shell owns the card chrome. A full-width tab bar sits at the top
 *             of the card, and PageLayout.standard strips its own border/bg so
 *             there is no double-card. Use for navigation-heavy content pages.
 *
 * 'page'    — PageLayout owns the card. The shell renders no frame or tab bar.
 *             Use for landing pages, dashboards, and other full-canvas views.
 *
 * Defaults to 'tabular' when a tabBar component is provided, 'page' otherwise.
 */
export type ContentChrome = 'tabular' | 'page';

export interface LayoutProps {
  /** Chrome component for the top bar. Defaults to the built-in Header. */
  header?: React.ComponentType;
  /** Chrome component for the side navigation. Defaults to the built-in Sidebar. */
  sidebar?: React.ComponentType;
  /**
   * Tab bar component rendered at the top of the content card (tabular chrome only).
   * Providing this implicitly sets contentChrome to 'tabular' unless overridden.
   */
  tabBar?: React.ComponentType;
  /**
   * Explicit chrome mode. When omitted, derived from tabBar:
   *   tabBar present → 'tabular'
   *   tabBar absent  → 'page'
   */
  contentChrome?: ContentChrome;
}

/**
 * Shell chrome wrapper used as a React Router layout route element: a
 * full-width header on top, then the floating sidebar + the main content area
 * (where the route's PageLayout renders via <Outlet />).
 *
 * Two content chrome modes (see ContentChrome):
 *   'tabular' — shell owns the card border + tab bar as one visual unit.
 *               PageLayout.standard strips its own card via a CSS descendant
 *               selector on [data-canvas-content-frame].
 *   'page'    — no shell card frame, no tab bar. PageLayout handles its own card.
 *               Use for full-canvas landing pages (home, dashboards).
 *
 * Three levels of swappability:
 *   1. Whole chrome: pass a different `layout` to <AppRoutes/>.
 *   2. A single region: pass `header` / `sidebar` / `tabBar` / `contentChrome`.
 *   3. Chrome atoms: swap @riai/canvas-ui primitives or PageLayout variants.
 *
 * Routes with bypassLayout: true render outside this component entirely.
 */
export const Layout: React.FC<LayoutProps> = ({
  header: HeaderComponent = Header,
  sidebar: SidebarComponent = Sidebar,
  tabBar: TabBarComponent,
  contentChrome,
}) => {
  // Derive the effective chrome mode: explicit prop wins; otherwise infer from
  // whether a tab bar was provided.
  const chrome: ContentChrome = contentChrome ?? (TabBarComponent ? 'tabular' : 'page');
  const isTabular = chrome === 'tabular';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        overflow: 'hidden',
        background: 'var(--color-bg-default)',
        position: 'relative',
      }}
    >
      {/* Full-width, transparent, borderless header (logo + actions) */}
      <HeaderComponent />

      {/* Below the header: floating sidebar + main content column. */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'row',
          minHeight: 0,
          // overflowY: 'scroll',
          gap: 'var(--spacing-20)',
        }}
      >
        <SidebarComponent />
        <main
          style={{
            flex: 1,
            minWidth: 0,
            // overflow: 'hidden',
            // Outer spacing. Tabular chrome: shell frame provides the card edges.
            // Page chrome: PageLayout provides its own card with its own margins.
            padding: isTabular ? '0px 20px 20px 0' : '0'
          }}
        >
          {isTabular ? (
            /*
             * Tabular chrome: shell-owned card wrapping tab bar + page content
             * as one visual unit. PageLayout.standard strips its own card styles
             * via [data-canvas-content-frame] .canvas-page--standard { ... } in
             * @riai/canvas-ui styles.css.
             */
            <div
              data-canvas-content-frame=""
              style={{
                // height: '100%',
                display: 'flex',
                flexDirection: 'column',
                // overflow: 'hidden',
                // background: 'var(--color-bg-white)',
                border: 'var(--size-hairline) solid var(--color-border-default)',
                borderRadius: 'var(--radius-lg)',
              }}
            >
              {TabBarComponent && <TabBarComponent />}
              <div style={{ flex: 1, minHeight: 0}}>
                <Outlet />
              </div>
            </div>
          ) : (
            /*
             * Page chrome: no shell card, no tab bar. PageLayout owns the card
             * with its standard margin/border/radius. Used for landing pages and
             * full-canvas views.
             */
            <div style={{ height: '100%',overflowY: 'scroll' }}>
              <Outlet />
            </div>
          )}
        </main>
      </div>
      {/* Notification compact dropdown portals here (floats above page content) */}
      <div id="canvas-notification-panel-root" />
      {/*
       * Notification expanded full-screen view portals here.
       * Placed inside the layout (not body) so it covers only the content area,
       * leaving the header and sidebar visible — matching legacy #notification-expanded-root.
       */}
      <div id="canvas-notification-expanded-root" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
    </div>
  );
};
