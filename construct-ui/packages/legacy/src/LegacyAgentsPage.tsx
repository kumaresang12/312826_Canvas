import React from 'react';
import { useNavigate } from 'react-router-dom';
import AgentsPage from '@/pages/AgentsPage';
import { AGENT_STUDIO_PATH, agentStudioEditNavigateOptions } from './agentStudioPath';

function buttonLabel(button: HTMLElement): string {
  return (button.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Wraps frozen `web` AgentsPage so Create Agent / card Open open Agent Studio
 * without editing navigate targets in `web/` (frozen). Studio route is in LegacyRoutes.
 *
 * Edit uses location state `{ editAgentId }` — same as web Strategy + openAgentCreation.
 */
export const LegacyAgentsPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div
      data-testid="legacy-agents-page"
      onClickCapture={(event) => {
        const target = event.target as HTMLElement | null;
        if (!target) return;

        // Let overflow menu toggle / delete run as in web.
        if (target.closest('button[aria-label="More options"]')) return;

        const button = target.closest('button');
        if (button) {
          const label = buttonLabel(button);
          if (label === 'Delete' || label.startsWith('Deleting')) return;

          if (label === 'Create Agent') {
            event.preventDefault();
            event.stopPropagation();
            navigate(AGENT_STUDIO_PATH);
            return;
          }

          if (label === 'Open') {
            const id =
              button.getAttribute('data-agent-id')?.trim() ||
              button.closest('[data-agent-id]')?.getAttribute('data-agent-id')?.trim();
            event.preventDefault();
            event.stopPropagation();
            if (id) navigate(AGENT_STUDIO_PATH, agentStudioEditNavigateOptions(id));
            else navigate(AGENT_STUDIO_PATH);
            return;
          }

          return;
        }

        const card = target.closest('[data-agent-id]');
        if (!card) return;
        const id = card.getAttribute('data-agent-id')?.trim();
        if (!id) return;
        event.preventDefault();
        event.stopPropagation();
        navigate(AGENT_STUDIO_PATH, agentStudioEditNavigateOptions(id));
      }}
    >
      <AgentsPage />
    </div>
  );
};
