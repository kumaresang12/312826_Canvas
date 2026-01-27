import React from 'react';

import AppShell from '../components/AppShell';

/**
 * Strategy Page
 *
 * Main application page that renders the AppShell layout.
 * This is the primary entry point for the strategy building interface.
 *
 * Supports route params:
 * - /strategy/:sessionId? - Resume existing session
 * - /strategy?journeyId=:id - Initialize new session for journey
 * - /strategy?projectId=:id - Initialize new session for project
 */
const StrategyPage: React.FC = () => {
  return <AppShell />;
};

export default StrategyPage;
