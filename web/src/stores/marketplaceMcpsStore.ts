import { create } from 'zustand';

import type { MarketplaceAgentRecord } from './marketplaceAgentsStore';

const MARKETPLACE_MCPS_CACHE_TTL_MS = 5 * 60 * 1000;

export type MarketplaceMcpFetchMeta = {
  totalCount: number;
  statusMessage: string;
};

export type MarketplaceMcpsFetcherResult = {
  records: MarketplaceAgentRecord[];
  meta?: MarketplaceMcpFetchMeta;
};

type MarketplaceMcpsStore = {
  records: MarketplaceAgentRecord[];
  meta: MarketplaceMcpFetchMeta | null;
  loading: boolean;
  error: string | null;
  fetchedAt: number | null;
  inFlight: Promise<void> | null;
  fetchMcps: (
    fetcher: () => Promise<MarketplaceMcpsFetcherResult>,
    forceRefresh?: boolean,
  ) => Promise<void>;
};

// Mirrors the deduplication + TTL pattern in `marketplaceAgentsStore` so
// navigating away from the catalog (e.g. opening a detail page) and back
// reuses the in-memory copy instead of re-hitting `/v1/marketplace/get-mcp-details`
// on every remount.
export const useMarketplaceMcpsStore = create<MarketplaceMcpsStore>((set, get) => ({
  records: [],
  meta: null,
  loading: false,
  error: null,
  fetchedAt: null,
  inFlight: null,
  fetchMcps: async (fetcher, forceRefresh = false) => {
    const { fetchedAt, records, inFlight } = get();
    const isFresh =
      typeof fetchedAt === 'number' &&
      Date.now() - fetchedAt < MARKETPLACE_MCPS_CACHE_TTL_MS;

    if (!forceRefresh && isFresh && records.length > 0) {
      return;
    }

    if (inFlight) {
      if (!forceRefresh) {
        return inFlight;
      }
      try {
        await inFlight;
      } catch {
        /* prior attempt failed; fall through and start a fresh fetch */
      }
    }

    const request = (async () => {
      set({ loading: true, error: null });
      try {
        const { records: fetchedRecords, meta } = await fetcher();
        set({
          records: Array.isArray(fetchedRecords) ? fetchedRecords : [],
          meta: meta ?? null,
          loading: false,
          error: null,
          fetchedAt: Date.now(),
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to load MCP servers';
        set({ loading: false, error: message, fetchedAt: null });
      } finally {
        // Only clear if this request is still the active one (avoids
        // wiping a newer inFlight set by a forceRefresh call).
        set((state) => (state.inFlight === request ? { inFlight: null } : {}));
      }
    })();

    set({ inFlight: request });
    return request;
  },
}));
