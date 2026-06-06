import { useGetMarketplaceAgents } from '../api/session-api';
import AppTooltip from '../components/AppTooltip';
import {
  MarketplaceHostProvider,
  type MarketplaceHostContextValue,
} from '@riai/canvas-webcore/marketplace';
import React, { useMemo } from 'react';

/** Wires shell APIs into @riai/canvas-webcore marketplace features. */
export const MarketplaceHostRoot: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value = useMemo<MarketplaceHostContextValue>(
    () => ({
      useGetMarketplaceAgents,
      Tooltip: AppTooltip,
    }),
    [],
  );

  return <MarketplaceHostProvider value={value}>{children}</MarketplaceHostProvider>;
};

export default MarketplaceHostRoot;
