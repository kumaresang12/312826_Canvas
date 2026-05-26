import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FC, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
import { useMarketplaceMcpsStore } from '../stores/marketplaceMcpsStore';
import { ROUTE_PATHS } from '../router/paths';
import sortSwitchIcon from '../icons/switch-vertical-01.svg';
import lockIcon from '../icons/lock.svg';
import circleCheckIcon from '../icons/circle-check.svg';
import plugIcon from '../icons/plug.svg';

type MarketplaceCardAgent = {
  id: string;
  originalIndex: number;
  sourceRecord: MarketplaceAgentRecord;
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
      sourceRecord: record,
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

// The marketplace `FetchMCPs` GraphQL query returns the actual MCP catalog
// rows in an opaque `data` JSON scalar. Upstream uses snake_case fields
// (`name`, `description`, `publisher`, `last_updated`, `catalog_data_names`,
// `usage` as a JSON-encoded string, etc.), while the rest of the catalog
// code reads the camelCase `MarketplaceAgentRecord` shape. This translator
// normalizes the API row → `MarketplaceAgentRecord` and stamps the
// canonical `mcp` tag + `mcp_server` type so the existing type-filter logic
// continues to match (the upstream `type` field is `source_code`/`deployed`,
// not an MCP marker).
const MCP_RECORD_LIST_KEYS = ['records', 'mcps', 'items', 'data', 'results'] as const;

type RawMcpRecord = Record<string, unknown>;

const readString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const readStringArray = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const items = value
    .map((entry) => (typeof entry === 'string' ? entry : entry == null ? '' : String(entry)))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  return items.length > 0 ? items : undefined;
};

// `usage` arrives as a JSON-encoded string like
// `"{\"rating\": \"4.8\", \"total_runs\": \"3142\"}"`. Some environments may
// already deliver an object — handle both.
const parseUsageBlob = (
  value: unknown,
): { rating?: number; raw?: Record<string, unknown> } => {
  let parsed: unknown = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return {};
  }
  const obj = parsed as Record<string, unknown>;
  const ratingRaw = obj.rating;
  let rating: number | undefined;
  if (typeof ratingRaw === 'number' && Number.isFinite(ratingRaw)) {
    rating = ratingRaw;
  } else if (typeof ratingRaw === 'string') {
    const numeric = Number.parseFloat(ratingRaw);
    if (Number.isFinite(numeric)) {
      rating = numeric;
    }
  }
  return { rating, raw: obj };
};

const mapRawMcpRecord = (item: RawMcpRecord): MarketplaceAgentRecord => {
  const name = readString(item.name) ?? readString(item.agentName) ?? readString(item.title);
  const description =
    readString(item.description) ??
    readString(item.shortDescription) ??
    readString(item.about);
  const publisher =
    readString(item.publisher) ??
    readString(item.provider) ??
    readString(item.updated_by);
  const version = readString(item.version);
  const status = readString(item.status);
  const updatedAt =
    readString(item.last_updated) ??
    readString(item.updatedAt) ??
    readString(item.updated_at) ??
    readString(item.created_at);

  // `catalog_data_names` is the human-readable category label (e.g.
  // ["Customer Service"], ["Engineering"], ["Reinvention"]). Upstream
  // `department` is a numeric FK that isn't useful for display, so prefer
  // catalog_data_names everywhere the UI shows a category/skill.
  const catalogDataNames = readStringArray(item.catalog_data_names) ?? [];
  const primaryCategory =
    catalogDataNames[0] ??
    readString(item.category) ??
    readString(item.categoryValue);

  const usage = parseUsageBlob(item.usage);

  const serialNumberRaw = item.id ?? item.serialNumber;
  const serialNumber =
    typeof serialNumberRaw === 'number' && Number.isFinite(serialNumberRaw)
      ? serialNumberRaw
      : typeof serialNumberRaw === 'string' && Number.isFinite(Number(serialNumberRaw))
        ? Number(serialNumberRaw)
        : undefined;

  const existingTags = readStringArray(item.tag) ?? [];
  const hasMcpTag = existingTags.some((value) => value.toLowerCase().includes('mcp'));
  const tag = hasMcpTag ? existingTags : [...existingTags, 'mcp'];

  return {
    serialNumber,
    agentName: name,
    shortDescription: description,
    description,
    capabilities: readStringArray(item.capabilities),
    integrations: readStringArray(item.integrations),
    provider: publisher,
    version,
    // Upstream `type` is `source_code`/`deployed`; override so the existing
    // MCP type filter (matches on `type` or `tag` containing "mcp") works.
    type: 'mcp_server',
    status,
    category: primaryCategory,
    department: primaryCategory,
    categoryValue: primaryCategory,
    rating: usage.rating,
    usage: usage.rating !== undefined ? { rating: usage.rating } : undefined,
    updatedAt,
    tag,
    catalogPolicies: {},
  };
};

