import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LegacyAgentsPage } from './LegacyAgentsPage';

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
      <button type="button">Other</button>
    </div>
  ),
}));

describe('LegacyAgentsPage', () => {
  beforeEach(() => {
    navigate.mockClear();
  });

  it('routes Create Agent to Agent Studio without using web paths.ts', async () => {
    const user = userEvent.setup();
    render(<LegacyAgentsPage />);

    await user.click(screen.getByRole('button', { name: /^create agent$/i }));
    expect(navigate).toHaveBeenCalledWith('/home/agents/studio');
  });

  it('does not intercept unrelated buttons', async () => {
    const user = userEvent.setup();
    render(<LegacyAgentsPage />);

    await user.click(screen.getByRole('button', { name: /^other$/i }));
    expect(navigate).not.toHaveBeenCalled();
  });
});
