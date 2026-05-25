import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoChevronDownOutline,
  IoChevronForwardOutline,
  IoFilterOutline,
  IoSearchOutline,
  IoStar,
} from 'react-icons/io5';

import {
  useFetchMarketplaceMcps,
  useGetMarketplaceAgents,
  useSearchMarketplaceCatalog,
  type CatalogSearchResponse,
  type FetchMcpsResponse,
} from '../api/session-api';
import {
  useMarketplaceAgentsStore,
  type MarketplaceAgentRecord,
} from '../stores/marketplaceAgentsStore';
import { ROUTE_PATHS } from '../router/paths';
import sortSwitchIcon from '../icons/switch-vertical-01.svg';
import lockIcon from '../icons/lock.svg';
import circleCheckIcon from '../icons/circle-check.svg';
import plugIcon from '../icons/plug.svg';

type MarketplaceCardAgent = {
  id: string;
  originalIndex: number;
  name: string;
  description: string;
  category: string;
  accentureSkill: string;
  accentureTools: string[];
  provider: string;
  version: string;
  ratingValue: number;
  ratingDisplay: string;
  updatedAt: number;
  integrations: string[];
  tags: string[];
  status: string;
  type: string;
};

type SortOption = 'latest' | 'rating' | 'name';

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'latest', label: 'Last updated' },
  { value: 'rating', label: 'Top rated' },
  { value: 'name', label: 'Name A-Z' },
];

const SYSTEM_OPTIONS = ['GIS', 'OMS', 'SAP', 'SCADA', 'ServiceNow'] as const;

const ACCENTURE_SKILL_OPTIONS = [
  'Strategy & Consulting',
  'Experience Design',
  'Technology & Engineering',
  'Delivery & Operations',
  'Change & Transformation',
] as const;

const ACCENTURE_TOOL_OPTIONS = [
  'ART',
  'GenWizard',
  'MethodOne',
  'MyISP',
  'SynOps',
  'Reinvention',
] as const;

type FilterSectionProps = {
  title: string;
  open: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
};

const FilterSection: FC<FilterSectionProps> = ({
  title,
  open,
  onToggle,
  children,
}) => (
  <section className="border-b border-border-light pb-3">
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between py-2 text-left"
      aria-expanded={open}
    >
      <span className="text-sm font-medium leading-5 text-text-primary">{title}</span>
      {open ? (
        <IoChevronDownOutline className="h-4 w-4 text-[#7F8E96]" aria-hidden="true" />
      ) : (
        <IoChevronForwardOutline className="h-4 w-4 text-[#7F8E96]" aria-hidden="true" />
      )}
    </button>
    {open && children ? <div className="space-y-2 pb-1">{children}</div> : null}
  </section>
);

const getAgentName = (record: MarketplaceAgentRecord): string => {
  if (typeof record.agentName === 'string' && record.agentName.trim().length > 0) {
    return record.agentName.trim();
  }
  if (typeof record.stepName === 'string' && record.stepName.trim().length > 0) {
    return record.stepName.trim();
  }
  return 'Untitled agent';
};

const getCategory = (record: MarketplaceAgentRecord): string => {
  if (typeof record.category === 'string' && record.category.trim().length > 0) {
    return record.category.trim();
  }
  if (typeof record.department === 'string' && record.department.trim().length > 0) {
    return record.department.trim();
  }
  return 'General';
};

const getAccentureSkill = (record: MarketplaceAgentRecord): string => {
  if (typeof record.department === 'string' && record.department.trim().length > 0) {
    return record.department.trim();
  }
  if (typeof record.categoryValue === 'string' && record.categoryValue.trim().length > 0) {
    return record.categoryValue.trim();
  }
  return '';
};

const getAccentureTools = (record: MarketplaceAgentRecord): string[] => {
  const normalizedLookup = new Map(
    ACCENTURE_TOOL_OPTIONS.map((tool) => [tool.toLowerCase(), tool] as const),
  );
  const values = [
    ...(Array.isArray(record.capabilities) ? record.capabilities : []),
    ...(Array.isArray(record.integrations) ? record.integrations : []),
    ...(Array.isArray(record.integration) ? record.integration : []),
    ...(Array.isArray(record.tag) ? record.tag : []),
    typeof record.categoryValue === 'string' ? [record.categoryValue] : [],
    typeof record.category === 'string' ? [record.category] : [],
  ];

  return Array.from(
    new Set(
      values
        .map((value) => normalizedLookup.get(String(value).trim().toLowerCase()))
        .filter((value): value is (typeof ACCENTURE_TOOL_OPTIONS)[number] => Boolean(value)),
    ),
  );
};

