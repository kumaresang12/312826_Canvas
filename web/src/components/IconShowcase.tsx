/**
 * Icon Showcase Component
 *
 * Visual documentation component that displays all available Material Design icons
 * from react-icons/md in a searchable, filterable grid.
 *
 * This component is useful for:
 * - Discovering available icons
 * - Visual reference when selecting icons
 * - Copying icon names for use in code
 */

import { IconButton } from '@reinvention-ai/canvas-core';
import React, { useCallback, useMemo, useState } from 'react';
import * as MdIcons from 'react-icons/md';
import { MdCheck, MdContentCopy } from 'react-icons/md';

interface IconItem {
  name: string;
  component: React.ComponentType<{ size?: number; className?: string }>;
}

/**
 * Extract all icon names and components from react-icons/md
 * Filters out non-icon exports (like IconType, IconBase, etc.)
 */
const getAllIcons = (): IconItem[] => {
  const icons: IconItem[] = [];

  // Get all exports from react-icons/md
  Object.entries(MdIcons).forEach(([name, Component]) => {
    // Filter out non-icon exports
    // Icons typically start with 'Md' and are React components
    if (
      name.startsWith('Md') &&
      typeof Component === 'function' &&
      name !== 'IconType' &&
      name !== 'IconBase' &&
      name !== 'IconContext'
    ) {
      icons.push({
        name,
        component: Component as React.ComponentType<{ size?: number; className?: string }>,
      });
    }
  });

  // Sort alphabetically
  return icons.sort((a, b) => a.name.localeCompare(b.name));
};

export interface IconShowcaseProps {
  /**
   * Number of columns in the grid
   * @default 8
   */
  columns?: number;

  /**
   * Size of icons in the grid
   * @default 24
   */
  iconSize?: number;

  /**
   * Show search input
   * @default true
   */
  showSearch?: boolean;

  /**
   * Show copy button for each icon
   * @default true
   */
  showCopyButton?: boolean;

  /**
   * Custom className
   */
  className?: string;
}

export const IconShowcase: React.FC<IconShowcaseProps> = ({
  columns = 8,
  iconSize = 24,
  showSearch = true,
  showCopyButton = true,
  className = '',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedIcon, setCopiedIcon] = useState<string | null>(null);

  const allIcons = useMemo(() => getAllIcons(), []);

  // Filter icons based on search query
  const filteredIcons = useMemo(() => {
    if (!searchQuery.trim()) {
      return allIcons;
    }

    const query = searchQuery.toLowerCase();
    return allIcons.filter((icon) => icon.name.toLowerCase().includes(query));
  }, [allIcons, searchQuery]);

  // Copy icon name to clipboard (only the name, not the import statement)
  const handleCopyIcon = useCallback(async (iconName: string) => {
    try {
      // eslint-disable-next-line no-undef
      await navigator.clipboard.writeText(iconName);
      setCopiedIcon(iconName);

      setTimeout(() => setCopiedIcon(null), 2000);
    } catch (err) {
      console.error('Failed to copy icon name:', err);
    }
  }, []);

  return (
    <div className={`icon-showcase ${className}`}>
      {/* Header */}
      <div className="icon-showcase__header">
        <h1 className="icon-showcase__title">Material Design Icons Showcase</h1>
        <p className="icon-showcase__subtitle">
          {allIcons.length} icons available from react-icons/md
        </p>

        {/* Search Input */}
        {showSearch && (
          <input
            type="text"
            className="icon-showcase__search"
            placeholder="Search icons by name (e.g., 'Search', 'Home', 'Settings')..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        )}

        {/* Results count */}
        {searchQuery && (
          <p className="icon-showcase__results">
            Showing {filteredIcons.length} of {allIcons.length} icons
          </p>
        )}
      </div>

      {/* Icons Grid */}
      {filteredIcons.length > 0 ? (
        <div
          className="icon-showcase__grid"
          style={{
            gridTemplateColumns: `repeat(${columns}, 1fr)`,
          }}
        >
          {filteredIcons.map(({ name, component: IconComponent }) => (
            <div key={name} className="icon-showcase__item">
              {/* Icon */}
              <div className="icon-showcase__icon-wrapper">
                <IconComponent size={iconSize} className="icon-showcase__icon" />
              </div>

              {/* Icon Name */}
              <div className="icon-showcase__name">{name}</div>

              {/* Copy Button */}
              {showCopyButton && (
                <IconButton
                  icon={copiedIcon === name ? MdCheck : MdContentCopy}
                  aria-label={copiedIcon === name ? 'Copied!' : `Copy ${name}`}
                  size="xs"
                  variant="outlined"
                  color={copiedIcon === name ? 'success' : 'default'}
                  onClick={() => handleCopyIcon(name)}
                  className="icon-showcase__copy-button"
                />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="icon-showcase__empty">
          <p className="icon-showcase__empty-title">No icons found</p>
          <p className="icon-showcase__empty-text">Try a different search term</p>
        </div>
      )}

      {/* Footer */}
      <div className="icon-showcase__footer">
        <p className="icon-showcase__footer-text">
          Icons from{' '}
          <a
            href="https://react-icons.github.io/react-icons/"
            target="_blank"
            rel="noopener noreferrer"
            className="icon-showcase__footer-link"
          >
            react-icons
          </a>{' '}
          • Material Design icon set
        </p>
      </div>
    </div>
  );
};

export default IconShowcase;
