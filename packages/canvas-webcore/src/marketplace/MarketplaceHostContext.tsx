import type { ComponentType, ReactNode } from 'react';
import { createContext, useContext } from 'react';

import type { MarketplaceAgentRecord } from './marketplaceAgentsStore';

export type MarketplaceAgentsResponse = {
  result?: MarketplaceAgentRecord[];
};

export type GetMarketplaceAgentsFn = () => Promise<MarketplaceAgentsResponse>;

export interface MarketplaceTooltipProps {
  content?: ReactNode;
  children: ReactNode;
  multiline?: boolean;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  wrapperClassName?: string;
  disabled?: boolean;
}

/** Host-provided integrations so feature logic stays out of @riai/shell. */
export interface MarketplaceHostContextValue {
  useGetMarketplaceAgents: () => GetMarketplaceAgentsFn;
  Tooltip: ComponentType<MarketplaceTooltipProps>;
}

const MarketplaceHostContext = createContext<MarketplaceHostContextValue | null>(null);

export function MarketplaceHostProvider({
  value,
  children,
}: {
  value: MarketplaceHostContextValue;
  children: ReactNode;
}) {
  return (
    <MarketplaceHostContext.Provider value={value}>{children}</MarketplaceHostContext.Provider>
  );
}

export function useMarketplaceHost(): MarketplaceHostContextValue {
  const context = useContext(MarketplaceHostContext);
  if (!context) {
    throw new Error('useMarketplaceHost must be used within MarketplaceHostProvider');
  }
  return context;
}
