import React, { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';

import { useAuth } from '../auth/hooks/useAuth';

import Header from './Header';
import Sidebar from './Sidebar';
import UserMenu from './UserMenu';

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
    <div className="h-screen flex bg-bg-canvas">
      {/* Sidebar */}
      <div className="fixed top-[4rem] left-0 h-[calc(100vh-4rem)] overflow-visible">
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
        <Header />

        {/* Main Content Area */}
        <main className="w-full h-full flex-1 p-spacing-xl overflow-y-auto pt-16">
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
