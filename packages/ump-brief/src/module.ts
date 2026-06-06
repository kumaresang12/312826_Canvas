import type { FeatureModule } from '@riai/shell-contracts';

import { UmpBriefPanel } from './UmpBriefPanel';

export const UMP_BRIEF_ROUTE_PATH = '/ump-brief';

export const umpBriefModule: FeatureModule = {
  descriptor: {
    id: 'ump-brief',
    displayName: 'UMP Brief',
    routePath: UMP_BRIEF_ROUTE_PATH,
  },
  Panel: UmpBriefPanel,
};