const extractMcpRecords = (response: FetchMcpsResponse): MarketplaceAgentRecord[] => {
  const raw = response.data?.fetchMCPs?.data;
  if (raw == null) {
    return [];
  }

  let candidates: unknown[] = [];
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (typeof raw === 'object') {
    const wrapper = raw as Record<string, unknown>;
    for (const key of MCP_RECORD_LIST_KEYS) {
      const value = wrapper[key];
      if (Array.isArray(value)) {
        candidates = value;
        break;
      }
    }
  }

  return candidates
    .filter((item): item is RawMcpRecord => typeof item === 'object' && item !== null)
    .map(mapRawMcpRecord);
};

type CatalogSearchStatus =
  | { phase: 'idle' }
  | { phase: 'loading'; query: string }
  | { phase: 'success'; query: string; resultCount: number }
  | { phase: 'error'; query: string; message: string };

const MarketplaceCatalog: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const locationState = location.state as
    | {
        selectedTypes?: string[];
      }
    | undefined;
  const getMarketplaceAgents = useGetMarketplaceAgents();
  const fetchMarketplaceMcps = useFetchMarketplaceMcps();
  const searchMarketplaceCatalog = useSearchMarketplaceCatalog();
  const marketplaceAgentsData = useMarketplaceAgentsStore((state) => state.records);
  const agentsLoading = useMarketplaceAgentsStore((state) => state.loading);
  const agentsError = useMarketplaceAgentsStore((state) => state.error);
  const fetchMarketplaceAgents = useMarketplaceAgentsStore((state) => state.fetchAgents);
  // MCP records are cached in a dedicated zustand store (TTL + in-flight
  // dedup) so navigating away from the catalog and back doesn't refire
  // /v1/marketplace/fetch-mcps for the duration of the cache window.
  const mcpServerRecords = useMarketplaceMcpsStore((state) => state.records);
  const mcpStoreError = useMarketplaceMcpsStore((state) => state.error);
  const fetchMcps = useMarketplaceMcpsStore((state) => state.fetchMcps);
  const [catalogSearchStatus, setCatalogSearchStatus] = useState<CatalogSearchStatus>({
    phase: 'idle',
  });
  // Raw search results returned by the upstream catalog search for the
  // currently-applied query. When non-null the catalog renders directly
  // from this list (each hit becomes a card), so search hits that aren't in
  // the loaded record set still surface. `null` means no API search is
  // active (idle or upstream failed → falls back to client-side substring
  // filter on loaded records).
  type CatalogSearchResultRecord = {
    assetId: string;
    name: string;
    description: string;
  };
  const [catalogSearchResults, setCatalogSearchResults] = useState<
    CatalogSearchResultRecord[] | null
  >(null);

  const [searchQuery, setSearchQuery] = useState('');
  // The catalog-search API and the on-screen filter only update when the
  // user explicitly submits (Enter key) or clears the input. This keeps the
  // upstream service from being hit on every keystroke.
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('latest');
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const sortDropdownRef = useRef<HTMLDivElement | null>(null);

  type FilterSectionKey = 'selectType' | 'businessAreas' | 'systems' | 'capabilities' | 'skills' | 'tools';
  const [openSection, setOpenSection] = useState<FilterSectionKey | null>('selectType');
  const toggleSection = (key: FilterSectionKey) =>
    setOpenSection((prev) => (prev === key ? null : key));

  const [selectedTypes, setSelectedTypes] = useState<string[]>(() => {
    if (Array.isArray(locationState?.selectedTypes) && locationState.selectedTypes.length > 0) {
      return locationState.selectedTypes;
    }
    return ['all'];
  });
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

  // Pull MCP catalog rows from the marketplace GraphQL `FetchMCPs` query via
  // the BFF proxy, but route through `useMarketplaceMcpsStore` so the
  // result is cached (5 min TTL) and in-flight calls are de-duplicated.
  // This prevents `/v1/marketplace/fetch-mcps` from re-firing every time
  // the user opens a Detail page and clicks Back, and also collapses
  // React 18 StrictMode's dev-mode double-invoke into a single request.
  useEffect(() => {
    void fetchMcps(async () => {
      const response: FetchMcpsResponse = await fetchMarketplaceMcps({ lang: 'en-English' });
      if (response.errors && response.errors.length > 0) {
        const message =
          response.errors.map((err) => err.message ?? 'GraphQL error').join('; ') ||
          'GraphQL errors returned';
        throw new Error(message);
      }
      const fetchResult = response.data?.fetchMCPs;
      const records = extractMcpRecords(response);
      return {
        records,
        meta: {
          totalCount: fetchResult?.totalCount ?? records.length,
          statusMessage: fetchResult?.statusMessage ?? 'OK',
        },
      };
    });
  }, [fetchMcps, fetchMarketplaceMcps]);

  // Drive /v1/marketplace/search-catalog from the *submitted* search query
  // only (the user pressing Enter — see `handleSearchKeyDown` below — or
  // clearing the input). The response's `searchResult[].name` values become
  // a positive filter that's intersected with already-loaded records
  // (regular agents + MCP servers) when rendering. Empty submitted query
  // clears the API filter entirely so the catalog reverts to showing
  // everything.
  useEffect(() => {
    const trimmed = submittedSearchQuery.trim();

    if (trimmed.length === 0) {
      setCatalogSearchStatus({ phase: 'idle' });
      setCatalogSearchResults(null);
      return;
    }

    let cancelled = false;
    setCatalogSearchStatus({ phase: 'loading', query: trimmed });

    searchMarketplaceCatalog(trimmed)
      .then((response: CatalogSearchResponse) => {
        if (cancelled) return;

        if (response.errors && response.errors.length > 0) {
          const message =
            response.errors.map((err) => err.message ?? 'GraphQL error').join('; ') ||
            'GraphQL errors returned';
          // Fall back to client-side substring filter when the upstream
          // call fails so the search box still feels responsive.
          setCatalogSearchResults(null);
          setCatalogSearchStatus({ phase: 'error', query: trimmed, message });
          return;
        }

        const items = response.data?.catalogSearch?.searchResult ?? [];
        // Upstream `catalogSearch` is a semantic search and returns
        // conceptually-related hits (e.g. searching "error" surfaces "fault",
        // "problem", "outage" agents). Narrow it to results whose name or
        // description actually contains the typed query as a case-insensitive
        // substring, so the UI only shows literal keyword matches.
        const needle = trimmed.toLowerCase();
        const results: CatalogSearchResultRecord[] = items
          .map((item) => ({
            assetId: typeof item.assetId === 'string' ? item.assetId.trim() : '',
            name: typeof item.name === 'string' ? item.name.trim() : '',
            description: typeof item.description === 'string' ? item.description.trim() : '',
          }))
          .filter((item) => item.name.length > 0)
          .filter((item) => {
            const haystack = `${item.name} ${item.description}`.toLowerCase();
            return haystack.includes(needle);
          });
        setCatalogSearchResults(results);
        setCatalogSearchStatus({
          phase: 'success',
          query: trimmed,
          resultCount: results.length,
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof Error ? error.message : 'Failed to call search-catalog';
        setCatalogSearchResults(null);
        setCatalogSearchStatus({ phase: 'error', query: trimmed, message });
      });

    return () => {
      cancelled = true;
    };
  }, [submittedSearchQuery, searchMarketplaceCatalog]);

  // If the user empties the input, immediately reset the submitted query so
  // they don't have to press Enter again to clear the previous search.
  useEffect(() => {
    if (searchQuery.trim().length === 0 && submittedSearchQuery.length > 0) {
      setSubmittedSearchQuery('');
    }
  }, [searchQuery, submittedSearchQuery]);

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    setSubmittedSearchQuery(searchQuery.trim());
  };

  const marketplaceAgents = useMemo(
    () => toMarketplaceCardAgents(marketplaceAgentsData),
    [marketplaceAgentsData],
  );

  const mcpServerAgents = useMemo(
    () => toMarketplaceCardAgents(mcpServerRecords),
    [mcpServerRecords],
  );

  const businessAreaOptions = useMemo(() => {
    // Include categories from both regular AI agents and MCP server records
    // so the dropdown still offers (for example) "Reinvention" or
    // "Engineering" when the only records carrying those categories are MCPs.
    const categories = Array.from(
      new Set([
        ...marketplaceAgents.map((agent) => agent.category),
        ...mcpServerAgents.map((agent) => agent.category),
      ]),
    ).sort((left, right) => left.localeCompare(right));
    return ['all', ...categories];
  }, [marketplaceAgents, mcpServerAgents]);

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

  // The active filter follows the submitted query (Enter / cleared input),
  // not the raw `searchQuery`, so typing alone doesn't change the result
  // set or trigger upstream search-catalog calls.
  const normalizedQuery = submittedSearchQuery.trim().toLowerCase();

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
    const typeFilters = selectedTypes.filter((value) => value !== 'all');
    const isMcpSelected = typeFilters.includes('mcp');

    // Base list. The local catalog only renders client-side records when no
    // search has been submitted. As soon as the user submits a query the UI
    // waits for /v1/marketplace/search-catalog to respond and renders
    // strictly from the API result (so we don't show stale/partial
    // substring matches while the request is in flight). While the request
    // is loading or has errored, the list is empty.
    let list: MarketplaceCardAgent[];

    if (normalizedQuery) {
      if (catalogSearchResults) {
        // Build a lookup of loaded records (regular + MCP) by lowercased
        // name, so each API hit can be upgraded to a full-featured card
        // when we already have the rich record in memory.
        const recordsByName = new Map<string, MarketplaceAgentRecord>();
        for (const record of marketplaceAgentsData) {
          const key = (record.agentName ?? '').trim().toLowerCase();
          if (key) recordsByName.set(key, record);
        }
        for (const record of mcpServerRecords) {
          const key = (record.agentName ?? '').trim().toLowerCase();
          if (key) recordsByName.set(key, record);
        }

        const enrichedRecords: MarketplaceAgentRecord[] = catalogSearchResults.map((result) => {
          const matched = recordsByName.get(result.name.toLowerCase());
          if (matched) {
            return matched;
          }
          // Minimal record built from just `assetId` + `name` + `description`
          // for items the regular agents/MCP APIs haven't loaded into memory.
          // The `assetId` prefix carries the type signal (`mcp_…` vs `agent_…`).
          const isMcpAsset = result.assetId.toLowerCase().startsWith('mcp_');
          return {
            agentName: result.name,
            shortDescription: result.description,
            description: result.description,
            catalogPolicies: {},
            type: isMcpAsset ? 'mcp_server' : '',
            tag: isMcpAsset ? ['mcp'] : [],
          };
        });
        list = toMarketplaceCardAgents(enrichedRecords);
      } else {
        // Query has been submitted but the API call is loading or failed —
        // do NOT fall back to a client-side substring filter (that would
        // appear to "filter" the catalog before the API responds).
        list = [];
      }
    } else {
      list = marketplaceAgents;
      if (isMcpSelected) {
        const isOnlyMcpSelected = typeFilters.length === 1 && typeFilters[0] === 'mcp';
        list = isOnlyMcpSelected ? mcpServerAgents : [...list, ...mcpServerAgents];
      }
    }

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

    const sorted = [...list];
    if (sortBy === 'rating') {
      sorted.sort((left, right) => right.ratingValue - left.ratingValue);
    } else if (sortBy === 'name') {
      sorted.sort((left, right) => left.name.localeCompare(right.name));
    } else {
      sorted.sort((left, right) => right.updatedAt - left.updatedAt);
    }

    return sorted;
  }, [marketplaceAgents, mcpServerAgents, marketplaceAgentsData, mcpServerRecords, normalizedQuery, catalogSearchResults, selectedBusinessAreas, selectedSkills, selectedSystems, selectedTools, selectedTypes, sortBy]);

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

      {/* Surface MCP load failures inline so users understand why MCP cards
          are missing when the "MCP Servers" filter is on. */}
      {mcpStoreError ? (
        <div className="mb-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
          Failed to load MCP servers: {mcpStoreError}
        </div>
      ) : null}
      {catalogSearchStatus.phase === 'error' ? (
        <div className="mb-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
          Search service unavailable for "{catalogSearchStatus.query}". ({catalogSearchStatus.message})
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
                onKeyDown={handleSearchKeyDown}
                placeholder="Search and press Enter"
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

          <p className="mb-3 text-sm text-text-secondary">
            {catalogSearchStatus.phase === 'loading'
              ? `Searching catalog for "${catalogSearchStatus.query}"…`
              : `Showing ${filteredAgents.length} results`}
          </p>

          {agentsError ? (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-6 text-sm text-text-secondary">
              {agentsError}
            </div>
          ) : agentsLoading && marketplaceAgentsData.length === 0 ? (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-6 text-sm text-text-secondary">
              Loading marketplace agents...
            </div>
          ) : catalogSearchStatus.phase === 'loading' ? (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-6 text-sm text-text-secondary">
              Fetching results...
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
                      onClick={() =>
                        navigate(`${ROUTE_PATHS.HOME}/marketplace/${agent.originalIndex}`, {
                          state: {
                            agentRecord: agent.sourceRecord,
                            selectedTypes,
                          },
                        })
                      }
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
