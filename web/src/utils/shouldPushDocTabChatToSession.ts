/**
 * Canvas internal doc-tabs vs shell/sidebar chat switches.
 *
 * When the visible doc tab's chat differs from the parent active chat:
 * - Doc-tab click (active chat not changed yet) → push tab chat up to the parent.
 * - Shell/sidebar navigation (active chat just changed, or still catching up) →
 *   do NOT push; let Canvas switch the doc tab to follow the new chat.
 */
export function shouldPushDocTabChatToSession(options: {
  tabLeadChatId: string | null | undefined;
  activeChatSessionId: string;
  didActiveChatChange: boolean;
  pendingShellFollowChatId?: string | null;
}): boolean {
  const {
    tabLeadChatId,
    activeChatSessionId,
    didActiveChatChange,
    pendingShellFollowChatId = null,
  } = options;
  if (!tabLeadChatId) return false;
  if (tabLeadChatId === activeChatSessionId) return false;
  if (didActiveChatChange) return false;
  // Shell already chose this chat; doc tab has not caught up yet — don't fight it.
  if (pendingShellFollowChatId === activeChatSessionId) return false;
  return true;
}
