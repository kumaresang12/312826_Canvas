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
  // Stick from right center of source to left center of target (use actual handle positions)
  const path = `M ${sourceX},${sourceY} L ${targetX},${targetY}`;

  const strokeColor = style?.stroke ?? (data as { phaseColor?: string })?.phaseColor ?? '#a8c2cb';
  const markerCircle = 'url(#journey-flow-edge-dot)';
  const markerArrow = 'url(#journey-flow-edge-arrow)';

  return (
    <>
      <path
        id={id}
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth={3}
        strokeLinecap="butt"
        markerStart={markerCircle}
        markerEnd={markerArrow}
        className="journey-flow-single-line-edge"
      />
    </>
  );
};

export default SingleLineEdge;
