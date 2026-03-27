import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import {
  RightPanelProvider,
} from '../../src/contexts/RightPanelContext';
import { serializePanelStateToQuery } from '../../src/contexts/rightPanelUtils';
import { useRightPanel } from '../../src/stores/rightPanelStore';

/**
 * Test helper that displays current panel state and triggers context actions.
 * Does not import RightPanel/StepConfigPanel/ChatPanel to avoid canvas-core resolution in tests.
 */
function TestTrigger() {
  const { contentType, contentProps, openStepConfig, showChat } = useRightPanel();
  return (
    <>
      <div data-testid="panel-state">
        <span data-testid="content-type">{contentType}</span>
        <span data-testid="step-id">{contentProps?.stepId ?? ''}</span>
        <span data-testid="phase-id">{contentProps?.phaseId ?? ''}</span>
      </div>
      <button
        type="button"
        onClick={() => openStepConfig({ stepId: 'step-1', phaseId: 'phase-1' })}
      >
        Open step config
      </button>
      <button type="button" onClick={showChat}>
        Show chat
      </button>
    </>
  );
}

describe('RightPanel context-driven state', () => {
  it('openStepConfig() updates context to step with stepId and phaseId', () => {
    render(
      <MemoryRouter>
        <RightPanelProvider>
          <TestTrigger />
        </RightPanelProvider>
      </MemoryRouter>
    );

    expect(screen.getByTestId('content-type')).toHaveTextContent('chat');

    fireEvent.click(screen.getByRole('button', { name: /open step config/i }));

    expect(screen.getByTestId('content-type')).toHaveTextContent('step');
    expect(screen.getByTestId('step-id')).toHaveTextContent('step-1');
    expect(screen.getByTestId('phase-id')).toHaveTextContent('phase-1');
  });

  it('showChat() resets context to chat', () => {
    render(
      <MemoryRouter>
        <RightPanelProvider>
          <TestTrigger />
        </RightPanelProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /open step config/i }));
    expect(screen.getByTestId('content-type')).toHaveTextContent('step');

    fireEvent.click(screen.getByRole('button', { name: /show chat/i }));
    expect(screen.getByTestId('content-type')).toHaveTextContent('chat');
  });

  it('does not update URL when opening step config (no panel query params written)', () => {
    const locationRef: { current: string | null } = { current: null };
    function LocationCapture() {
      const loc = useLocation();
      locationRef.current = loc.search;
      return null;
    }

    render(
      <MemoryRouter initialEntries={['/']}>
        <LocationCapture />
        <RightPanelProvider>
          <TestTrigger />
        </RightPanelProvider>
      </MemoryRouter>
    );

    const initialSearch = locationRef.current ?? '';

    fireEvent.click(screen.getByRole('button', { name: /open step config/i }));

    expect(locationRef.current).toBe(initialSearch);
    expect(locationRef.current ?? '').not.toMatch(/panel=|stepId=|phaseId=/);
  });
});

describe('serializePanelStateToQuery', () => {
  it('returns empty string for chat and null content type', () => {
    expect(serializePanelStateToQuery('chat')).toBe('');
    expect(serializePanelStateToQuery(null)).toBe('');
  });

  it('returns query string for step panel with stepId and phaseId', () => {
    const q = serializePanelStateToQuery('step', {
      stepId: 'step-1',
      phaseId: 'phase-1',
    });
    const params = new URLSearchParams(q);
    expect(params.get('panel')).toBe('step');
    expect(params.get('stepId')).toBe('step-1');
    expect(params.get('phaseId')).toBe('phase-1');
  });

  it('returns only panel=step when no stepId or phaseId', () => {
    const q = serializePanelStateToQuery('step', {});
    const params = new URLSearchParams(q);
    expect(params.get('panel')).toBe('step');
    expect(params.has('stepId')).toBe(false);
    expect(params.has('phaseId')).toBe(false);
  });
});
