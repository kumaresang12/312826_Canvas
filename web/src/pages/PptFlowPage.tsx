import React from 'react';
import { ReactFlowProvider, ReactFlow, Background, BackgroundVariant } from '@xyflow/react';
import PptNode from '../components/journey-flow/PptNode';

import '@xyflow/react/dist/style.css';

const nodeTypes = { ppt: PptNode } as const;

const PptFlowPage: React.FC = () => {
  const nodes = [
    {
      id: 'ppt-node-1',
      type: 'ppt',
      position: { x: 200, y: 120 },
      data: { title: 'Check PPT' },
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

export default PptFlowPage;
