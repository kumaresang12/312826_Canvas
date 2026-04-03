import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { ReactFlowProvider, ReactFlow, Background, BackgroundVariant } from '@xyflow/react';

import VideoNode from '../components/journey-flow/VideoNode';

import '@xyflow/react/dist/style.css';

const nodeTypes = { video: VideoNode } as const;

const VideoPreviewPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const src = searchParams.get('src') || '';
  const title = searchParams.get('title') || 'Video Preview';

  const nodes = [
    {
      id: 'video-node-1',
      type: 'video',
      position: { x: 200, y: 120 },
      data: { src: src || undefined, title },
      draggable: true,
    },
  ];

  return (
    <ReactFlowProvider>
      <div style={{ width: '100%', height: '100vh' }}>
        <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}>
          <Background
            variant={BackgroundVariant.Dots}
            gap={16}
            size={2}
            color="rgba(156, 163, 175, 0.4)"
            style={{ zIndex: -2 }}
          />
        </ReactFlow>
      </div>
    </ReactFlowProvider>
  );
};

export default VideoPreviewPage;
