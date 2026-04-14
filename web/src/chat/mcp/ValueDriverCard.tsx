import React from 'react';

import type { DashboardValueDriver } from './types';

interface ValueDriverCardProps {
  driver: DashboardValueDriver;
}

/**
 * ValueDriverCard — a single card in the "Value Drivers" section of the Dashboard.
 * Displays title, description, and current/target metrics with a left accent border.
 */
const ValueDriverCard: React.FC<ValueDriverCardProps> = ({ driver }) => {
  const { title, description, metrics } = driver;
  const unit = metrics.unit ?? '';

  return (
    <div className="mcp-dashboard__driver-card" role="article" aria-label={`Value Driver: ${title}`}>
      <h4 className="mcp-dashboard__driver-card-title">{title}</h4>
      {description && (
        <p className="mcp-dashboard__driver-card-desc">{description}</p>
      )}
      <div className="mcp-dashboard__driver-card-metrics">
        <span className="mcp-dashboard__driver-card-metric">
          <span className="mcp-dashboard__driver-card-metric-label">Current</span>
          <span className="mcp-dashboard__driver-card-metric-value">
            {metrics.current}
            {unit && <span className="mcp-dashboard__driver-card-metric-unit">{unit}</span>}
          </span>
        </span>
        <span className="mcp-dashboard__driver-card-metric-separator">/</span>
        <span className="mcp-dashboard__driver-card-metric">
          <span className="mcp-dashboard__driver-card-metric-label">Target</span>
          <span className="mcp-dashboard__driver-card-metric-value">
            {metrics.target}
            {unit && <span className="mcp-dashboard__driver-card-metric-unit">{unit}</span>}
          </span>
        </span>
      </div>
    </div>
  );
};

export default ValueDriverCard;
