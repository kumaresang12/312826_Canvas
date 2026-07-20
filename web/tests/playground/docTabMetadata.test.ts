import { describe, expect, it } from 'vitest';

import {
  buildChatTabMetadata,
  buildDraftTabMetadata,
  buildJourneyOnlyTabMetadata,
  buildShellTabMetadata,
  docTabWithMetadata,
  enrichDocTabWithMetadata,
  getTabMetadata,
  isJourneyOnlyDocTab,
  normalizeTabMetadata,
} from '../../src/playground/docTabMetadata';

describe('normalizeTabMetadata', () => {
  it('omits undefined keys — only defined values are present', () => {
    const metadata = normalizeTabMetadata({ chatId: 'chat-1' });

    expect(metadata).toEqual({ chatId: 'chat-1' });
    expect(metadata).not.toHaveProperty('journeyId');
    expect(metadata).not.toHaveProperty('routerName');
    expect(metadata).not.toHaveProperty('entryScenario');
  });

  it('keeps false and empty string values', () => {
    const metadata = normalizeTabMetadata({
      chatPanel: false,
      entryScenario: '',
    });

    expect(metadata.chatPanel).toBe(false);
    expect(metadata.entryScenario).toBe('');
  });

  it('preserves dynamic extra keys with defined values', () => {
    const metadata = normalizeTabMetadata({
      chatId: 'chat-1',
      customFlag: true,
      source: 'sidebar',
      skipped: undefined,
    });

    expect(metadata).toEqual({
      chatId: 'chat-1',
      customFlag: true,
      source: 'sidebar',
    });
    expect(metadata).not.toHaveProperty('skipped');
  });
});

describe('docTabWithMetadata', () => {
  it('syncs chat metadata to legacy DocTab fields', () => {
    const tab = docTabWithMetadata(
      { id: 'chat-1', title: 'Chat' },
      buildChatTabMetadata({
        chatId: 'session-1',
        journeyId: 'journey-1',
        projectId: 'project-1',
        entryScenario: 'recent-chat',
      }),
    );

    expect(tab.metadata?.chatId).toBe('session-1');
    expect(tab.chatSessionId).toBe('session-1');
    expect(tab.journeyId).toBe('journey-1');
    expect(tab.projectId).toBe('project-1');
    expect(tab.metadata?.entryScenario).toBe('recent-chat');
    expect(tab.metadata).not.toHaveProperty('routerName');
  });

  it('syncs shell metadata to legacy boolean flags', () => {
    const tab = docTabWithMetadata(
      { id: 'dash-1', title: 'Dashboard' },
      buildShellTabMetadata('overview-dashboard'),
    );

    expect(tab.metadata?.routerRendering).toBe(true);
    expect(tab.metadata?.routerName).toBe('overview-dashboard');
    expect(tab.metadata).not.toHaveProperty('chatId');
    expect(tab.isDashboard).toBe(true);
    expect(tab.isMarketplace).toBeFalsy();
  });

  it('builds journey-only metadata with chatPanel false', () => {
    const tab = docTabWithMetadata(
      { id: 'journey-abc', title: 'Journey' },
      buildJourneyOnlyTabMetadata('journey-abc', 'prompt-library'),
    );

    expect(tab.metadata?.chatPanel).toBe(false);
    expect(tab.metadata).not.toHaveProperty('chatId');
    expect(tab.journeyId).toBe('journey-abc');
    expect(isJourneyOnlyDocTab(tab)).toBe(true);
  });

  it('derives metadata from legacy flags when metadata is absent', () => {
    const tab = enrichDocTabWithMetadata({
      id: 'restored-favorites',
      title: 'Favorites',
      isFavorites: true,
    });

    expect(tab.metadata?.routerRendering).toBe(true);
    expect(tab.metadata?.routerName).toBe('favorites');
    expect(tab.metadata).not.toHaveProperty('chatId');
    expect(tab.isFavorites).toBe(true);
  });

  it('derives draft metadata without projectId when unset', () => {
    const metadata = getTabMetadata(
      docTabWithMetadata(
        { id: 'draft-1', title: 'New tab' },
        buildDraftTabMetadata(),
      ),
    );

    expect(metadata?.entryScenario).toBe('draft-tab');
    expect(metadata?.chatPanel).toBe(true);
    expect(metadata?.routerRendering).toBe(false);
    expect(metadata).not.toHaveProperty('projectId');
    expect(metadata).not.toHaveProperty('chatId');
    expect(metadata).not.toHaveProperty('journeyId');
  });
});
