import { useMemo, useState, type FC } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { IoStar } from 'react-icons/io5';

import {
  useMarketplaceAgentsStore,
  type MarketplaceAgentRecord,
} from '../stores/marketplaceAgentsStore';
import { API_BASE_URL } from '../api/auth-fetch';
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
  { key: 'technical', label: 'Technical' },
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

type PreviewItem = {
  src: string;
  type: 'video' | 'image';
  poster?: string;
};

const toMarketplacePreviewUrl = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return trimmed;

  const s3Match = /^s3:\/\/([^/]+)\/(.+)$/i.exec(trimmed);
  if (s3Match) {
    const bucket = encodeURIComponent(s3Match[1]);
    const key = encodeURIComponent(s3Match[2]);
    return `${API_BASE_URL}/v1/marketplace/assets/preview-url?bucket_name=${bucket}&object_key=${key}&inline=true`;
  }

  return undefined;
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

const getStringArrayField = (
  obj: Record<string, unknown> | undefined,
  keys: string[],
): string[] => {
  if (!obj) return [];
  for (const key of keys) {
    const value = obj[key];
    if (Array.isArray(value)) {
      return value
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim());
    }
  }
  return [];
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

const MarketplaceAgentDetails: FC = () => {
  const { agentIndex } = useParams<{ agentIndex: string }>();
  const navigate = useNavigate();
  const records = useMarketplaceAgentsStore((state) => state.records);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [showFullDescription, setShowFullDescription] = useState(false);

  const record = useMemo(() => {
    const index = Number(agentIndex);
    if (Number.isFinite(index) && index >= 0 && index < records.length) {
      return records[index];
    }
    return null;
  }, [agentIndex, records]);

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
  const provider =
    typeof record.provider === 'string' && record.provider.trim().length > 0
      ? record.provider.trim()
      : 'Microsoft';
  const version =
    typeof record.version === 'string' && record.version.trim().length > 0
      ? record.version.trim()
      : 'v1.2';
  const rating =
    typeof record.rating === 'number'
      ? record.rating
      : typeof record.usage?.rating === 'number'
        ? record.usage.rating
        : 4;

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

  const capabilitiesRaw = Array.isArray(record.capabilities)
    ? record.capabilities
    : KEY_CAPABILITIES.map((c) => c.title);
  const _capabilities: string[] = capabilitiesRaw.map((item: unknown) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object' && 'title' in item) return String((item as { title: unknown }).title);
    return String(item);
  });

  const useCasesRaw = Array.isArray(record.useCases)
    ? record.useCases
    : Array.isArray(record.usecases)
      ? record.usecases
      : [
          'Customer segmentation for targeted marketing',
          'Invoice reconciliation and validation',
          'Automated compliance reporting',
        ];
  const useCases: string[] = useCasesRaw.map((item: unknown) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object' && 'title' in item) return String((item as { title: unknown }).title);
    if (item && typeof item === 'object' && 'description' in item) return String((item as { description: unknown }).description);
    return String(item);
  });

  const _performanceStats = Array.isArray(record.performanceStats)
    ? record.performanceStats
    : Array.isArray(record.performance_stats)
      ? record.performance_stats
      : [
          { label: 'Monthly Savings', value: '$5,000' },
          { label: 'Hours Saved', value: '200 hrs/month' },
          { label: 'Error Reduction', value: '60%' },
          { label: 'Payback Period', value: '1 month' },
          { label: 'Adoption Rate', value: '50%' },
        ];

  const pricePerRun = record.roiAndValue?.pricing?.pricePerRun ?? '$0.023';
  const estimatedMonthlyCost = record.roiAndValue?.pricing?.basePrice ?? '$3,340';

  const roi = record.roiAndValue?.roi;
  const monthlySavings = roi?.monthlyCostSaved ?? '$5,000';
  const hoursSaved = roi?.hoursSavedPerMonth ?? '200';
  const errorReduction = roi?.errorReduction ?? '60%';
  const paybackPeriod = roi?.paybackPeriod ?? '1 month';
  const adoptionRate = roi?.adoptionRate ?? '50%';

  const descriptionText = about.length > 200 && !showFullDescription
    ? `${about.slice(0, 200)}...`
    : about;

  const previewItems = useMemo<PreviewItem[]>(() => {
    // Pull from catalogPolicies.media first (support shape variations)
    const recordData = record as Record<string, unknown>;
    const catalogPoliciesValue = recordData.catalogPolicies;
    const parsedCatalogPolicies =
      typeof catalogPoliciesValue === 'string'
        ? (() => {
            try {
              const parsed = JSON.parse(catalogPoliciesValue) as unknown;
              return asRecord(parsed);
            } catch {
              return undefined;
            }
          })()
        : asRecord(catalogPoliciesValue);

    const media =
      asRecord(parsedCatalogPolicies?.media) ??
      asRecord(parsedCatalogPolicies?.Media) ??
      asRecord(recordData.media);

    if (media) {
      const items: PreviewItem[] = [];
      const demoVideo = getStringField(media, ['demoVideo', 'demo_video', 'video', 'videoUrl', 'video_url']);
      const coverImage = getStringField(media, ['coverImage', 'cover_image', 'thumbnail', 'poster']);
      const architecturalDiagram = getStringField(media, [
        'architecturalDiagram',
        'architectural_diagram',
        'architectureDiagram',
      ]);
      const galleryImages = getStringArrayField(media, ['galleryImages', 'gallery_images', 'images']);

      const resolvedDemoVideo = toMarketplacePreviewUrl(demoVideo);
      const resolvedCoverImage = toMarketplacePreviewUrl(coverImage);

      if (resolvedDemoVideo) {
        items.push({ src: resolvedDemoVideo, type: 'video', poster: resolvedCoverImage });
      }
      if (resolvedCoverImage) {
        items.push({ src: resolvedCoverImage, type: 'image' });
      }
      galleryImages.forEach((img) => {
        const resolvedImage = toMarketplacePreviewUrl(img);
        if (resolvedImage) {
          items.push({ src: resolvedImage, type: 'image' });
        }
      });
      const resolvedArchitecturalDiagram = toMarketplacePreviewUrl(architecturalDiagram);
      if (resolvedArchitecturalDiagram) {
        items.push({ src: resolvedArchitecturalDiagram, type: 'image' });
      }
      if (items.length > 0) return items.slice(0, 3);
    }

    // Fallback: look for generic preview fields
    const candidates = [
      recordData.previews,
      recordData.previewVideos,
      recordData.previewVideoUrls,
      recordData.videos,
      recordData.videoUrls,
      recordData.thumbnails,
      recordData.previewImages,
    ];

    const firstArray = candidates.find((candidate) => Array.isArray(candidate)) as unknown[] | undefined;
    if (!firstArray) {
      return [];
    }

    return firstArray
      .map((item): PreviewItem | null => {
        if (typeof item === 'string') {
          const resolvedSrc = toMarketplacePreviewUrl(item);
          if (!resolvedSrc) return null;
          const isVideo = /\.(mp4|webm|ogg)(\?|#|$)/i.test(resolvedSrc);
          return { src: resolvedSrc, type: isVideo ? 'video' : 'image' };
        }

        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const srcValue = obj.src ?? obj.url ?? obj.videoUrl ?? obj.imageUrl;
          const src = toMarketplacePreviewUrl(srcValue);
          if (!src) {
            return null;
          }

          const explicitType = obj.type;
          const inferredVideo = /\.(mp4|webm|ogg)(\?|#|$)/i.test(src);
          const type = explicitType === 'video' || inferredVideo ? 'video' : 'image';
          const posterValue = typeof obj.poster === 'string'
            ? obj.poster
            : typeof obj.thumbnail === 'string'
              ? obj.thumbnail
              : undefined;
          const poster = toMarketplacePreviewUrl(posterValue);

          return { src, type, poster };
        }

        return null;
      })
      .filter((item): item is PreviewItem => item !== null)
      .slice(0, 3);
  }, [record]);

  return (
    <div className="h-full w-full flex flex-col overflow-hidden p-3 sm:p-4 lg:p-6">
      {/* Header — sits outside the white card */}
      <div className="mb-1 flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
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
                  <span className="text-base font-normal text-text-primary">{rating.toFixed(1)}</span>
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
          <div className="flex items-baseline gap-2 text-right">
            <span className="text-base font-semibold text-text-primary">Per Run</span>
            <span className="text-[32px] font-bold text-text-primary">{pricePerRun}</span>
          </div>
          <p className="text-text-secondary text-base font-normal font-['Inter'] leading-8 tracking-tight">Estimated monthly cost <span className="font-semibold text-text-primary">{estimatedMonthlyCost}</span></p>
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
              {TABS.map((tab) => (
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
              <h3 className="mb-4 text-base font-medium leading-8 tracking-tight text-text-primary">
                Key Capabilities
              </h3>
              <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {KEY_CAPABILITIES.map((cap, _idx) => {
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
                          <p className="mt-1 text-base font-normal font-['Inter'] leading-5 text-text-secondary">
                            {cap.description}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Preview */}
              <h3 className="mb-4 text-base font-medium leading-8 tracking-tight text-text-primary">
                Preview
              </h3>
              <div className="mb-8 flex gap-4 overflow-x-auto">
                {(previewItems.length > 0 ? previewItems : [null, null, null]).map((previewItem, i) => {
                  const thumbnailSrc =
                    previewItem?.poster ??
                    (previewItem?.type === 'image' ? previewItem?.src : undefined);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (previewItem?.type === 'video' && previewItem.src) {
                          window.open(previewItem.src, '_blank', 'noopener,noreferrer');
                        }
                      }}
                      className="relative flex h-24 w-36 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border-default bg-bg-muted"
                    >
                      {thumbnailSrc ? (
                        <img
                          className="absolute inset-0 h-full w-full object-cover"
                          src={thumbnailSrc}
                          alt="Preview thumbnail"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-[#EAF4FF] via-[#F9FCFF] to-[#ECF8EE]" />
                      )}

                      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06)_0%,rgba(19,33,68,0.14)_100%)]" />

                      <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/90 bg-white/10 backdrop-blur-[1px]">
                        <span className="text-white">&#9654;</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Example Use Cases */}
              <h3 className="mb-4 text-base font-medium leading-8 tracking-tight text-text-primary">
                Example Use Cases
              </h3>
              <ul className="list-disc space-y-2 pl-5 text-base text-text-primary">
                {useCases.map((useCase, idx) => (
                  <li key={idx}>{useCase}</li>
                ))}
              </ul>
              <div className="mt-6 w-full border-t border-border-default" />
            </div>
          )}

          {activeTab !== 'overview' && (
            <div className="rounded-xl border border-border-default bg-white dark:bg-bg-muted p-6 text-sm text-text-secondary">
              Content for {TABS.find((t) => t.key === activeTab)?.label} coming soon.
            </div>
          )}
        </div>

        {/* Vertical Divider */}
        <div className="hidden lg:block w-px bg-border-default self-stretch"></div>

        {/* Sidebar */}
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
              <span className="text-sm font-['Inter'] leading-8 tracking-tight"><span className="text-text-primary font-semibold">{hoursSaved} </span><span className="text-text-primary font-normal">hrs/month</span></span>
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
      </div>
      </div>
    </div>
  );
};

export default MarketplaceAgentDetails;
