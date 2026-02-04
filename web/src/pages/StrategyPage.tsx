import React from 'react';

import AppShell from '../components/AppShell';

/**
 * Playground Page (formerly Strategy Page)
 *
 * Main application page that renders the AppShell layout.
 * This is the primary entry point for the strategy building interface.
 *
 * Supports route params:
 * - /playground/:projectId - Initialize/resume session for a project
 */
const StrategyPage: React.FC = () => {
  return <AppShell />;
};

export default StrategyPage;
