import { Handle, type NodeProps, Position } from '@xyflow/react';
import React from 'react';

import journeyStopSvg from '../../assets/journey-stop.svg';

/**
 * Finish node: journey-stop.svg, ends the flow. Has target handle on the left.
 */
const FinishNode: React.FC<NodeProps> = () => {
  return (
    <div className="strategy-flow-journey-node strategy-flow-journey-node--finish">
      <Handle type="target" position={Position.Left} id="left" className="strategy-flow-step-handle" />
      <div className="strategy-flow-journey-node__box">
        <img
          src={journeyStopSvg}
          alt="Finish"
          className="strategy-flow-journey-node__icon"
        />
      </div>
      <div className="strategy-flow-journey-node__label">Finish</div>
    </div>
  );
};

export default FinishNode;
