import type { EdgeProps } from '@xyflow/react';
import React from 'react';

/**
 * Custom edge: straight horizontal line (source and target on same line) with circle and arrow markers.
 */
const SingleLineEdge: React.FC<EdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  data,
}) => {
  const y = (sourceY + targetY) / 2;
  const path = `M ${sourceX},${y} L ${targetX},${y}`;

  const strokeColor =
    style?.stroke ?? (data as { phaseColor?: string })?.phaseColor ?? '#a8c2cb';
  const markerCircle = 'url(#strategy-flow-edge-dot)';
  const markerArrow = 'url(#strategy-flow-edge-arrow)';

  return (
    <>
      <path
        id={id}
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth={2}
        strokeLinecap="butt"
        markerStart={markerCircle}
        markerEnd={markerArrow}
        className="strategy-flow-single-line-edge"
      />
    </>
  );
};

export default SingleLineEdge;
