/**
 * Pure commit policy used by PlaygroundTabNavigateProvider.
 * Kept separate so we can unit-test without mounting the router.
 */
export function shouldReplacePlaygroundCommit(args: {
  currentPathname: string;
  nextPathname: string | null;
  rewrittenPreferReplace: boolean;
  /**
   * When true, bare `/playground` → `/playground/{id}` may REPLACE in place.
   * Only set for construct-ui draft New chat / "+" intent — not every bare
   * `/playground` visitor (dashboard, JourneyPage bootstrap, home, etc.).
   */
  draftIntentActive?: boolean;
}): boolean {
  const {
    currentPathname,
    nextPathname,
    rewrittenPreferReplace,
    draftIntentActive = false,
  } = args;
  const samePath = Boolean(nextPathname && nextPathname === currentPathname);

  // Chat tab → bare `/playground` draft MUST push a new shell tab.
  // REPLACE + useTabManager's downgrade guard keeps the chat tab active while
  // AppShell switches content to __draft__ — looks like New chat overrides the open chat.
  // Only when draft intent is marked (openDraftChat / prepareDraftChatNav).
  const leavingChatForDraft =
    draftIntentActive &&
    nextPathname === '/playground' &&
    /^\/playground\/[^/]+$/.test(currentPathname);
  if (leavingChatForDraft) {
    return false;
  }

  // Draft first-message handoff only: upgrade the "New chat" tab in place.
  // Do NOT treat every bare `/playground` as draft — many flows land there.
  const draftTabUpgrade =
    draftIntentActive &&
    currentPathname === '/playground' &&
    Boolean(nextPathname && /^\/playground\/[^/]+$/.test(nextPathname));
  return samePath || rewrittenPreferReplace || draftTabUpgrade;
}
