/**
 * construct-ui-only draft "New chat" intent.
 *
 * Keeps draft handling out of frozen `web/` JourneyPage / AppShell:
 * - mark when product opens a draft shell tab
 * - reinforce AppShell `__draft__` via `new-draft-chat-tab` after AppShell
 *   strips `openDraftChatTab` from location.state
 * - clear when opening a real chat (session id in URL/state)
 */

let draftIntentActive = false;

export function markDraftChatIntent(): void {
  draftIntentActive = true;
}

export function clearDraftChatIntent(): void {
  draftIntentActive = false;
}

export function isDraftChatIntentActive(): boolean {
  return draftIntentActive;
}
