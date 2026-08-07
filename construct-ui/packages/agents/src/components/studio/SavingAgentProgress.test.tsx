import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SavingAgentProgress } from './SavingAgentProgress';

describe('SavingAgentProgress', () => {
  it('shows a loader and "{Agent name} is Saving agent..."', () => {
    render(<SavingAgentProgress agentName="Support Copilot" />);

    expect(screen.getByTestId('studio-saving-agent')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Support Copilot is Saving agent...');
  });

  it('falls back to Untitled agent when name is blank', () => {
    render(<SavingAgentProgress agentName="   " />);

    expect(screen.getByRole('status')).toHaveTextContent('Untitled agent is Saving agent...');
  });
});
