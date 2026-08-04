import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AgentStudioBleed } from './AgentStudioBleed';

const mockUseLegacyChrome = vi.fn(() => ({ hideLegacyChrome: true }));

vi.mock('@/contexts/LegacyChromeContext', () => ({
  useLegacyChromeContext: () => mockUseLegacyChrome(),
}));

describe('AgentStudioBleed', () => {
  it('absolute-fills the shell scrollport when new chrome is active', () => {
    mockUseLegacyChrome.mockReturnValue({ hideLegacyChrome: true });
    render(
      <div data-testid="shell-scrollport" style={{ overflowY: 'auto', height: 400, position: 'static' }}>
        <AgentStudioBleed>
          <div data-testid="studio-child" />
        </AgentStudioBleed>
      </div>,
    );

    const bleed = screen.getByTestId('legacy-agent-studio-bleed');
    expect(bleed).toHaveStyle({ position: 'absolute', overflow: 'hidden' });
    expect(bleed.style.inset === '0' || bleed.style.inset === '0px').toBe(true);
    expect(bleed).not.toHaveStyle({ width: 'calc(100% + 64px)' });
    expect(screen.getByTestId('studio-child')).toBeInTheDocument();

    const scrollport = screen.getByTestId('shell-scrollport');
    expect(scrollport.style.overflowY).toBe('hidden');
    expect(scrollport.style.position).toBe('relative');
    expect(scrollport.dataset.agentStudioScrollport).toBe('1');
  });

  it('restores the shell scrollport styles on unmount', () => {
    mockUseLegacyChrome.mockReturnValue({ hideLegacyChrome: true });
    const { unmount } = render(
      <div data-testid="shell-scrollport" style={{ overflowY: 'auto', height: 400 }}>
        <AgentStudioBleed>
          <div data-testid="studio-child" />
        </AgentStudioBleed>
      </div>,
    );

    const scrollport = screen.getByTestId('shell-scrollport');
    expect(scrollport.style.overflowY).toBe('hidden');
    unmount();
    expect(scrollport.style.overflowY).toBe('auto');
    expect(scrollport.dataset.agentStudioScrollport).toBeUndefined();
  });

  it('cancels legacy Layout padding when old chrome is active', () => {
    mockUseLegacyChrome.mockReturnValue({ hideLegacyChrome: false });
    render(
      <AgentStudioBleed>
        <div data-testid="studio-child" />
      </AgentStudioBleed>,
    );

    const bleed = screen.getByTestId('legacy-agent-studio-bleed');
    expect(bleed).toHaveStyle({
      width: 'calc(100% + 64px)',
      overflow: 'hidden',
    });
  });
});