const getDescription = (record: MarketplaceAgentRecord): string => {
  if (
    typeof record.shortDescription === 'string' &&
    record.shortDescription.trim().length > 0
  ) {
    return record.shortDescription.trim();
  }
  if (typeof record.description === 'string' && record.description.trim().length > 0) {
    return record.description.trim();
  }
  const summary = record.catalogPolicies?.metaData?.summary;
  if (typeof summary === 'string' && summary.trim().length > 0) {
    return summary.trim();
  }
  return 'No description available.';
};

const getRatingData = (
  record: MarketplaceAgentRecord,
): { ratingValue: number; ratingDisplay: string } => {
  const recordData = record as Record<string, unknown>;
  const usage =
    recordData.usage && typeof recordData.usage === 'object'
      ? (recordData.usage as Record<string, unknown>)
      : undefined;
  const usageRating = usage?.rating;
  const directRating = recordData.rating;
  const candidate = usageRating ?? directRating;

  if (typeof candidate === 'number' && Number.isFinite(candidate)) {
    return { ratingValue: candidate, ratingDisplay: `${candidate.toFixed(1)}/5.0` };
  }

  if (typeof candidate === 'string') {
    const normalized = candidate.trim();
    const parsed = Number.parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      return {
        ratingValue: parsed,
        ratingDisplay: normalized.includes('/') ? normalized : `${parsed.toFixed(1)}/5.0`,
      };
    }
  }

  return { ratingValue: 4, ratingDisplay: '4.0/5.0' };
};

const getVersion = (record: MarketplaceAgentRecord): string => {
  const recordData = record as Record<string, unknown>;
  const source =
    recordData.source && typeof recordData.source === 'object'
      ? (recordData.source as Record<string, unknown>)
      : undefined;
  const sourceBranch =
    typeof source?.branch === 'string'
      ? source.branch.trim()
      : '';

  if (sourceBranch.length > 0) {
    const branchToken = sourceBranch.split('/').filter(Boolean).at(-1) ?? sourceBranch;
    if (/^v?\d+(?:\.\d+){1,3}$/i.test(branchToken)) {
      return branchToken.startsWith('v') ? branchToken : `v${branchToken}`;
    }
  }

  if (typeof record.version === 'string' && record.version.trim().length > 0) {
    const trimmedVersion = record.version.trim();
    return trimmedVersion.startsWith('v') ? trimmedVersion : `v${trimmedVersion}`;
  }

  return 'v1.2';
};

const toMarketplaceCardAgents = (
  records: MarketplaceAgentRecord[],
): MarketplaceCardAgent[] =>
  records.map((record, index) => {
    const identifier =
      typeof record.serialNumber === 'number' ? String(record.serialNumber) : String(index + 1);
    const tags = Array.isArray(record.tag)
      ? record.tag
          .map((value) => String(value).trim())
          .filter((value) => value.length > 0)
      : [];

    const rawUpdatedAt =
      typeof record.updatedAt === 'string'
        ? record.updatedAt
        : typeof record.updated_at === 'string'
          ? record.updated_at
          : '';
    const parsedUpdatedAt = Date.parse(rawUpdatedAt);

    const integrationsRaw = Array.isArray(record.integrations)
      ? record.integrations
      : Array.isArray(record.integration)
        ? record.integration
        : [];
    const { ratingValue, ratingDisplay } = getRatingData(record);

    return {
      id: `marketplace-card-${identifier}`,
      originalIndex: index,
      name: getAgentName(record),
      description: getDescription(record),
      category: getCategory(record),
      accentureSkill: getAccentureSkill(record),
      accentureTools: getAccentureTools(record),
      provider:
        typeof record.provider === 'string' && record.provider.trim().length > 0
          ? record.provider.trim()
          : 'SAP',
      version: getVersion(record),
      ratingValue,
      ratingDisplay,
      updatedAt: Number.isFinite(parsedUpdatedAt) ? parsedUpdatedAt : 0,
      integrations:
        integrationsRaw.length > 0
          ? integrationsRaw.map((integration) => String(integration))
          : ['Workday', 'SAP', 'Oracle'],
      tags,
      status: typeof record.status === 'string' ? record.status : '',
      type: typeof record.type === 'string' ? record.type : '',
    };
  });

