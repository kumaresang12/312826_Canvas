import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import {
  ensureStepVisualizationLoaded,
  getStepVisualizationSnapshot,
  getStepVisualizations,
  IDLE_STEP_VISUALIZATION_SNAPSHOT,
  invalidateStepVisualizations,
  resolveStepVisualization,
  subscribeStepVisualization,
  isVisualizationNotFoundMessage,
  type ResolvedStepVisualization,
  type StepVisualizationSnapshot,
  type VisualizationProfile,
} from "../visualization";

export type UseStepVisualizationOptions = {
  enabled?: boolean;
  /** Journey the step belongs to — passed to the fetch layer for the scoped endpoint. */
  journeyId?: string | null;
};

export type UseStepVisualizationResult = {
  resolved: ResolvedStepVisualization | null;
  list: import("../api/session-api").VisualizationListApiResponse | null;
  isLoading: boolean;
  error: string | null;
  isEmpty: boolean;
  refetch: () => void;
};

function emptyResult(): UseStepVisualizationResult {
  return {
    resolved: null,
    list: null,
    isLoading: false,
    error: null,
    isEmpty: false,
    refetch: () => undefined,
  };
}

function deriveHookResult(
  snapshot: StepVisualizationSnapshot,
  profile: VisualizationProfile,
  refetch: () => void,
): UseStepVisualizationResult {
  const hasCachedList = snapshot.list != null;
  const isInitialLoad =
    snapshot.status === "idle" ||
    (snapshot.status === "loading" && !hasCachedList);
  const isBackgroundRefresh =
    snapshot.status === "loading" && hasCachedList;

  const error =
    snapshot.status === "error" &&
    snapshot.error &&
    !isVisualizationNotFoundMessage(snapshot.error)
      ? snapshot.error
      : null;

  if (isInitialLoad) {
    return {
      resolved: null,
      list: null,
      isLoading: true,
      error,
      isEmpty: false,
      refetch,
    };
  }

  if (snapshot.status === "error" && !hasCachedList) {
    const isNotFound =
      snapshot.error != null &&
      isVisualizationNotFoundMessage(snapshot.error);
    return {
      resolved: null,
      list: null,
      isLoading: false,
      error: isNotFound ? null : snapshot.error,
      isEmpty: isNotFound,
      refetch,
    };
  }

  if (!hasCachedList) {
    return {
      resolved: null,
      list: null,
      isLoading: false,
      error,
      isEmpty: true,
      refetch,
    };
  }

  const resolved = resolveStepVisualization(snapshot.list, profile);

  return {
    resolved,
    list: snapshot.list,
    isLoading: isBackgroundRefresh,
    error,
    isEmpty: !resolved.hasContent,
    refetch,
  };
}

export function useStepVisualization(
  stepUuid: string | null | undefined,
  profile: VisualizationProfile,
  options?: UseStepVisualizationOptions,
): UseStepVisualizationResult {
  const enabled = options?.enabled !== false;
  const journeyId = options?.journeyId ?? undefined;
  const normalizedStepId =
    typeof stepUuid === "string" && stepUuid.trim().length > 0
      ? stepUuid.trim()
      : null;

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!normalizedStepId) {
        return () => undefined;
      }
      return subscribeStepVisualization(normalizedStepId, onStoreChange);
    },
    [normalizedStepId],
  );

  const getSnapshot = useCallback(() => {
    if (!normalizedStepId) {
      return IDLE_STEP_VISUALIZATION_SNAPSHOT;
    }
    return getStepVisualizationSnapshot(normalizedStepId);
  }, [normalizedStepId]);

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!normalizedStepId || !enabled || !journeyId?.trim()) return;
    ensureStepVisualizationLoaded(normalizedStepId, journeyId);
  }, [normalizedStepId, enabled, journeyId]);

  const refetch = useCallback(() => {
    if (!normalizedStepId || !enabled || !journeyId?.trim()) return;
    invalidateStepVisualizations(normalizedStepId);
    void getStepVisualizations(normalizedStepId, { force: true, journeyId }).catch(
      () => undefined,
    );
  }, [normalizedStepId, enabled, journeyId]);

  return useMemo(
    () => {
      if (!normalizedStepId || !enabled) {
        return emptyResult();
      }
      return deriveHookResult(snapshot, profileRef.current, refetch);
    },
    [normalizedStepId, enabled, snapshot, refetch],
  );
}
