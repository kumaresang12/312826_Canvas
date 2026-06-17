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
import { ROUTE_PATHS } from '@/router/paths';
import { routes } from '@/router/routes';
import type { RouteHandle } from '@/router/types';

const shouldBypassLayout = (route: { handle?: RouteHandle }): boolean =>
  route.handle?.bypassLayout === true;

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
    ...(homeRoute ? [homeRoute] : []),
    ...routesWithoutLayout,
    ...(catchAllRoute ? [catchAllRoute] : []),
  ]);

  return <Suspense fallback={null}>{element}</Suspense>;
};
