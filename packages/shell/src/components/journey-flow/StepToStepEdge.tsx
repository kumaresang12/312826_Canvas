import type { EdgeProps } from '@xyflow/react';
import React from 'react';

const STROKE = 'color-mix(in srgb, var(--color-border-default) 60%, var(--color-icon-default) 40%)';
const STROKE_WIDTH = 1.2;
const ARROW_SIZE = 4;
const ARROW_COLOR =
  'color-mix(in srgb, var(--color-border-default) 60%, var(--color-icon-default) 40%)';
const CORNER_R = 8;
const DOT_R = 3.5;
const DOT_COLOR = '#96A1A9';

type EdgeData = {
  isVertical?: boolean;
  variant?: 'parentToSubstep';
  spineX?: number;
};

/**
 * Step-to-step edge: various connection styles.
 * - parentToSubstep: parent → horizontal to spine → vertical → horizontal to child (shared spine for all sub-steps)
 * - default: right-angle path for main step sequences
 */
const StepToStepEdge: React.FC<EdgeProps> = ({ id, sourceX, sourceY, targetX, targetY, data }) => {
  const edgeData = data as EdgeData;
  const variant = edgeData?.variant ?? 'default';
  const isVertical = edgeData?.isVertical === true;

  let path: string;
  let arrowPath: string;

  if (variant === 'parentToSubstep' && typeof edgeData?.spineX === 'number') {
    const lineEndX = targetX - ARROW_SIZE;
    const spine = edgeData.spineX;
    if (Math.abs(targetY - sourceY) < 2) {
      path = `M ${sourceX} ${sourceY} L ${spine} ${sourceY} L ${lineEndX} ${targetY}`;
    } else {
      const cornerY = targetY > sourceY ? targetY - CORNER_R : targetY + CORNER_R;
      path = `M ${sourceX} ${sourceY} L ${spine - CORNER_R} ${sourceY} Q ${spine} ${sourceY} ${spine} ${sourceY + (targetY > sourceY ? CORNER_R : -CORNER_R)} L ${spine} ${cornerY} Q ${spine} ${targetY} ${spine + CORNER_R} ${targetY} L ${lineEndX} ${targetY}`;
    }
    arrowPath = `M ${targetX} ${targetY} L ${lineEndX} ${targetY - ARROW_SIZE} L ${lineEndX} ${targetY + ARROW_SIZE} Z`;
  } else if (isVertical) {
    const lineEndY = targetY - ARROW_SIZE;
    path = `M ${sourceX} ${sourceY} L ${sourceX} ${lineEndY}`;
    arrowPath = `M ${sourceX - ARROW_SIZE} ${lineEndY} L ${sourceX} ${targetY} L ${sourceX + ARROW_SIZE} ${lineEndY} Z`;
  } else {
    const midX = (sourceX + targetX) / 2;
    const lineEndX = targetX - ARROW_SIZE;
    path = `M ${sourceX} ${sourceY} L ${midX} ${sourceY} L ${midX} ${targetY} L ${lineEndX} ${targetY}`;
    arrowPath = `M ${targetX} ${targetY} L ${lineEndX} ${targetY - ARROW_SIZE} L ${lineEndX} ${targetY + ARROW_SIZE} Z`;
  }

  return (
    <>
      {variant === 'parentToSubstep' && (
        <circle cx={sourceX} cy={sourceY} r={DOT_R} fill={DOT_COLOR} />
      )}
      <path
        id={id}
        d={path}
        fill="none"
        stroke={STROKE}
        strokeWidth={STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {arrowPath && <path d={arrowPath} fill={ARROW_COLOR} stroke={ARROW_COLOR} strokeWidth={1} />}
    </>
  );
};

export default StepToStepEdge;
