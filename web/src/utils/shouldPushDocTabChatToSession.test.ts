import { describe, expect, it } from 'vitest';
import { shouldPushDocTabChatToSession } from './shouldPushDocTabChatToSession';

describe('shouldPushDocTabChatToSession', () => {
  it('pushes when the doc tab leads and the parent has not changed yet', () => {
    expect(
      shouldPushDocTabChatToSession({
        tabLeadChatId: 'chat-a',
        activeChatSessionId: 'chat-b',
        didActiveChatChange: false,
      }),
    ).toBe(true);
  });

  it('does not push when shell/sidebar just changed the active chat', () => {
    expect(
      shouldPushDocTabChatToSession({
        tabLeadChatId: 'chat-a',
        activeChatSessionId: 'chat-b',
        didActiveChatChange: true,
      }),
    ).toBe(false);
  });

  it('does not push when tab and parent already match', () => {
    expect(
      shouldPushDocTabChatToSession({
        tabLeadChatId: 'chat-a',
        activeChatSessionId: 'chat-a',
        didActiveChatChange: false,
      }),
    ).toBe(false);
  });

  it('does not push while waiting for the doc tab to follow a shell change', () => {
    expect(
      shouldPushDocTabChatToSession({
        tabLeadChatId: 'chat-a',
        activeChatSessionId: 'chat-b',
        didActiveChatChange: false,
        pendingShellFollowChatId: 'chat-b',
      }),
    ).toBe(false);
  });
});
