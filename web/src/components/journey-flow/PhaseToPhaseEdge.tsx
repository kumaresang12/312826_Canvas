import type { EdgeProps } from '@xyflow/react';
import React from 'react';

const STROKE = 'color-mix(in srgb, var(--color-border-default) 60%, var(--color-icon-default) 40%)';
const STROKE_WIDTH = 1.2;
const ARROW_SIZE = 4;
const DOT_R = 3.5;
const DOT_COLOR = 'var(--color-brand-teal)';
const ARROW_COLOR =
  'color-mix(in srgb, var(--color-border-default) 60%, var(--color-icon-default) 40%)';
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
      <circle cx={sourceX} cy={sourceY} r={DOT_R} fill={DOT_COLOR} />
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
