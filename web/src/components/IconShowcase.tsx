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
      await navigator.clipboard.writeText(iconName);
      setCopiedIcon(iconName);

      setTimeout(() => setCopiedIcon(null), 2000);
    } catch (err) {
      console.error('Failed to copy icon name:', err);
    }
  }, []);

  return (
    <div className={`min-h-screen flex flex-col bg-bg-default ${className}`}>
      {/* Header */}
      <div className="p-spacing-lg border-b border-border-default bg-bg-default">
        <h1 className="text-2xl font-semibold text-text-primary mb-spacing-sm font-sans">
          Material Design Icons Showcase
        </h1>
        <p className="text-body-md text-text-secondary mb-spacing-md font-sans">
          {allIcons.length} icons available from react-icons/md
        </p>

        {showSearch && (
          <input
            type="text"
            className="w-full max-w-[31.25rem] py-spacing-sm px-spacing-md border border-border-default rounded-lg text-body-md font-sans text-text-primary bg-bg-default outline-none transition-[border-color] focus:border-border-focus placeholder:text-text-tertiary"
            placeholder="Search icons by name (e.g., 'Search', 'Home', 'Settings')..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        )}

        {searchQuery && (
          <p className="text-body-md text-text-secondary mt-spacing-sm font-sans">
            Showing {filteredIcons.length} of {allIcons.length} icons
          </p>
        )}
      </div>

      {filteredIcons.length > 0 ? (
        <div
          className="grid gap-spacing-md p-spacing-lg flex-1"
          style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
        >
          {filteredIcons.map(({ name, component: IconComponent }) => (
            <div
              key={name}
              className="flex flex-col items-center p-spacing-md border border-border-default rounded-lg bg-bg-default transition-colors cursor-pointer hover:bg-bg-hover hover:border-border-muted"
            >
              <div className="flex items-center justify-center w-size-64 h-size-64 mb-spacing-sm text-text-primary">
                <IconComponent size={iconSize} className="w-full h-full text-inherit" />
              </div>
              <div className="text-body-sm font-medium text-text-primary text-center mb-spacing-sm break-words font-sans">
                {name}
              </div>
              {showCopyButton && (
                <IconButton
                  icon={copiedIcon === name ? MdCheck : MdContentCopy}
                  aria-label={copiedIcon === name ? 'Copied!' : `Copy ${name}`}
                  size="xs"
                  variant="outlined"
                  color={copiedIcon === name ? 'success' : 'default'}
                  onClick={() => handleCopyIcon(name)}
                  className="mt-auto"
                />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center py-spacing-3xl text-center text-text-secondary">
          <p className="text-base text-text-primary mb-spacing-sm font-sans">No icons found</p>
          <p className="text-body-md text-text-secondary font-sans">Try a different search term</p>
        </div>
      )}

      <div className="p-spacing-lg border-t border-border-default bg-bg-muted text-center">
        <p className="text-body-sm text-text-secondary m-0 font-sans">
          Icons from{' '}
          <a
            href="https://react-icons.github.io/react-icons/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary no-underline transition-colors hover:text-primary-hover hover:underline"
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
