import React, { useEffect, useRef, useState } from 'react';
import {
  AiOutlineAppstore,
  AiOutlineBulb,
  AiOutlineComment,
  AiOutlineCompass,
  AiOutlineHome,
  AiOutlineLogout,
  AiOutlineQuestionCircle,
  AiOutlineSetting,
  AiOutlineSync,
} from 'react-icons/ai';
import { BsStars } from 'react-icons/bs';
import { HiChevronLeft, HiChevronRight } from 'react-icons/hi';
import { IoIosArrowDown } from 'react-icons/io';
import { MdOutlineAssignment } from 'react-icons/md';

import { Button } from '../../../library/components/Button';
import { Typography } from '../../../library/components/Typography';
import avatarImage from '../assets/avatar.svg';
import reinventionLogo from '../assets/reinventionLogo.svg';
import { useAuth } from '../auth/hooks/useAuth';

interface SidebarProps {
  onToggle?: (collapsed: boolean) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ onToggle }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeItem, setActiveItem] = useState('AI Starters');
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { user, logout } = useAuth();

  const menuItems = [
    { id: 'AI Starters', label: 'AI Starters', icon: <BsStars /> },
    { id: 'Dashboard', label: 'Dashboard', icon: <AiOutlineHome /> },
    { id: 'Actions', label: 'Actions', icon: <MdOutlineAssignment /> },
    { id: 'Reinvent', label: 'Reinvent', icon: <AiOutlineBulb /> },
    { id: 'Discover', label: 'Discover', icon: <AiOutlineCompass /> },
    { id: 'AI Build', label: 'AI Build', icon: <AiOutlineSync /> },
    { id: 'Agent Store', label: 'Agent Store', icon: <AiOutlineAppstore /> },
    { id: 'Start Chat', label: 'Start Chat', icon: <AiOutlineComment /> },
  ];

  const handleToggle = () => {
    const newCollapsedState = !isCollapsed;
    setIsCollapsed(newCollapsedState);
    onToggle?.(newCollapsedState);
  };

  const handleLogoClick = () => {
    // TODO: Implement navigation to home page section
  };

  const handleRecentChatsToggle = () => {
    // TODO: Implement toggling of the recent chats section
  };

  const handleUserProfileClick = () => {
    if (!isCollapsed) {
      setIsUserMenuOpen(!isUserMenuOpen);
    }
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

  // Close menu when sidebar collapses
  useEffect(() => {
    if (isCollapsed) {
      setIsUserMenuOpen(false);
    }
  }, [isCollapsed]);

  return (
    <div
      data-testid="sidebar-container"
      className={`
        sidebar-container group
        h-screen flex flex-col relative font-sans text-text-secondary py-[var(--spacing-lg)] box-border
        transition-all duration-300 ease-in-out rounded-[1rem]
        ${
          isCollapsed
            ? 'w-[5.625rem] border-none bg-transparent'
            : 'w-[16.25rem] bg-bg-default border-r border-border-default'
        }
      `}
      style={{ overflow: 'visible' }}
    >
      <div
        className={`
          h-[2.5rem] flex items-center px-[var(--spacing-lg)] mb-[var(--spacing-lg)] transition-all duration-300
          ${isCollapsed ? 'w-[16.25rem]' : ''}
        `}
      >
        <button
          type="button"
          className="flex items-center gap-[var(--spacing-sm)] cursor-pointer bg-transparent border-none p-0 hover:opacity-80 transition-opacity"
          onClick={handleLogoClick}
          aria-label="Reinvention AI Home"
        >
          <img
            src={reinventionLogo}
            alt="Reinvention AI"
            className="h-[var(--logo-height)] flex-shrink-0"
          />
        </button>
      </div>

      <div
        className={`
          flex-1 flex flex-col transition-all duration-300
          ${
            isCollapsed
              ? 'py-[var(--spacing-md)] mx-[var(--spacing-sm)] my-0 border border-border-special rounded-[2.5rem] bg-bg-default h-[calc(100%-5rem)] overflow-hidden items-center'
              : 'px-[var(--spacing-md)]'
          }
        `}
      >
        <div className="flex-1 flex flex-col gap-[var(--spacing-xs)] w-full">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={0}
              aria-current={activeItem === item.id ? 'page' : undefined}
              data-active={activeItem === item.id}
              className={`
                flex items-center gap-[var(--spacing-sm)] rounded-lg cursor-pointer h-[1.9375rem]
                transition-all duration-200 bg-transparent border-none text-left
                ${isCollapsed ? 'justify-center p-0 w-[3rem] self-center py-[var(--spacing-xs)]' : 'px-[var(--spacing-sm)]'}
                ${activeItem === item.id ? 'bg-transparent' : 'hover:bg-bg-muted'}
              `}
              onClick={() => setActiveItem(item.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveItem(item.id);
                }
              }}
            >
              <div
                className={`
                  flex items-center justify-center w-[2rem] h-[2rem] flex-shrink-0
                  transition-all duration-200
                  ${
                    activeItem === item.id
                      ? 'rounded-full bg-gradient-to-b from-[var(--color-gradient-start)] to-[var(--color-gradient-end)] text-white shadow-sm'
                      : 'text-text-secondary'
                  }
                `}
              >
                {item.icon}
              </div>
              <span
                className={`
                  text-[var(--font-size-body-sm)] whitespace-nowrap transition-opacity duration-200
                  ${activeItem === item.id ? 'font-semibold text-text-accent' : 'font-normal'}
                  ${isCollapsed ? 'w-0 hidden' : 'opacity-100'}
                `}
              >
                {item.label}
              </span>
            </button>
          ))}

          {!isCollapsed && (
            <div className="mt-[var(--spacing-lg)] border-t border-bg-muted pt-[var(--spacing-md)]">
              <button
                type="button"
                className="flex justify-between items-center px-[var(--spacing-sm)] text-[0.8125rem] text-text-tertiary cursor-pointer w-full bg-transparent border-none text-left hover:text-text-primary transition-colors"
                onClick={handleRecentChatsToggle}
                aria-label="Toggle recent chats"
              >
                <span>Recent Chats</span>
                <IoIosArrowDown className="text-text-secondary" />
              </button>
            </div>
          )}
        </div>

        <div ref={userMenuRef} className="relative">
          <button
            type="button"
            className={`
              pt-[var(--spacing-md)] mt-auto w-full flex bg-transparent border-none text-left cursor-pointer
              ${isCollapsed ? 'justify-center' : 'justify-start border-t border-bg-muted'}
            `}
            onClick={handleUserProfileClick}
            aria-label="User profile"
            aria-expanded={isUserMenuOpen}
          >
            <div
              className={`
                flex items-center gap-[var(--spacing-sm)] p-[var(--spacing-xs)] px-[var(--spacing-sm)] rounded-lg
                transition-all duration-200 hover:bg-bg-muted
                ${isCollapsed ? 'justify-center p-0 w-auto' : 'w-full'}
              `}
            >
              <div className="w-[2.25rem] h-[2.25rem] rounded-full bg-bg-muted relative overflow-hidden flex-shrink-0">
                <img src={avatarImage} alt="User" className="w-full h-full object-cover" />
                <div className="absolute bottom-[0.125rem] right-[0.125rem] w-[0.5rem] h-[0.5rem] bg-success border border-bg-default rounded-full" />
              </div>
              <div
                className={`
                  flex flex-col transition-opacity duration-200
                  ${isCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}
                `}
              >
                <Typography
                  variant="body-sm"
                  className="font-semibold text-text-primary whitespace-nowrap"
                  as="div"
                >
                  {user?.name || 'Matthew Hogger'}
                </Typography>
                <Typography
                  variant="caption"
                  className="text-text-secondary whitespace-nowrap"
                  as="div"
                >
                  {user?.email || 'Solution Architect'}
                </Typography>
              </div>
            </div>
          </button>

          {/* User Menu Dropdown */}
          {isUserMenuOpen && !isCollapsed && (
            <div
              className="absolute bottom-full left-0 mb-2 w-full bg-white rounded-lg shadow-lg border border-border-default overflow-hidden z-50"
              role="menu"
            >
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSettings}
                aria-label="Settings"
                icon={<AiOutlineSetting className="text-xl flex-shrink-0" />}
                iconPosition="left"
              >
                Settings
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleHelpSupport}
                aria-label="Help & Support"
                icon={<AiOutlineQuestionCircle className="text-xl flex-shrink-0" />}
                iconPosition="left"
              >
                Help & Support
              </Button>

              <div className="border-t border-border-default" />

              <Button
                variant="secondary"
                size="sm"
                onClick={handleLogout}
                aria-label="Logout"
                icon={<AiOutlineLogout className="text-xl flex-shrink-0" />}
                iconPosition="left"
              >
                Logout
              </Button>
            </div>
          )}
        </div>
      </div>

      <button
        className={`
          collapse-toggle
          absolute top-1/2 -translate-y-1/2 w-[1.5rem] h-[1.5rem] 
          bg-white border border-gray-300
          rounded-full flex items-center justify-center cursor-pointer
          text-gray-600 shadow-md z-50
          transition-all duration-200 ease-in-out 
          hover:bg-gray-100 hover:text-gray-900 hover:shadow-lg
          ${isCollapsed ? '-right-3' : '-right-3'}
        `}
        onClick={handleToggle}
        aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {isCollapsed ? (
          <HiChevronRight className="w-4 h-4" />
        ) : (
          <HiChevronLeft className="w-4 h-4" />
        )}
      </button>
    </div>
  );
};

export default Sidebar;
