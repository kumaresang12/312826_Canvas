import { IconButton } from '@reinvention-ai/canvas-core';
import React from 'react';
import { MdLightMode, MdNotifications, MdSearch } from 'react-icons/md';

/**
 * Header Component
 *
 * Top navigation bar with:
 * - Left: Logo placeholder and title
 * - Right: Search, theme toggle, notification, and user avatar icons
 */
const Header: React.FC = () => {
  return (
    <header className="app-header">
      <div className="app-header__left">
        <div className="app-header__logo">
          {/* REINVENTION.AI Logo */}
          <span className="app-header__logo-text">
            <span className="app-header__logo-text--bold">RE</span>
            <span className="app-header__logo-text--light">INVENTION.AI</span>
          </span>
        </div>
      </div>

      <div className="app-header__right">
        {/* Search icon */}
        <IconButton
          icon={MdSearch}
          aria-label="Search"
          size="sm"
          variant="default"
          shape="circle"
          className="app-header__icon"
        />

        {/* Theme toggle icon */}
        <IconButton
          icon={MdLightMode}
          aria-label="Toggle theme"
          size="sm"
          variant="default"
          shape="circle"
          className="app-header__icon"
        />

        {/* Notification icon */}
        <IconButton
          icon={MdNotifications}
          aria-label="Notifications"
          size="sm"
          variant="default"
          shape="circle"
          className="app-header__icon"
        />

        {/* User avatar */}
        <div className="app-header__avatar">
          <div className="app-header__avatar-placeholder" />
        </div>
      </div>
    </header>
  );
};

export default Header;
