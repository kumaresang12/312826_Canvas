import { Toast } from '@reinvention-ai/canvas-core';
import React from 'react';

import type { CanvasToastState } from './types';

export interface CanvasToastsProps {
  showProjectSavedToast: boolean;
  sessionTitle?: string;
  onCloseProjectSavedToast: () => void;
  askModeCopyToast: CanvasToastState | null;
  onCloseAskModeCopyToast: () => void;
  journeySaveToast: CanvasToastState | null;
  onCloseJourneySaveToast: () => void;
}

export const CanvasToasts: React.FC<CanvasToastsProps> = ({
  showProjectSavedToast,
  sessionTitle,
  onCloseProjectSavedToast,
  askModeCopyToast,
  onCloseAskModeCopyToast,
  journeySaveToast,
  onCloseJourneySaveToast,
}) => (
  <>
    {showProjectSavedToast && (
      <Toast
        title="Project saved successfully!"
        variant="success"
        projectName={sessionTitle}
        onClose={onCloseProjectSavedToast}
      />
    )}
    {askModeCopyToast && (
      <Toast
        title={askModeCopyToast.title}
        message={askModeCopyToast.message}
        variant={askModeCopyToast.variant}
        onClose={onCloseAskModeCopyToast}
      />
    )}
    {journeySaveToast && (
      <Toast
        title={journeySaveToast.title}
        message={journeySaveToast.message}
        variant={journeySaveToast.variant}
        onClose={onCloseJourneySaveToast}
      />
    )}
  </>
);
