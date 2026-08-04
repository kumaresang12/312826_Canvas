/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import { PlaygroundSessionPathSync } from './PlaygroundSessionPathSync';
import { clearDraftChatIntent, markDraftChatIntent } from './draftChatIntent';

function LocationProbe({ onPath }: { onPath: (path: string) => void }) {
  const location = useLocation();
  onPath(location.pathname);
  return null;
}

describe('PlaygroundSessionPathSync', () => {
  beforeEach(() => {
    clearDraftChatIntent();
  });

  it('upgrades bare /playground + sessionId to /playground/{id}', () => {
    const paths: string[] = [];
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/playground',
            state: { sessionId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', tabLabel: 'Chat' },
          },
        ]}
      >
        <PlaygroundSessionPathSync />
        <LocationProbe onPath={(p) => paths.push(p)} />
        <Routes>
          <Route path="/playground" element={<div>bare</div>} />
          <Route path="/playground/:id" element={<div>chat</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(paths.some((p) => p === '/playground/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')).toBe(
      true,
    );
  });

  it('does not upgrade draft New chat (openDraftChatTab)', () => {
    const paths: string[] = [];
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/playground',
            state: { openDraftChatTab: true, tabLabel: 'New chat' },
          },
        ]}
      >
        <PlaygroundSessionPathSync />
        <LocationProbe onPath={(p) => paths.push(p)} />
        <Routes>
          <Route path="/playground" element={<div>bare</div>} />
          <Route path="/playground/:id" element={<div>chat</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(paths.every((p) => p === '/playground')).toBe(true);
  });

  it('does not upgrade while draft intent is active', () => {
    markDraftChatIntent();
    const paths: string[] = [];
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/playground',
            state: { sessionId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' },
          },
        ]}
      >
        <PlaygroundSessionPathSync />
        <LocationProbe onPath={(p) => paths.push(p)} />
        <Routes>
          <Route path="/playground" element={<div>bare</div>} />
          <Route path="/playground/:id" element={<div>chat</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(paths.every((p) => p === '/playground')).toBe(true);
    clearDraftChatIntent();
  });
});
