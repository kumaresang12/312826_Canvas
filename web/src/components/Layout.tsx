import { Button } from '@reinvention-ai/canvas-core';
import React, { useEffect, useRef, useState } from 'react';
import { LuBell, LuMoon, LuSearch } from 'react-icons/lu';
import { Link, Outlet } from 'react-router-dom';

import { useAuth } from '../auth/hooks/useAuth';
import { ROUTE_PATHS } from '../router/routes';
import Logo from '/images/reinventLogo.svg';

import Sidebar from './Sidebar';
import UserMenu from './UserMenu';

// Shared className for action buttons
const ACTION_BUTTON_CLASSES =
  '!h-[2.25rem] !w-[2.25rem] !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-footer !bg-transparent hover:!bg-transparent hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0';

/**
 * Main Layout Component
 * Provides navigation and layout structure for all pages
 */
const Layout: React.FC = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState({ x: 0, y: 0 });
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { logout } = useAuth();

  const handleSidebarToggle = (collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed);
  };

  const handleUserMenuToggle = (_event: React.MouseEvent, position: { x: number; y: number }) => {
    setUserMenuPosition(position);
    setIsUserMenuOpen(!isUserMenuOpen);
  };

  const handleLogout = () => {
    setIsUserMenuOpen(false);
    logout();
  };

  const handleSettings = () => {
    setIsUserMenuOpen(false);
    // TODO: Navigate to settings page
    console.info('Navigate to settings');
  };

  const handleHelpSupport = () => {
    setIsUserMenuOpen(false);
    // TODO: Navigate to help & support page
    console.info('Navigate to help & support');
  };

  const handleCloseUserMenu = () => {
    setIsUserMenuOpen(false);
  };

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };

    if (isUserMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isUserMenuOpen]);

  return (
    <div className="h-screen flex bg-bg-default">
      {/* Sidebar */}
      <div className="fixed top-[4rem] left-0 h-[calc(100vh-4rem)]" style={{ overflow: 'visible' }}>
        <Sidebar
          onToggle={handleSidebarToggle}
          onUserMenuToggle={handleUserMenuToggle}
          isUserMenuOpen={isUserMenuOpen}
        />
      </div>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${
          isSidebarCollapsed ? 'ml-[5.625rem]' : 'ml-[16.25rem]'
        }`}
      >
        {/* Navigation Bar */}
        <nav className="fixed top-0 left-0 right-0 z-50 bg-bg-elevated">
          <div className="flex items-center justify-between h-[4rem] px-[var(--spacing-xl)]">
            {/* Left: Logo */}
            <Link to={ROUTE_PATHS.HOME} className="flex items-center gap-[var(--spacing-sm)]">
              <img src={Logo} alt="Reinvention.AI" className="h-[1.5rem] w-auto" />
              <span className="text-[var(--font-size-body-lg)] font-semibold text-text-primary">
                REINVENTION.AI
              </span>
            </Link>

            {/* Right: Action Icons */}
            <div className="flex items-center gap-[var(--spacing-md)]">
              <Button
                variant="outlined"
                size="sm"
                aria-label="Search"
                className={ACTION_BUTTON_CLASSES}
              >
                <LuSearch className="w-[1.25rem] h-[1.25rem]" />
              </Button>
              <Button
                variant="outlined"
                size="sm"
                aria-label="Toggle dark mode"
                className={ACTION_BUTTON_CLASSES}
              >
                <LuMoon className="w-[1.25rem] h-[1.25rem]" />
              </Button>
              <Button
                variant="outlined"
                size="sm"
                aria-label="Notifications"
                className={ACTION_BUTTON_CLASSES}
              >
                <LuBell className="w-[1.25rem] h-[1.25rem]" />
              </Button>
            </div>
          </div>
        </nav>

        {/* Main Content Area */}
        <main className="w-full h-full flex-1 p-[var(--spacing-xl)] overflow-y-auto pt-[4rem]">
          <Outlet />
        </main>
      </div>

      {/* User Menu Dropdown */}
      {isUserMenuOpen && (
        <div ref={userMenuRef}>
          <UserMenu
            position={userMenuPosition}
            onClose={handleCloseUserMenu}
            onLogout={handleLogout}
            onSettings={handleSettings}
            onHelpSupport={handleHelpSupport}
          />
        </div>
      )}
    </div>
  );
};

export default Layout;
