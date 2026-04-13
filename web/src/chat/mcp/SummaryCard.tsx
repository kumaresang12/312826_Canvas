import React from 'react';

interface SummaryCardProps {
  message: string;
}

/**
 * SummaryCard — right-column summary panel in the Dashboard.
 * Displays a free-text summary message from the AI response.
 */
const SummaryCard: React.FC<SummaryCardProps> = ({ message }) => (
  <aside className="mcp-dashboard__summary-card" aria-label="Summary of Reinvention">
    <h3 className="mcp-dashboard__summary-card-title">Summary of Reinvention</h3>
    <div className="mcp-dashboard__summary-card-body-wrap">
      <p className="mcp-dashboard__summary-card-body">{message}</p>
    </div>
  </aside>
);

export default SummaryCard;
