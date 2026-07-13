import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AppShell from '../../src/components/AppShell';
import { useStrategyFlowStore } from '../../src/stores/strategyFlowStore';
import { useCanvasRuntimeStore } from '../../src/stores/useCanvasRuntimeStore';
import { useChatSessionRuntimeStore } from '../../src/stores/useChatSessionRuntimeStore';
import { useTabContentStore } from '../../src/stores/useTabContentStore';
import { useTabUiStore } from '../../src/stores/useTabUiStore';

const { createChatSessionMock } = vi.hoisted(() => ({
  createChatSessionMock: vi.fn(async () => ({ chat_id: 'new-chat-id' })),
}));

const buildWorkerState = (chatId: string, messageText: string) => ({
  session: {
    sessionId: chatId,
    messages: [
      {
        id: `user-${chatId}`,
        role: 'user',
        content: messageText,
        timestamp: new Date(),
      },
    ],
    projectId: `project-${chatId}`,
    journeyId: null,
    title: null,
    canvasState: null,
  },
  status: 'ready',
  error: null,
  isLoading: false,
  isStreaming: true,
  activeStreams: 1,
  retry: vi.fn(async () => undefined),
  initializeSession: vi.fn(async () => undefined),
  sendMessage: vi.fn(async () => undefined),
  handleMetadataSubmit: vi.fn(),
  addFileUploadMessages: vi.fn(),
  startTextStreamOnly: vi.fn(),
  startUploadStream: vi.fn(),
  processSSEMessage: vi.fn(),
  clearUploadStreaming: vi.fn(),
  failUploadStream: vi.fn(),
  appendPPTArtifactMessage: vi.fn(),
  addUserMessageOnly: vi.fn(),
  addAssistantMessageOnly: vi.fn(),
});

let workerStateByChat: Record<string, ReturnType<typeof buildWorkerState>> = {};

type CanvasMockProps = {
  activeChatSessionId?: string;
  onRequestNewChatTab?: (projectId?: string) => void;
  onCloseChatTab?: (chatSessionId: string) => void;
};

type RightPanelChatProps = {
  chatSessionId?: string;
  messages?: Array<{ content?: string }>;
  isLoading?: boolean;
  activeStreams?: number;
  onSendMessage?: (content: string) => void | Promise<void>;
};

vi.mock('../../src/hooks/useSession', () => ({
  useSession: (opts?: string | { activeChatId?: string }) => {
    const chatId = typeof opts === 'string' ? opts : (opts?.activeChatId ?? '');
    return workerStateByChat[chatId] ?? buildWorkerState(chatId, `default-${chatId}`);
  },
}));

vi.mock('../../src/api/session-api', () => ({
  useCreateChatSession: () => createChatSessionMock,
  useGetJourneyDetails: () => async () => null,
}));

vi.mock('../../src/auth/hooks/useAuth', () => ({
  useAuth: () => ({ logout: vi.fn() }),
}));

vi.mock('../../src/components/Canvas', () => ({
  default: (props: CanvasMockProps) => (
    <div data-testid="canvas-mock">
      <div data-testid="canvas-active-chat">{props.activeChatSessionId ?? ''}</div>
      <button
        data-testid="canvas-new-chat"
        type="button"
        onClick={() => props.onRequestNewChatTab?.()}
      >
        new-chat
      </button>
      <button
        data-testid="canvas-new-project-chat"
        type="button"
        onClick={() => props.onRequestNewChatTab?.('project-1')}
      >
        new-project-chat
      </button>
      <button
        data-testid="canvas-close-active"
        type="button"
        onClick={() => props.onCloseChatTab?.(props.activeChatSessionId)}
      >
        close-active
      </button>
    </div>
  ),
}));

