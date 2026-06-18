import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/paths';

/**
 * 404 Not Found Page
 */
const NotFoundPage: React.FC = () => {
  const { t: tPages } = useTranslation('pages');

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-spacing-16">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-gray-900 mb-spacing-16">{tPages('notFound?.code')}</h1>
        <h2 className="text-2xl font-semibold text-gray-700 mb-spacing-16">{tPages('notFound?.title')}</h2>
        <p className="text-gray-600 mb-spacing-32">
          {tPages('notFound?.description')}
        </p>
        <Link
          to={ROUTE_PATHS.HOME}
          className="inline-flex items-center px-spacing-24 py-spacing-12 border border-transparent text-base font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
        >
          {tPages('notFound?.goBackHome')}
        </Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
