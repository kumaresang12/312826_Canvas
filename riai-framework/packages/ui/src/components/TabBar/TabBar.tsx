import React from 'react';
import './styles.css';

export interface TabBarTab {
  id: string;
  label: string;
  icon?: string;
  closable?: boolean;
}

export interface TabBarProps {
  tabs: TabBarTab[];
  activeTabId: string | null;
  onActivate: (tabId: string) => void;
  onClose: (tabId: string) => void;
  /** When provided, renders a + button at the end of the tab strip. */
  onNew?: () => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  onActivate,
  onClose,
  onNew,
}) => (
  <div className="canvas-tab-bar" role="tablist">
    {tabs.map((tab) => {
      const isActive = tab.id === activeTabId;
      return (
        <div
          key={tab.id}
          role="tab"
          aria-selected={isActive}
          className={['canvas-tab', isActive ? 'canvas-tab--active' : ''].filter(Boolean).join(' ')}
          onClick={() => onActivate(tab.id)}
        >
          {tab.icon && (
            <span className="canvas-tab__icon" aria-hidden="true">
              {tab.icon}
            </span>
          )}
          <span className="canvas-tab__label">{tab.label}</span>
          {tab.closable !== false && (
            <button
              type="button"
              className="canvas-tab__close"
              aria-label={`Close ${tab.label}`}
              onClick={(e) => {
                e.stopPropagation();
                onClose(tab.id);
              }}
            >
              ×
            </button>
          )}
        </div>
      );
    })}
    {onNew && (
      <button
        type="button"
        className="canvas-tab-bar__new"
        aria-label="New tab"
        onClick={onNew}
      >
        +
      </button>
    )}
  </div>
);
