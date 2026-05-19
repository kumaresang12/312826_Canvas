import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { Link } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/routes';

export const UnauthorizedPage: React.FC = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 text-center px-4">
      <div className="space-y-4">
        <Typography variant="h1">Access Denied</Typography>

        <Typography variant="body-md" className="text-gray-600">
          You don&apos;t have permission to access this resource.
        </Typography>

        <Link
          to={ROUTE_PATHS.HOME}
          className="inline-block mt-2 px-4 py-2 bg-[#1b203c] text-white text-sm font-medium rounded-full hover:bg-[#2d3460] transition"
        >
          Go to Home
        </Link>
      </div>
    </div>
  );
};
