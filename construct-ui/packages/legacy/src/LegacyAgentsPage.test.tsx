import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LegacyAgentsPage } from './LegacyAgentsPage';
import { AGENT_STUDIO_PATH, agentStudioEditNavigateOptions } from './agentStudioPath';

const navigate = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

vi.mock('@/pages/AgentsPage', () => ({
  default: () => (
    <div>
      <button type="button">Create Agent</button>
      <div data-agent-id="agent-abc" role="button" tabIndex={0}>
        Card body
        <button type="button" aria-label="More options">
          ⋮
        </button>
        <button type="button" data-agent-id="agent-abc">
          Open
        </button>
        <button type="button">Delete</button>
      </div>
      <button type="button">Other</button>
    </div>
  ),
}));

describe('LegacyAgentsPage', () => {
  beforeEach(() => {
    navigate.mockClear();
  });

  it('routes Create Agent to Agent Studio', async () => {
    const user = userEvent.setup();
    render(<LegacyAgentsPage />);

    await user.click(screen.getByRole('button', { name: /^create agent$/i }));
    expect(navigate).toHaveBeenCalledWith(AGENT_STUDIO_PATH);
  });

  it('routes card click to Studio with editAgentId state (no query param)', async () => {
    const user = userEvent.setup();
    render(<LegacyAgentsPage />);

    await user.click(screen.getByText('Card body'));
    expect(navigate).toHaveBeenCalledWith(
      AGENT_STUDIO_PATH,
      agentStudioEditNavigateOptions('agent-abc'),
    );
  });

  it('routes Open menu to Studio with editAgentId state', async () => {
    const user = userEvent.setup();
    render(<LegacyAgentsPage />);

    await user.click(screen.getByRole('button', { name: /^open$/i }));
    expect(navigate).toHaveBeenCalledWith(
      AGENT_STUDIO_PATH,
      agentStudioEditNavigateOptions('agent-abc'),
    );
  });

  it('does not intercept Delete or More options', async () => {
    const user = userEvent.setup();
    render(<LegacyAgentsPage />);

    await user.click(screen.getByRole('button', { name: /more options/i }));
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(navigate).not.toHaveBeenCalled();
  });
});
