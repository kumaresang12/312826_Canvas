import type { ReactNode } from 'react';
import React from 'react';

import { StrategyFlowChannelEffects } from '../components/StrategyFlowChannelEffects';
import { useStrategyFlowChannel as useStrategyFlowChannelFromStore } from '../stores/strategyFlowStore';

/**
 * Re-exports channel hook from Zustand store.
 * @deprecated Import useStrategyFlowChannel from '../stores' instead.
 */
export const useStrategyFlowChannel = useStrategyFlowChannelFromStore;

/**
 * Registers window/event effects for strategy flow. Uses Zustand store internally.
 * Prefer wrapping app with <StrategyFlowChannelEffects> from '../components/StrategyFlowChannelEffects'.
 */
export const StrategyFlowChannelProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => <StrategyFlowChannelEffects>{children}</StrategyFlowChannelEffects>;
