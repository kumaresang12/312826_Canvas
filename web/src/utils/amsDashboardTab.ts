/**
 * AMS playground tabs serve two intents:
 * - Generic incident dashboard (gallery / sidebar "AMS Dashboard")
 * - ServiceNow remediate chat sessions (per-chat Ask AI)
 *
 * Only the generic dashboard tab should be reused when opening AMS Dashboard
 * without a specific chat session id.
 */
export type AmsDashboardTabLike = {
  isAmsDashboard?: boolean;
  chatSessionId?: string;
  amsForceAskAi?: boolean;
};

export function isGenericAmsDashboardTab(
  tab: AmsDashboardTabLike | null | undefined,
): boolean {
  if (!tab || tab.isAmsDashboard !== true) {
    return false;
  }
  if (tab.amsForceAskAi === true) {
    return false;
  }
  const sessionId = tab.chatSessionId?.trim();
  return !sessionId;
}

export function findGenericAmsDashboardTab<T extends AmsDashboardTabLike>(
  tabs: readonly T[],
): T | undefined {
  return tabs.find(isGenericAmsDashboardTab);
}
