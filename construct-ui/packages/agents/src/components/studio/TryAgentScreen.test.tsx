import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TryAgentScreen } from './TryAgentScreen';

vi.mock('@riai/canvas-ui', () => ({
  Button: ({
    children,
    onPress,
    isDisabled,
    'aria-label': ariaLabel,
    'data-testid': testId,
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
    isDisabled?: boolean;
    'aria-label'?: string;
    'data-testid'?: string;
  }) => (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onPress}
      aria-label={ariaLabel}
      data-testid={testId}
    >
      {children}
    </button>
  ),
}));

const streamAgentChat = vi.fn();

vi.mock('../../api/agentChat', () => ({
  streamAgentChat: (...args: unknown[]) => streamAgentChat(...args),
}));

describe('TryAgentScreen', () => {
  beforeEach(() => {
    streamAgentChat.mockReset();
    streamAgentChat.mockImplementation(
      (
        _id: string,
        _msg: string,
        _session: string | undefined,
        onChunk: (t: string) => void,
        onDone: () => void,
      ) => {
        onChunk('**World**');
        onDone();
        return { abort: vi.fn() };
      },
    );
  });

  it('renders chat greeting and streams a reply on send', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();

    render(
      <TryAgentScreen
        agentName="Support Copilot"
        agentId="agent-1"
        onBack={onBack}
      />,
    );

    expect(screen.getByTestId('studio-try-agent')).toBeInTheDocument();
    expect(screen.getByTestId('try-agent-greeting')).toBeInTheDocument();

    await user.type(screen.getByTestId('try-agent-input'), 'Hello');
    await user.click(screen.getByRole('button', { name: /^send$/i }));

    await waitFor(() => {
      expect(streamAgentChat).toHaveBeenCalledWith(
        'agent-1',
        'Hello',
        expect.any(String),
        expect.any(Function),
        expect.any(Function),
        expect.any(Function),
        expect.any(Object),
      );
    });

    expect(await screen.findByTestId('try-agent-bubble-user')).toHaveTextContent('Hello');
    const assistant = await screen.findByTestId('try-agent-bubble-assistant');
    expect(assistant).toHaveTextContent('World');
    expect(assistant.querySelector('strong')).toHaveTextContent('World');
  });

  it('shows eval placeholder and back navigates', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();

    render(
      <TryAgentScreen agentName="Agent" agentId="a1" published onBack={onBack} />,
    );

    expect(screen.getByText(/published/i)).toBeInTheDocument();
    await user.click(screen.getByTestId('try-agent-tab-eval'));
    expect(screen.getByTestId('try-agent-eval-placeholder')).toHaveTextContent(
      /coming soon/i,
    );

    await user.click(screen.getByRole('button', { name: /back to builder/i }));
    expect(onBack).toHaveBeenCalled();
  });
});
