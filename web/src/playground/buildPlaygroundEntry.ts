import type { NavigateFunction } from 'react-router-dom';

import type { SessionLocationState } from '../hooks/sessionRouteParams';
import {
  journeyIdFromLocationState,
  withChatPanelEnabled,
  withoutRouteJourneyId,
} from '../hooks/sessionRouteParams';
import { ROUTE_PATHS } from '../router/paths';

import {
  buildChatTabMetadata,
  buildJourneyOnlyTabMetadata,
  buildShellTabMetadata,
} from './docTabMetadata';
import type {
  PlaygroundEntry,
  PlaygroundShellEntry,
  PlaygroundTabMetadata,
} from './playgroundTabTypes';

export const PLAYGROUND_OPEN_CHAT_TAB_EVENT = 'open-chat-tab';
export const PLAYGROUND_OPEN_SHELL_TAB_EVENT = 'open-playground-shell-tab';

export type OpenChatTabEventDetail = {
  tabId?: string;
  chatSessionId?: string;
  chatTitle?: string;
  metadata?: PlaygroundTabMetadata;
};

export type OpenShellTabEventDetail = {
  tabId?: string;
  metadata: PlaygroundTabMetadata;
};

function firstJourneyId(
  journeyId?: string,
  journeyIds?: string[] | string,
): string | undefined {
  if (journeyId?.trim()) return journeyId.trim();
  if (Array.isArray(journeyIds)) {
    const first = journeyIds.find((id) => typeof id === 'string' && id.trim());
    return first?.trim();
  }
  if (typeof journeyIds === 'string' && journeyIds.trim()) {
    return journeyIds.trim();
  }
  return undefined;
}

/** Build location.state + playgroundTab metadata from a typed entry. */
export function buildPlaygroundLocationState(
  entry: PlaygroundEntry,
  existingState?: SessionLocationState | Record<string, unknown> | null,
): SessionLocationState & { playgroundTab: PlaygroundTabMetadata } {
  const base = { ...(existingState ?? {}) } as SessionLocationState;

  if (entry.kind === 'chat') {
    const prior = withoutRouteJourneyId(base) as SessionLocationState;
    const journeyId = firstJourneyId(entry.journeyId, entry.journeyIds);
    const metadata = buildChatTabMetadata({
      chatId: entry.chatId,
      journeyId,
      chatPanel: entry.chatPanel,
      chatMode:
        entry.chatMode ??
        (entry.askMode === true ? 'ask' : entry.askMode === false ? 'agent' : undefined),
      entryScenario:
        entry.entryScenario ??
        (entry.chatInitiator === 'home' ? 'home-submit' : 'recent-chat'),
    });

    return {
      ...prior,
      sessionId: entry.chatId ?? prior.sessionId,
      conversationTitle: entry.conversationTitle,
      journey_ids: entry.journeyIds ?? prior.journey_ids,
      projectId: entry.projectId ?? prior.projectId,
      project_id: entry.projectId ?? prior.project_id,
      projectName: entry.projectName ?? prior.projectName,
      chatType: entry.chatType ?? undefined,
      initialMessage: entry.initialMessage,
      initialFiles: entry.initialFiles,
      combinedUserMessage: entry.combinedUserMessage,
      chatInitiator: entry.chatInitiator,
      model: entry.model,
      askMode: entry.askMode,
      chatPanel: metadata.chatPanel,
      playgroundTab: metadata,
    };
  }

  if (entry.kind === 'journey-only') {
    const metadata = buildJourneyOnlyTabMetadata(
      entry.journeyId,
      entry.entryScenario ?? 'journey-only',
    );
    return {
      ...base,
      journeyId: entry.journeyId,
      chatPanel: false,
      chatInitiator: entry.chatInitiator ?? 'journey-page',
      playgroundTab: metadata,
    };
  }

  const metadata = buildShellTabMetadata(entry.routerName, {
    chatPanel: entry.chatPanel,
    chatId: entry.chatId,
    entryScenario: entry.entryScenario,
  });

  const shellState: SessionLocationState & { playgroundTab: PlaygroundTabMetadata } = {
    ...base,
    chatPanel: metadata.chatPanel,
    playgroundTab: metadata,
  };

  if (entry.routerName === 'overview-dashboard') {
    shellState.openDashboard = true;
  }
  if (entry.routerName === 'ams') {
    if (entry.openAmsRemediateChat) shellState.openAmsRemediateChat = true;
    if (entry.amsChatSessionId) shellState.amsChatSessionId = entry.amsChatSessionId;
    if (entry.conversationTitle) shellState.conversationTitle = entry.conversationTitle;
    if (entry.chatId) shellState.sessionId = entry.chatId;
  }

  return withChatPanelEnabled(shellState) as SessionLocationState & {
    playgroundTab: PlaygroundTabMetadata;
  };
}

