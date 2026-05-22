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
  catalogPolicies: {
    metaData?: {
      summary?: string;
    };
    media?: {
      coverImage?: string;
      galleryImages?: string[];
      demoVideo?: string;
      architecturalDiagram?: string;
    };
  };
  capabilities?: string[];
  useCases?: string[];
  usecases?: string[]; // some records use this key instead of `useCases`
  performanceStats?: MarketplacePerformanceStat[];
  performance_stats?: MarketplacePerformanceStat[]; // snake_case version
  integrations?: string[];
  integration?: string[]; // some records use this key instead of `integrations`
  provider?: string;
  model?: string;
  type?: string;
  rating?: number;
  userCount?: number;
  category?: string;
  categoryValue?: string;
  /** e.g. `"Finance"` — used on dashboard for industry counts. */
  department?: string;
  /** ISO or parseable date strings from API (snake_case or camelCase). */
  updated_at?: string;
  updatedAt?: string;
  tag?: string[];
  similarAgents?: number[];
  status?: string;
  cost?: string;
  Inputs?: MarketplaceConfigureItem[];
  input_output?: {
    input?: {
      input_parameters?: {
        required?: MarketplaceConfigureItem[];
      };
    };
    output?: {
      output_parameters?: {
        required?: MarketplaceConfigureItem[];
      };
    };
  };

  Outputs?: MarketplaceConfigureItem[];
  // Additional optional properties accessed in the code
  usage?: {
    rating?: number;
  };
  roiAndValue?: {
    pricing?: {
      pricingModel?: string;
      pricePerRun?: string;
      basePrice?: string;
      timeSavedPerRun?: string;
      estimatedRunsPerMonth?: string;
      estimatedMonthlyPrice?: string;
      benefits?: {
        label?: string;
        value?: string[];
      };
      costBreakdown?: {
        compute?: string;
        apiCalls?: string;
        storage?: string;
        support?: string;
      };
    };
    roi?: {
      monthlyCostSaved?: string;
      hoursSavedPerMonth?: string;
      errorReduction?: string;
      paybackPeriod?: string;
      adoptionRate?: string;
      satisfaction?: string;
      roiImpactSummary?: string;
      calculatedRoi?: string;
    };
  };
  runtime?: {
    model_deployment?: string;
    language?: string;
  };
  version?: string;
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
      if (!forceRefresh) {
        return inFlight;
      }
      try {
        await inFlight;
      } catch {
        /* prior attempt failed; continue with a fresh fetch */
      }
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
        set({ loading: false, error: message, fetchedAt: null });
      } finally {
        // Only clear if this request is still the active one (avoids wiping a newer inFlight).
        set((s) => (s.inFlight === request ? { inFlight: null } : {}));
      }
    })();

    set({ inFlight: request });
    return request;
  },
}));
