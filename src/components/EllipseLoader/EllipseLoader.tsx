import React from 'react';
import './EllipseLoader.scss';

declare module 'react' {
  interface CSSProperties {
    '--animation-delay'?: string;
    '--animation-duration'?: string;
  }
}

interface EllipseLoaderProps {
  size?: number;
  speed?: number;
  className?: string;
}

const EllipseLoader: React.FC<EllipseLoaderProps> = ({ size = 102, speed = 2, className = '' }) => {
  const loaderStyle: React.CSSProperties = {
    width: size,
    height: size,
    transform: 'rotate(-90deg)',
    opacity: 1,
    backdropFilter: 'layer blur(3.8135383129119873px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
    boxSizing: 'border-box',
    gap: '1.7px',
  };

  const svgSize = size; // SVG will take the full size of the container

  // Calculate radii based on the actual ellipse dimensions
  // Ellipse diameter = width, so radius = width / 2, but we need to scale to viewBox (0-100)
  // ViewBox is 100x100, and container is size x size
  // So scale factor = 100 / size
  const scaleFactor = 100 / size;

  return (
    <div
      className={`ellipse-loader-container ${className}`}
      style={loaderStyle}
      aria-busy="true"
      role="status"
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 100 100"
        className="ellipse-loader-svg spin"
        style={{ '--animation-duration': `${speed}s` } as React.CSSProperties}
      >
        <defs>
          <linearGradient
            id="loader-gradient"
            x1="0"
            y1="0"
            x2="100"
            y2="0"
            gradientUnits="userSpaceOnUse"
            gradientTransform="rotate(265.5 50 50)"
          >
            <stop offset="-0.0158" stopColor="#E5C990" />
            <stop offset="0.4708" stopColor="#FFFFFF" />
            <stop offset="0.9526" stopColor="#46AFB8" />
          </linearGradient>
        </defs>
        {/* Ellipse 1182 - 72.66333232836128px */}
        <g transform="rotate(-38.02 50 50)" className="pulse-1">
          <circle
            cx="50"
            cy="50"
            r={(72.66333232836128 / 2) * scaleFactor}
            stroke="url(#loader-gradient)"
            strokeWidth="2.06"
            fill="none"
            opacity="0.5"
          />
        </g>
        {/* Ellipse 1181 - 82.85032118190003px */}
        <g transform="rotate(-165.14 50 50)" className="pulse-2">
          <circle
            cx="50"
            cy="50"
            r={(82.85032118190003 / 2) * scaleFactor}
            stroke="url(#loader-gradient)"
            strokeWidth="2.06"
            fill="none"
            opacity="0.2"
          />
        </g>
        {/* Ellipse 1183 - 57.51140081454485px */}
        <g transform="rotate(-146.91 50 50)" className="pulse-3">
          <circle
            cx="50"
            cy="50"
            r={(57.51140081454485 / 2) * scaleFactor}
            stroke="url(#loader-gradient)"
            strokeWidth="2.06"
            fill="none"
            opacity="0.7"
          />
        </g>
        {/* Ellipse 1184 - 41.847862243652344px */}
        <g transform="rotate(-90 50 50)" className="pulse-4">
          <circle
            cx="50"
            cy="50"
            r={(41.847862243652344 / 2) * scaleFactor}
            stroke="url(#loader-gradient)"
            strokeWidth="12.05"
            fill="none"
            opacity="0.3"
          />
        </g>
        {/* Ellipse 1185 - 32.964970378874696px */}
        <g transform="rotate(87.35 50 50)" className="pulse-5">
          <circle
            cx="50"
            cy="50"
            r={(32.964970378874696 / 2) * scaleFactor}
            stroke="url(#loader-gradient)"
            strokeWidth="1.82"
            fill="none"
            opacity="0.3"
          />
        </g>
      </svg>
    </div>
  );
};

export default EllipseLoader;
