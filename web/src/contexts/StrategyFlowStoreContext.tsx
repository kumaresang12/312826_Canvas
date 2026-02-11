import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

import type { StrategyFlowDocument } from '../utils/strategyFlowTypes';
import { getEmptyStrategyFlowDocument } from '../utils/strategyFlowTypes';

/**
 * Central state for the strategy flow document (e.g. from API response).
 * Use this store so multiple places can read/update the same data without calling the API again.
 */
export interface StrategyFlowStoreContextValue {
  /** Current strategy flow document; null when none loaded yet. */
  document: StrategyFlowDocument | null;
  /**
   * Set the stored document (e.g. when API returns strategy flow JSON).
   * Use this when loading from API, chat, or console.
   */
  setDocument: (doc: StrategyFlowDocument | null) => void;
  /**
   * Update the document with a function (for CRUD: add/remove/reorder steps).
   * No-op if document is null.
   */
  updateDocument: (updater: (prev: StrategyFlowDocument) => StrategyFlowDocument) => void;
  /**
   * Get the document to use for rendering; returns empty doc when store is null.
   * Use this when you need a non-null document (e.g. for flow view).
   */
  getDocumentOrEmpty: () => StrategyFlowDocument;
}

const StrategyFlowStoreContext = createContext<
  StrategyFlowStoreContextValue | undefined
>(undefined);

export const StrategyFlowStoreProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [document, setDocumentState] = useState<StrategyFlowDocument | null>(
    null
  );

  const setDocument = useCallback((doc: StrategyFlowDocument | null) => {
    setDocumentState(doc);
  }, []);

  const updateDocument = useCallback(
    (updater: (prev: StrategyFlowDocument) => StrategyFlowDocument) => {
      setDocumentState((prev) => {
        if (prev === null) return prev;
        try {
          return updater(prev);
        } catch {
          return prev;
        }
      });
    },
    []
  );

  const getDocumentOrEmpty = useCallback(() => {
    return document ?? getEmptyStrategyFlowDocument();
  }, [document]);

  const value: StrategyFlowStoreContextValue = {
    document,
    setDocument,
    updateDocument,
    getDocumentOrEmpty,
  };

  return (
    <StrategyFlowStoreContext.Provider value={value}>
      {children}
    </StrategyFlowStoreContext.Provider>
  );
};

export function useStrategyFlowStore(): StrategyFlowStoreContextValue {
  const context = useContext(StrategyFlowStoreContext);
  if (context === undefined) {
    throw new Error(
      'useStrategyFlowStore must be used within a StrategyFlowStoreProvider'
    );
  }
  return context;
}
