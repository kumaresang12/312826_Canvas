import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React from 'react';

const Loader: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center h-screen bg-white">
      <EllipseLoader />
      <Typography variant="body-lg" className="mt-4 text-black">
        Loading Client Context Assembly
      </Typography>
    </div>
  );
};

export default Loader;
