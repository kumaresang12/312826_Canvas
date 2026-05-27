import { useEffect, useMemo, useState, type FC } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { IoStar } from 'react-icons/io5';

import {
  useMarketplaceAgentsStore,
  type MarketplaceAgentRecord,
} from '../stores/marketplaceAgentsStore';
import { ROUTE_PATHS } from '../router/paths';
import botAgentIcon from '../icons/bot-agent.svg';
import leftArrowIcon from '../icons/left-arrow.svg';
import lockIcon from '../icons/lock.svg';
import vectorIcon from '../icons/Vector.svg';
import circleCheckIcon from '../icons/circle-check.svg';
import clockIcon from '../icons/clock-icon.svg';
import upArrowIcon from '../icons/up-arrow.svg';
import dollorIcon from '../icons/dollor.svg';
import growIcon from '../icons/grow.svg';
import clipboardMinusIcon from '../icons/clipboard-minus.svg';
import fileBadgeIcon from '../icons/file-badge.svg';
import chartLineIcon from '../icons/chart-line.svg';

type TabKey =
  | 'overview'
  | 'roi'
  | 'pricing'
  | 'technical'
  | 'compliance'
  | 'wiki'
  | 'techdocs';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'roi', label: 'ROI & Value' },
  { key: 'pricing', label: 'Pricing' },
  { key: 'technical', label: 'Versions' },
  { key: 'compliance', label: 'Compliance' },
  { key: 'wiki', label: 'Wiki' },
  { key: 'techdocs', label: 'Tech Docs' },
];

const KEY_CAPABILITIES = [
  {
    title: 'Efficiency Gain',
    description: 'Analyzes data to predict customer purchase patterns',
    icon: growIcon,
  },
  {
    title: 'Pattern Recognition',
    description: 'Analyzes data to identify recurring trends',
    icon: fileBadgeIcon,
  },
  {
    title: 'Report Generation',
    description: 'Generates reports with key metrics and insights',
    icon: clipboardMinusIcon,
  },
  {
    title: 'Real-Time Analysis',
    description: 'Provides real-time insights into customer actions',
    icon: chartLineIcon,
  },
];

type PricingDetails = {
  pricingModel?: string;
  basePrice?: string;
  pricePerRun?: string;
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

type ComplianceCheck = {
  name: string;
  status: string;
  version: string;
  lastAudit: string;
};

type CapabilityCard = {
  title: string;
  description: string;
  icon: string;
};

const asRecord = (value: unknown): Record<string, unknown> | undefined => {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
};

const getStringField = (
  obj: Record<string, unknown> | undefined,
  keys: string[],
): string | undefined => {
  if (!obj) return undefined;
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value;
    }
  }
  return undefined;
};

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

const getAbout = (record: MarketplaceAgentRecord): string => {
  if (typeof record.about === 'string' && record.about.trim().length > 0) {
    return record.about.trim();
  }
  if (typeof record.description === 'string' && record.description.trim().length > 0) {
    return record.description.trim();
  }
  return getDescription(record);
};

const getRatingDisplay = (record: MarketplaceAgentRecord): string => {
  const recordData = record as Record<string, unknown>;
  const usage = asRecord(recordData.usage);
  const usageRating = usage?.rating;

  if (typeof usageRating === 'string' && usageRating.trim().length > 0) {
    return usageRating.trim();
  }
  if (typeof usageRating === 'number' && Number.isFinite(usageRating)) {
    return `${usageRating.toFixed(1)}/5.0`;
  }

  if (typeof record.rating === 'number' && Number.isFinite(record.rating)) {
    return `${record.rating.toFixed(1)}/5.0`;
  }
  const directRating = recordData.rating;
  if (typeof directRating === 'string' && directRating.trim().length > 0) {
    const normalized = directRating.trim();
    return normalized.includes('/') ? normalized : `${normalized}/5.0`;
  }

  return '';
};

