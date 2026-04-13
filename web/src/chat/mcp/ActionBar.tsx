import React from 'react';

import type { DashboardAction } from './types';

interface ActionBarProps {
  actions: DashboardAction[];
  onAction: (action: string) => void;
}

/**
 * ActionBar — header action buttons for the Dashboard.
 * Renders "Back to Reinvent" (secondary) and "Confirm & Proceed" (primary).
 */
const ActionBar: React.FC<ActionBarProps> = ({ actions, onAction }) => (
  <div className="mcp-dashboard__action-bar" role="group" aria-label="Dashboard actions">
    {actions.map((item) => {
      const isPrimary = item.action === 'confirm_proceed';
      return (
        <button
          key={item.action}
          type="button"
          className={
            isPrimary
              ? 'mcp-dashboard__btn mcp-dashboard__btn--primary'
              : 'mcp-dashboard__btn mcp-dashboard__btn--secondary'
          }
          onClick={() => {
            console.log('[Dashboard] action:', item.action);
            onAction(item.action);
          }}
        >
          {item.label}
        </button>
      );
    })}
  </div>
);

export default ActionBar;
