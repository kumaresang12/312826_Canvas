import type { RouteObject } from 'react-router-dom';

import Loader from '../components/Loader';
import SuccessToastExample from '../components/successToastExample';
import CanvasPage from '../pages/CanvasPage';
import ExampleScreen from '../pages/ExampleScreen';
import HomePage from '../pages/HomePage';
import IconShowcasePage from '../pages/IconShowcasePage';
import NotFoundPage from '../pages/NotFoundPage';
import StrategyPage from '../pages/StrategyPage';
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
    path: '/strategy',
    element: <StrategyPage />,
  },
  {
    path: '/strategy/:sessionId',
    element: <StrategyPage />,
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
    path: '/icon-showcase',
    element: <IconShowcasePage />,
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
  STRATEGY: '/strategy',
  CANVAS: '/canvas',
  EXAMPLE: '/example',
  TYPOGRAPHY_DEMO: '/typography-demo',
  ICON_SHOWCASE: '/icon-showcase',
  SUCCESS_TOAST: '/success-toast',
} as const;

export type RoutePath = (typeof ROUTE_PATHS)[keyof typeof ROUTE_PATHS];
