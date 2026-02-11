/**
 * Global Metadata Form Store
 *
 * Unified state management for all metadata blocks.
 * All forms share the same state, with one global CTA.
 */

import { useCallback, useEffect, useState } from 'react';

interface MetadataFormStore {
  values: Record<string, string | string[] | File[]>;
  setFieldValue: (fieldName: string, value: string | string[] | File[]) => void;
  getAllValues: () => Record<string, string | string[] | File[]>;
  reset: () => void;
}

/**
 * Global store instance (singleton pattern)
 */
const globalStore: {
  values: Record<string, string | string[] | File[]>;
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

  const setFieldValue = useCallback((fieldName: string, value: string | string[] | File[]) => {
    // Use immutable update to ensure referential equality changes are detected
    globalStore.values = { ...globalStore.values, [fieldName]: value };

    // Notify all listeners
    globalStore.listeners.forEach((listener) => listener());

    // Force this component to update
    forceUpdate({});
  }, []);

  const getAllValues = useCallback(() => {
    return { ...globalStore.values };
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
    getAllValues,
    reset,
  };
}
