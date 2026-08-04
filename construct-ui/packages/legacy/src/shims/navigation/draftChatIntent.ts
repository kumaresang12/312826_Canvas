/**
 * construct-ui-only draft "New chat" intent.
 *
 * Keeps draft handling out of frozen `web/` JourneyPage / AppShell:
 * - mark when product opens a draft shell tab
 * - bump a mount epoch so CanvasPage can remount JourneyPage (cancels
 *   in-flight JourneyPage init that would REPLACE the draft back to an
 *   open chat — framework tab PUSH is not enough alone)
 * - reinforce AppShell `__draft__` via `new-draft-chat-tab` after AppShell
 *   strips `openDraftChatTab` from location.state
 * - clear when opening a real chat (session id in URL/state)
 */

let draftIntentActive = false;
let draftMountEpoch = 0;
const draftMountListeners = new Set<() => void>();

export function markDraftChatIntent(): void {
  draftIntentActive = true;
  draftMountEpoch += 1;
  draftMountListeners.forEach((listener) => listener());
}

export function clearDraftChatIntent(): void {
  draftIntentActive = false;
}

export function isDraftChatIntentActive(): boolean {
  return draftIntentActive;
}

/** Bumps whenever New chat draft intent is marked — use as React key for JourneyPage. */
export function getDraftMountEpoch(): number {
  return draftMountEpoch;
}

export function subscribeDraftMountEpoch(listener: () => void): () => void {
  draftMountListeners.add(listener);
  return () => {
    draftMountListeners.delete(listener);
  };
}
