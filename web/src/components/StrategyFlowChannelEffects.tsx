import type { ReactNode } from 'react';
import React from 'react';

/**
 * Journey flow channel wrapper. Strategy flow state is provided via Zustand
 * (useStrategyFlowStore); journey data is loaded from the API only.
 */
export const StrategyFlowChannelEffects: React.FC<{ children: ReactNode }> = ({ children }) => {
  return <>{children}</>;
};
