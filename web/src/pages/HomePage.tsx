import React from 'react';
import { Link } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/routes';

const HomePage: React.FC = () => {
  return (
    <div className="px-4 py-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Welcome to Canvas Web</h1>
        <p className="text-lg text-gray-600 mb-8">
          Visual collaboration and workflow design platform powered by AI.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Visual Workflow Builder</h2>
            <p className="text-gray-600">
              Design AI-driven workflows through an intuitive drag-and-drop interface.
            </p>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Real-Time Collaboration</h2>
            <p className="text-gray-600">
              Work together with your team in real-time on shared canvases.
            </p>
          </div>
        </div>

        <Link
          to={ROUTE_PATHS.CANVAS}
          className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
        >
          Open Canvas
        </Link>
      </div>
    </div>
  );
};

export default HomePage;
