/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  isMarkedAmsChatId,
  markAmsChatId,
  openDraftChat,
  openNewChat,
  openRegularChat,
  openServiceNowChat,
  DRAFT_CHAT_NAV_STATE,
  type OpenableChat,
} from '../openChatNavigation';
import {
  syncCanvasDocTabWhenLeavingAms,
} from '../../../packages/legacy/src/shims/navigation/amsPlaygroundChat';

const CHAT: OpenableChat = {
  chat_id: 'aaaa-bbbb-cccc-dddd',
  title: 'My journey chat',
  project_id: 'proj-1',
  journey_ids: ['journey-1', 'journey-2'],
  type: null,
};

const SN_ID = 'bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee';
const COLLAB_ID = 'aaaa-bbbb-cccc-dddd';

describe('openRegularChat', () => {
  let navigate: ReturnType<typeof vi.fn>;
  let dispatchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    navigate = vi.fn();
    dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    sessionStorage.clear();
  });

  afterEach(() => {
    dispatchSpy.mockRestore();
    sessionStorage.clear();
  });

  it('navigates with sessionId and journey/project state for JourneyPage', () => {
    openRegularChat(navigate, CHAT, '/home');

    expect(navigate).toHaveBeenCalledWith('/playground/aaaa-bbbb-cccc-dddd', {
      state: {
        tabLabel: 'My journey chat',
        sessionId: 'aaaa-bbbb-cccc-dddd',
        conversationTitle: 'My journey chat',
        journey_ids: ['journey-1', 'journey-2'],
        project_id: 'proj-1',
        projectId: 'proj-1',
        chatType: undefined,
        openAmsRemediateChat: false,
        amsChatSessionId: undefined,
      },
    });
  });

  it('passes collab chatType through for Collab opens', () => {
    openRegularChat(navigate, { ...CHAT, type: 'collab-chat' }, '/playground/other');
    expect(navigate).toHaveBeenCalledWith(
      '/playground/aaaa-bbbb-cccc-dddd',
      expect.objectContaining({
        state: expect.objectContaining({ chatType: 'collab-chat' }),
      }),
    );
  });

  it('uses Untitled when title is empty', () => {
    openRegularChat(navigate, { ...CHAT, title: '   ' }, '/home');
    expect(navigate).toHaveBeenCalledWith(
      '/playground/aaaa-bbbb-cccc-dddd',
      expect.objectContaining({
        state: expect.objectContaining({ tabLabel: 'Untitled' }),
      }),
    );
  });

  it('does not dispatch open-chat-tab when leaving a non-AMS playground chat', () => {
    openRegularChat(navigate, CHAT, '/playground/other-chat-id');
    const openChatEvents = dispatchSpy.mock.calls.filter(
      ([event]) => event instanceof CustomEvent && event.type === 'open-chat-tab',
    );
    expect(openChatEvents).toHaveLength(0);
  });

  it('dispatches open-chat-tab when leaving a ServiceNow/AMS chat (SN → collab)', () => {
    markAmsChatId(SN_ID);
    openRegularChat(
      navigate,
      { ...CHAT, chat_id: COLLAB_ID, type: 'collab-chat', title: 'AccentureStudent' },
      `/playground/${SN_ID}`,
    );

    const openChatEvents = dispatchSpy.mock.calls
      .map(([event]) => event)
      .filter((event): event is CustomEvent => event instanceof CustomEvent && event.type === 'open-chat-tab');
    expect(openChatEvents).toHaveLength(1);
    expect(openChatEvents[0].detail).toEqual({
      tabId: `chat-${COLLAB_ID}`,
      chatSessionId: COLLAB_ID,
      chatTitle: 'AccentureStudent',
    });
  });
});

describe('syncCanvasDocTabWhenLeavingAms', () => {
  let dispatchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    sessionStorage.clear();
  });

  afterEach(() => {
    dispatchSpy.mockRestore();
    sessionStorage.clear();
  });

  it('no-ops when previous path is not an AMS-marked chat', () => {
    syncCanvasDocTabWhenLeavingAms('/playground/not-ams', 'next-chat', 'Title');
    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('no-ops when reopening the same AMS chat id', () => {
    markAmsChatId(SN_ID);
    syncCanvasDocTabWhenLeavingAms(`/playground/${SN_ID}`, SN_ID, 'INC');
    expect(dispatchSpy).not.toHaveBeenCalled();
  });
});

describe('openServiceNowChat', () => {
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    navigate = vi.fn();
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('navigates with AMS flags in state (no query string) and marks the chat id', () => {
    openServiceNowChat(navigate, CHAT);

    expect(navigate).toHaveBeenCalledWith('/playground/aaaa-bbbb-cccc-dddd', {
      state: {
        tabLabel: 'My journey chat',
        conversationTitle: 'My journey chat',
        openAmsRemediateChat: true,
        amsChatSessionId: 'aaaa-bbbb-cccc-dddd',
        sessionId: 'aaaa-bbbb-cccc-dddd',
      },
    });
    expect(isMarkedAmsChatId('aaaa-bbbb-cccc-dddd')).toBe(true);
  });

  it('markAmsChatId persists across reads', () => {
    markAmsChatId('sn-1');
    expect(isMarkedAmsChatId('sn-1')).toBe(true);
  });
});

describe('openNewChat', () => {
  it('navigates with sessionId for a newly created chat', () => {
    const navigate = vi.fn();
    openNewChat(navigate, 'new-chat-1', 'New chat');
    expect(navigate).toHaveBeenCalledWith('/playground/new-chat-1', {
      state: {
        tabLabel: 'New chat',
        sessionId: 'new-chat-1',
        conversationTitle: undefined,
        chatInitiator: 'new-tab',
        openAmsRemediateChat: false,
        amsChatSessionId: undefined,
      },
    });
  });

  it('dispatches open-chat-tab when creating a chat while on AMS', () => {
    sessionStorage.clear();
    markAmsChatId(SN_ID);
    const navigate = vi.fn();
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    openNewChat(navigate, 'new-chat-1', 'Untitled', `/playground/${SN_ID}`);
    const openChatEvents = dispatchSpy.mock.calls.filter(
      ([event]) => event instanceof CustomEvent && event.type === 'open-chat-tab',
    );
    expect(openChatEvents).toHaveLength(1);
    dispatchSpy.mockRestore();
    sessionStorage.clear();
  });
});

describe('openDraftChat', () => {
  it('navigates to bare /playground with openDraftChatTab (no session create)', () => {
    const navigate = vi.fn();
    sessionStorage.setItem('canvas-active-chat-tab', 'some-old-chat');
    openDraftChat(navigate);
    expect(navigate).toHaveBeenCalledWith('/playground', {
      state: { ...DRAFT_CHAT_NAV_STATE },
    });
    expect(navigate.mock.calls[0][1].state).not.toHaveProperty('sessionId');
    expect(navigate.mock.calls[0][1].state.openDraftChatTab).toBe(true);
    expect(navigate.mock.calls[0][1].state.chatInitiator).toBe('journey-page');
    expect(sessionStorage.getItem('canvas-active-chat-tab')).toBeNull();
  });
});
