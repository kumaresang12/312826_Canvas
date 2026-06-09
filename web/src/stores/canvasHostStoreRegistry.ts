import { useCanvasSessionStore } from './canvasSessionStore';
import { useConversationTitleByChatStore } from './conversationTitleByChatStore';
import { useConversationTitleStore } from './conversationTitleStore';
import { useMarketplaceAgentsStore } from './marketplaceAgentsStore';
import { useNotificationStore } from './notificationStore';
import { usePlaygroundDashboardStore } from './playgroundDashboardStore';
import { useRightPanelStore } from './rightPanelStore';
import { useStepProgressStore } from './stepProgressStore';
import { useStrategyFlowStore } from './strategyFlowStore';
import { useSupportVideoPreviewStore } from './supportVideoPreviewStore';
import { useAmsSessionHydrationStore } from './useAmsSessionHydrationStore';
import { useCanvasRuntimeStore } from './useCanvasRuntimeStore';
import { useCanvasStore } from './useCanvasStore';
import { useCanvasTabStore } from './useCanvasTabStore';
import { useChatSessionRuntimeStore } from './useChatSessionRuntimeStore';
import { useDraftStreamStore } from './useDraftStreamStore';
import { useEntitySyncStore } from './useEntitySyncStore';
import { useFavoritesStore } from './useFavoritesStore';
import { useFlowKindStore } from './useFlowKindStore';
import { useHitlStore } from './useHitlStore';
import { useTabContentStore } from './useTabContentStore';
import { useTabMetadataStore } from './useTabMetadataStore';
import { useTabUiStore } from './useTabUiStore';

type ZustandRegistrySource = {
  getState: () => object;
  subscribe: (listener: () => void) => () => void;
};

export type CanvasHostRegistryEntry<K extends string = string> = {
  key: K;
  getState: () => Record<string, unknown>;
  subscribe: (listener: () => void) => () => void;
};

function registryEntry<const K extends string>(
  key: K,
  store: ZustandRegistrySource,
): CanvasHostRegistryEntry<K> {
  return {
    key,
    getState: () => store.getState() as Record<string, unknown>,
    subscribe: (listener) => store.subscribe(listener),
  };
}

/**
 * Canvas Zustand stores mirrored into canvasHostStore for micro-frontends.
 * Add an entry here when a new store should be visible to remotes.
 */
export const CANVAS_HOST_STORE_REGISTRY = [
  registryEntry('canvasSession', useCanvasSessionStore),
  registryEntry('canvas', useCanvasStore),
  registryEntry('canvasTab', useCanvasTabStore),
  registryEntry('canvasRuntime', useCanvasRuntimeStore),
  registryEntry('chatSessionRuntime', useChatSessionRuntimeStore),
  registryEntry('conversationTitle', useConversationTitleStore),
  registryEntry('conversationTitleByChat', useConversationTitleByChatStore),
  registryEntry('draftStream', useDraftStreamStore),
  registryEntry('entitySync', useEntitySyncStore),
  registryEntry('favorites', useFavoritesStore),
  registryEntry('flowKind', useFlowKindStore),
  registryEntry('hitl', useHitlStore),
  registryEntry('marketplaceAgents', useMarketplaceAgentsStore),
  registryEntry('notification', useNotificationStore),
  registryEntry('playgroundDashboard', usePlaygroundDashboardStore),
  registryEntry('rightPanel', useRightPanelStore),
  registryEntry('stepProgress', useStepProgressStore),
  registryEntry('strategyFlow', useStrategyFlowStore),
  registryEntry('supportVideoPreview', useSupportVideoPreviewStore),
  registryEntry('tabContent', useTabContentStore),
  registryEntry('tabMetadata', useTabMetadataStore),
  registryEntry('tabUi', useTabUiStore),
  registryEntry('amsSessionHydration', useAmsSessionHydrationStore),
] as const;

export type CanvasHostStoreKey = (typeof CANVAS_HOST_STORE_REGISTRY)[number]['key'];
