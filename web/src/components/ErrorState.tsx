import React from 'react';

interface ErrorStateProps {
  error: Error | null;
  onRetry: () => void;
}

/**
 * Error State Component
 * Displays error message with retry button
 */
const ErrorState: React.FC<ErrorStateProps> = ({ error, onRetry }) => {
  return (
    <div className="error-state">
      <div className="error-state__content">
        <div className="error-state__icon">
          <svg
            className="svg-icon"
            width={20}
            height={20}
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 9V13M12 17H12.01M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h3 className="error-state__title">Failed to Load Session</h3>
        <p className="error-state__message">
          {error?.message || 'An unexpected error occurred while loading your session.'}
        </p>
        <button className="error-state__retry-button" onClick={onRetry}>
          Retry
        </button>
      </div>
    </div>
  );
};

export default ErrorState;