export function playgroundTabFromLocationState(
  state: SessionLocationState | null | undefined,
): PlaygroundTabMetadata | null {
  if (!state) return null;
  const explicit = (state as SessionLocationState & { playgroundTab?: PlaygroundTabMetadata })
    .playgroundTab;
  if (explicit) return explicit;

  if (state.chatPanel === false && state.journeyId) {
    return buildJourneyOnlyTabMetadata(state.journeyId, 'journey-only');
  }

  if (state.sessionId) {
    return buildChatTabMetadata({
      chatId: state.sessionId,
      journeyId: journeyIdFromLocationState(state),
      chatPanel: state.chatPanel,
      chatMode:
        state.askMode === true ? 'ask' : state.askMode === false ? 'agent' : undefined,
      entryScenario: state.chatInitiator === 'home' ? 'home-submit' : 'recent-chat',
    });
  }

  if (state.openDashboard) {
    return buildShellTabMetadata('overview-dashboard');
  }

  return null;
}

export type OpenPlaygroundOptions = {
  replace?: boolean;
  existingState?: SessionLocationState | Record<string, unknown> | null;
  /** When already on /playground, dispatch tab event before navigate */
  dispatchTabEvent?: boolean;
};

function shellEventName(routerName: PlaygroundShellEntry['routerName']): string {
  switch (routerName) {
    case 'overview-dashboard':
      return 'open-dashboard';
    case 'worklist':
      return 'open-worklist';
    case 'marketplace':
      return 'open-marketplace';
    case 'projects':
      return 'open-projects';
    case 'collections':
      return 'open-collections';
    case 'favorites':
      return 'open-favorites';
    case 'agents':
      return 'open-agents';
    case 'ams':
      return 'open-ams-dashboard';
    default:
      return PLAYGROUND_OPEN_SHELL_TAB_EVENT;
  }
}

