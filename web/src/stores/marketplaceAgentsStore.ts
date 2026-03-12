import { create } from 'zustand';

const MARKETPLACE_AGENTS_CACHE_TTL_MS = 5 * 60 * 1000;

export type MarketplacePerformanceStat = {
  label: string;
  value: string;
};

export type MarketplaceConfigureItem = {
  title: string;
  description: string;
  options: string[];
};

export type MarketplaceAgentRecord = {
  serialNumber?: number;
  agentName?: string;
  stepName?: string;
  shortDescription?: string;
  description?: string;
  about?: string;
  capabilities?: string[];
  useCases?: string[];
  performanceStats?: MarketplacePerformanceStat[];
  integrations?: string[];
  provider?: string;
  model?: string;
  type?: string;
  rating?: number;
  userCount?: number;
  category?: string;
  tag?: string[];
  similarAgents?: number[];
  status?: string;
  cost?: string;
  Inputs?: MarketplaceConfigureItem[];
  Outputs?: MarketplaceConfigureItem[];
};

type MarketplaceAgentsStore = {
  records: MarketplaceAgentRecord[];
  loading: boolean;
  error: string | null;
  fetchedAt: number | null;
  inFlight: Promise<void> | null;
  fetchAgents: (
    fetcher: () => Promise<{ result: MarketplaceAgentRecord[] }>,
    forceRefresh?: boolean
  ) => Promise<void>;
};

export const useMarketplaceAgentsStore = create<MarketplaceAgentsStore>((set, get) => ({
  records: [],
  loading: false,
  error: null,
  fetchedAt: null,
  inFlight: null,
  fetchAgents: async (fetcher, forceRefresh = false) => {
    const { fetchedAt, records, inFlight } = get();
    const isFresh =
      typeof fetchedAt === 'number' && Date.now() - fetchedAt < MARKETPLACE_AGENTS_CACHE_TTL_MS;

    if (!forceRefresh && isFresh && records.length > 0) {
      return;
    }

    if (inFlight) {
      return inFlight;
    }

    const request = (async () => {
      set({ loading: true, error: null });
      try {
        const response = await fetcher();
        set({
          records: Array.isArray(response.result) ? response.result : [],
          loading: false,
          error: null,
          fetchedAt: Date.now(),
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to load marketplace agents';
        set({ loading: false, error: message });
      } finally {
        set({ inFlight: null });
      }
    })();

    set({ inFlight: request });
    return request;
  },
}));