type FetchMcpsStatus =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'success'; totalCount: number; statusMessage: string }
  | { phase: 'error'; message: string };

type CatalogSearchStatus =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'success'; resultCount: number; statusMessage: string }
  | { phase: 'error'; message: string };

// Hard-coded probe query used only by the on-load verification banner. Pick
// something likely to match real catalog data so we get a non-empty payload
// when wiring works end-to-end.
const CATALOG_SEARCH_PROBE_QUERY = 'agent';

const MarketplaceCatalog: FC = () => {
  const navigate = useNavigate();
  const getMarketplaceAgents = useGetMarketplaceAgents();
  const fetchMarketplaceMcps = useFetchMarketplaceMcps();
  const searchMarketplaceCatalog = useSearchMarketplaceCatalog();
  const marketplaceAgentsData = useMarketplaceAgentsStore((state) => state.records);
  const agentsLoading = useMarketplaceAgentsStore((state) => state.loading);
  const agentsError = useMarketplaceAgentsStore((state) => state.error);
  const fetchMarketplaceAgents = useMarketplaceAgentsStore((state) => state.fetchAgents);
  const [fetchMcpsStatus, setFetchMcpsStatus] = useState<FetchMcpsStatus>({ phase: 'idle' });
  const [catalogSearchStatus, setCatalogSearchStatus] = useState<CatalogSearchStatus>({
    phase: 'idle',
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('latest');
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const sortDropdownRef = useRef<HTMLDivElement | null>(null);

  type FilterSectionKey = 'selectType' | 'businessAreas' | 'systems' | 'capabilities' | 'skills' | 'tools';
  const [openSection, setOpenSection] = useState<FilterSectionKey | null>('selectType');
  const toggleSection = (key: FilterSectionKey) =>
    setOpenSection((prev) => (prev === key ? null : key));

  const [selectedTypes, setSelectedTypes] = useState<string[]>(['all']);
  const [selectedBusinessAreas, setSelectedBusinessAreas] = useState<string[]>(['all']);
  const [selectedSystems, setSelectedSystems] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedTools, setSelectedTools] = useState<string[]>([]);

  useEffect(() => {
    const loadMarketplaceAgents = async () => {
      await fetchMarketplaceAgents(async () => {
        const response = await getMarketplaceAgents();
        return { result: (response.result ?? []) as MarketplaceAgentRecord[] };
      });
    };

    void loadMarketplaceAgents();
  }, [fetchMarketplaceAgents, getMarketplaceAgents]);

  // Fire the new GraphQL FetchMCPs proxy on mount so we can verify the
  // /v1/marketplace/fetch-mcps wrapper end-to-end. Result is logged to the
  // console and surfaced in a small banner above the catalog.
  useEffect(() => {
    let cancelled = false;
    setFetchMcpsStatus({ phase: 'loading' });

    fetchMarketplaceMcps({ lang: 'en-English' })
      .then((response: FetchMcpsResponse) => {
        if (cancelled) return;
        // eslint-disable-next-line no-console
        console.log('[fetch-mcps] response', response);

        if (response.errors && response.errors.length > 0) {
          const message =
            response.errors.map((err) => err.message ?? 'GraphQL error').join('; ') ||
            'GraphQL errors returned';
          setFetchMcpsStatus({ phase: 'error', message });
          return;
        }

        const fetchResult = response.data?.fetchMCPs;
        setFetchMcpsStatus({
          phase: 'success',
          totalCount: fetchResult?.totalCount ?? 0,
          statusMessage: fetchResult?.statusMessage ?? 'OK',
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'Failed to call fetch-mcps';
        // eslint-disable-next-line no-console
        console.error('[fetch-mcps] failed', error);
        setFetchMcpsStatus({ phase: 'error', message });
      });

    return () => {
      cancelled = true;
    };
  }, [fetchMarketplaceMcps]);

  // Mirror the fetch-mcps verification flow for /v1/marketplace/search-catalog.
  // Fires once on mount with a hard-coded probe query, logs to console, and
  // surfaces a small banner. Replace/remove this once search-catalog gets
  // wired into a real product surface (e.g. the existing search input).
  useEffect(() => {
    let cancelled = false;
    setCatalogSearchStatus({ phase: 'loading' });

    searchMarketplaceCatalog(CATALOG_SEARCH_PROBE_QUERY)
      .then((response: CatalogSearchResponse) => {
        if (cancelled) return;
        // eslint-disable-next-line no-console
        console.log('[search-catalog] response', response);

        if (response.errors && response.errors.length > 0) {
          const message =
            response.errors.map((err) => err.message ?? 'GraphQL error').join('; ') ||
            'GraphQL errors returned';
          setCatalogSearchStatus({ phase: 'error', message });
          return;
        }

        const result = response.data?.catalogSearch;
        setCatalogSearchStatus({
          phase: 'success',
          resultCount: result?.searchResult?.length ?? 0,
          statusMessage: result?.statusMessage ?? 'OK',
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof Error ? error.message : 'Failed to call search-catalog';
        // eslint-disable-next-line no-console
        console.error('[search-catalog] failed', error);
        setCatalogSearchStatus({ phase: 'error', message });
      });

    return () => {
      cancelled = true;
    };
  }, [searchMarketplaceCatalog]);

  const marketplaceAgents = useMemo(
    () => toMarketplaceCardAgents(marketplaceAgentsData),
    [marketplaceAgentsData],
  );

  const businessAreaOptions = useMemo(() => {
    const categories = Array.from(new Set(marketplaceAgents.map((agent) => agent.category))).sort(
      (left, right) => left.localeCompare(right),
    );
    return ['all', ...categories];
  }, [marketplaceAgents]);

  useEffect(() => {
    if (businessAreaOptions.length === 0) {
      setSelectedBusinessAreas(['all']);
      return;
    }

    setSelectedBusinessAreas((previous) => {
      const allowed = new Set(businessAreaOptions);
      const next = previous.filter((value) => allowed.has(value));
      if (next.length === 0) {
        return ['all'];
      }
      return next;
    });
  }, [businessAreaOptions]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const selectedSortLabel = useMemo(
    () => SORT_OPTIONS.find((option) => option.value === sortBy)?.label ?? 'Last updated',
    [sortBy],
  );

  useEffect(() => {
    if (!isSortDropdownOpen) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      if (!sortDropdownRef.current) {
        return;
      }

      if (!sortDropdownRef.current.contains(event.target as Node)) {
        setIsSortDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isSortDropdownOpen]);

  const filteredAgents = useMemo(() => {
    let list = marketplaceAgents;

    const typeFilters = selectedTypes.filter((value) => value !== 'all');
    if (typeFilters.length > 0) {
      list = list.filter((agent) => {
        const agentType = `${agent.type} ${agent.tags.join(' ')}`.toLowerCase();
        if (typeFilters.includes('mcp')) {
          if (agentType.includes('mcp')) {
            return true;
          }
        }
        if (typeFilters.includes('my')) {
          return agent.status.toLowerCase().includes('installed');
        }
        return false;
      });
    }

    const businessAreaFilters = selectedBusinessAreas.filter((value) => value !== 'all');
    if (businessAreaFilters.length > 0) {
      list = list.filter((agent) => businessAreaFilters.includes(agent.category));
    }

    if (selectedSystems.length > 0) {
      list = list.filter((agent) => {
        const normalizedIntegrations = agent.integrations.map((integration) => integration.toLowerCase());
        return selectedSystems.some((system) => normalizedIntegrations.includes(system.toLowerCase()));
      });
    }

    if (selectedSkills.length > 0) {
      list = list.filter((agent) => selectedSkills.includes(agent.accentureSkill));
    }

    if (selectedTools.length > 0) {
      list = list.filter((agent) =>
        selectedTools.some((tool) => agent.accentureTools.includes(tool)),
      );
    }

    if (normalizedQuery) {
      list = list.filter((agent) => {
        const text = `${agent.name} ${agent.description} ${agent.category} ${agent.provider}`.toLowerCase();
        return text.includes(normalizedQuery);
      });
    }

    const sorted = [...list];
    if (sortBy === 'rating') {
      sorted.sort((left, right) => right.ratingValue - left.ratingValue);
    } else if (sortBy === 'name') {
      sorted.sort((left, right) => left.name.localeCompare(right.name));
    } else {
      sorted.sort((left, right) => right.updatedAt - left.updatedAt);
    }

    return sorted;
  }, [marketplaceAgents, normalizedQuery, selectedBusinessAreas, selectedSkills, selectedSystems, selectedTools, selectedTypes, sortBy]);

  const hasActiveFilters =
    selectedTypes.some((value) => value !== 'all') ||
    selectedBusinessAreas.some((value) => value !== 'all') ||
    selectedSystems.length > 0 ||
    selectedSkills.length > 0 ||
    selectedTools.length > 0;

  const _activeFilterCount = [
    selectedTypes.some((value) => value !== 'all') ? 1 : 0,
    selectedBusinessAreas.some((value) => value !== 'all') ? 1 : 0,
    selectedSystems.length > 0 ? 1 : 0,
    selectedSkills.length > 0 ? 1 : 0,
    selectedTools.length > 0 ? 1 : 0,
  ].reduce((sum, value) => sum + value, 0);

  const toggleType = (value: string) => {
    setSelectedTypes((previous) => {
      if (value === 'all') {
        return ['all'];
      }

      const withoutAll = previous.filter((item) => item !== 'all');
      if (withoutAll.includes(value)) {
        const next = withoutAll.filter((item) => item !== value);
        return next.length === 0 ? ['all'] : next;
      }

      return [...withoutAll, value];
    });
  };

  const toggleBusinessArea = (value: string) => {
    setSelectedBusinessAreas((previous) => {
      if (value === 'all') {
        return ['all'];
      }

      const withoutAll = previous.filter((item) => item !== 'all');
      if (withoutAll.includes(value)) {
        const next = withoutAll.filter((item) => item !== value);
        return next.length === 0 ? ['all'] : next;
      }

      return [...withoutAll, value];
    });
  };

  const toggleSystem = (value: string) => {
    setSelectedSystems((previous) =>
      previous.includes(value)
        ? previous.filter((item) => item !== value)
        : [...previous, value],
    );
  };

  const toggleSkill = (value: string) => {
    setSelectedSkills((previous) =>
      previous.includes(value)
        ? previous.filter((item) => item !== value)
        : [...previous, value],
    );
  };

  const toggleTool = (value: string) => {
    setSelectedTools((previous) =>
      previous.includes(value)
        ? previous.filter((item) => item !== value)
        : [...previous, value],
    );
  };

  const clearFilters = () => {
    setSelectedTypes(['all']);
    setSelectedBusinessAreas(['all']);
    setSelectedSystems([]);
    setSelectedSkills([]);
    setSelectedTools([]);
  };

  const getFilterOptionTextClass = (selected: boolean): string =>
    selected
      ? 'text-sm font-medium leading-5 text-text-primary'
      : 'text-sm font-normal leading-5 text-text-secondary';

  return (
    <div className="h-full w-full flex flex-col overflow-hidden p-3 sm:p-4 lg:p-6">

      <h1 className="mb-1 shrink-0 text-[28px] font-normal text-text-primary">Marketplace</h1>
      <div className="h-0.5 w-full bg-gradient-to-r from-teal-400 via-amber-300 to-orange-400 rounded mb-4" />

      {/* Debug banners for /v1/marketplace/fetch-mcps and /v1/marketplace/search-catalog
          verification. Remove once these endpoints are integrated into real
          product surfaces. */}
      {fetchMcpsStatus.phase !== 'idle' ? (
        <div
          className={`mb-2 rounded-md border px-3 py-2 text-xs ${
            fetchMcpsStatus.phase === 'error'
              ? 'border-red-300 bg-red-50 text-red-800'
              : fetchMcpsStatus.phase === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-border-default bg-bg-muted text-text-secondary'
          }`}
        >
          {fetchMcpsStatus.phase === 'loading' &&
            'fetch-mcps: calling /v1/marketplace/fetch-mcps…'}
          {fetchMcpsStatus.phase === 'success' &&
            `fetch-mcps: ${fetchMcpsStatus.statusMessage} (totalCount=${fetchMcpsStatus.totalCount}). See console for full response.`}
          {fetchMcpsStatus.phase === 'error' &&
            `fetch-mcps failed: ${fetchMcpsStatus.message}. See console for details.`}
        </div>
      ) : null}
      {catalogSearchStatus.phase !== 'idle' ? (
        <div
          className={`mb-3 rounded-md border px-3 py-2 text-xs ${
            catalogSearchStatus.phase === 'error'
              ? 'border-red-300 bg-red-50 text-red-800'
              : catalogSearchStatus.phase === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-border-default bg-bg-muted text-text-secondary'
          }`}
        >
          {catalogSearchStatus.phase === 'loading' &&
            `search-catalog: calling /v1/marketplace/search-catalog?query=${CATALOG_SEARCH_PROBE_QUERY}…`}
          {catalogSearchStatus.phase === 'success' &&
            `search-catalog (query="${CATALOG_SEARCH_PROBE_QUERY}"): ${catalogSearchStatus.statusMessage} (results=${catalogSearchStatus.resultCount}). See console for full response.`}
          {catalogSearchStatus.phase === 'error' &&
            `search-catalog failed: ${catalogSearchStatus.message}. See console for details.`}
        </div>
      ) : null}

      <div className="flex flex-1 min-h-0 flex-col gap-4 lg:flex-row">
        <aside
          className={`w-full rounded-lg border border-border-default bg-white dark:bg-bg-elevated p-4 lg:w-[337px] lg:shrink-0 h-full min-h-0 overflow-hidden flex flex-col ${
            isMobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Sticky Filter Header */}

          <div className="mb-3 flex items-center justify-between sticky top-0 z-10 bg-white dark:bg-bg-elevated pb-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-text-primary">Filter</p>
            </div>
            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={clearFilters}
              className="text-xs font-medium text-text-secondary disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear all
            </button>
          </div>
          <div className="w-full border-t border-border-default mb-2" />

          {/* Scrollable filter sections */}
          <div className="space-y-3 flex-1 min-h-0 overflow-y-auto pr-1">
            <FilterSection
              title="Select Type"
              open={openSection === 'selectType'}
              onToggle={() => toggleSection('selectType')}
            >
              {[
                { id: 'all', label: 'AI Agents' },
                { id: 'mcp', label: 'MCP Servers' },
                { id: 'my', label: 'My Agents' },
              ].map((item) => {
                const checked = selectedTypes.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleType(item.id)}
                    className="flex items-center gap-2"
                  >
                    <span className="relative size-5 shrink-0">
                      <span
                        className={`absolute inset-0 rounded-full border ${
                          checked ? 'border-indigo-950 dark:border-teal-400' : 'border-[#B9C6CC] dark:border-[#4A5568]'
                        }`}
                      />
                      {checked && (
                        <span className="absolute left-[5px] top-[5px] size-2 rounded-full bg-indigo-950 dark:bg-teal-400" />
                      )}
                    </span>
                    <span className={getFilterOptionTextClass(checked)}>{item.label}</span>
                  </button>
                );
              })}
            </FilterSection>

            {/* Make only Business Areas scrollable if needed */}
            <div className="max-h-56 overflow-y-auto">
              <FilterSection
                title="Business Areas"
                open={openSection === 'businessAreas'}
                onToggle={() => toggleSection('businessAreas')}
              >
                {businessAreaOptions.map((area) => {
                  const checked = selectedBusinessAreas.includes(area);
                  return (
                    <label key={area} className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBusinessArea(area)}
                        className="h-4 w-4 rounded-none border-[#B9C6CC] text-indigo-950 accent-indigo-950 focus:ring-indigo-950"
                      />
                      <span className={getFilterOptionTextClass(checked)}>
                        {area === 'all' ? 'All' : area}
                      </span>
                    </label>
                  );
                })}
              </FilterSection>
            </div>

            <FilterSection
              title="Systems"
              open={openSection === 'systems'}
              onToggle={() => toggleSection('systems')}
            >
              {SYSTEM_OPTIONS.map((system) => {
                const checked = selectedSystems.includes(system);
                return (
                  <label key={system} className="flex cursor-pointer items-center gap-3 py-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSystem(system)}
                      className="h-4 w-4 rounded-[3px] border-[#98A2B3] text-indigo-950 accent-indigo-950 focus:ring-indigo-950"
                    />
                    <span className={getFilterOptionTextClass(checked)}>{system}</span>
                  </label>
                );
              })}
            </FilterSection>
            <FilterSection
              title="Agent Capabilities"
              open={openSection === 'capabilities'}
              onToggle={() => toggleSection('capabilities')}
            />
            <FilterSection
              title="Accenture Skills"
              open={openSection === 'skills'}
              onToggle={() => toggleSection('skills')}
            >
              {ACCENTURE_SKILL_OPTIONS.map((skill) => {
                const checked = selectedSkills.includes(skill);
                return (
                  <label key={skill} className="flex cursor-pointer items-start gap-3 py-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSkill(skill)}
                      className="mt-0.5 h-4 w-4 rounded-[3px] border-[#98A2B3] text-indigo-950 accent-indigo-950 focus:ring-indigo-950"
                    />
                    <span className={getFilterOptionTextClass(checked)}>{skill}</span>
                  </label>
                );
              })}
            </FilterSection>
            <FilterSection
              title="Accenture tools"
              open={openSection === 'tools'}
              onToggle={() => toggleSection('tools')}
            >
              {ACCENTURE_TOOL_OPTIONS.map((tool) => {
                const checked = selectedTools.includes(tool);
                return (
                  <label key={tool} className="flex cursor-pointer items-start gap-3 py-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTool(tool)}
                      className="mt-0.5 h-4 w-4 rounded-[3px] border-[#98A2B3] text-indigo-950 accent-indigo-950 focus:ring-indigo-950"
                    />
                    <span className={getFilterOptionTextClass(checked)}>{tool}</span>
                  </label>
                );
              })}
            </FilterSection>
          </div>
        </aside>

        <section className="min-w-0 flex-1 overflow-y-auto">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen((value) => !value)}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border-default bg-white dark:bg-bg-elevated px-4 text-sm font-medium text-text-primary lg:hidden"
            >
              <IoFilterOutline className="h-4 w-4" aria-hidden="true" />
              Filters
            </button>

            <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border-default bg-white dark:bg-bg-elevated px-3 sm:max-w-[612px]">
              <IoSearchOutline className="h-4 w-4 text-text-secondary" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event: ChangeEvent<HTMLInputElement>) => setSearchQuery(event.target.value)}
                placeholder="Search"
                className="w-full border-none bg-transparent text-sm text-text-primary outline-none placeholder:text-text-secondary"
                aria-label="Search marketplace agents"
              />
            </div>

            <div
              ref={sortDropdownRef}
              className="relative flex h-11 items-center rounded-lg border border-border-default bg-white dark:bg-bg-elevated sm:w-72"
            >
              <div className="flex h-full items-center gap-2 px-3">
                <img src={sortSwitchIcon} alt="" aria-hidden="true" className="h-4 w-4 dark:invert" />
                <span className="text-sm font-normal leading-6 text-text-primary">Sortby</span>
              </div>

              <span className="h-11 w-px bg-border-default" aria-hidden="true" />

              <button
                type="button"
                onClick={() => setIsSortDropdownOpen((value) => !value)}
                className="flex h-full flex-1 items-center justify-between gap-2 px-3 text-left"
                aria-haspopup="listbox"
                aria-expanded={isSortDropdownOpen}
                aria-label="Sort marketplace agents"
              >
                <span className="text-sm font-normal leading-6 text-text-secondary">{selectedSortLabel}</span>
                <IoChevronDownOutline
                  className={`h-4 w-4 text-text-secondary transition-transform ${isSortDropdownOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {isSortDropdownOpen ? (
                <div className="absolute left-0 top-[calc(100%+6px)] z-20 w-full rounded-lg border border-border-default bg-white dark:bg-bg-elevated p-1 shadow-lg">
                  <ul role="listbox" aria-label="Sort options" className="space-y-1">
                    {SORT_OPTIONS.map((option) => {
                      const isSelected = option.value === sortBy;
                      return (
                        <li key={option.value}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSortBy(option.value);
                              setIsSortDropdownOpen(false);
                            }}
                            className={`w-full rounded-md px-3 py-2 text-left text-sm ${
                              isSelected
                                ? 'bg-bg-muted text-text-primary'
                                : 'text-text-secondary hover:bg-bg-muted'
                            }`}
                          >
                            {option.label}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-gradient-to-r from-[#2BC7BF] to-[#F7AE5F] px-4 text-sm font-medium text-white"
            >
              Create Agent
            </button>
          </div>

          <p className="mb-3 text-sm text-text-secondary">Showing {filteredAgents.length} results</p>

          {agentsError ? (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-6 text-sm text-text-secondary">
              {agentsError}
            </div>
          ) : agentsLoading && marketplaceAgentsData.length === 0 ? (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-6 text-sm text-text-secondary">
              Loading marketplace agents...
            </div>
          ) : filteredAgents.length === 0 ? (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-6 text-sm text-text-secondary">
              No marketplace agents match the selected filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredAgents.map((agent) => (
                <article
                  key={agent.id}
                  className="flex min-h-[320px] flex-col justify-between rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-6"
                >
                  <div>
                    <span className="inline-flex rounded-sm bg-bg-muted px-2 py-1 text-xs font-medium text-text-primary">
                      {agent.category}
                    </span>

                    <h3 className="mt-5 text-lg font-semibold text-text-primary">{agent.name}</h3>
                    <p className="mt-3 text-sm leading-5 text-text-secondary line-clamp-2">{agent.description}</p>

                    <div className="mt-4 flex items-center gap-2 text-xs text-text-secondary">
                      <span>{agent.provider}</span>
                      <span className="text-text-secondary">•</span>
                      <span className="justify-center text-text-Secondary-text-colour text-xs font-normal font-['Inter']">
                        {agent.version}
                      </span>
                      <span className="h-3 w-px bg-border-default" aria-hidden="true" />
                      <span className="inline-flex items-center gap-1">
                        <IoStar className="h-3 w-3 text-[#F4C54A]" aria-hidden="true" />
                        {agent.ratingDisplay}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#1E8E6A]">
                      <span className="inline-flex items-center gap-1">
                        <img src={lockIcon} alt="" aria-hidden="true" className="h-3.5 w-3.5" />
                        Secured
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <img src={circleCheckIcon} alt="" aria-hidden="true" className="h-3.5 w-3.5" />
                        Verified
                      </span>
                    </div>

                    <div className="mt-4 inline-flex justify-start items-start gap-2">
                      <img src={plugIcon} alt="" aria-hidden="true" className="h-4 w-4 flex-shrink-0 mt-0.5 dark:invert" />
                      <div className="text-text-secondary text-xs font-normal font-['Inter'] leading-4 flex-wrap">
                        <span>Integrations</span>
                        {agent.integrations.length > 0 && (
                          <>
                            <span> - </span>
                            <span>{agent.integrations[0]}</span>
                          </>
                        )}
                        {agent.integrations.length > 1 && (
                          <>
                            <span className="text-text-secondary"> • </span>
                            <span>{agent.integrations[1]}</span>
                          </>
                        )}
                        {agent.integrations.length > 2 && (
                          <>
                            <span className="text-text-secondary"> • </span>
                            <span>{agent.integrations[2]}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex items-center gap-3">
                    <button
                      type="button"
                      className="inline-flex h-10 items-center justify-center rounded-lg bg-gradient-to-r from-[#2BC7BF] to-[#F7AE5F] px-4 text-sm font-medium text-white"
                    >
                      Run Agent {'>'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`${ROUTE_PATHS.HOME}/marketplace/${agent.originalIndex}`)}
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-[#14B8A6] px-4 text-sm font-medium text-[#0EA89A] dark:text-teal-400 dark:border-teal-400"
                    >
                      Details {'>'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default MarketplaceCatalog;
