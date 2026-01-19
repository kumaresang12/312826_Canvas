import React from 'react';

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

const EllipseLoader: React.FC<EllipseLoaderProps> = ({
  size = 72.66,
  speed = 1,
  className = '',
}) => {
  const loaderStyle: React.CSSProperties = {
    width: size,
    height: size,
  };

  return (
    <div
      className={`flex items-center justify-center ${className}`}
      style={loaderStyle}
      aria-busy="true"
      role="status"
    >
      <svg width={size} height={size} viewBox="0 0 100 100">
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
            <stop offset="0" stopColor="#E5C990" />
            <stop offset="0.4708" stopColor="#FFFFFF" />
            <stop offset="0.9526" stopColor="#46AFB8" />
          </linearGradient>
          {/* Add the blur filter here */}
          <filter id="blur-filter" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="0.5" />{' '}
            {/* Adjust stdDeviation as needed */}
          </filter>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="35.3"
          stroke="url(#loader-gradient)"
          strokeWidth="2.06"
          fill="none"
          opacity="0.5"
          transform="rotate(-38.02 50 50)"
          className="spin"
          style={{ '--animation-delay': '0s', '--animation-duration': `${speed * 2}s` }}
          filter="url(#blur-filter)"
        />
        <circle
          cx="50"
          cy="50"
          r="40.395"
          stroke="url(#loader-gradient)"
          strokeWidth="2.06"
          fill="none"
          opacity="0.2"
          transform="rotate(-165.14 50 50)"
          className="spin"
          style={{ '--animation-delay': '-0.5s', '--animation-duration': `${speed * 2}s` }}
          filter="url(#blur-filter)"
        />
        <circle
          cx="50"
          cy="50"
          r="27.725"
          stroke="url(#loader-gradient)"
          strokeWidth="2.06"
          fill="none"
          opacity="0.7"
          transform="rotate(-146.91 50 50)"
          className="spin"
          style={{ '--animation-delay': '-1s', '--animation-duration': `${speed * 2}s` }}
          filter="url(#blur-filter)"
        />
        <circle
          cx="50"
          cy="50"
          r="14.9"
          stroke="url(#loader-gradient)"
          strokeWidth="12.05"
          fill="none"
          opacity="0.3"
          transform="rotate(-90 50 50)"
          className="spin"
          style={{ '--animation-delay': '-1.5s', '--animation-duration': `${speed * 2}s` }}
          filter="url(#blur-filter)"
        />
        <circle
          cx="50"
          cy="50"
          r="15.57"
          stroke="url(#loader-gradient)"
          strokeWidth="1.82"
          fill="none"
          opacity="0.3"
          transform="rotate(87.35 50 50)"
          className="spin"
          style={{ '--animation-delay': '-2s', '--animation-duration': `${speed * 2}s` }}
          filter="url(#blur-filter)"
        />
      </svg>
    </div>
  );
};

export default EllipseLoader;
