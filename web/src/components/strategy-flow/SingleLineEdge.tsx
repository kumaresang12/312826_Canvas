import { getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import React from 'react';

/**
 * Custom edge that renders exactly one SVG path (single line).
 * Avoids the built-in edge's extra path(s) that can look like multiple lines.
 */
const SingleLineEdge: React.FC<EdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
  markerEnd,
}) => {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const strokeColor = style?.stroke ?? (data as { phaseColor?: string })?.phaseColor ?? 'var(--color-border-default, #d1d5db)';

  return (
    <path
      id={id}
      d={path}
      fill="none"
      stroke={strokeColor}
      strokeWidth={2}
      markerEnd={markerEnd}
      className="strategy-flow-single-line-edge"
    />
  );
};

export default SingleLineEdge;
