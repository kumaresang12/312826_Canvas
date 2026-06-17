import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';

import {
  CANVAS_HOST_STORE_REGISTRY,
  type CanvasHostStoreKey,
} from './canvasHostStoreRegistry';

export type { CanvasHostStoreKey } from './canvasHostStoreRegistry';

/** Serializable state from one Canvas store (actions omitted). */
export type CanvasHostSnapshot = Record<string, unknown>;

/** Read-only snapshots of all registered Canvas stores, keyed by registry name. */
export type CanvasHostSnapshots = Record<CanvasHostStoreKey, CanvasHostSnapshot>;

export interface CanvasHostStoreState {
  snapshots: CanvasHostSnapshots;
}

function stripActions(state: Record<string, unknown>): CanvasHostSnapshot {
  return Object.fromEntries(
    Object.entries(state).filter(([, value]) => typeof value !== 'function'),
  );
}

function buildSnapshots(): CanvasHostSnapshots {
  return Object.fromEntries(
    CANVAS_HOST_STORE_REGISTRY.map(({ key, getState }) => [
      key,
      stripActions(getState()),
    ]),
  ) as CanvasHostSnapshots;
}

/**
 * Clubbed read-only view of Canvas stores, exposed to micro-frontends via federation.
 * Canvas components keep using each store hook directly; this only mirrors them.
 */
export const canvasHostStore = createStore<CanvasHostStoreState>(() => ({
  snapshots: buildSnapshots(),
}));

let subscriptionsBound = false;

export function initCanvasHostStore(): void {
  if (subscriptionsBound) return;
  subscriptionsBound = true;

  for (const { subscribe } of CANVAS_HOST_STORE_REGISTRY) {
    subscribe(() => {
      canvasHostStore.setState({ snapshots: buildSnapshots() });
    });
  }
}

export function useCanvasHostStore<T>(selector: (state: CanvasHostStoreState) => T): T {
  return useStore(canvasHostStore, selector);
}

export function useCanvasHostStoreSlice<K extends CanvasHostStoreKey>(
  key: K,
): CanvasHostSnapshots[K] {
  return useCanvasHostStore((state) => state.snapshots[key]);
}

export function getCanvasHostSnapshots(): CanvasHostSnapshots {
  return canvasHostStore.getState().snapshots;
}

export default canvasHostStore;

initCanvasHostStore();
