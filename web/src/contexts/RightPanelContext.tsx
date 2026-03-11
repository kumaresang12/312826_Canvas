import type { ReactNode } from 'react';
import React from 'react';

import { useRightPanel as useRightPanelFromStore } from '../stores/rightPanelStore';

export type {
  PanelMode,
  RightPanelContentProps,
  RightPanelContentType,
} from './rightPanelUtils';
export { serializePanelStateToQuery } from './rightPanelUtils';

/**
 * Hook to access right panel state (Zustand store).
 * @deprecated Import from '../stores' instead.
 */
export const useRightPanel = useRightPanelFromStore;

/**
 * No-op provider for backward compatibility; state is in Zustand store.
 * @deprecated Right panel state is in stores/rightPanelStore; no provider needed.
 */
export const RightPanelProvider: React.FC<{ children: ReactNode }> = ({ children }) => (
  <>{children}</>
);
