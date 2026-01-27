import React from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';

import Layout from '../components/Layout';

import { routes } from './routes';

/**
 * Create the router with layout wrapper
 * Note: Strategy page uses AppShell layout directly, not the standard Layout
 */
const strategyRoutes = routes.filter(
  (route) =>
    route.path === '/strategy' ||
    (typeof route.path === 'string' && route.path.startsWith('/strategy'))
);
const otherRoutes = routes.filter(
  (route) =>
    route.path !== '/strategy' &&
    route.path !== '*' &&
    (typeof route.path !== 'string' || !route.path.startsWith('/strategy'))
);
const catchAllRoute = routes.find((route) => route.path === '*');

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: otherRoutes,
  },
  ...strategyRoutes,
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
