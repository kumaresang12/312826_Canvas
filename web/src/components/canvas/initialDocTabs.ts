import type { DocTab } from './types';

export function getInitialDocTabs(options: {
  defaultTitle: string;
  activeChatSessionId?: string;
}): DocTab[] {
  const { defaultTitle, activeChatSessionId } = options;

  const routeState = (
    window.history.state as { usr?: Record<string, unknown> } | null
  )?.usr;
  const queryParams = new URLSearchParams(window.location.search);
  const isQueryAmsRemediateIntent =
    queryParams.get('openAmsRemediateChat') === '1';
  const queryAmsChatSessionId =
    queryParams.get('amsChatSessionId')?.trim() ?? '';
  const stateAmsChatSessionId =
    typeof routeState?.amsChatSessionId === 'string'
      ? routeState.amsChatSessionId.trim()
      : '';
  const bootstrapAmsChatSessionId =
    stateAmsChatSessionId || queryAmsChatSessionId;
  const isAmsRemediateBootstrap =
    (routeState?.openAmsRemediateChat === true ||
      isQueryAmsRemediateIntent) &&
    bootstrapAmsChatSessionId.length > 0;

  const isAgentCreation = routeState?.openAgentCreation === true;

  if (isAgentCreation) {
    return [
      {
        id: 'default',
        title: 'Agent creation',
        chatSessionId: activeChatSessionId,
        isAgentCreation: true,
      },
    ];
  }

  if (isAmsRemediateBootstrap) {
    return [
      {
        id: 'default',
        title: 'AMS Dashboard',
        isAmsDashboard: true,
        chatSessionId: bootstrapAmsChatSessionId,
        amsInitialChatSessionId: bootstrapAmsChatSessionId,
        amsForceAskAi: true,
      },
    ];
  }

  return [
    {
      id: 'default',
      title: defaultTitle,
      chatSessionId: activeChatSessionId,
    },
  ];
}

export const INITIAL_ACTIVE_DOC_TAB_ID = 'default';
