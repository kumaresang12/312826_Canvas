import React from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';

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
const routesWithLayout = routes.filter((route) => route.path !== '*' && !shouldBypassLayout(route));
const routesWithoutLayout = routes.filter(
  (route) => route.path !== '*' && shouldBypassLayout(route)
);
const catchAllRoute = routes.find((route) => route.path === '*');

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: routesWithLayout,
  },
  ...routesWithoutLayout,
  ...(catchAllRoute ? [catchAllRoute] : []),
]);

/**
 * App Router Component
 * Provides routing functionality to the application
 */
const AppRouter: React.FC = () => {
  return <RouterProvider router={router} />;
};

export default AppRouter;
