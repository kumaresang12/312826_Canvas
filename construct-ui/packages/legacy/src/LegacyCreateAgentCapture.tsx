import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AGENT_STUDIO_PATH } from './agentStudioPath';

export type LegacyCreateAgentCaptureProps = {
  children: React.ReactNode;
  /** Optional test id for the capture wrapper. */
  testId?: string;
};

/**
 * Intercepts "Create Agent" clicks from frozen `web` UI and routes to Agent Studio
 * without editing `web/` (same approach as Agents list → Studio).
 */
export const LegacyCreateAgentCapture: React.FC<LegacyCreateAgentCaptureProps> = ({
  children,
  testId = 'legacy-create-agent-capture',
}) => {
  const navigate = useNavigate();

  return (
    <div
      data-testid={testId}
      onClickCapture={(event) => {
        const target = event.target as HTMLElement | null;
        const button = target?.closest('button');
        if (!button) return;
        const label = (button.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (label !== 'Create Agent') return;
        event.preventDefault();
        event.stopPropagation();
        navigate(AGENT_STUDIO_PATH);
      }}
    >
      {children}
    </div>
  );
};