vi.mock('../../src/components/RightPanel', () => ({
  useRightPanel: () => ({ contentType: 'chat', contentProps: undefined }),
  default: ({ chatProps }: { chatProps: RightPanelChatProps }) => (
    <div data-testid="right-panel-mock">
      <div data-testid="right-panel-chat-id">{chatProps.chatSessionId ?? ''}</div>
      <div data-testid="right-panel-message-texts">
        {(chatProps.messages ?? []).map((m) => m.content).join('|')}
      </div>
      <div data-testid="right-panel-is-loading">{String(!!chatProps.isLoading)}</div>
      <div data-testid="right-panel-active-streams">{String(chatProps.activeStreams ?? 0)}</div>
      <button
        data-testid="right-panel-send"
        type="button"
        onClick={() => void chatProps.onSendMessage?.('hello from draft')}
      >
        send
      </button>
    </div>
  ),
}));

vi.mock('../../src/components/Sidebar', () => ({
  default: () => <div data-testid="sidebar-mock" />,
}));

vi.mock('../../src/components/Header', () => ({
  default: () => <div data-testid="header-mock" />,
}));

vi.mock('../../src/components/UserMenu', () => ({
  default: () => <div data-testid="user-menu-mock" />,
}));

vi.mock('../../src/components/BackgroundGradient', () => ({
  BackgroundGradient: () => <div data-testid="bg-gradient-mock" />,
}));

vi.mock('../../src/components/StepProgressEffects', () => ({
  StepProgressEffects: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../../src/components/StrategyFlowChannelEffects', () => ({
  StrategyFlowChannelEffects: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../../src/router/routes', () => ({
  ROUTE_PATHS: {
    PLAYGROUND: '/playground',
  },
}));

