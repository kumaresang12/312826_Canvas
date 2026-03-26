import type { EdgeProps } from '@xyflow/react';
import React from 'react';

const STROKE = 'color-mix(in srgb, var(--color-border-default) 60%, var(--color-icon-default) 40%)';
const STROKE_WIDTH = 1.2;
const ARROW_SIZE = 4;
const ARROW_COLOR =
  'color-mix(in srgb, var(--color-border-default) 60%, var(--color-icon-default) 40%)';
const ARROW_STROKE_WIDTH = 1;
const DOT_R = 3.5;
const DOT_COLOR = 'var(--color-brand-teal)';
/** Rounded curve radius – match Figma curve proportions. */
const R = 12;
/** Junction hook length - small horizontal offset at the branching point. */
const JUNCTION_HOOK_LENGTH = 8;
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
const PhaseToStepEdge: React.FC<EdgeProps> = ({ id, sourceX, sourceY, targetX, targetY, data }) => {
  const isSingleStep = (data as EdgeData)?.isSingleStep === true;
  const isFirstStep = (data as EdgeData)?.isFirstStep === true;
  const lineEndX = targetX - ARROW_WIDTH;

  const dx = targetX - sourceX;
  const dy = Math.abs(targetY - sourceY);
  const isOnSameLine = dy < 2;
  const horizontalRun = isFirstStep
    ? MIN_HORIZONTAL_RUN
    : Math.max(MIN_HORIZONTAL_RUN, dx * SPINE_X_FRACTION);
  const spineX = sourceX + horizontalRun;

  // When phase and step are on the same line, use a clean horizontal edge
  const path =
    isSingleStep || isOnSameLine
      ? `M ${sourceX} ${sourceY} L ${lineEndX} ${targetY}`
      : isFirstStep
        ? // First step: straight lines with right angles (no curves)
          (() => {
            // Calculate junction point - partway down
            const junctionY = sourceY + (targetY - sourceY) * 0.25;
            const hookEndX = spineX + JUNCTION_HOOK_LENGTH;

            return (
              `M ${sourceX} ${sourceY}` +
              // Straight horizontal to spine
              ` L ${spineX} ${sourceY}` +
              // Straight down to junction
              ` L ${spineX} ${junctionY}` +
              // Straight right for junction hook
              ` L ${hookEndX} ${junctionY}` +
              // Straight down to step level
              ` L ${hookEndX} ${targetY}` +
              // Straight right to step
              ` L ${lineEndX} ${targetY}`
            );
          })()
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
        d={arrowPath}
        fill={ARROW_COLOR}
        stroke={ARROW_COLOR}
        strokeWidth={ARROW_STROKE_WIDTH}
      />
    </>
  );
};

export default PhaseToStepEdge;
