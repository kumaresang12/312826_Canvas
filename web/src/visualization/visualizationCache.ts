import type { VisualizationListApiResponse } from "../api/session-api";

import { fetchStepVisualizations } from "./visualizationApi";

export type StepVisualizationStatus = "idle" | "loading" | "ready" | "error";

/**
 * Immutable snapshot for a single step's visualization cache entry.
 * A new object reference is committed on every state transition so
 * useSyncExternalStore can detect changes via Object.is.
 */
export type StepVisualizationSnapshot = Readonly<{
  status: StepVisualizationStatus;
  list: VisualizationListApiResponse | null;
  error: string | null;
  fetchedAt: number | null;
}>;

export const IDLE_STEP_VISUALIZATION_SNAPSHOT: StepVisualizationSnapshot =
  Object.freeze({
    status: "idle",
    list: null,
    error: null,
    fetchedAt: null,
  });

const snapshots = new Map<string, StepVisualizationSnapshot>();
const inFlightByStepId = new Map<
  string,
  Promise<VisualizationListApiResponse>
>();
const stepListeners = new Map<string, Set<() => void>>();

function notifyStepListeners(stepId: string): void {
  stepListeners.get(stepId)?.forEach((listener) => listener());
}

function commitStepSnapshot(
  stepId: string,
  next: StepVisualizationSnapshot,
): StepVisualizationSnapshot {
  const frozen = Object.freeze({ ...next });
  snapshots.set(stepId, frozen);
  notifyStepListeners(stepId);
  return frozen;
}

export function subscribeStepVisualization(
  stepId: string,
  listener: () => void,
): () => void {
  let listeners = stepListeners.get(stepId);
  if (!listeners) {
    listeners = new Set();
    stepListeners.set(stepId, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners!.delete(listener);
    if (listeners!.size === 0) {
      stepListeners.delete(stepId);
    }
  };
}

export function getStepVisualizationSnapshot(
  stepId: string,
): StepVisualizationSnapshot {
  if (!stepId || stepId.trim().length === 0) {
    return IDLE_STEP_VISUALIZATION_SNAPSHOT;
  }
  return snapshots.get(stepId.trim()) ?? IDLE_STEP_VISUALIZATION_SNAPSHOT;
}

export function invalidateStepVisualizations(stepId: string): void {
  const normalizedId = stepId?.trim();
  if (!normalizedId) return;

  inFlightByStepId.delete(normalizedId);
  commitStepSnapshot(normalizedId, {
    status: "idle",
    list: null,
    error: null,
    fetchedAt: null,
  });
}

export function invalidateAllStepVisualizations(): void {
  const affectedStepIds = new Set([
    ...snapshots.keys(),
    ...stepListeners.keys(),
    ...inFlightByStepId.keys(),
  ]);

  snapshots.clear();
  inFlightByStepId.clear();

  affectedStepIds.forEach((stepId) => notifyStepListeners(stepId));
}

export type GetStepVisualizationsOptions = {
  force?: boolean;
};

function setLoadingSnapshot(
  stepId: string,
  existingList: VisualizationListApiResponse | null,
): void {
  commitStepSnapshot(stepId, {
    status: "loading",
    list: existingList,
    error: null,
    fetchedAt: snapshots.get(stepId)?.fetchedAt ?? null,
  });
}

/**
 * Fetch (or return cached) all visualization types for a step.
 * Concurrent callers share one in-flight promise per stepId.
 */
export async function getStepVisualizations(
  stepId: string,
  options?: GetStepVisualizationsOptions,
): Promise<VisualizationListApiResponse> {
  if (!stepId || stepId.trim().length === 0) {
    throw new Error("stepId is required");
  }

  const normalizedId = stepId.trim();
  const current = getStepVisualizationSnapshot(normalizedId);

  if (!options?.force && current.status === "ready" && current.list) {
    return current.list;
  }

  const existingInFlight = inFlightByStepId.get(normalizedId);
  if (!options?.force && existingInFlight) {
    return existingInFlight;
  }

  const staleList = options?.force ? current.list : null;
  setLoadingSnapshot(normalizedId, staleList);

  const fetchPromise = fetchStepVisualizations(normalizedId)
    .then((list) => {
      if (inFlightByStepId.get(normalizedId) !== fetchPromise) {
        return list;
      }
      commitStepSnapshot(normalizedId, {
        status: "ready",
        list,
        error: null,
        fetchedAt: Date.now(),
      });
      inFlightByStepId.delete(normalizedId);
      return list;
    })
    .catch((err: unknown) => {
      if (inFlightByStepId.get(normalizedId) !== fetchPromise) {
        throw err;
      }
      const message =
        err instanceof Error ? err.message : "Failed to load visualization";
      commitStepSnapshot(normalizedId, {
        status: "error",
        list: null,
        error: message,
        fetchedAt: null,
      });
      inFlightByStepId.delete(normalizedId);
      throw err;
    });

  inFlightByStepId.set(normalizedId, fetchPromise);
  return fetchPromise;
}

/**
 * Start loading when idle; no-op when already loading or ready.
 * Used by display hooks — prefetch helpers call getStepVisualizations directly.
 */
export function ensureStepVisualizationLoaded(stepId: string): void {
  if (!stepId || stepId.trim().length === 0) return;

  const normalizedId = stepId.trim();
  const current = getStepVisualizationSnapshot(normalizedId);

  if (
    current.status === "loading" ||
    current.status === "ready" ||
    inFlightByStepId.has(normalizedId)
  ) {
    return;
  }

  void getStepVisualizations(normalizedId).catch(() => undefined);
}

/**
 * Warm cache for a step. Never throws to callers — failures are stored on cache state.
 */
export async function prefetchStepVisualizations(stepId: string): Promise<void> {
  if (!stepId || stepId.trim().length === 0) return;

  try {
    await getStepVisualizations(stepId);
  } catch {
    // Prefetch is best-effort; error is on cache state for display hooks.
  }
}

/**
 * Invalidate then prefetch — used when a step newly completes.
 */
export async function refreshStepVisualizations(stepId: string): Promise<void> {
  if (!stepId || stepId.trim().length === 0) return;
  invalidateStepVisualizations(stepId);
  await prefetchStepVisualizations(stepId);
}

/** Test-only reset */
export function resetVisualizationCacheForTests(): void {
  snapshots.clear();
  inFlightByStepId.clear();
  stepListeners.clear();
}
