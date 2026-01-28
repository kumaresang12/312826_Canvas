import React from 'react';

import { Typography } from '../../../../canvas/src/components/Typography';

export const UnauthorizedPage: React.FC = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 text-center px-4">
      <div className="space-y-3">
        <Typography variant="h1">Access Denied</Typography>

        <Typography variant="body-md" className="text-gray-600">
          You don&apos;t have permission to access this resource.
        </Typography>
      </div>
    </div>
  );
};
