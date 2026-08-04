/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { shouldReplacePlaygroundCommit } from './playgroundNavCommit';
import {
  clearDraftChatIntent,
  markDraftChatIntent,
} from './draftChatIntent';
import {
  noteUserOpenedPlaygroundChat,
  resetUserOpenedPlaygroundChatForTests,
  rewritePlaygroundNavigate,
  shouldDropStalePlaygroundNavigation,
} from './rewritePlaygroundNavigate';

const SN = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const RECENT = '11111111-2222-3333-4444-555555555555';
const COLLAB = '99999999-8888-7777-6666-555555555555';

describe('shouldReplacePlaygroundCommit', () => {
  it('uses replace when rewritten path equals the current playground chat path', () => {
    expect(
      shouldReplacePlaygroundCommit({
        currentPathname: `/playground/${RECENT}`,
        nextPathname: `/playground/${RECENT}`,
        rewrittenPreferReplace: false,
      }),
    ).toBe(true);
  });

  it('uses push when opening a different playground chat id', () => {
    expect(
      shouldReplacePlaygroundCommit({
        currentPathname: `/playground/${SN}`,
        nextPathname: `/playground/${RECENT}`,
        rewrittenPreferReplace: false,
      }),
    ).toBe(false);
  });

  it('uses replace when upgrading draft /playground to /playground/{sessionId}', () => {
    expect(
      shouldReplacePlaygroundCommit({
        currentPathname: '/playground',
        nextPathname: `/playground/${RECENT}`,
        rewrittenPreferReplace: false,
        draftIntentActive: true,
      }),
    ).toBe(true);
  });

  it('does not upgrade bare /playground without draft intent', () => {
    expect(
      shouldReplacePlaygroundCommit({
        currentPathname: '/playground',
        nextPathname: `/playground/${RECENT}`,
        rewrittenPreferReplace: false,
        draftIntentActive: false,
      }),
    ).toBe(false);
  });

  it('forces PUSH when draft intent leaves an existing chat tab for bare /playground', () => {
    expect(
      shouldReplacePlaygroundCommit({
        currentPathname: `/playground/${RECENT}`,
        nextPathname: '/playground',
        rewrittenPreferReplace: true,
        draftIntentActive: true,
      }),
    ).toBe(false);
  });

  it('still replaces when stripping state on bare /playground (same path)', () => {
    expect(
      shouldReplacePlaygroundCommit({
        currentPathname: '/playground',
        nextPathname: '/playground',
        rewrittenPreferReplace: false,
        draftIntentActive: true,
      }),
    ).toBe(true);
  });
});

describe('rewritePlaygroundNavigate', () => {
  it('rewrites bare /playground + sessionId to /playground/{id} with tabLabel', () => {
    const result = rewritePlaygroundNavigate('/playground', {
      sessionId: 'chat-a',
      conversationTitle: 'Session A',
      projectId: 'proj-1',
    });

    expect(result.to).toBe('/playground/chat-a');
    expect(result.replace).toBe(false);
    expect(result.state).toEqual({
      sessionId: 'chat-a',
      conversationTitle: 'Session A',
      projectId: 'proj-1',
      tabLabel: 'Session A',
    });
  });

  it('rewrites JourneyPage AMS REPLACE that dropped sessionId but kept amsChatSessionId', () => {
    const result = rewritePlaygroundNavigate(
      '/playground',
      {
        openAmsRemediateChat: true,
        amsChatSessionId: 'sn-chat-9',
        conversationTitle: 'INC001',
      },
      { replace: true },
    );

    expect(result.to).toBe('/playground/sn-chat-9');
    expect(result.replace).toBe(false);
    expect(result.state).toEqual({
      openAmsRemediateChat: true,
      amsChatSessionId: 'sn-chat-9',
      conversationTitle: 'INC001',
      sessionId: 'sn-chat-9',
      tabLabel: 'INC001',
    });
  });

  it('strips leftover AMS flags when rewriting a normal session open', () => {
    const result = rewritePlaygroundNavigate('/playground', {
      sessionId: RECENT,
      conversationTitle: 'Recent',
      openAmsRemediateChat: false,
      amsChatSessionId: SN,
    });

    expect(result.to).toBe(`/playground/${RECENT}`);
    expect(result.state).toEqual({
      sessionId: RECENT,
      conversationTitle: 'Recent',
      tabLabel: 'Recent',
    });
  });
});

describe('shouldDropStalePlaygroundNavigation', () => {
  beforeEach(() => {
    resetUserOpenedPlaygroundChatForTests();
    clearDraftChatIntent();
  });

  it('drops AMS consume REPLACE that targets SN after user already opened recent', () => {
    noteUserOpenedPlaygroundChat(RECENT);
    expect(
      shouldDropStalePlaygroundNavigation({
        to: `/playground/${SN}`,
        state: { sessionId: SN },
        currentPathname: `/playground/${RECENT}`,
        method: 'replace',
      }),
    ).toBe(true);
  });

  it('keeps JourneyPage REPLACE for the chat the user just opened even if URL is still on SN', () => {
    noteUserOpenedPlaygroundChat(COLLAB);
    expect(
      shouldDropStalePlaygroundNavigation({
        to: '/playground',
        state: { sessionId: COLLAB, chatType: 'collab-chat' },
        currentPathname: `/playground/${SN}`,
        method: 'replace',
      }),
    ).toBe(false);
  });

  it('while draft intent is active, drops late REPLACE back to the chat the user left', () => {
    noteUserOpenedPlaygroundChat(RECENT);
    markDraftChatIntent();
    expect(
      shouldDropStalePlaygroundNavigation({
        to: '/playground',
        state: { sessionId: RECENT },
        currentPathname: '/playground',
        method: 'replace',
      }),
    ).toBe(true);
  });

  it('while draft intent is active, still allows first-message upgrade to a NEW session id', () => {
    noteUserOpenedPlaygroundChat(RECENT);
    markDraftChatIntent();
    expect(
      shouldDropStalePlaygroundNavigation({
        to: '/playground',
        state: { sessionId: COLLAB, chatInitiator: 'new-tab' },
        currentPathname: '/playground',
        method: 'replace',
      }),
    ).toBe(false);
  });

  it('drops late JourneyPage bare-/playground REPLACE for a previous SN session', () => {
    noteUserOpenedPlaygroundChat(COLLAB);
    expect(
      shouldDropStalePlaygroundNavigation({
        to: '/playground',
        state: { sessionId: SN, openAmsRemediateChat: true, amsChatSessionId: SN },
        currentPathname: `/playground/${COLLAB}`,
        method: 'replace',
      }),
    ).toBe(true);
  });

  it('keeps user PUSH from SN to a recent/collab chat', () => {
    noteUserOpenedPlaygroundChat(RECENT);
    expect(
      shouldDropStalePlaygroundNavigation({
        to: `/playground/${RECENT}`,
        state: { sessionId: RECENT, openAmsRemediateChat: false },
        currentPathname: `/playground/${SN}`,
        method: 'push',
      }),
    ).toBe(false);
  });

  it('keeps REPLACE that only clears AMS flags on the same SN path', () => {
    noteUserOpenedPlaygroundChat(SN);
    expect(
      shouldDropStalePlaygroundNavigation({
        to: `/playground/${SN}`,
        state: { sessionId: SN },
        currentPathname: `/playground/${SN}`,
        method: 'replace',
      }),
    ).toBe(false);
  });
});