const MarketplaceAgentDetails: FC = () => {
  const { agentIndex } = useParams<{ agentIndex: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const records = useMarketplaceAgentsStore((state) => state.records);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [showFullDescription, setShowFullDescription] = useState(false);

  const locationState = location.state as
    | {
        agentRecord?: MarketplaceAgentRecord;
        selectedTypes?: string[];
      }
    | undefined;

  const record = useMemo(() => {
    if (locationState?.agentRecord) {
      return locationState.agentRecord;
    }

    const index = Number(agentIndex);
    if (Number.isFinite(index) && index >= 0 && index < records.length) {
      return records[index];
    }
    return null;
  }, [agentIndex, locationState?.agentRecord, records]);

  if (!record) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <p className="text-sm text-text-secondary">Agent not found.</p>
      </div>
    );
  }

  const name = getAgentName(record);
  const category = getCategory(record);
  const _description = getDescription(record);
  const about = getAbout(record);

  // MCP server records come from /v1/marketplace/get-mcp-details and are stamped
  // by the extractor with `type: 'mcp_server'` + a `'mcp'` tag. The catalog
  // also routes "MCP Servers" filter through the same path. Use either
  // signal to drop tabs that don't make sense for MCPs (no ROI/Pricing/
  // Compliance data is published for those today).
  const isMcpRecord =
    (typeof record.type === 'string' && record.type.toLowerCase().includes('mcp')) ||
    (Array.isArray(record.tag) &&
      record.tag.some((value) => String(value).toLowerCase().includes('mcp')));

  const visibleTabs = useMemo(
    () =>
      isMcpRecord
        ? TABS.filter((tab) => tab.key !== 'roi' && tab.key !== 'pricing' && tab.key !== 'compliance')
        : TABS,
    [isMcpRecord],
  );

  // If the user lands on a tab that was just hidden (e.g. coming back from an
  // MCP detail page after navigating from an AI agent), snap back to Overview.
  useEffect(() => {
    if (!visibleTabs.some((tab) => tab.key === activeTab)) {
      setActiveTab('overview');
    }
  }, [visibleTabs, activeTab]);
  const provider =
    typeof record.provider === 'string' && record.provider.trim().length > 0
      ? record.provider.trim()
      : 'Microsoft';
  const version =
    typeof record.version === 'string' && record.version.trim().length > 0
      ? record.version.trim()
      : 'v1.2';
  const ratingDisplay = getRatingDisplay(record);

  const integrationsRaw = Array.isArray(record.integrations)
    ? record.integrations
    : Array.isArray(record.integration)
      ? record.integration
      : ['Workday', 'HRMS', 'SPDC', 'Calendar Systems'];
  const integrations: string[] = integrationsRaw.map((item: unknown) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object' && 'name' in item) return String((item as { name: unknown }).name);
    return String(item);
  });

  // Use cases: pull straight from the record. No hardcoded sample fallback —
  // MCP server records (and others) that don't define use cases just render
  // an empty list.
  const useCasesRaw: unknown[] = Array.isArray(record.useCases)
    ? record.useCases
    : Array.isArray(record.usecases)
      ? record.usecases
      : [];
  const useCases: string[] = useCasesRaw
    .map((item: unknown) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object' && 'title' in item) {
        return String((item as { title: unknown }).title ?? '').trim();
      }
      if (item && typeof item === 'object' && 'description' in item) {
        return String((item as { description: unknown }).description ?? '').trim();
      }
      return '';
    })
    .filter((value): value is string => value.length > 0);

  // Key Capabilities should reflect the real `capabilities` field from the
  // record (MCP API returns string arrays like ["MCP Certified", "IT Verified",
  // "SOC 2"]). Fall through to use cases for legacy records that only define
  // those, then to nothing — no hardcoded mock capability strings.
  const capabilitiesRaw: unknown[] = Array.isArray(record.capabilities) && record.capabilities.length > 0
    ? record.capabilities
    : useCasesRaw;
  const keyCapabilities: CapabilityCard[] = capabilitiesRaw
    .map((item: unknown, index: number): CapabilityCard | null => {
      // Icons are purely decorative; cycle through the visual presets so each
      // card has a consistent look. This is presentation, not data.
      const iconFallback =
        KEY_CAPABILITIES[index % KEY_CAPABILITIES.length]?.icon ?? KEY_CAPABILITIES[0].icon;

      if (typeof item === 'string') {
        const title = item.trim();
        if (!title) return null;
        return { title, description: '', icon: iconFallback };
      }

      if (item && typeof item === 'object') {
        const capability = item as {
          title?: unknown;
          name?: unknown;
          description?: unknown;
          summary?: unknown;
          icon?: unknown;
        };
        const title =
          typeof capability.title === 'string' && capability.title.trim().length > 0
            ? capability.title.trim()
            : typeof capability.name === 'string' && capability.name.trim().length > 0
              ? capability.name.trim()
              : '';
        if (!title) return null;
        const description =
          typeof capability.description === 'string' && capability.description.trim().length > 0
            ? capability.description.trim()
            : typeof capability.summary === 'string' && capability.summary.trim().length > 0
              ? capability.summary.trim()
              : '';
        const icon =
          typeof capability.icon === 'string' && capability.icon.trim().length > 0
            ? capability.icon.trim()
            : iconFallback;
        return { title, description, icon };
      }

      return null;
    })
    .filter((card): card is CapabilityCard => card !== null);

  const pricing = record.roiAndValue?.pricing as PricingDetails | undefined;
  // No hardcoded pricing defaults — MCP records (and anything else without a
  // `roiAndValue.pricing` block) leave each field blank. The pricing tab JSX
  // hides cards/sections when their values are empty.
  const pricePerRun = pricing?.pricePerRun ?? '';
  const pricingModel = pricing?.pricingModel ?? '';
  const basePrice = pricing?.basePrice ?? '';
  const pricingPricePerRun = pricing?.pricePerRun ?? '';
  const estimatedMonthlyPrice = pricing?.estimatedMonthlyPrice ?? '';
  const pricingBenefitsLabel = pricing?.benefits?.label ?? '';
  const pricingBenefits = Array.isArray(pricing?.benefits?.value)
    ? pricing.benefits.value.filter(
        (item: string): item is string => typeof item === 'string' && item.trim().length > 0,
      )
    : [];
  const costBreakdown = pricing?.costBreakdown;
  const pricingBreakdownItems: Array<{
    label: string;
    value: string;
    percentage: number;
  }> = costBreakdown
    ? ([
        { label: 'Compute', value: costBreakdown.compute },
        { label: 'Api Calls', value: costBreakdown.apiCalls },
        { label: 'Storage', value: costBreakdown.storage },
        { label: 'Support', value: costBreakdown.support },
      ] as Array<{ label: string; value: string | undefined }>)
        .filter((item): item is { label: string; value: string } =>
          typeof item.value === 'string' && item.value.trim().length > 0,
        )
        .map((item) => {
          const numericValue = Number.parseInt(String(item.value).replace(/[^\d]/g, ''), 10);
          return {
            ...item,
            percentage: Number.isFinite(numericValue) ? Math.max(0, Math.min(100, numericValue)) : 0,
          };
        })
    : [];

  const pricingStatCards = [
    { label: 'Pricing Model', value: pricingModel },
    { label: 'Base Price', value: basePrice },
    { label: 'Per Run', value: pricingPricePerRun },
    { label: 'Est. Monthly Cost', value: estimatedMonthlyPrice },
  ].filter((item) => item.value.trim().length > 0);

  const hasPricingBenefits =
    pricingBenefitsLabel.trim().length > 0 || pricingBenefits.length > 0;
  const hasPricingDetails =
    pricingStatCards.length > 0 || hasPricingBenefits;
  const hasCostBreakdown = pricingBreakdownItems.length > 0;

  const roi = record.roiAndValue?.roi;
  // Show "N/A" when the source record (e.g. MCP servers from
  // /v1/marketplace/get-mcp-details) doesn't carry roi data — surface a clear
  // placeholder instead of a blank cell so users know the field exists but
  // no value was supplied by the upstream API.
  const NA_PLACEHOLDER = 'N/A';
  const valueOrNA = (value: string | undefined | null): string =>
    typeof value === 'string' && value.trim().length > 0 ? value : NA_PLACEHOLDER;

  const monthlySavings = valueOrNA(roi?.monthlyCostSaved);
  const hoursSavedRaw = roi?.hoursSavedPerMonth;
  const hasHoursSaved =
    typeof hoursSavedRaw === 'string' && hoursSavedRaw.trim().length > 0;
  const hoursSaved = hasHoursSaved ? hoursSavedRaw.trim() : NA_PLACEHOLDER;
  const errorReduction = valueOrNA(roi?.errorReduction);
  const paybackPeriod = valueOrNA(roi?.paybackPeriod);
  const adoptionRate = valueOrNA(roi?.adoptionRate);
  // Reuse the same rating that the header shows so MCP servers — which
  // expose only `usage.rating` — still surface a satisfaction number;
  // when neither rating nor roi.satisfaction is available, fall back to N/A.
  const satisfaction = valueOrNA(roi?.satisfaction ?? ratingDisplay);
  const roiImpactSummary = roi?.roiImpactSummary ?? '';

  const descriptionText = about.length > 200 && !showFullDescription
    ? `${about.slice(0, 200)}...`
    : about;

  const recordData = record as Record<string, unknown>;
  const releaseDateRaw =
    (typeof recordData.lastUpdated === 'string' ? recordData.lastUpdated : undefined) ??
    (typeof record.updatedAt === 'string' ? record.updatedAt : undefined) ??
    (typeof record.updated_at === 'string' ? record.updated_at : undefined) ??
    '';
  const releaseDate =
    releaseDateRaw && Number.isFinite(Date.parse(releaseDateRaw))
      ? new Date(releaseDateRaw).toISOString().slice(0, 10)
      : 'N/A';
  const versionValue = version.startsWith('v') ? version.slice(1) : version;
  const versionAuthor =
    typeof recordData.publisher === 'string' && recordData.publisher.trim().length > 0
      ? recordData.publisher.trim()
      : provider;
  const versionChanges =
    typeof record.shortDescription === 'string' && record.shortDescription.trim().length > 0
      ? record.shortDescription.trim()
      : about;
  const validations = asRecord(recordData.validations);
  const complianceChecks = Array.isArray(validations?.complianceChecks)
    ? validations.complianceChecks
        .map((item): ComplianceCheck | null => {
          const complianceCheck = asRecord(item);
          if (!complianceCheck) {
            return null;
          }

          const name = getStringField(complianceCheck, ['name']) ?? 'N/A';
          const status = getStringField(complianceCheck, ['status']) ?? 'n/a';
          const version = getStringField(complianceCheck, ['version']) ?? 'N/A';
          const lastAuditRaw = getStringField(complianceCheck, ['last_audit', 'lastAudit']) ?? 'N/A';
          const lastAudit =
            lastAuditRaw !== 'N/A' && Number.isFinite(Date.parse(lastAuditRaw))
              ? new Date(lastAuditRaw).toISOString().slice(0, 10)
              : lastAuditRaw;

          return { name, status, version, lastAudit };
        })
        .filter((item): item is ComplianceCheck => item !== null)
    : [];
  const compliancePassedCount = complianceChecks.filter(
    (item) => item.status.trim().toLowerCase() === 'passed',
  ).length;
  const complianceWarningCount = complianceChecks.filter((item) => {
    const normalizedStatus = item.status.trim().toLowerCase();
    return normalizedStatus === 'warning' || normalizedStatus === 'warnings';
  }).length;
  const complianceNaCount = complianceChecks.filter((item) => {
    const normalizedStatus = item.status.trim().toLowerCase();
    return normalizedStatus === 'n/a' || normalizedStatus === 'na' || normalizedStatus === 'not applicable';
  }).length;

  return (
    <div className="h-full w-full flex flex-col overflow-hidden p-3 sm:p-4 lg:p-6">
      {/* Header — sits outside the white card */}
      <div className="mb-1 flex items-center gap-2">
        <button
          type="button"
          onClick={() =>
            navigate(`${ROUTE_PATHS.HOME}/marketplace`, {
              state: {
                selectedTypes:
                  Array.isArray(locationState?.selectedTypes) &&
                  locationState.selectedTypes.length > 0
                    ? locationState.selectedTypes
                    : ['all'],
              },
            })
          }
          className="inline-flex items-center gap-1 text-sm text-text-secondary hover:text-text-primary"
        >
          <img src={leftArrowIcon} alt="" aria-hidden="true" className="h-6 w-6 dark:invert" />
        </button>
        <h1 className="text-[28px] font-normal leading-5 text-text-primary">Agent Details</h1>
      </div>
      <div className="h-0.5 w-full rounded bg-gradient-to-r from-teal-400 via-amber-300 to-orange-400 mb-4 mt-2" />

      {/* White card containing all agent content */}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-border-default bg-white dark:bg-bg-elevated p-4 sm:p-6 lg:p-8">

      {/* Agent Info Section */}
      <div className="mb-6 flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex-1">
          <div className="flex items-start gap-4">
            <div className="flex h-[45px] w-[45px] shrink-0 items-center justify-center rounded-lg bg-bg-muted">
              <img src={botAgentIcon} alt="" aria-hidden="true" className="h-6 w-6 dark:invert" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="-mt-1 text-2xl font-normal leading-tight text-text-primary">{name}</h2>
              <p className="mt-1 text-base leading-8 tracking-tight text-text-secondary">
                {descriptionText}
                {about.length > 200 && (
                  <button
                    type="button"
                    onClick={() => setShowFullDescription((v) => !v)}
                    className="ml-1 text-base font-medium text-[#1A2558] dark:text-[#60A5FA]"
                  >
                    {showFullDescription ? 'see less' : 'see more'}
                  </button>
                )}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <span className="inline-flex rounded-sm bg-bg-muted px-2 py-1 text-base font-normal text-text-primary">
                  {category}
                </span>
                <span className="inline-flex items-center gap-1">
                  <IoStar className="h-4 w-4 text-[#F4C54A]" aria-hidden="true" />
                  <span className="text-base font-normal text-text-primary">{ratingDisplay}</span>
                </span>
                <span className="text-base font-normal text-text-primary">{provider} · {version.startsWith('v') ? version : `v${version}`}</span>
                <span className="inline-flex items-center gap-1 text-base font-normal text-[#1E8E6A]">
                  <img src={circleCheckIcon} alt="" aria-hidden="true" className="h-4 w-4" />
                  Verified
                </span>
                <span className="inline-flex items-center gap-1 text-base font-normal text-[#1E8E6A]">
                  <img src={lockIcon} alt="" aria-hidden="true" className="h-4 w-4" />
                  Secured
                </span>
                <span className="inline-flex items-center gap-1 text-base font-normal text-[#1E8E6A]">
                  <img src={vectorIcon} alt="" aria-hidden="true" className="h-4 w-4" />
                  NHSE Compliant
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Pricing & Run */}
        <div className="flex shrink-0 flex-col items-end gap-3">
          {pricePerRun ? (
            <div className="flex items-baseline gap-2 text-right">
              <span className="text-base font-semibold text-text-primary">Per Run</span>
              <span className="text-[32px] font-bold text-text-primary">{pricePerRun}</span>
            </div>
          ) : null}
          {estimatedMonthlyPrice ? (
            <p className="text-text-secondary text-base font-normal font-['Inter'] leading-8 tracking-tight">
              Estimated monthly cost{' '}
              <span className="font-semibold text-text-primary">{estimatedMonthlyPrice}</span>
            </p>
          ) : null}
          <button
            type="button"
            className="mt-3 inline-flex h-11 w-36 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-teal-400 to-orange-400 px-4 py-3"
          >
            <span className="text-base font-medium font-['Inter'] text-white">Run Agent</span>
            <span className="text-white text-base font-medium">{'>'}</span>
          </button>
        </div>
      </div>

      {/* Divider */}
      <div className="my-6 h-px w-full bg-border-default"></div>

      {/* Tabs + Content with Sidebar */}
      <div className="flex flex-col gap-8 lg:flex-row">
        {/* Main Content (Tabs + Tab Body) */}
        <div className="min-w-0 flex-1">
          {/* Tabs */}
          <div className="mb-6 border-b border-border-light">
            <nav className="flex gap-6 overflow-x-auto" aria-label="Agent detail tabs">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative whitespace-nowrap border-b-2 pb-3 text-sm font-normal transition-colors ${
                    activeTab === tab.key
                      ? 'border-transparent text-base font-medium text-text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {activeTab === tab.key && (
                    <div className="absolute left-0 bottom-0 h-[3px] w-full rounded-full bg-teal-400" />
                  )}
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {activeTab === 'overview' && (
            <div>
              {/* Description */}
              <p className="mb-6 text-base leading-6 tracking-tight text-text-secondary">
                {about}
              </p>

              {/* Key Capabilities */}
              {keyCapabilities.length > 0 && (
                <>
                  <h3 className="mb-4 text-base font-medium leading-8 tracking-tight text-text-primary">
                    Key Capabilities
                  </h3>
                  <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {keyCapabilities.map((cap) => {
                      return (
                        <div
                          key={cap.title}
                          className="rounded-2xl border border-border-default bg-white/80 dark:bg-bg-muted p-5"
                        >
                          <div className="flex items-start gap-4">
                            <img src={cap.icon} alt="" className="mt-1 h-5 w-5 shrink-0 dark:invert" />
                            <div>
                              <p className="text-base font-normal font-['Inter'] leading-7 text-text-primary">
                                {cap.title}
                              </p>
                              {cap.description ? (
                                <p className="mt-1 text-base font-normal font-['Inter'] leading-5 text-text-secondary">
                                  {cap.description}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="self-stretch justify-start text-zinc-800 text-base font-medium font-['Inter'] leading-8 tracking-tight">
                Preview
              </div>
              <div className="mb-8 text-left text-[14px] font-normal font-['Inter'] leading-[21px] text-[var(--text-Tertiary-text-colour,#74777A)]">
                No Preview
              </div>

              {/* Example Use Cases */}
              {useCases.length > 0 && (
                <>
                  <h3 className="mb-4 text-base font-medium leading-8 tracking-tight text-text-primary">
                    Example Use Cases
                  </h3>
                  <ul className="list-disc space-y-2 pl-5 text-base text-text-primary">
                    {useCases.map((useCase, idx) => (
                      <li key={idx}>{useCase}</li>
                    ))}
                  </ul>
                </>
              )}
              <div className="mt-6 w-full border-t border-border-default" />
            </div>
          )}

          {activeTab === 'roi' && (
            <div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-3xl border border-border-default bg-white dark:bg-bg-muted p-5">
                  <img src={dollorIcon} alt="" aria-hidden="true" className="h-6 w-6 dark:invert" />
                  <p className="mt-5 justify-center text-lg font-semibold font-['Inter'] text-text-primary">{monthlySavings}</p>
                  <p className="mt-2 self-stretch justify-center text-sm font-normal font-['Inter'] leading-5 text-text-secondary">Monthly Savings</p>
                </div>

                <div className="rounded-3xl border border-border-default bg-white dark:bg-bg-muted p-5">
                  <img src={clockIcon} alt="" aria-hidden="true" className="h-6 w-6 dark:invert" />
                  <p className="mt-5 justify-center text-lg font-semibold font-['Inter'] text-text-primary">{hoursSaved}</p>
                  <p className="mt-2 self-stretch justify-center text-sm font-normal font-['Inter'] leading-5 text-text-secondary">Hours Saved/Month</p>
                </div>

                <div className="rounded-3xl border border-border-default bg-white dark:bg-bg-muted p-5">
                  <img src={upArrowIcon} alt="" aria-hidden="true" className="h-6 w-6 dark:invert" />
                  <p className="mt-5 justify-center text-lg font-semibold font-['Inter'] text-text-primary">{errorReduction}</p>
                  <p className="mt-2 self-stretch justify-center text-sm font-normal font-['Inter'] leading-5 text-text-secondary">Error Reduction</p>
                </div>

                <div className="rounded-3xl border border-border-default bg-white dark:bg-bg-muted p-5">
                  <img src={vectorIcon} alt="" aria-hidden="true" className="h-6 w-6 dark:invert" />
                  <p className="mt-5 justify-center text-lg font-semibold font-['Inter'] text-text-primary">{paybackPeriod}</p>
                  <p className="mt-2 self-stretch justify-center text-sm font-normal font-['Inter'] leading-5 text-text-secondary">Payback Period</p>
                </div>

                <div className="rounded-3xl border border-border-default bg-white dark:bg-bg-muted p-5">
                  <img src={circleCheckIcon} alt="" aria-hidden="true" className="h-6 w-6 dark:invert" />
                  <p className="mt-5 justify-center text-lg font-semibold font-['Inter'] text-text-primary">{adoptionRate}</p>
                  <p className="mt-2 self-stretch justify-center text-sm font-normal font-['Inter'] leading-5 text-text-secondary">Adoption Rate</p>
                </div>

                <div className="rounded-3xl border border-border-default bg-white dark:bg-bg-muted p-5">
                  <IoStar className="h-6 w-6 text-[#F59E0B]" aria-hidden="true" />
                  <p className="mt-5 justify-center text-lg font-semibold font-['Inter'] text-text-primary">{satisfaction}</p>
                  <p className="mt-2 self-stretch justify-center text-sm font-normal font-['Inter'] leading-5 text-text-secondary">Satisfaction</p>
                </div>
              </div>

              {roiImpactSummary && (
                <div className="mt-6 rounded-3xl border border-border-default bg-white dark:bg-bg-muted p-6">
                  <h3 className="text-base font-semibold text-text-primary">ROI Impact Summary</h3>
                  <p className="mt-3 text-sm leading-6 text-text-secondary">{roiImpactSummary}</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'pricing' && (
            hasPricingDetails || hasCostBreakdown ? (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
                {hasPricingDetails && (
                  <div className="rounded-[28px] border border-border-default bg-white dark:bg-bg-muted p-6">
                    <h3 className="text-[20px] font-medium text-text-primary">Pricing Model</h3>

                    {pricingStatCards.length > 0 && (
                      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                        {pricingStatCards.map((card) => (
                          <div
                            key={card.label}
                            className="rounded-3xl border border-border-default bg-white dark:bg-bg-elevated p-5"
                          >
                            <p className="text-sm font-normal font-['Inter'] leading-5 text-text-secondary">
                              {card.label}
                            </p>
                            <p className="mt-2 text-[18px] font-semibold font-['Inter'] text-text-primary">
                              {card.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {hasPricingBenefits && (
                      <div className="mt-6 rounded-3xl border border-[#45C3D1] bg-[#EEF8F8] p-5 dark:border-[#45C3D1] dark:bg-[#103237]">
                        {pricingBenefitsLabel ? (
                          <div className="flex items-center gap-3">
                            <img
                              src={fileBadgeIcon}
                              alt=""
                              aria-hidden="true"
                              className="h-5 w-5 dark:invert"
                            />
                            <p className="text-[18px] font-medium text-text-primary">
                              {pricingBenefitsLabel}
                            </p>
                          </div>
                        ) : null}

                        {pricingBenefits.length > 0 && (
                          <div
                            className={`${pricingBenefitsLabel ? 'mt-5' : ''} grid grid-cols-1 gap-3 md:grid-cols-2`}
                          >
                            {pricingBenefits.map((benefit: string) => (
                              <div key={benefit} className="flex items-center gap-3">
                                <img
                                  src={circleCheckIcon}
                                  alt=""
                                  aria-hidden="true"
                                  className="h-4 w-4"
                                />
                                <span className="text-base font-normal text-text-primary">
                                  {benefit}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {hasCostBreakdown && (
                  <div className="rounded-[28px] border border-border-default bg-white dark:bg-bg-muted p-6">
                    <h3 className="text-[20px] font-medium text-text-primary">Cost Breakdown</h3>

                    <div className="mt-6 space-y-5">
                      {pricingBreakdownItems.map((item) => (
                        <div key={item.label}>
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="text-sm font-normal font-['Inter'] leading-5 text-text-secondary">
                              {item.label}
                            </span>
                            <span className="text-sm font-normal font-['Inter'] leading-5 text-text-primary">
                              {item.value}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#E6ECEF] dark:bg-[#2A3137]">
                            <div
                              className="h-2 rounded-full bg-[#45C3D1]"
                              style={{ width: `${item.percentage}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm font-normal text-text-secondary">
                No pricing information available.
              </p>
            )
          )}

          {activeTab === 'technical' && (
            <div className="rounded-3xl border border-border-default bg-white dark:bg-bg-muted overflow-hidden">
              <div className="px-6 py-5">
                <h3 className="text-2xl font-normal font-['Inter'] leading-5 text-indigo-950 dark:text-text-primary">Version History</h3>
                <p className="mt-2 text-[16px] font-normal font-['Inter'] leading-5 text-text-secondary">All releases for {name}</p>
              </div>

              <div className="grid grid-cols-[1.1fr_1.2fr_1.5fr_3.6fr_2fr] gap-4 border-t border-border-default px-6 py-4 text-sm font-medium font-['Inter'] leading-5 text-text-secondary">
                <div>Version</div>
                <div>Status</div>
                <div>Release Date</div>
                <div>Changes</div>
                <div>Author</div>
              </div>

              <div className="grid grid-cols-[1.1fr_1.2fr_1.5fr_3.6fr_2fr] gap-4 border-t border-border-default px-6 py-5 items-center text-[16px] font-normal font-['Inter'] leading-6 text-text-primary">
                <div className="font-normal">{versionValue}</div>
                <div>
                  <span className="inline-flex items-center rounded-full bg-[#45C3D1] px-3 py-1 text-xs font-semibold font-['Inter'] leading-none text-white">Current</span>
                </div>
                <div>{releaseDate}</div>
                <div className="truncate">{versionChanges && ''}</div>
                <div className="truncate text-text-secondary">{versionAuthor}</div>
              </div>
            </div>
          )}

          {activeTab === 'compliance' && (
            <div className="space-y-7">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-[24px] border border-border-default bg-white px-6 py-7 text-center dark:bg-bg-muted">
                  <p className="text-[34px] font-normal font-['Inter'] leading-none text-[#34B26F]">
                    {compliancePassedCount}
                  </p>
                  <p className="mt-3 text-[16px] font-normal font-['Inter'] leading-5 text-[#9AA3B2] dark:text-text-secondary">
                    Passed
                  </p>
                </div>

                <div className="rounded-[24px] border border-border-default bg-white px-6 py-7 text-center dark:bg-bg-muted">
                  <p className="text-[34px] font-normal font-['Inter'] leading-none text-[#E69A10]">
                    {complianceWarningCount}
                  </p>
                  <p className="mt-3 text-[16px] font-normal font-['Inter'] leading-5 text-[#9AA3B2] dark:text-text-secondary">
                    Warnings
                  </p>
                </div>

                <div className="rounded-[24px] border border-border-default bg-white px-6 py-7 text-center dark:bg-bg-muted">
                  <p className="text-[34px] font-normal font-['Inter'] leading-none text-[#9AA3B2] dark:text-text-secondary">
                    {complianceNaCount}
                  </p>
                  <p className="mt-3 text-[16px] font-normal font-['Inter'] leading-5 text-[#9AA3B2] dark:text-text-secondary">
                    N/A
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-[24px] border border-border-default bg-white dark:bg-bg-muted">
                <div className="grid grid-cols-[2.2fr_1.3fr_1.8fr_1.3fr] gap-6 border-b border-border-default px-7 py-5 text-[16px] font-medium font-['Inter'] leading-5 text-[#9AA3B2] dark:text-text-secondary">
                  <div>Check</div>
                  <div>Status</div>
                  <div>Standard/Version</div>
                  <div>Last Audit</div>
                </div>

                {complianceChecks.length > 0 ? (
                  complianceChecks.map((item) => {
                    const normalizedStatus = item.status.trim().toLowerCase();
                    const statusLabel =
                      normalizedStatus === 'n/a' || normalizedStatus === 'na'
                        ? 'N/A'
                        : item.status.charAt(0).toUpperCase() + item.status.slice(1);
                    const statusClassName =
                      normalizedStatus === 'passed'
                        ? 'bg-[#E8F8F0] text-[#22835B] dark:bg-[#163327] dark:text-[#7EDAA8]'
                        : normalizedStatus === 'warning' || normalizedStatus === 'warnings'
                          ? 'bg-[#FFF4DF] text-[#B77912] dark:bg-[#3A2A11] dark:text-[#F1C46A]'
                          : 'bg-[#EFF1F4] text-[#7C8798] dark:bg-[#2A3137] dark:text-[#C7CED9]';

                    return (
                      <div
                        key={`${item.name}-${item.version}-${item.lastAudit}`}
                        className="grid grid-cols-[2.2fr_1.3fr_1.8fr_1.3fr] gap-6 px-7 py-5 text-[16px] font-normal font-['Inter'] leading-6 text-text-primary"
                      >
                        <div className="truncate">{item.name}</div>
                        <div>
                          <span className={`inline-flex items-center rounded-full px-3 py-1 text-[14px] font-medium font-['Inter'] leading-5 ${statusClassName}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div>{item.version}</div>
                        <div className="text-[#9AA3B2] dark:text-text-secondary">{item.lastAudit}</div>
                      </div>
                    );
                  })
                ) : (
                  <div className="px-7 py-6 text-[16px] font-normal font-['Inter'] leading-6 text-text-secondary">
                    No compliance checks available.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab !== 'overview' && activeTab !== 'roi' && activeTab !== 'pricing' && activeTab !== 'technical' && activeTab !== 'compliance' && (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-muted p-6 text-sm text-text-secondary">
              Content for {visibleTabs.find((t) => t.key === activeTab)?.label} coming soon.
            </div>
          )}
        </div>

        {/* Vertical Divider */}
        {activeTab === 'overview' && (
          <div className="hidden lg:block w-px bg-border-default self-stretch"></div>
        )}

        {/* Sidebar */}
        {activeTab === 'overview' && (
        <aside className="w-full shrink-0 lg:w-72">
          {/* ROI Summary & Integrations */}
          <div className="">
            <h4 className="mb-4 text-base font-semibold font-['Inter'] leading-8 tracking-tight text-text-primary">ROI Summary</h4>

            {/* Monthly Savings */}
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                <img src={clockIcon} alt="" className="h-5 w-5 dark:invert" />
                <span className="text-text-secondary text-sm font-normal font-['Inter'] leading-8 tracking-tight">Monthly Savings</span>
              </div>
              <span className="text-sm font-semibold font-['Inter'] leading-8 tracking-tight text-[var(--text-Success-text,#4C8443)]">{monthlySavings}</span>
            </div>
            <div className="h-px w-full bg-border-light"></div>

            {/* Hours Saved */}
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                <img src={clockIcon} alt="" className="h-5 w-5 dark:invert" />
                <span className="text-text-secondary text-sm font-normal font-['Inter'] leading-8 tracking-tight">Hours Saved</span>
              </div>
              <span className="text-sm font-['Inter'] leading-8 tracking-tight">
                {hasHoursSaved ? (
                  <>
                    <span className="text-text-primary font-semibold">{hoursSaved} </span>
                    <span className="text-text-primary font-normal">hrs/month</span>
                  </>
                ) : (
                  <span className="text-text-primary font-semibold">{hoursSaved}</span>
                )}
              </span>
            </div>
            <div className="h-px w-full bg-border-light"></div>

            {/* Error Reduction */}
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                <img src={upArrowIcon} alt="" className="h-5 w-5 dark:invert" />
                <span className="text-text-secondary text-sm font-normal font-['Inter'] leading-8 tracking-tight">Error Reduction</span>
              </div>
              <span className="text-text-primary text-sm font-semibold font-['Inter'] leading-8 tracking-tight">{errorReduction}</span>
            </div>
            <div className="h-px w-full bg-border-light"></div>

            {/* Payback Period */}
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                <img src={dollorIcon} alt="" className="h-5 w-5 dark:invert" />
                <span className="text-text-secondary text-sm font-normal font-['Inter'] leading-8 tracking-tight">Payback Period</span>
              </div>
              <span className="text-text-primary text-sm font-semibold font-['Inter'] leading-8 tracking-tight">{paybackPeriod}</span>
            </div>
            <div className="h-px w-full bg-border-light"></div>

            {/* Adoption Rate */}
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                <img src={clockIcon} alt="" className="h-5 w-5 dark:invert" />
                <span className="text-text-secondary text-sm font-normal font-['Inter'] leading-8 tracking-tight">Adoption Rate</span>
              </div>
              <span className="text-text-primary text-sm font-semibold font-['Inter'] leading-8 tracking-tight">{adoptionRate}</span>
            </div>

            {/* Integrations */}
            <h4 className="mt-6 mb-3 text-base font-semibold font-['Inter'] leading-8 tracking-tight text-text-primary">Integrations</h4>
            <div className="flex flex-wrap gap-2">
              {integrations.map((integration) => (
                <span
                  key={integration}
                  className="inline-flex items-center rounded-full bg-bg-muted px-4 py-2 text-sm font-normal font-['Inter'] leading-4 text-text-secondary border border-border-default"
                >
                  {integration}
                </span>
              ))}
            </div>
          </div>
        </aside>
        )}
      </div>
      </div>
    </div>
  );
};

export default MarketplaceAgentDetails;
