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
  openSidebarCreateProject,
  openArchivedProject,
  clearPlaygroundReadOnlyAfterRestore,
  afterSidebarProjectRestored,
  DRAFT_CHAT_NAV_STATE,
  type OpenableChat,
} from '../openChatNavigation';
import { useEntitySyncStore } from '@/stores/useEntitySyncStore';
import { useChatSyncStore } from '../../shared/stores/chatSyncStore';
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

beforeEach(() => {
  useChatSyncStore.setState({ titleByChatId: {}, deletedChatIds: new Set(), version: 0 });
});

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

  it('includes projectId when opening a project Create New Chat draft', () => {
    const navigate = vi.fn();
    openDraftChat(navigate, { projectId: 'proj-9' });
    expect(navigate).toHaveBeenCalledWith('/playground', {
      state: {
        ...DRAFT_CHAT_NAV_STATE,
        projectId: 'proj-9',
        project_id: 'proj-9',
      },
    });
  });

  it('when already on playground, emits new-draft-chat-tab with projectId and REPLACE', () => {
    const navigate = vi.fn();
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    openDraftChat(navigate, { projectId: 'proj-9', isOnPlayground: true });
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'new-draft-chat-tab',
        detail: { projectId: 'proj-9', project_id: 'proj-9' },
      }),
    );
    expect(navigate).toHaveBeenCalledWith('/playground', {
      replace: true,
      state: expect.objectContaining({
        openDraftChatTab: true,
        projectId: 'proj-9',
      }),
    });
    dispatchSpy.mockRestore();
  });
});

describe('openSidebarCreateProject', () => {
  it('creates a chat session then opens playground project configuration', async () => {
    const navigate = vi.fn();
    const createChat = vi.fn().mockResolvedValue({ chatId: 'new-proj-session' });

    await openSidebarCreateProject(navigate, createChat);

    expect(createChat).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('/playground', {
      replace: true,
      state: expect.objectContaining({
        sessionId: 'new-proj-session',
        openProjectConfiguration: true,
        projectConfigMode: 'save',
        projectCreationTriggeredBy: 'sidebar_create_project',
        chatInitiator: 'journey-page',
        initialMessage: 'Hello',
      }),
    });
  });
});

describe('openArchivedProject', () => {
  it('navigates to archive detail with isReadOnly', () => {
    const navigate = vi.fn();
    openArchivedProject(navigate, 'proj-archived');
    expect(navigate).toHaveBeenCalledWith('/home/archive/proj-archived', {
      state: {
        isReadOnly: true,
        projectId: 'proj-archived',
        project_id: 'proj-archived',
      },
    });
  });
});

describe('clearPlaygroundReadOnlyAfterRestore', () => {
  it('clears isReadOnly when playground is showing the restored project', () => {
    const navigate = vi.fn();
    clearPlaygroundReadOnlyAfterRestore(
      navigate,
      '/playground/abc',
      { projectId: 'proj-1', isReadOnly: true },
      'proj-1',
    );
    expect(navigate).toHaveBeenCalledWith('/playground/abc', {
      replace: true,
      state: { projectId: 'proj-1', isReadOnly: false },
    });
  });

  it('does nothing when not on playground or project mismatch', () => {
    const navigate = vi.fn();
    clearPlaygroundReadOnlyAfterRestore(
      navigate,
      '/home/archive/proj-1',
      { projectId: 'proj-1', isReadOnly: true },
      'proj-1',
    );
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('afterSidebarProjectRestored', () => {
  it('marks entity sync and navigates off archive detail to projects list', () => {
    const navigate = vi.fn();
    const markSpy = vi.spyOn(useEntitySyncStore.getState(), 'markProjectUpdated');

    afterSidebarProjectRestored(
      navigate,
      '/home/archive/proj-1',
      { isReadOnly: true, projectId: 'proj-1' },
      'proj-1',
      'python learn',
    );

    expect(markSpy).toHaveBeenCalledWith({
      projectId: 'proj-1',
      project_name: 'python learn',
      kind: 'updated',
    });
    expect(navigate).toHaveBeenCalledWith('/home/projects', {
      state: expect.objectContaining({
        restoreToast: expect.objectContaining({
          title: 'python learn project restored successfully.',
        }),
      }),
    });
    markSpy.mockRestore();
  });
});
