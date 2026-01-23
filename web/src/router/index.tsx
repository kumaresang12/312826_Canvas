import React from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';

import LoginPage from '../pages/LoginPage';

import { routes } from './routes';

/**
 * Create the router with layout wrapper
 */
const router = createBrowserRouter([
  {
    path: '/',
    element: <LoginPage />,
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
