import type { ChatEntry } from '@riai/canvas-contracts';

/**
 * RIAI-specific chat selectors.
 *
 * These partition the raw `allChats` list from `useSidebarData()` into the three
 * sections shown in the RIAI sidebar: Recent (AI), Shared, ServiceNow, and Collab.
 * They live here rather than in @riai/canvas-shell because the filter values
 * (`created_from`, `type`) are RIAI backend concepts, not framework abstractions.
 */

/** Chats shown in the "Recent Chats" section — excludes worklist, ServiceNow, and Collab. */
export function selectRiaiRecentChats(chats: ChatEntry[]): ChatEntry[] {
  return chats.filter(
    (c) =>
      c.created_from !== 'worklist' &&
      c.created_from !== 'servicenow_remediate' &&
      c.type !== 'collab-chat' &&
      c.type !== 'shared',
  );
}

/** Chats shown in the "ServiceNow Chats" section. */
export function selectServiceNowChats(chats: ChatEntry[]): ChatEntry[] {
  return chats.filter(
    (c) => c.created_from === 'servicenow_remediate' && c.type !== 'collab-chat',
  );
}

/** Chats shown in the "Collab Chats" section. */
export function selectCollabChats(chats: ChatEntry[]): ChatEntry[] {
  return chats.filter((c) => c.type === 'collab-chat');
}

/** Chats received through the Share Session flow. */
export function selectSharedChats(chats: ChatEntry[]): ChatEntry[] {
  return chats.filter((c) => c.type === 'shared');
}
