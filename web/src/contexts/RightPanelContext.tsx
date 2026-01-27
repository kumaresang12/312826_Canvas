import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

/**
 * Right Panel Content Types
 * Defines what can be rendered in the right panel
 * Add new panel types here as needed
 */
export type RightPanelContentType = 'chat' | null;

interface RightPanelContextValue {
  /**
   * Current content type being displayed in the right panel
   */
  contentType: RightPanelContentType;
  /**
   * Set the content type to display in the right panel
   */
  setContentType: (type: RightPanelContentType) => void;
  /**
   * Show chat panel (default)
   */
  showChat: () => void;
  /**
   * Hide the right panel (set to null)
   */
  hidePanel: () => void;
}

const RightPanelContext = createContext<RightPanelContextValue | undefined>(undefined);

/**
 * Right Panel Context Provider
 *
 * Provides a single source of truth for managing right panel content.
 * The right panel acts as a container/slot that can display different content
 * based on the contentType state.
 */
export const RightPanelProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [contentType, setContentType] = useState<RightPanelContentType>('chat');

  const showChat = useCallback(() => {
    setContentType('chat');
  }, []);

  const hidePanel = useCallback(() => {
    setContentType(null);
  }, []);

  const value: RightPanelContextValue = {
    contentType,
    setContentType,
    showChat,
    hidePanel,
  };

  return <RightPanelContext.Provider value={value}>{children}</RightPanelContext.Provider>;
};

/**
 * Hook to access right panel context
 *
 * @throws Error if used outside RightPanelProvider
 */
export const useRightPanel = (): RightPanelContextValue => {
  const context = useContext(RightPanelContext);
  if (context === undefined) {
    throw new Error('useRightPanel must be used within a RightPanelProvider');
  }
  return context;
};
