import React, { useState } from 'react';
import { LuBell, LuMoon, LuSearch } from 'react-icons/lu';
import { Link, Outlet } from 'react-router-dom';

import { Button } from '../../../src/components/Button';
import { ROUTE_PATHS } from '../router/routes';
import Logo from '/images/reinventLogo.svg';

import Sidebar from './Sidebar';

/**
 * Main Layout Component
 * Provides navigation and layout structure for all pages
 */
const Layout: React.FC = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const handleSidebarToggle = (collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed);
  };

  return (
    <div className="h-screen flex bg-bg-default">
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
        <nav className="fixed top-0 left-0 right-0 z-50 bg-bg-elevated">
          <div className="flex items-center justify-between h-16 px-6">
            {/* Left: Logo */}
            <Link to={ROUTE_PATHS.HOME} className="flex items-center gap-2">
              <img src={Logo} alt="Reinvention.AI" className="h-6 w-auto" />
              <span className="text-body-lg font-semibold text-text-primary">REINVENTION.AI</span>
            </Link>

            {/* Right: Action Icons */}
            <div className="flex items-center gap-4">
              <Button
                variant="outlined"
                size="sm"
                aria-label="Search"
                className="!h-9 !w-9 !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-footer !bg-transparent hover:!bg-transparent hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0"
              >
                <LuSearch size={20} />
              </Button>
              <Button
                variant="outlined"
                size="sm"
                aria-label="Toggle dark mode"
                className="!h-9 !w-9 !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-footer !bg-transparent hover:!bg-transparent hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0"
              >
                <LuMoon size={20} />
              </Button>
              <Button
                variant="outlined"
                size="sm"
                aria-label="Notifications"
                className="!h-9 !w-9 !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-footer !bg-transparent hover:!bg-transparent hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0"
              >
                <LuBell size={20} />
              </Button>
            </div>
          </div>
        </nav>

        {/* Main Content Area */}
        <main className="w-full h-full flex-1 p-6 overflow-y-auto pt-16">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
