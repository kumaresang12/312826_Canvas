import { getStraightPath, type EdgeProps } from '@xyflow/react';
import React from 'react';

/**
 * Custom edge: straight horizontal line with green circle markers at connection points.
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
}) => {
  const [path] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const strokeColor =
    style?.stroke ?? (data as { phaseColor?: string })?.phaseColor ?? '#4ab8b3';
  const markerUrl = 'url(#strategy-flow-edge-dot)';

  return (
    <>
      <path
        id={id}
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth={2}
        markerStart={markerUrl}
        markerEnd={markerUrl}
        className="strategy-flow-single-line-edge"
      />
    </>
  );
};

export default SingleLineEdge;
