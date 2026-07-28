import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigateMock = vi.fn();
const listAgentsMock = vi.fn();
const deleteAgentMock = vi.fn();
let allowedActions = new Set<string>();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
}));

vi.mock('../api/agent-api', () => ({
  listAgents: () => listAgentsMock(),
  deleteAgent: (...args: unknown[]) => deleteAgentMock(...args),
}));

vi.mock('../hooks/useWorkspaceAllowedActions', () => ({
  useWorkspaceAllowedActions: () => allowedActions,
}));

vi.mock('../components/TransparentSection', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../utils/assets', () => ({
  img: (value: string) => value,
}));

vi.mock('../icons/No_activity_log.svg', () => ({ default: 'no-activity.svg' }));
vi.mock('../icons/search.svg', () => ({ default: 'search.svg' }));
vi.mock('../icons/bot.svg', () => ({ default: 'bot.svg' }));
vi.mock('../icons/dots-vertical.svg', () => ({ default: 'dots.svg' }));

import AgentsPage from './AgentsPage';

describe('AgentsPage permission gating', () => {
  beforeEach(() => {
    allowedActions = new Set<string>();
    navigateMock.mockReset();
    listAgentsMock.mockReset();
    deleteAgentMock.mockReset();
    listAgentsMock.mockResolvedValue([
      {
        agent_id: 'agent-1',
        name: 'Agent One',
        description: 'Test agent',
        model: 'gpt-test',
        status: 'PREPARED',
        created_at: '2026-01-01T00:00:00.000Z',
        icon: null,
      },
    ]);
    deleteAgentMock.mockResolvedValue(undefined);
  });

  it('disables create and delete actions without permissions', async () => {
    render(<AgentsPage />);

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    const createButton = screen.getByRole('button', { name: /create agent/i });
    expect(createButton).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /more options/i }));
    const deleteButton = await screen.findByRole('button', { name: 'Delete' });
    expect(deleteButton).toBeDisabled();

    fireEvent.click(deleteButton);
    expect(deleteAgentMock).not.toHaveBeenCalled();
  });

  it('allows deletion when delete permission exists', async () => {
    allowedActions = new Set(['can_delete_agent']);
    render(<AgentsPage />);

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /more options/i }));
    const deleteButton = await screen.findByRole('button', { name: 'Delete' });
    expect(deleteButton).toBeEnabled();

    fireEvent.click(deleteButton);

    await waitFor(() => {
      expect(deleteAgentMock).toHaveBeenCalledWith('agent-1');
    });
  });
});
