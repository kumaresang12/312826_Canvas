import type { RouteObject } from 'react-router-dom';

import Loader from '../components/Loader';
import SuccessToastExample from '../components/successToastExample';
import CanvasPage from '../pages/CanvasPage';
import ExampleScreen from '../pages/ExampleScreen';
import HomePage from '../pages/HomePage';
import NotFoundPage from '../pages/NotFoundPage';
import TypographyDemo from '../pages/TypographyDemo';

/**
 * Application route configuration
 * Define all routes here for centralized management
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <HomePage />,
  },
  {
    path: '/canvas',
    element: <CanvasPage />,
  },
  {
    path: '/example',
    element: <ExampleScreen />,
  },
  {
    path: '/typography-demo',
    element: <TypographyDemo />,
  },
  {
    path: '/loader',
    element: <Loader />,
  },
  {
    path: '/success-toast',
    element: <SuccessToastExample />,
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
  SUCCESS_TOASTER: '/success-toaster',
} as const;

export type RoutePath = (typeof ROUTE_PATHS)[keyof typeof ROUTE_PATHS];
