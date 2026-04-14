import React from 'react';

import type { DashboardValueLever } from './types';

interface ValueLeverCardProps {
  lever: DashboardValueLever;
}

/**
 * ValueLeverCard — a single card in the "Value Levers" section of the Dashboard.
 * Shows title, description, and current/change/target metrics with a left accent border.
 */
const ValueLeverCard: React.FC<ValueLeverCardProps> = ({ lever }) => {
  const { title, description, metrics } = lever;

  return (
    <div className="mcp-dashboard__lever-card" role="article" aria-label={`Value Lever: ${title}`}>
      <h4 className="mcp-dashboard__lever-card-title">{title}</h4>
      {description && (
        <p className="mcp-dashboard__lever-card-desc">{description}</p>
      )}
      <div className="mcp-dashboard__lever-card-metrics">
        <span className="mcp-dashboard__lever-card-metric">
          <span className="mcp-dashboard__lever-card-metric-label">Current</span>
          <span className="mcp-dashboard__lever-card-metric-value">{metrics.current}</span>
        </span>
        {metrics.change !== undefined && (
          <span
            className={
              String(metrics.change).startsWith('-')
                ? 'mcp-dashboard__lever-card-change mcp-dashboard__lever-card-change--negative'
                : 'mcp-dashboard__lever-card-change mcp-dashboard__lever-card-change--positive'
            }
            aria-label={`Change: ${metrics.change}`}
          >
            {metrics.change}
          </span>
        )}
        <span className="mcp-dashboard__lever-card-metric">
          <span className="mcp-dashboard__lever-card-metric-label">Target</span>
          <span className="mcp-dashboard__lever-card-metric-value">{metrics.target}</span>
        </span>
      </div>
    </div>
  );
};

export default ValueLeverCard;
