// Renders the old `web` route tree as DESCENDANT routes (useRoutes) under the Canvas
// shell's existing <BrowserRouter> — no second router.
//
// This re-uses the old app's `routes` config verbatim and replicates the assembly from
// web/src/router/index.tsx (root Layout wrapping the layout routes; HOME and bypassLayout
// routes as siblings; the old `*` as the innermost fallback). The only change vs the old
// router is createBrowserRouter/RouterProvider → useRoutes. Basename is handled by the
// shell's BrowserRouter, so it's omitted here.
import React, { Suspense } from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';

import Layout from '@/components/Layout';
import { useLegacyChromeContext } from '@/contexts/LegacyChromeContext';
import { ROUTE_PATHS } from '@/router/paths';
import { routes } from '@/router/routes';
import type { RouteHandle } from '@/router/types';
import { LegacyAgentsPage } from './LegacyAgentsPage';
import { LegacyCreateAgentCapture } from './LegacyCreateAgentCapture';

const shouldBypassLayout = (route: { handle?: RouteHandle }): boolean =>
  route.handle?.bypassLayout === true;

/** Agent Studio under /home so it keeps the Reinvention app sidebar (same as Agents list). */
const AgentStudioPage = React.lazy(() =>
  import('../../agents/src/pages/AgentStudioPage').then((m) => ({ default: m.AgentStudioPage })),
);

/**
 * Shell `contentChrome: 'page'` uses main padding 0 — Studio just fills the slot.
 * Legacy Layout padded with py-spacing-xl + 32px sides; negative margins cancelled that.
 */
const studioFillStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  minHeight: 0,
  height: '100%',
  width: '100%',
  overflow: 'hidden',
};

/** Cancel legacy Layout content padding so Studio chrome is full-bleed (rollback path). */
const studioLegacyBleedStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  minHeight: 0,
  height: 'calc(100% + 2 * var(--spacing-xl, 1.25rem))',
  width: 'calc(100% + 64px)',
  margin: 'calc(-1 * var(--spacing-xl, 1.25rem)) -32px',
  overflow: 'hidden',
};

function AgentStudioBleed({ children }: { children: React.ReactNode }) {
  const { hideLegacyChrome } = useLegacyChromeContext();
  return (
    <div
      data-testid="legacy-agent-studio-bleed"
      style={hideLegacyChrome ? studioFillStyle : studioLegacyBleedStyle}
    >
      {children}
    </div>
  );
}

function withStudioHomeChildren(children: RouteObject[] | undefined): RouteObject[] {
  const next = [...(children ?? [])];

  // Home index: intercept HomePlusMenu "Create Agent" → Studio (no web/ edit).
  // Wrap the existing element so journey preload from web routes is preserved.
  const homeIdx = next.findIndex((child) => child.index === true);
  if (homeIdx >= 0) {
    const original = next[homeIdx];
    next[homeIdx] = {
      ...original,
      element: (
        <LegacyCreateAgentCapture testId="legacy-home-page">
          {original.element}
        </LegacyCreateAgentCapture>
      ),
    };
  }

  const agentsIdx = next.findIndex((child) => child.path === 'agents');
  if (agentsIdx >= 0) {
    next[agentsIdx] = {
      ...next[agentsIdx],
      element: (
        <Suspense fallback={null}>
          <LegacyAgentsPage />
        </Suspense>
      ),
    };
  }

  const hasStudio = next.some((child) => child.path === 'agents/studio');
  if (!hasStudio) {
    next.push({
      path: 'agents/studio',
      element: (
        <Suspense fallback={null}>
          <AgentStudioBleed>
            <AgentStudioPage />
          </AgentStudioBleed>
        </Suspense>
      ),
    });
  }

  return next;
}

export const LegacyRoutes: React.FC = () => {
  const routesWithLayout = routes
    .filter(
      (route) =>
        route.path !== '*' &&
        !shouldBypassLayout(route) &&
        route.path !== ROUTE_PATHS.HOME,
    )
    .map((route) => {
      if (route.path === '/') {
        const { path: _path, ...rest } = route;
        return { index: true as const, ...rest };
      }
      return route;
    }) as RouteObject[];

  const homeRoute = routes.find((route) => route.path === ROUTE_PATHS.HOME);
  const homeRouteWithStudio: RouteObject | undefined = homeRoute
    ? {
        ...(homeRoute as RouteObject),
        children: withStudioHomeChildren((homeRoute as RouteObject).children),
      }
    : undefined;
  const routesWithoutLayout = routes.filter(
    (route) => route.path !== '*' && shouldBypassLayout(route),
  );
  const catchAllRoute = routes.find((route) => route.path === '*');

  const element = useRoutes([
    {
      path: '/',
      element: (
        <Suspense fallback={null}>
          <Layout />
        </Suspense>
      ),
      children: routesWithLayout,
    },
    ...(homeRouteWithStudio ? [homeRouteWithStudio] : []),
    ...routesWithoutLayout,
    ...(catchAllRoute ? [catchAllRoute] : []),
  ]);

  return <Suspense fallback={null}>{element}</Suspense>;
};
