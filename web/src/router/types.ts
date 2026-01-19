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
