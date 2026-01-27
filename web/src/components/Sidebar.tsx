import { IconButton } from '@reinvention-ai/canvas-core';
import React from 'react';
import { MdAccessTime, MdAutoAwesome, MdHome, MdLightbulb, MdSettings } from 'react-icons/md';

/**
 * Sidebar Component
 *
 * Left navigation sidebar (placeholder for existing sidebar).
 * This component can be replaced with the actual sidebar implementation.
 */
const Sidebar: React.FC = () => {
  return (
    <aside className="app-sidebar">
      <div className="app-sidebar__content">
        <nav className="app-sidebar__nav">
          {/* Sparkle/Wand icon - Active */}
          <IconButton
            icon={MdAutoAwesome}
            aria-label="Strategy"
            size="md"
            variant="default"
            shape="rounded"
            active
            className="app-sidebar__item app-sidebar__item--active"
          />

          {/* Home icon */}
          <IconButton
            icon={MdHome}
            aria-label="Home"
            size="md"
            variant="default"
            shape="rounded"
            className="app-sidebar__item"
          />

          {/* Lightbulb icon */}
          <IconButton
            icon={MdLightbulb}
            aria-label="Ideas"
            size="md"
            variant="default"
            shape="rounded"
            className="app-sidebar__item"
          />

          {/* Gear/Settings icon */}
          <IconButton
            icon={MdSettings}
            aria-label="Settings"
            size="md"
            variant="default"
            shape="rounded"
            className="app-sidebar__item"
          />

          {/* Clock/History icon */}
          <IconButton
            icon={MdAccessTime}
            aria-label="History"
            size="md"
            variant="default"
            shape="rounded"
            className="app-sidebar__item"
          />
        </nav>

        {/* User avatar at bottom */}
        <div className="app-sidebar__footer">
          <div className="app-sidebar__avatar" />
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
