import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LegacyCreateAgentCapture } from './LegacyCreateAgentCapture';
import { AGENT_STUDIO_PATH } from './agentStudioPath';

const navigate = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => navigate,
  };
});

describe('LegacyCreateAgentCapture', () => {
  beforeEach(() => {
    navigate.mockClear();
  });

  it('routes Home Create Agent to Agent Studio without editing web HomePage', async () => {
    const user = userEvent.setup();
    render(
      <LegacyCreateAgentCapture testId="legacy-home-page">
        <div>
          <button type="button">Create Agent</button>
          <button type="button">Add files or photos</button>
        </div>
      </LegacyCreateAgentCapture>,
    );

    await user.click(screen.getByRole('button', { name: /^create agent$/i }));
    expect(navigate).toHaveBeenCalledWith(AGENT_STUDIO_PATH);
  });

  it('does not intercept unrelated HomePlusMenu actions', async () => {
    const user = userEvent.setup();
    render(
      <LegacyCreateAgentCapture>
        <button type="button">Add files or photos</button>
      </LegacyCreateAgentCapture>,
    );

    await user.click(screen.getByRole('button', { name: /^add files or photos$/i }));
    expect(navigate).not.toHaveBeenCalled();
  });
});
