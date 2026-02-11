import type { NodeProps } from '@xyflow/react';
import React from 'react';
import { MdAdd } from 'react-icons/md';

import type { AddStepNodeData } from '../../utils/strategyFlowToReactFlow';

/**
 * Add-step button node: circular plus icon to the right of the last step.
 */
const AddStepNode: React.FC<NodeProps> = ({ data: dataProp }) => {
  const data = dataProp as AddStepNodeData;
  const onAdd = data.onAddStepAtEnd;

  return (
    <div className="strategy-flow-add-step-node">
      <button
        type="button"
        className="strategy-flow-add-step-node__button nodrag"
        onClick={(e) => {
          e.stopPropagation();
          onAdd?.();
        }}
        aria-label="Add step"
      >
        <MdAdd className="strategy-flow-add-step-node__icon" aria-hidden />
      </button>
    </div>
  );
};

export default AddStepNode;
