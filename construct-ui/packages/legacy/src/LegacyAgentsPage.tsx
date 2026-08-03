import React from 'react';
import { useNavigate } from 'react-router-dom';
import AgentsPage from '@/pages/AgentsPage';

const STUDIO_PATH = '/home/agents/studio';

/**
 * Wraps frozen `web` AgentsPage so "Create Agent" opens Agent Studio
 * without editing `web/` (frozen). Studio route itself is mounted in LegacyRoutes.
 */
export const LegacyAgentsPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div
      data-testid="legacy-agents-page"
      onClickCapture={(event) => {
        const target = event.target as HTMLElement | null;
        const button = target?.closest('button');
        if (!button) return;
        const label = (button.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (label !== 'Create Agent') return;
        event.preventDefault();
        event.stopPropagation();
        navigate(STUDIO_PATH);
      }}
    >
      <AgentsPage />
    </div>
  );
};
