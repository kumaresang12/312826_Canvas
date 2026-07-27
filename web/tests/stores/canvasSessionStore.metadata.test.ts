import { describe, expect, it } from 'vitest';

import {
  journeyTabIdForJourney,
  toPersistedActiveTabKey,
  toPersistedTabEntry,
} from '../../src/stores/canvasSessionStore';

describe('playground tab persistence', () => {
  it('persists journey-only tabs as journey:{id}', () => {
    const tab = {
      id: journeyTabIdForJourney('journey-123'),
      title: 'Journey',
      journeyId: 'journey-123',
    };

    expect(toPersistedTabEntry(tab)).toBe('journey:journey-123');
    expect(toPersistedActiveTabKey(tab)).toBe('journey:journey-123');
  });

  it('does not persist draft tabs without chat session', () => {
    const tab = {
      id: 'tab-123',
      title: 'New tab',
      metadata: {
        routerRendering: false,
        chatPanel: true,
        entryScenario: 'draft-tab' as const,
      },
    };

    expect(toPersistedTabEntry(tab)).toBeNull();
    expect(toPersistedActiveTabKey(tab)).toBeNull();
  });

  it('persists chat tabs as chat:{sessionId}', () => {
    const tab = {
      id: 'chat-abc',
      title: 'Chat',
      chatSessionId: 'abc',
    };

    expect(toPersistedTabEntry(tab)).toBe('chat:abc');
    expect(toPersistedActiveTabKey(tab)).toBe('abc');
  });

  it('persists shell dashboard tabs as ui:dashboard', () => {
    const tab = {
      id: 'dash-1',
      title: 'Dashboard',
      isDashboard: true,
    };

    expect(toPersistedTabEntry(tab)).toBe('ui:dashboard');
    expect(toPersistedActiveTabKey(tab)).toBe('ui:dashboard');
  });
});
