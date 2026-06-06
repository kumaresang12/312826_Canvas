import React, { Suspense } from 'react';
import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router-dom';

const Layout = React.lazy(() => import('../components/Layout'));

import { ROUTE_PATHS } from './paths';
import { routes } from './routes';
import type { RouteHandle } from './types';

/**
 * Helper function to check if a route should bypass the standard layout
 * Uses the route's handle metadata for configuration-based routing
 */
const shouldBypassLayout = (route: { handle?: RouteHandle }): boolean => {
  return route.handle?.bypassLayout === true;
};

/**
 * Routes that use the root Layout (single Header). Excludes HOME so /home
 * is not wrapped in Layout twice (HOME route already uses Layout app).
 */
const routesWithLayout = routes
  .filter(
    (route) =>
      route.path !== '*' &&
      !shouldBypassLayout(route) &&
      route.path !== ROUTE_PATHS.HOME
  )
  .map((route) => {
    if (route.path === '/') {
      const { path: _path, ...rest } = route;
      return { index: true as const, ...rest };
    }
    return route;
  }) as RouteObject[];

/** HOME and its children use Layout app (sidebar + header) — render once, no root Layout wrap */
const homeRoute = routes.find((route) => route.path === ROUTE_PATHS.HOME);

const routesWithoutLayout = routes.filter(
  (route) => route.path !== '*' && shouldBypassLayout(route)
);
const catchAllRoute = routes.find((route) => route.path === '*');

// Get base path from Vite's BASE_URL (set via vite.config.ts base option)
// Remove trailing slash as React Router expects basename without it
// If BASE_URL is '/' (root), basename should be undefined (no base path)
const baseUrl = import.meta.env.BASE_URL || '/';
const basename = baseUrl === '/' ? undefined : baseUrl.replace(/\/$/, '');

const router = createBrowserRouter(
  [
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
  ],
  {
    basename,
  }
);

/**
 * App Router Component
 * Provides routing functionality to the application
 */
const AppRouter: React.FC = () => {
  return (
    <Suspense fallback={null}>
      <RouterProvider router={router} />
    </Suspense>
  );
};

export default AppRouter;
