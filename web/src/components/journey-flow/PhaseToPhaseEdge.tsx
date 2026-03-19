import type { EdgeProps } from '@xyflow/react';
import React from 'react';

const STROKE = '#566F71';
const STROKE_WIDTH = 1;
const ARROW_SIZE = 3;
const DOT_R = 3;
const ARROW_COLOR = '#566F71';
const ARROW_STROKE_WIDTH = 1;

/**
 * Phase-to-phase edge: dot at start (phase bottom), vertical line, down arrow at end.
 */
const PhaseToPhaseEdge: React.FC<EdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX: _targetX,
  targetY,
}) => {
  const arrowY = targetY - ARROW_SIZE;
  const path = `M ${sourceX} ${sourceY} L ${sourceX} ${arrowY}`;

  return (
    <>
      <circle cx={sourceX} cy={sourceY} r={DOT_R} fill={STROKE} />
      <path
        id={id}
        d={path}
        fill="none"
        stroke={STROKE}
        strokeWidth={STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={`M ${sourceX - ARROW_SIZE} ${arrowY} L ${sourceX} ${targetY} L ${sourceX + ARROW_SIZE} ${arrowY} Z`}
        fill={ARROW_COLOR}
        stroke={ARROW_COLOR}
        strokeWidth={ARROW_STROKE_WIDTH}
      />
    </>
  );
};

export default PhaseToPhaseEdge;
