import React from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';

import Layout from '../components/Layout';

import { routes } from './routes';

/**
 * Create the router with layout wrapper
 */
const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: routes,
  },
]);

/**
 * App Router Component
 * Provides routing functionality to the application
 */
const AppRouter: React.FC = () => {
  return <RouterProvider router={router} />;
};

export default AppRouter;
