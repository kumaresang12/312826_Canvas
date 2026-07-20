/**
 * Canvas Zustand stores (replaces React context for flow, panel, conversation, step progress, session).
 * Use these hooks anywhere; no provider required except for effect wrappers (StrategyFlowChannelEffects, StepProgressEffects).
 */

export { useStrategyFlowChannel, useStrategyFlowStore } from './strategyFlowStore';
export type { StrategyFlowStore } from './strategyFlowStore';

export { useRightPanel, useRightPanelStore } from './rightPanelStore';

export { useConversationTitle, useConversationTitleStore } from './conversationTitleStore';

export { useStepProgress, useStepProgressStore, useIsStepLocked } from './stepProgressStore';
export type { StepProgressStore } from './stepProgressStore';

export {
  useCanvasSessionStore,
  getChatIdsFromPersistedTabs,
  getUiKindsFromPersistedTabs,
  chatTabIdForSession,
  journeyTabIdForJourney,
  CANVAS_ACTIVE_CHAT_TAB_KEY,
  CANVAS_PROJECT_CONFIG_KEY,
  isBrowserPageReload,
  shouldRestoreTabPersistence,
  clearCanvasTabPersistence,
  readPersistedTabsFromStorage,
  readPersistedActiveTabKey,
  readPersistedProjectConfig,
  readConversationTitlesFromStorage,
  getBootstrapChatIdFromPersistence,
  isDashboardOnlyReload,
  restorePlaygroundTabsFromStorage,
  toPersistedTabEntry,
  toPersistedActiveTabKey,
  stripPlaygroundShellIntents,
  clearPlaygroundShellIntentGlobals,
} from './canvasSessionStore';
export type { CanvasSessionStore, RestoredPlaygroundTab } from './canvasSessionStore';

export { useDraftStreamStore } from './useDraftStreamStore';
export type { DraftStreamStore } from './useDraftStreamStore';

export { useTabMetadataStore } from './useTabMetadataStore';
export type { TabMetadataStore } from './useTabMetadataStore';

export { useConversationTitleByChatStore } from './conversationTitleByChatStore';
export { useCanvasRuntimeStore } from './useCanvasRuntimeStore';
export { useChatSessionRuntimeStore } from './useChatSessionRuntimeStore';
export { useTabContentStore } from './useTabContentStore';
export {
  useTabUiStore,
  useTabSelectedModel,
  resolveTabSelectedModelValue,
  DEFAULT_TAB_MODEL,
} from './useTabUiStore';
export { useFavoritesStore } from './useFavoritesStore';

export { usePlaygroundDashboardStore } from './playgroundDashboardStore';
export { useNotificationStore } from './notificationStore';
export type { NotificationStore, NotificationFiltersState } from './notificationStore';

/** Clubbed snapshots for micro-frontends (federation expose: reinvent-canvas/canvasHostStore). */
export {
  canvasHostStore,
  getCanvasHostSnapshots,
  initCanvasHostStore,
  useCanvasHostStore,
  useCanvasHostStoreSlice,
  type CanvasHostSnapshot,
  type CanvasHostSnapshots,
  type CanvasHostStoreKey,
  type CanvasHostStoreState,
} from './canvasHostStore';
