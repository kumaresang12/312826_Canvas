import type { RouteObject } from 'react-router-dom';

import { AuthCallback } from '../auth/components/AuthCallback';
import { ProtectedRoute } from '../auth/components/ProtectedRoute';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import SuccessToastExample from '../components/successToastExample';
import CanvasPage from '../pages/CanvasPage';
import ExampleScreen from '../pages/ExampleScreen';
import HomePage from '../pages/HomePage';
import LoginPage from '../pages/LoginPage';
import NotFoundPage from '../pages/NotFoundPage';
import TypographyDemo from '../pages/TypographyDemo';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';

/**
 * Application route configuration
 * Define all routes here for centralized management
 */
export const routes: RouteObject[] = [
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/auth/callback',
    element: <AuthCallback />,
  },
  {
    path: '/unauthorized',
    element: <UnauthorizedPage />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <Layout />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'canvas',
        element: <CanvasPage />,
      },
      {
        path: 'example',
        element: <ExampleScreen />,
      },
      {
        path: 'typography-demo',
        element: <TypographyDemo />,
      },
      {
        path: 'loader',
        element: <Loader />,
      },
      {
        path: 'success-toast',
        element: <SuccessToastExample />,
      },
    ],
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
];

/**
 * Route paths as constants for type-safe navigation
 */
export const ROUTE_PATHS = {
  HOME: '/',
  CANVAS: '/canvas',
  EXAMPLE: '/example',
  TYPOGRAPHY_DEMO: '/typography-demo',
  SUCCESS_TOAST: '/success-toast',
  LOGIN: '/login',
  AUTH_CALLBACK: '/auth/callback',
} as const;

export type RoutePath = (typeof ROUTE_PATHS)[keyof typeof ROUTE_PATHS];
