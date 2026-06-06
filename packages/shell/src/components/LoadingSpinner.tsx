import React from 'react';

/**
 * Loading Spinner Component
 * Displays a centered loading spinner for session initialization
 */
const LoadingSpinner: React.FC = () => {
  return (
    <div className="loading-spinner">
      <div className="loading-spinner__circle" />
    </div>
  );
};

export default LoadingSpinner;
