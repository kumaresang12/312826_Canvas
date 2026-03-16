/**
 * Global Metadata Form Store
 *
 * Instance-scoped state management for metadata blocks.
 * Each form instance has isolated state to prevent auto-population across forms.
 */

import { useCallback, useEffect, useState } from 'react';

export type MetadataFieldValue = string | string[] | File[];
export type MetadataInstanceValues = Record<string, MetadataFieldValue>;
export type MetadataValuesByInstance = Record<string, MetadataInstanceValues>;
export type PersistedMetadataFieldValue = string | string[];
export type PersistedMetadataValuesByInstance = Record<
  string,
  Record<string, PersistedMetadataFieldValue>
>;

const clonePersistedValues = (
  values: PersistedMetadataValuesByInstance
): PersistedMetadataValuesByInstance => {
  const next: PersistedMetadataValuesByInstance = {};
  Object.entries(values).forEach(([instanceId, fields]) => {
    const clonedFields: Record<string, PersistedMetadataFieldValue> = {};
    Object.entries(fields).forEach(([fieldId, value]) => {
      clonedFields[fieldId] = Array.isArray(value) ? [...value] : value;
    });
    next[instanceId] = clonedFields;
  });
  return next;
};

const toPersistedValues = (values: MetadataValuesByInstance): PersistedMetadataValuesByInstance => {
  const persisted: PersistedMetadataValuesByInstance = {};

  Object.entries(values).forEach(([instanceId, fields]) => {
    const persistedFields: Record<string, PersistedMetadataFieldValue> = {};
    Object.entries(fields).forEach(([fieldId, value]) => {
      if (typeof value === 'string') {
        persistedFields[fieldId] = value;
      }
      if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
        persistedFields[fieldId] = [...value];
      }
    });

    persisted[instanceId] = persistedFields;
  });

  return persisted;
};

interface MetadataFormStore {
  values: MetadataValuesByInstance; // instanceId -> fieldId -> value
  setFieldValue: (instanceId: string, fieldName: string, value: MetadataFieldValue) => void;
  getInstanceValues: (instanceId: string) => MetadataInstanceValues;
  getAllValues: () => Record<string, MetadataFieldValue>;
  getPersistedValues: () => PersistedMetadataValuesByInstance;
  hydratePersistedValues: (values: PersistedMetadataValuesByInstance) => void;
  resetInstance: (instanceId: string) => void;
  reset: () => void;
}

/**
 * Global store instance (singleton pattern)
 * Scoped by instanceId: { instanceId: { fieldId: value } }
 */
const globalStore: {
  values: MetadataValuesByInstance;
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
    (instanceId: string, fieldName: string, value: MetadataFieldValue) => {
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

  const getPersistedValues = useCallback(() => {
    return toPersistedValues(globalStore.values);
  }, []);

  const hydratePersistedValues = useCallback((values: PersistedMetadataValuesByInstance) => {
    globalStore.values = clonePersistedValues(values);
    globalStore.listeners.forEach((listener) => listener());
    forceUpdate({});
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
    getPersistedValues,
    hydratePersistedValues,
    resetInstance,
    reset,
  };
}
