import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

/**
 * Right Panel Content Types
 * Defines what can be rendered in the right panel
 * Add new panel types here as needed
 */
export type RightPanelContentType = 'chat' | 'step' | null;

export interface RightPanelContentProps {
  stepId?: string | null;
  phaseId?: string | null;
  /** Full step data when opening step config from strategy flow (enables showing all details). */
  step?: StrategyFlowStep | null;
  onClose?: () => void;
}

interface RightPanelContextValue {
  /**
   * Current content type being displayed in the right panel
   */
  contentType: RightPanelContentType;
  /**
   * Optional props associated with the current content type
   */
  contentProps?: RightPanelContentProps;
  /**
   * Set the content type to display in the right panel
   */
  setContentType: (type: RightPanelContentType) => void;
  /**
   * Set content-specific props
   */
  setContentProps: (props?: RightPanelContentProps) => void;
  /**
   * Show chat panel (default)
   */
  showChat: () => void;
  /**
   * Hide the right panel (set to null)
   */
  hidePanel: () => void;
  /**
   * Convenience: open step config with optional ids
   */
  openStepConfig: (opts?: RightPanelContentProps) => void;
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
  const [contentProps, setContentProps] = useState<RightPanelContentProps | undefined>(undefined);

  const showChat = useCallback(() => {
    setContentType('chat');
  }, []);

  const hidePanel = useCallback(() => {
    setContentType(null);
    setContentProps(undefined);
  }, []);

  const openStepConfig = useCallback((opts?: RightPanelContentProps) => {
    setContentProps(opts);
    setContentType('step');
  }, []);

  const value: RightPanelContextValue = {
    contentType,
    contentProps,
    setContentType,
    setContentProps,
    showChat,
    hidePanel,
    openStepConfig,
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
