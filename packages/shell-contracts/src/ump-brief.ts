import type { ComponentType } from 'react';

/** Identifies a feature module registered with the shell. */
export interface FeatureModuleDescriptor {
  id: string;
  displayName: string;
  routePath: string;
}

/**
 * Host API exposed by @riai/shell for @riai/ump-brief and other feature modules.
 * Implementations live in the shell; consumers depend only on this contract.
 */
export interface UmpBriefHostApi {
  openBrief: (briefId: string) => void;
  closeBrief: () => void;
  navigateTo: (path: string) => void;
}

/** Props for a feature panel mounted inside the shell. */
export interface FeaturePanelProps {
  hostApi: UmpBriefHostApi;
}

/** Lazy-loadable feature module surface. */
export interface FeatureModule {
  descriptor: FeatureModuleDescriptor;
  Panel: ComponentType<FeaturePanelProps>;
}
