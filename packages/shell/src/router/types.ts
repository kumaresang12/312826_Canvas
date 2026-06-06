/**
 * Router type definitions
 */

import type React from 'react';

export type {
  NavigationItem,
  RouteHandle,
  ShellNavigationItem,
  ShellRouteHandle,
} from '@riai/shell-contracts';

export interface RouteConfig {
  path: string;
  name: string;
  requiresAuth?: boolean;
  component: React.ComponentType;
}
