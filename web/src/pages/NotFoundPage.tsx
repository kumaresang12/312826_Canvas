import React from 'react';
import { Link } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/routes';

/**
 * 404 Not Found Page
 */
const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-spacing-16">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-gray-900 mb-spacing-16">404</h1>
        <h2 className="text-2xl font-semibold text-gray-700 mb-spacing-16">Page Not Found</h2>
        <p className="text-gray-600 mb-spacing-32">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <Link
          to={ROUTE_PATHS.HOME}
          className="inline-flex items-center px-spacing-24 py-spacing-12 border border-transparent text-base font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
        >
          Go Back Home
        </Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
