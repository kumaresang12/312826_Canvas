/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import { PlaygroundSessionStateSync } from './PlaygroundSessionStateSync';
import { clearDraftChatIntent, markDraftChatIntent } from './draftChatIntent';

function LocationProbe({
  onChange,
}: {
  onChange: (loc: { pathname: string; state: unknown }) => void;
}) {
  const location = useLocation();
  onChange({ pathname: location.pathname, state: location.state });
  return null;
}

describe('PlaygroundSessionStateSync', () => {
  beforeEach(() => {
    clearDraftChatIntent();
  });

  it('injects sessionId when URL has chat id but state does not', () => {
    const snaps: Array<{ pathname: string; state: unknown }> = [];
    render(
      <MemoryRouter initialEntries={['/playground/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee']}>
        <PlaygroundSessionStateSync />
        <LocationProbe onChange={(s) => snaps.push(s)} />
        <Routes>
          <Route path="/playground/:id" element={<div>chat</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const last = snaps[snaps.length - 1];
    expect(last.pathname).toBe('/playground/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    expect(last.state).toMatchObject({
      sessionId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    });
  });

  it('does not navigate when sessionId already matches the path', () => {
    const snaps: Array<{ pathname: string; state: unknown }> = [];
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/playground/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
            state: {
              sessionId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
              tabLabel: 'Angular React Migration',
            },
          },
        ]}
      >
        <PlaygroundSessionStateSync />
        <LocationProbe onChange={(s) => snaps.push(s)} />
        <Routes>
          <Route path="/playground/:id" element={<div>chat</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(snaps.length).toBe(1);
    expect(snaps[0].state).toMatchObject({
      sessionId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      tabLabel: 'Angular React Migration',
    });
  });

  it('clears stale journey_ids when path chat differs from state sessionId', () => {
    const snaps: Array<{ pathname: string; state: unknown }> = [];
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/playground/bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee',
            state: {
              sessionId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
              journey_ids: ['journey-from-previous-tab'],
              tabLabel: 'Previous',
            },
          },
        ]}
      >
        <PlaygroundSessionStateSync />
        <LocationProbe onChange={(s) => snaps.push(s)} />
        <Routes>
          <Route path="/playground/:id" element={<div>chat</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const last = snaps[snaps.length - 1];
    expect(last.state).toMatchObject({
      sessionId: 'bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee',
      journey_ids: [],
    });
  });

  it('does not rewrite draft New chat', () => {
    markDraftChatIntent();
    const snaps: Array<{ pathname: string; state: unknown }> = [];
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/playground/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
            state: { openDraftChatTab: true },
          },
        ]}
      >
        <PlaygroundSessionStateSync />
        <LocationProbe onChange={(s) => snaps.push(s)} />
        <Routes>
          <Route path="/playground/:id" element={<div>chat</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(snaps.every((s) => !(s.state as { sessionId?: string })?.sessionId)).toBe(true);
    clearDraftChatIntent();
  });
});
