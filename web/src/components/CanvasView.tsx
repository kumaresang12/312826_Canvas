import React from 'react';
import { useTranslation } from 'react-i18next';

import type { UseCanvasReturn } from '../hooks/use-canvas';

interface CanvasViewProps {
  canvas: UseCanvasReturn;
}

const CanvasView: React.FC<CanvasViewProps> = ({ canvas }) => {
  const { t } = useTranslation('canvas');

  return (
    <div className="h-full bg-gray-100 relative overflow-hidden">
      <div className="p-spacing-32">
        <div className="bg-bg-canvas rounded-lg shadow p-spacing-24 max-w-md">
          <h3 className="text-lg font-semibold text-gray-900 mb-spacing-16">{t('canvasEngine?.title')}</h3>
          <div className="space-y-2 text-sm text-gray-600">
            <p>{t('canvasEngine?.initialized')}</p>
            <p>{t('canvasEngine?.nodes', { count: canvas.nodes.length })}</p>
            <p>{t('canvasEngine?.connections', { count: canvas.connections.length })}</p>
            <p>{t('canvasEngine?.selected', { count: canvas.selectedNodeIds.length })}</p>
          </div>

          <div className="mt-6">
            <button
              onClick={() => {
                // Example: Add a node
                // TODO: Implement add node functionality
              }}
              className="px-spacing-16 py-spacing-8 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 text-sm font-medium"
            >
              {t('canvasEngine?.addNode')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CanvasView;
