import { Handle, type NodeProps, Position } from '@xyflow/react';
import React from 'react';

import type { DiagramPhaseNodeData } from '../../utils/journeyFlowToReactFlow';

function GitBranchIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width={13}
      height={13}
      viewBox="0 0 13 13"
      fill="none"
      aria-hidden
      style={{ flexShrink: 0 }}
    >
      <path
        d="M1.625 1.625V7.15C1.625 8.06009 1.625 8.51513 1.80211 8.86274C1.95791 9.1685 2.2065 9.41709 2.51227 9.57289C2.85987 9.75 3.31491 9.75 4.225 9.75H8.125M8.125 9.75C8.125 10.6475 8.85254 11.375 9.75 11.375C10.6475 11.375 11.375 10.6475 11.375 9.75C11.375 8.85254 10.6475 8.125 9.75 8.125C8.85254 8.125 8.125 8.85254 8.125 9.75ZM1.625 4.33333L8.125 4.33333M8.125 4.33333C8.125 5.2308 8.85254 5.95833 9.75 5.95833C10.6475 5.95833 11.375 5.2308 11.375 4.33333C11.375 3.43587 10.6475 2.70833 9.75 2.70833C8.85254 2.70833 8.125 3.43587 8.125 4.33333Z"
        stroke="currentColor"
        strokeWidth="1.08333"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const DiagramPhaseNode: React.FC<NodeProps> = ({ data }) => {
  const d = data as DiagramPhaseNodeData;
  const label = d.phaseName ?? d.title ?? '';

  return (
    <div className="journey-flow-diagram__phase-node-rf">
      <Handle type="target" position={Position.Top} id="top" />
      <Handle type="source" position={Position.Right} id="right" />
      <Handle type="source" position={Position.Bottom} id="bottom" />
      <GitBranchIcon className="journey-flow-diagram__phase-icon" />
      <span title={label || undefined}>{label}</span>
    </div>
  );
};

export default DiagramPhaseNode;
