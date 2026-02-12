import { Handle, type NodeProps, Position } from '@xyflow/react';
import React from 'react';

import journeyStartSvg from '../../assets/journey-start.svg';

/**
 * Start node: journey-start.svg, begins the flow. Has source handle on the right.
 */
const StartNode: React.FC<NodeProps> = () => {
  return (
    <div className="strategy-flow-journey-node strategy-flow-journey-node--start">
      <div className="strategy-flow-journey-node__box">
        <img
          src={journeyStartSvg}
          alt="Start"
          className="strategy-flow-journey-node__icon"
        />
      </div>
      <div className="strategy-flow-journey-node__label">Start</div>
      <Handle type="source" position={Position.Right} id="right" className="strategy-flow-step-handle" />
    </div>
  );
};

export default StartNode;
