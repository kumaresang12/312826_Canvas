import React from 'react';

export interface SupportIconProps {
  size?: number;
  className?: string;
}

/**
 * Life-buoy support icon (matches the BiBuoy icon used in the RIAI web header).
 * Presentational; inherits color via currentColor.
 */
export const SupportIcon: React.FC<SupportIconProps> = ({ size = 16, className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    width={size}
    height={size}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.6" />
    <path
      d="M4.8 4.8l4.7 4.7M14.5 14.5l4.7 4.7M19.2 4.8l-4.7 4.7M9.5 14.5l-4.7 4.7"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);
