import { EllipseLoader } from '@reinvention-ai/canvas-core';
import React from 'react';

const Loader: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center h-screen bg-white">
      <EllipseLoader />
      <p className="mt-4 text-lg text-gray-800">Loading Client Context Assembly</p>
    </div>
  );
};

export default Loader;
