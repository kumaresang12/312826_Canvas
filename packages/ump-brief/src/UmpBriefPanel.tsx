import { Typography } from '@riai/reusable-components';
import React from 'react';

import type { UmpBriefPanelProps } from './types';

/** Minimal UMP Brief placeholder — feature shell only for now. */
export const UmpBriefPanel: React.FC<UmpBriefPanelProps> = ({ hostApi }) => {
  return (
    <div className="flex flex-col items-center justify-center gap-spacing-md p-spacing-xl min-h-[240px] text-center">
      <Typography variant="h2">Hello UMP</Typography>
      <Typography variant="body-md" className="text-text-secondary max-w-md">
        UMP Brief feature module is connected. Replace this panel with full brief workflows when ready.
      </Typography>
      <button
        type="button"
        className="text-body-sm text-text-accent underline"
        onClick={() => hostApi.closeBrief()}
      >
        Close
      </button>
    </div>
  );
};

export default UmpBriefPanel;
