import React from 'react';
import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router-dom';

import Layout from '../components/Layout';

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
 * Create the router with layout wrapper
 * Routes with handle.bypassLayout = true use their own layout (e.g., AppShell)
 * instead of the standard Layout wrapper
 */
const routesWithLayout = routes
  .filter((route) => route.path !== '*' && !shouldBypassLayout(route))
  .map((route) => {
    // Root path '/' must be an index route when nested under parent path '/'
    if (route.path === '/') {
      const { path: _path, ...rest } = route;
      return { index: true as const, ...rest };
    }
    return route;
  }) as RouteObject[];
const routesWithoutLayout = routes.filter(
  (route) => route.path !== '*' && shouldBypassLayout(route)
);
const catchAllRoute = routes.find((route) => route.path === '*');

const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Layout />,
      children: routesWithLayout,
    },
    ...routesWithoutLayout,
    ...(catchAllRoute ? [catchAllRoute] : []),
  ],
  {
    basename: import.meta.env.BASE_URL,
  }
);

/**
 * App Router Component
 * Provides routing functionality to the application
 */
const AppRouter: React.FC = () => {
  return <RouterProvider router={router} />;
};

export default AppRouter;
