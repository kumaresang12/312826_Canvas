import { Handle, type NodeProps, Position } from '@xyflow/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { img } from '../../utils/assets';

const JOURNEY_STOP_ICON = img('journey-stop.svg');

/**
 * Finish node: journey-stop.svg, ends the flow. Has target handle on the left.
 */
const FinishNode: React.FC<NodeProps> = () => {
  const { t } = useTranslation('journey');

  return (
    <div className="journey-flow-journey-node journey-flow-journey-node--finish">
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="journey-flow-step-handle"
      />
      <div className="journey-flow-journey-node__box">
        <img
          src={JOURNEY_STOP_ICON}
          alt={t('nodes?.finish')}
          className="journey-flow-journey-node__icon svg-icon"
          width={20}
          height={20}
        />
      </div>
      <div className="journey-flow-journey-node__label">{t('nodes?.finish')}</div>
    </div>
  );
};

export default FinishNode;
