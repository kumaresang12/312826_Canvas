import type { NodeProps } from '@xyflow/react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { MdAdd } from 'react-icons/md';

import type { AddStepNodeData } from '../../utils/journeyFlowToReactFlow';

/**
 * Add-step button node: circular plus icon to the right of the last step.
 */
const AddStepNode: React.FC<NodeProps> = ({ data: dataProp }) => {
  const { t } = useTranslation('journey');
  const data = dataProp as AddStepNodeData;
  const onAdd = data.onAddStepAtEnd;

  return (
    <div className="journey-flow-add-step-node">
      <button
        type="button"
        className="journey-flow-add-step-node__button nodrag"
        onClick={(e) => {
          e.stopPropagation();
          onAdd?.();
        }}
        aria-label={t('aria?.addStep')}
      >
        <MdAdd className="journey-flow-add-step-node__icon" aria-hidden />
      </button>
    </div>
  );
};

export default AddStepNode;
