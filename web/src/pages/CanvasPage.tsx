import React from 'react';
import { useTranslation } from 'react-i18next';

import CanvasView from '../components/CanvasView';
import { useCanvas } from '../hooks/use-canvas';

const CanvasPage: React.FC = () => {
  const { t: tPages } = useTranslation('pages');
  const canvas = useCanvas({
    config: {
      enableGrid: true,
      snapToGrid: true,
    },
  });

  return (
    <div className="h-full min-h-0 flex flex-col">
      <div className="bg-bg-canvas rounded-lg shadow-sm border border-border-default flex-1 min-h-0">
        <div className="p-4 border-b">
          <h2 className="text-2xl font-semibold text-gray-900">{tPages('canvasEditor?.title')}</h2>
          <p className="text-sm text-gray-500 mt-1">
            {tPages('canvasEditor?.stats', {
              nodes: canvas.nodes.length,
              connections: canvas.connections.length,
            })}
          </p>
        </div>
        <CanvasView canvas={canvas} />
      </div>
    </div>
  );
};

export default CanvasPage;
