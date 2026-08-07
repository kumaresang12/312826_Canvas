import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AgentListIcon } from './AgentListIcon';

vi.mock('@riai/canvas-ui', () => ({
  img: (filename: string) => `/images/${filename}`,
  resolveIcon: (name: string) => {
    if (name === 'bot' || name === 'sparkles' || name === 'shield') {
      return <svg data-testid={`fw-icon-${name}`} />;
    }
    return null;
  },
}));

describe('AgentListIcon', () => {
  it('renders Framework/Studio SVG for preset ids (not the raw string)', () => {
    render(<AgentListIcon icon="zap" />);
    expect(screen.getByTestId('agent-list-icon')).toHaveAttribute('data-icon', 'zap');
    expect(screen.queryByText('zap')).not.toBeInTheDocument();
  });

  it('renders Framework bot/sparkles/shield via resolveIcon', () => {
    render(<AgentListIcon icon="sparkles" />);
    expect(screen.getByTestId('fw-icon-sparkles')).toBeInTheDocument();
    expect(screen.queryByText('sparkles')).not.toBeInTheDocument();
  });

  it('renders legacy /images/ paths as img', () => {
    render(<AgentListIcon icon="/static/images/lightbulb.svg" />);
    const el = screen.getByTestId('agent-list-icon-img');
    expect(el).toHaveAttribute('src', '/images/lightbulb.svg');
  });

  it('does not show raw unknown text — falls back to bot', () => {
    render(<AgentListIcon icon="not-a-real-icon" />);
    expect(screen.queryByText('not-a-real-icon')).not.toBeInTheDocument();
    expect(screen.getByTestId('agent-list-icon-fallback')).toBeInTheDocument();
  });
});
