/**
 * @riai/shell-contracts
 *
 * Shared TypeScript contracts between the Canvas shell and feature packages.
 * No runtime logic — types and interfaces only.
 */

export type {
  FeatureModule,
  FeatureModuleDescriptor,
  FeaturePanelProps,
  UmpBriefHostApi,
} from './ump-brief';

export type {
  RuntimeConfig,
  ShellChatCreatedHandler,
  ShellChatInitiator,
  ShellLayoutProps,
  ShellNavigationItem,
  ShellRouteHandle,
} from './shell';

/** @deprecated Use ShellNavigationItem — kept for incremental migration. */
export type NavigationItem = import('./shell').ShellNavigationItem;

/** @deprecated Use ShellRouteHandle — kept for incremental migration. */
export type RouteHandle = import('./shell').ShellRouteHandle;
