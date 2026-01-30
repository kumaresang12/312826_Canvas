/**
 * Router type definitions
 */

import type React from 'react';

export interface RouteConfig {
  path: string;
  name: string;
  requiresAuth?: boolean;
  component: React.ComponentType;
}

export interface NavigationItem {
  label: string;
  path: string;
  icon?: React.ComponentType;
}

/**
 * Route metadata for configuration-based routing
 * Uses React Router's built-in `handle` property
 */
export interface RouteHandle {
  /**
   * If true, this route bypasses the standard Layout wrapper
   * and uses its own layout (e.g., AppShell)
   */
  bypassLayout?: boolean;
}
