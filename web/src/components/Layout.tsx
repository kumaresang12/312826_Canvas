import React, { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/routes';

import Sidebar from './Sidebar';

/**
 * Main Layout Component
 * Provides navigation and layout structure for all pages
 */
const Layout: React.FC = () => {
  const location = useLocation();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  const handleSidebarToggle = (collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed);
  };

  return (
    <div className="h-screen flex bg-gray-50">
      {/* Sidebar */}
      <div className="fixed h-screen">
        <Sidebar onToggle={handleSidebarToggle} />
      </div>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${
          isSidebarCollapsed ? 'ml-[5.625rem]' : 'ml-[16.25rem]'
        }`}
      >
        {/* Navigation Bar */}
        <nav className="bg-white shadow-sm border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between h-16">
              <div className="flex">
                <div className="flex-shrink-0 flex items-center">
                  <Link
                    to={ROUTE_PATHS.HOME}
                    className="text-xl font-bold text-gray-900 hover:text-indigo-600 transition-colors"
                  >
                    Reinvention.AI Canvas
                  </Link>
                </div>
                <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
                  <Link
                    to={ROUTE_PATHS.HOME}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors ${
                      isActive(ROUTE_PATHS.HOME)
                        ? 'border-indigo-500 text-gray-900'
                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                    }`}
                  >
                    Home
                  </Link>
                  <Link
                    to={ROUTE_PATHS.CANVAS}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors ${
                      isActive(ROUTE_PATHS.CANVAS)
                        ? 'border-indigo-500 text-gray-900'
                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                    }`}
                  >
                    Canvas
                  </Link>
                  <Link
                    to={ROUTE_PATHS.EXAMPLE}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors ${
                      isActive(ROUTE_PATHS.EXAMPLE)
                        ? 'border-indigo-500 text-gray-900'
                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                    }`}
                  >
                    Example
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </nav>

        <main className="flex-1 p-6 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
