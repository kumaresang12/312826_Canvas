import React from 'react';

import ActionBar from './ActionBar';
import FilterToggle from './FilterToggle';
import SummaryCard from './SummaryCard';
import type { DashboardData } from './types';
import ValueDriverCard from './ValueDriverCard';
import ValueLeverCard from './ValueLeverCard';

interface DashboardProps {
  title: string;
  data: DashboardData;
  onAction: (action: string) => void;
}

/**
 * Dashboard — main layout for the MCP Dashboard panel rendered in the canvas area.
 *
 * Layout:
 *  ┌─────────────────────────────────────────────┐
 *  │  Header: title + ActionBar (right)           │
 *  ├─────────────────────────────────────────────┤
 *  │  FilterToggle (full width)                   │
 *  ├───────────────────────────────┬─────────────┤
 *  │  Ambition description         │  Summary    │
 *  │  Value Drivers grid           │  Card       │
 *  │  Value Levers grid            │             │
 *  └───────────────────────────────┴─────────────┘
 */
const Dashboard: React.FC<DashboardProps> = ({ title, data, onAction }) => {
  const {
    ambition,
    valueDrivers = [],
    valueLevers = [],
    summary,
    actions = [],
    filters,
  } = data;

  return (
    <section className="mcp-dashboard" aria-label={title}>
      {/* ── Header ── */}
      <header className="mcp-dashboard__header">
        <h2 className="mcp-dashboard__title">{title}</h2>
        {actions.length > 0 && <ActionBar actions={actions} onAction={onAction} />}
      </header>

      {/* ── Filter bar ── */}
      {filters && filters.performanceAgainst.length > 0 && (
        <FilterToggle
          options={filters.performanceAgainst}
          defaultValue={filters.default}
        />
      )}

      {/* ── Body: main content + summary panel ── */}
      <div className="mcp-dashboard__body">
        {/* Left: ambition + drivers + levers */}
        <div className="mcp-dashboard__main">
          {/* Ambition */}
          {ambition?.description && (
            <div className="mcp-dashboard__ambition">
              <h3 className="mcp-dashboard__section-title">Ambition</h3>
              <p className="mcp-dashboard__ambition-desc">{ambition.description}</p>
            </div>
          )}

          {/* Value Drivers */}
          {valueDrivers.length > 0 && (
            <div className="mcp-dashboard__section">
              <h3 className="mcp-dashboard__section-title">Value Drivers</h3>
              <div className="mcp-dashboard__drivers-grid">
                {valueDrivers.map((driver) => (
                  <ValueDriverCard key={driver.title} driver={driver} />
                ))}
              </div>
            </div>
          )}

          {/* Value Levers */}
          {valueLevers.length > 0 && (
            <div className="mcp-dashboard__section">
              <h3 className="mcp-dashboard__section-title">Value Levers</h3>
              <div className="mcp-dashboard__levers-grid">
                {valueLevers.map((lever) => (
                  <ValueLeverCard key={lever.title} lever={lever} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: summary */}
        {summary?.message && (
          <SummaryCard message={summary.message} />
        )}
      </div>
    </section>
  );
};

export default Dashboard;
