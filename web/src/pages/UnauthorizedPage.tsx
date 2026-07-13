import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { useTranslation } from 'react-i18next';

export const UnauthorizedPage: React.FC = () => {
  const { t: tPages } = useTranslation('pages');

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 text-center px-4">
      <div className="space-y-3">
        <Typography variant="h1">{tPages('unauthorized?.title')}</Typography>

        <Typography variant="body-md" className="text-gray-600">
          {tPages('unauthorized?.description')}
        </Typography>
      </div>
    </div>
  );
};