/** Single entry point for navigating to /playground with structured tab metadata. */
export function openPlayground(
  navigate: NavigateFunction,
  entry: PlaygroundEntry,
  options: OpenPlaygroundOptions = {},
): void {
  const state = buildPlaygroundLocationState(entry, options.existingState ?? null);
  const replace = options.replace ?? false;

  if (options.dispatchTabEvent !== false) {
    if (entry.kind === 'chat' && entry.chatId) {
      window.dispatchEvent(
        new CustomEvent<OpenChatTabEventDetail>(PLAYGROUND_OPEN_CHAT_TAB_EVENT, {
          detail: {
            tabId: `chat-${entry.chatId}`,
            chatSessionId: entry.chatId,
            chatTitle: entry.conversationTitle,
            metadata: state.playgroundTab,
          },
        }),
      );
    } else if (entry.kind === 'shell') {
      const eventName = shellEventName(entry.routerName);
      if (eventName === PLAYGROUND_OPEN_SHELL_TAB_EVENT) {
        window.dispatchEvent(
          new CustomEvent<OpenShellTabEventDetail>(PLAYGROUND_OPEN_SHELL_TAB_EVENT, {
            detail: {
              tabId: `${entry.routerName}-${Date.now()}`,
              metadata: state.playgroundTab,
            },
          }),
        );
      } else if (entry.routerName === 'overview-dashboard') {
        (
          window as Window & { __openDashboardIntent?: boolean }
        ).__openDashboardIntent = true;
        window.dispatchEvent(
          new CustomEvent(eventName, {
            detail: { tabId: `dashboard-${Date.now()}` },
          }),
        );
      } else if (entry.routerName === 'ams' && entry.chatId) {
        window.dispatchEvent(
          new CustomEvent(eventName, {
            detail: {
              tabId: `ams-dashboard-${entry.chatId}`,
              chatSessionId: entry.chatId,
              chatTitle: entry.conversationTitle,
              forceNew: true,
              forceAskAi: true,
              replaceDefaultIfOnlyTab: true,
            },
          }),
        );
      } else {
        window.dispatchEvent(
          new CustomEvent(eventName, {
            detail: { tabId: `${entry.routerName}-${Date.now()}` },
          }),
        );
      }
    }
  }

  navigate(ROUTE_PATHS.PLAYGROUND, { replace, state });
}

/** Recent chat from sidebar. */
export function openRecentChatInPlayground(
  navigate: NavigateFunction,
  input: {
    chatId: string;
    conversationTitle?: string;
    journeyIds?: string[];
    projectId?: string | null;
    chatType?: string | null;
    isOnPlayground?: boolean;
    existingState?: SessionLocationState | Record<string, unknown> | null;
  },
): void {
  openPlayground(
    navigate,
    {
      kind: 'chat',
      chatId: input.chatId,
      journeyIds: input.journeyIds,
      conversationTitle: input.conversationTitle,
      projectId: input.projectId ?? undefined,
      chatType: input.chatType ?? undefined,
      chatPanel: true,
      entryScenario: 'recent-chat',
    },
    {
      replace: Boolean(input.isOnPlayground),
      existingState: input.existingState,
      dispatchTabEvent: Boolean(input.isOnPlayground),
    },
  );
}

/** Home page submit (Ask or Agent). */
export function openHomeSubmitInPlayground(
  navigate: NavigateFunction,
  input: {
    initialMessage?: string;
    initialFiles?: File[];
    combinedUserMessage?: boolean;
    askMode: boolean;
    model?: string;
    projectId?: string;
    projectName?: string;
  },
): void {
  openPlayground(
    navigate,
    {
      kind: 'chat',
      chatPanel: true,
      chatMode: input.askMode ? 'ask' : 'agent',
      entryScenario: 'home-submit',
      chatInitiator: 'home',
      initialMessage: input.initialMessage,
      initialFiles: input.initialFiles,
      combinedUserMessage: input.combinedUserMessage,
      askMode: input.askMode,
      model: input.model,
      projectId: input.projectId,
      projectName: input.projectName,
    },
    { dispatchTabEvent: false },
  );
}

/** Overview dashboard from sidebar. */
export function openOverviewDashboardInPlayground(
  navigate: NavigateFunction,
  input?: { isOnPlayground?: boolean; existingState?: Record<string, unknown> | null },
): void {
  openPlayground(
    navigate,
    {
      kind: 'shell',
      routerName: 'overview-dashboard',
      chatPanel: true,
      entryScenario: 'sidebar-shell',
    },
    {
      replace: Boolean(input?.isOnPlayground),
      existingState: input?.existingState,
      dispatchTabEvent: true,
    },
  );
}

/** Journey-only canvas entry (Prompt Library temp). */
export function openJourneyOnlyInPlayground(
  navigate: NavigateFunction,
  journeyId: string,
): void {
  openPlayground(
    navigate,
    {
      kind: 'journey-only',
      journeyId,
      chatPanel: false,
      entryScenario: 'prompt-library',
    },
    { dispatchTabEvent: false },
  );
}
