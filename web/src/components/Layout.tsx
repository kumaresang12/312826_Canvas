import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/routes';

import Sidebar from './Sidebar';

/**
 * Main Layout Component
 * Provides navigation and layout structure for all pages
 */
const Layout: React.FC = () => {
  const location = useLocation();

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  return (
    <div className="h-screen flex overflow-hidden bg-bg-default">
      <Sidebar />

      <div className="flex-1 flex flex-col overflow-hidden">
        <nav className="bg-bg-elevated shadow-sm border-b border-border-default flex-shrink-0">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between h-16">
              <div className="flex">
                <div className="flex-shrink-0 flex items-center">
                  <Link
                    to={ROUTE_PATHS.HOME}
                    className="text-xl font-bold text-text-primary hover:text-primary transition-colors"
                  >
                    Reinvention.AI Canvas
                  </Link>
                </div>
                <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
                  <Link
                    to={ROUTE_PATHS.HOME}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors ${
                      isActive(ROUTE_PATHS.HOME)
                        ? 'border-primary text-text-primary'
                        : 'border-transparent text-text-secondary hover:border-border-muted hover:text-text-primary'
                    }`}
                  >
                    Home
                  </Link>
                  <Link
                    to={ROUTE_PATHS.CANVAS}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors ${
                      isActive(ROUTE_PATHS.CANVAS)
                        ? 'border-primary text-text-primary'
                        : 'border-transparent text-text-secondary hover:border-border-muted hover:text-text-primary'
                    }`}
                  >
                    Canvas
                  </Link>
                  <Link
                    to={ROUTE_PATHS.EXAMPLE}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors ${
                      isActive(ROUTE_PATHS.EXAMPLE)
                        ? 'border-primary text-text-primary'
                        : 'border-transparent text-text-secondary hover:border-border-muted hover:text-text-primary'
                    }`}
                  >
                    Example
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </nav>

        <main className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8 w-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