describe('AppShell concurrent tab session routing', () => {
  beforeEach(() => {
    workerStateByChat = {
      'chat-1': buildWorkerState('chat-1', 'message-from-chat-1'),
      'chat-2': buildWorkerState('chat-2', 'message-from-chat-2'),
    };

    useCanvasRuntimeStore.getState().resetRuntime();
    useChatSessionRuntimeStore.setState({ runtimeByChatId: {} });
    useTabContentStore.setState({ contentByChatId: {} });
    useTabUiStore.setState({ uiByChatId: {} });
    useStrategyFlowStore.setState({ document: null, flowRevision: 0, documentFreeze: false });
    createChatSessionMock.mockClear();
    createChatSessionMock.mockResolvedValue({ chat_id: 'new-chat-id' });
  });

  it('renders active worker chat data and restores it when switching back', async () => {
    const { rerender } = render(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-1');
    });

    rerender(
      <MemoryRouter>
        <AppShell currentChatID="chat-2" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-2');
    });

    rerender(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-1');
    });
  });

  it('switches to fallback chat when closing active tab', async () => {
    render(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-1');
    });

    fireEvent.click(screen.getByTestId('canvas-close-active'));

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-2');
    });
  });

  it('keeps background chat cache updated while another tab is active', async () => {
    const { rerender } = render(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-1');
    });

    // Switch to chat-2 so chat-1 becomes background.
    rerender(
      <MemoryRouter>
        <AppShell currentChatID="chat-2" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      const cached = useTabContentStore.getState().getChatHistory('chat-1');
      expect(cached.length).toBeGreaterThan(0);
      expect(cached[0]?.content).toContain('message-from-chat-1');
    });

    workerStateByChat['chat-1'] = {
      ...workerStateByChat['chat-1'],
      session: {
        ...workerStateByChat['chat-1'].session,
        messages: [
          ...workerStateByChat['chat-1'].session.messages,
          {
            id: 'assistant-chat-1-late',
            role: 'assistant',
            content: 'late-stream-update-chat-1',
            timestamp: new Date(),
          },
        ],
      },
    };

    // Re-render with same active chat to simulate background stream updates on chat-1 worker.
    rerender(
      <MemoryRouter>
        <AppShell currentChatID="chat-2" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      const cached = useTabContentStore.getState().getChatHistory('chat-1');
      const contents = cached.map((m) => m.content).join('|');
      expect(contents).toContain('late-stream-update-chat-1');
    });
  });

  it('requests stream stop for closed active tab', async () => {
    render(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-1');
    });

    fireEvent.click(screen.getByTestId('canvas-close-active'));

    await waitFor(() => {
      const runtime = useChatSessionRuntimeStore.getState().runtimeByChatId['chat-1'];
      expect(runtime).toBeDefined();
      expect(runtime.stopRequestVersion).toBeGreaterThanOrEqual(1);
    });
  });

  it('maintains dual in-flight stream state across rapid tab switches', async () => {
    const { rerender } = render(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-1');
      expect(screen.getByTestId('right-panel-active-streams')).toHaveTextContent('1');
    });

    workerStateByChat['chat-1'] = {
      ...workerStateByChat['chat-1'],
      session: {
        ...workerStateByChat['chat-1'].session,
        messages: [
          ...workerStateByChat['chat-1'].session.messages,
          {
            id: 'assistant-chat-1-partial',
            role: 'assistant',
            content: 'chat-1-partial-stream',
            timestamp: new Date(),
          },
        ],
      },
      isStreaming: true,
      activeStreams: 1,
    };

    rerender(
      <MemoryRouter>
        <AppShell currentChatID="chat-2" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-2');
    });

    workerStateByChat['chat-2'] = {
      ...workerStateByChat['chat-2'],
      session: {
        ...workerStateByChat['chat-2'].session,
        messages: [
          ...workerStateByChat['chat-2'].session.messages,
          {
            id: 'assistant-chat-2-partial',
            role: 'assistant',
            content: 'chat-2-partial-stream',
            timestamp: new Date(),
          },
        ],
      },
      isStreaming: true,
      activeStreams: 1,
    };

    rerender(
      <MemoryRouter>
        <AppShell currentChatID="chat-2" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      const chat1Cache = useTabContentStore.getState().getChatHistory('chat-1');
      const chat2Cache = useTabContentStore.getState().getChatHistory('chat-2');
      expect(chat1Cache.some((m) => m.content.includes('chat-1-partial-stream'))).toBe(true);
      expect(chat2Cache.some((m) => m.content.includes('chat-2-partial-stream'))).toBe(true);
    });

    rerender(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-1');
      expect(screen.getByTestId('right-panel-message-texts')).toHaveTextContent(
        'chat-1-partial-stream'
      );
    });
  });

  it('reuses cached history for ready recent-session workers with empty live messages', async () => {
    useTabContentStore.getState().setChatHistory('chat-2', [
      {
        id: 'cached-chat-2',
        role: 'assistant',
        content: 'cached-recent-history-chat-2',
        timestamp: new Date(),
      },
    ]);

    workerStateByChat['chat-2'] = {
      ...workerStateByChat['chat-2'],
      session: {
        ...workerStateByChat['chat-2'].session,
        messages: [],
      },
      status: 'ready',
      isLoading: false,
      isStreaming: false,
      activeStreams: 0,
    };

    render(
      <MemoryRouter>
        <AppShell currentChatID="chat-2" activeChatIDs={['chat-1', 'chat-2']} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('chat-2');
      expect(screen.getByTestId('right-panel-is-loading')).toHaveTextContent('false');
      expect(screen.getByTestId('right-panel-message-texts')).toHaveTextContent(
        'cached-recent-history-chat-2'
      );
    });
  });

  it('creates a real project chat only after sending from a draft tab', async () => {
    workerStateByChat['new-chat-id'] = buildWorkerState('new-chat-id', '');
    workerStateByChat['new-chat-id'] = {
      ...workerStateByChat['new-chat-id'],
      session: {
        ...workerStateByChat['new-chat-id'].session,
        messages: [],
      },
      status: 'ready',
      isLoading: false,
      isStreaming: false,
      activeStreams: 0,
    };

    render(
      <MemoryRouter>
        <AppShell currentChatID="chat-1" activeChatIDs={['chat-1']} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByTestId('canvas-new-project-chat'));

    await waitFor(() => {
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('__draft__');
    });
    expect(createChatSessionMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('right-panel-send'));

    await waitFor(() => {
      expect(createChatSessionMock).toHaveBeenCalledWith({ project_id: 'project-1' });
      expect(screen.getByTestId('right-panel-chat-id')).toHaveTextContent('new-chat-id');
    });

    const newChatCache = useTabContentStore.getState().getChatHistory('new-chat-id');
    expect(newChatCache).toEqual([]);
    expect(useTabContentStore.getState().getSessionSnapshot('new-chat-id')?.projectId).toBe(
      'project-1'
    );
  });
});
