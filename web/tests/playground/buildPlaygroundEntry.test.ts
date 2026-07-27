import { describe, expect, it } from 'vitest';

import { buildPlaygroundLocationState } from '../../src/playground/buildPlaygroundEntry';

describe('buildPlaygroundLocationState', () => {
  it('builds sparse chat tab metadata — undefined keys omitted', () => {
    const state = buildPlaygroundLocationState({
      kind: 'chat',
      chatId: 'chat-1',
      projectId: 'project-1',
      entryScenario: 'project-nested-chat',
    });

    expect(state.playgroundTab).toEqual({
      routerRendering: false,
      chatId: 'chat-1',
      projectId: 'project-1',
      chatPanel: true,
      entryScenario: 'project-nested-chat',
    });
    expect(state.playgroundTab).not.toHaveProperty('journeyId');
    expect(state.playgroundTab).not.toHaveProperty('routerName');
    expect(state.sessionId).toBe('chat-1');
    expect(state.projectId).toBe('project-1');
  });

  it('builds journey-only metadata with chatPanel false', () => {
    const state = buildPlaygroundLocationState({
      kind: 'journey-only',
      journeyId: 'journey-1',
      entryScenario: 'prompt-library',
    });

    expect(state.playgroundTab.chatPanel).toBe(false);
    expect(state.playgroundTab.journeyId).toBe('journey-1');
    expect(state.journeyId).toBe('journey-1');
    expect(state.chatPanel).toBe(false);
  });

  it('builds shell dashboard metadata', () => {
    const state = buildPlaygroundLocationState({
      kind: 'shell',
      routerName: 'overview-dashboard',
      entryScenario: 'sidebar-shell',
    });

    expect(state.playgroundTab.routerRendering).toBe(true);
    expect(state.playgroundTab.routerName).toBe('overview-dashboard');
    expect(state.openDashboard).toBe(true);
    expect(state.chatPanel).toBe(true);
  });
});
