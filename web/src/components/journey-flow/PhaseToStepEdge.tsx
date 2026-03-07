import type { EdgeProps } from '@xyflow/react';
import React from 'react';

const STROKE = '#566F71';
/** Phase-to-step stroke – match Figma curve weight. */
const STROKE_WIDTH = 1;
const ARROW_SIZE = 3;
const ARROW_COLOR = '#566F71';
const ARROW_STROKE_WIDTH = 1;
const DOT_R = 3;
/** Rounded curve radius – match Figma curve proportions. */
const R = 12;
/** Spine position: fraction of (targetX - sourceX). Lower = shorter horizontal, longer vertical run. */
const SPINE_X_FRACTION = 0.5;

type EdgeData = { isSingleStep?: boolean; isFirstStep?: boolean };

/** Arrow base width. */
const ARROW_WIDTH = ARROW_SIZE * 2;

/** Minimum horizontal run from phase so the horizontal segment is clearly visible. */
const MIN_HORIZONTAL_RUN = 28;

/**
 * Phase-to-step edge: dot at phase, horizontal → curve → vertical → curve → horizontal to step.
 * Arrow at step pointing right. Same curve direction for all steps (no extra hook at junction).
 */
const PhaseToStepEdge: React.FC<EdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}) => {
  const isSingleStep = (data as EdgeData)?.isSingleStep === true;
  const lineEndX = targetX - ARROW_WIDTH;

  const dx = targetX - sourceX;
  const horizontalRun = Math.max(MIN_HORIZONTAL_RUN, dx * SPINE_X_FRACTION);
  const spineX = sourceX + horizontalRun;

  const path = isSingleStep
    ? `M ${sourceX} ${sourceY} L ${lineEndX} ${targetY}`
    : (() => {
        const isTargetBelow = targetY > sourceY;
        const r1 = isTargetBelow ? R : -R;
        const r2 = isTargetBelow ? -R : R;
        // All steps: horizontal from phase → rounded downward bend at spine (Figma-style)
        const start = `M ${sourceX} ${sourceY} L ${spineX - R} ${sourceY}`;
        const firstCurve = ` Q ${spineX} ${sourceY} ${spineX} ${sourceY + r1}`;
        return (
          start +
          firstCurve +
          ` L ${spineX} ${targetY + r2}` +
          ` Q ${spineX} ${targetY} ${spineX + R} ${targetY}` +
          ` L ${lineEndX} ${targetY}`
        );
      })();

  const arrowPath = `M ${targetX} ${targetY} L ${lineEndX} ${targetY - ARROW_SIZE} L ${lineEndX} ${targetY + ARROW_SIZE} Z`;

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
        d={arrowPath}
        fill={ARROW_COLOR}
        stroke={ARROW_COLOR}
        strokeWidth={ARROW_STROKE_WIDTH}
      />
    </>
  );
};

export default PhaseToStepEdge;
