import type { FeatureModule } from '@riai/shell-contracts';
import { umpBriefModule } from '@riai/ump-brief';

/** Registered feature modules consumed by the shell. */
export const featureModules: FeatureModule[] = [umpBriefModule];

export { umpBriefModule };
