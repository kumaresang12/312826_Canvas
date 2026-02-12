/**
 * Global Metadata Form Store
 *
 * Instance-scoped state management for metadata blocks.
 * Each form instance has isolated state to prevent auto-population across forms.
 */

import { useCallback, useEffect, useState } from 'react';

interface MetadataFormStore {
  values: Record<string, Record<string, string | string[] | File[]>>; // instanceId -> fieldId -> value
  setFieldValue: (instanceId: string, fieldName: string, value: string | string[] | File[]) => void;
  getInstanceValues: (instanceId: string) => Record<string, string | string[] | File[]>;
  getAllValues: () => Record<string, string | string[] | File[]>;
  resetInstance: (instanceId: string) => void;
  reset: () => void;
}

/**
 * Global store instance (singleton pattern)
 * Scoped by instanceId: { instanceId: { fieldId: value } }
 */
const globalStore: {
  values: Record<string, Record<string, string | string[] | File[]>>;
  listeners: Set<() => void>;
} = {
  values: {},
  listeners: new Set(),
};

/**
 * Hook to access global metadata form store
 */
export function useMetadataFormStore(): MetadataFormStore {
  const [, forceUpdate] = useState({});

  const setFieldValue = useCallback(
    (instanceId: string, fieldName: string, value: string | string[] | File[]) => {
      // Initialize instance if it doesn't exist
      if (!globalStore.values[instanceId]) {
        globalStore.values[instanceId] = {};
      }

      // Use immutable update to ensure referential equality changes are detected
      globalStore.values = {
        ...globalStore.values,
        [instanceId]: {
          ...globalStore.values[instanceId],
          [fieldName]: value,
        },
      };

      // Notify all listeners
      globalStore.listeners.forEach((listener) => listener());

      // Force this component to update
      forceUpdate({});
    },
    []
  );

  const getInstanceValues = useCallback((instanceId: string) => {
    // Return shallow copy to prevent accidental mutation of global state
    const instanceValues = globalStore.values[instanceId];
    return instanceValues ? { ...instanceValues } : {};
  }, []);

  const getAllValues = useCallback(() => {
    // Flatten all instance values into a single object (for backward compatibility)
    const flattened: Record<string, string | string[] | File[]> = {};
    Object.values(globalStore.values).forEach((instanceValues) => {
      Object.assign(flattened, instanceValues);
    });
    return flattened;
  }, []);

  const resetInstance = useCallback((instanceId: string) => {
    // Reset values for a specific instance
    globalStore.values = {
      ...globalStore.values,
      [instanceId]: {},
    };
    globalStore.listeners.forEach((listener) => listener());
    forceUpdate({});
  }, []);

  const reset = useCallback(() => {
    globalStore.values = {};
    globalStore.listeners.forEach((listener) => listener());
    forceUpdate({});
  }, []);

  // Subscribe to changes
  useEffect(() => {
    const listener = () => forceUpdate({});
    globalStore.listeners.add(listener);
    return () => {
      globalStore.listeners.delete(listener);
    };
  }, []);

  return {
    values: globalStore.values,
    setFieldValue,
    getInstanceValues,
    getAllValues,
    resetInstance,
    reset,
  };
}
