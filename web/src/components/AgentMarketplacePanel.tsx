import {
  Dropdown,
  IconButton,
  Input,
  type DropdownOption,
} from "@reinvention-ai/canvas-core";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FC,
  type KeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { EllipseLoader } from "@reinvention-ai/canvas-core";
import {
  IoAlertCircleOutline,
  IoArrowDown,
  IoArrowUp,
  IoCheckmarkCircle,
  IoFilter,
  IoSearchOutline,
  IoStar,
} from "react-icons/io5";
import { LuUsers } from "react-icons/lu";

import { useGetMarketplaceAgents } from "../api/session-api";
import AppTooltip from "./AppTooltip";
import { DUMMY_PANEL_SIMILAR_AGENTS } from "../mocks/marketplaceFixtures";
import {
  useMarketplaceAgentsStore,
  type MarketplaceConfigureItem as ConfigureItem,
  type MarketplaceAgentRecord,
  type MarketplacePerformanceStat as PerformanceStat,
} from "../stores/marketplaceAgentsStore";

type MarketplaceAgent = {
  id: string;
  serialNumber: number;
  name: string;
  description: string;
  category: string;
  rating: number;
  userCount: number;
  price: string;
  isInstalled: boolean;
  similarAgents: number[];
  details: MarketplaceAgentDetails;
};
type MarketplaceDetailsTab = "profile" | "model";
type MarketplaceAgentDetails = {
  stepName: string;
  description: string;
  about: string;
  capabilities: string[];
  useCases: string[];
  performanceStats: PerformanceStat[];
  integrations: string[];
  tags: string[];
  configureInputs: ConfigureItem[];
  configureOutputs: ConfigureItem[];
  provider: string;
  model: string;
};

const slugify = (value: string): string => {
  if (value.length > 1000) throw new Error("Input too long");
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "");
};

const titleCase = (value: string): string =>
  value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");

const normalizePerformanceStats = (
  stats: PerformanceStat[] | undefined,
): PerformanceStat[] =>
  Array.isArray(stats)
    ? stats
        .map((stat) => {
          // Support both camelCase and snake_case keys
          const statObj = stat as Record<string, unknown>;
          const label = statObj.label ?? statObj.Label ?? statObj.name;
          const value = statObj.value ?? statObj.Value ?? statObj.val;
          return { label: String(label), value: String(value) };
        })
        .filter(
          (stat) =>
            typeof stat?.label === "string" &&
            stat.label.trim().length > 0 &&
            typeof stat?.value === "string" &&
            stat.value.trim().length > 0,
        )
    : [];

const normalizeConfigureItems = (
  items: ConfigureItem[] | undefined,
): ConfigureItem[] =>
  Array.isArray(items)
    ? items
        .map((item) => {
          const it = item as unknown as Record<string, unknown>;
          const title =
            (typeof it.title === "string" && it.title.trim()) ||
            (typeof it.name === "string" && it.name.trim()) ||
            (typeof it.key === "string" && it.key.trim()) ||
            "";
          const description =
            (typeof it.description === "string" && it.description.trim()) ||
            (typeof it.desc === "string" && it.desc.trim()) ||
            (typeof it.summary === "string" && it.summary.trim()) ||
            "";
          const options = Array.isArray(it.options)
            ? (it.options as unknown[]).map((o) => String(o))
            : Array.isArray(it.enum)
              ? (it.enum as unknown[]).map((o) => String(o))
              : [];

          return {
            title,
            description,
            options,
          } as ConfigureItem;
        })
        .filter((item) => item.title.length > 0 && item.description.length > 0)
    : [];

const normalizeCategory = (categoryField: unknown): string => {
  // New schema may provide category as array of objects: [{ name: 'PPL Functions', values: ['Customer Service'] }]
  if (Array.isArray(categoryField) && categoryField.length > 0) {
    const first = categoryField[0];
    if (first && typeof first === "object") {
      const name =
        typeof first.name === "string" ? first.name.trim() : undefined;
      const values = Array.isArray(first.values) ? first.values : undefined;
      if (values && values.length > 0 && typeof values[0] === "string") {
        return titleCase(values[0]);
      }
      if (name) return titleCase(name);
    }
  }

  // Fallback: tags array or comma-separated tags string
  if (Array.isArray(categoryField) && categoryField.length > 0) {
    const firstTag = categoryField.find(
      (tag) => typeof tag === "string" && tag.trim().length > 0,
    );
    return firstTag ? titleCase(firstTag) : "General";
  }

  if (typeof categoryField === "string" && categoryField.trim().length > 0) {
    // comma separated
    const parts = categoryField
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) return titleCase(parts[0]);
  }

  return "General";
};

const normalizeRating = (
  value: number | string | undefined,
  fallback: number,
): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.min(5, value));
  }

  if (typeof value === "string") {
    // support formats like "4.8/5.0" or "4.8"
    const match = value.match(/([0-9]+\.?[0-9]*)/);
    if (match) {
      const n = Number.parseFloat(match[1]);
      if (Number.isFinite(n)) return Math.max(0, Math.min(5, n));
    }
  }

  return fallback;
};

const normalizeUserCount = (value: number | string | undefined): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.round(value));
  }

  if (typeof value === "string") {
    const n = Number.parseInt(value.replace(/[^0-9]/g, ""), 10);
    if (Number.isFinite(n)) return Math.max(0, n);
  }

  // Fallback placeholder until backend provides user count
  return 15419;
};

const normalizeSimilarAgentRefs = (value: unknown): number[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (typeof item === "number" && Number.isInteger(item)) {
        return item;
      }
      if (typeof item === "string") {
        const parsed = Number.parseInt(item.trim(), 10);
        if (Number.isInteger(parsed)) {
          return parsed;
        }
      }
      return null;
    })
    .filter((item): item is number => item !== null);
};

type MarketplaceAgentRecordWithMetadata = Record<string, unknown> &
  MarketplaceAgentRecord & {
    catalogPolicies?: {
      metaData?: {
        summary?: string;
        category?: unknown;
        tagsAndkeywords?: string;
      };
    };
    usage?: {
      rating?: unknown;
      total_runs?: unknown;
      totalRuns?: unknown;
    };
    metrics?: {
      total_runs?: unknown;
    };
    roiAndValue?: {
      roi?: {
        roiImpactSummary?: string;
      };
      pricing?: {
        pricePerRun?: unknown;
        basePrice?: unknown;
        estimatedMonthlyPrice?: unknown;
      };
    };
    runtime?: {
      runtime_platforms?: {
        selected?: string;
      };
      runtime_name?: string;
      model_deployment?: string;
    };
    input_output?: {
      input?: {
        input_parameters?: {
          required?: unknown;
        };
      };
      output?: unknown;
    };
  };

const toMarketplaceAgents = (
  records: MarketplaceAgentRecord[],
): MarketplaceAgent[] =>
  records
    .filter((agent) => {
      const hasName =
        (typeof agent?.agentName === "string" &&
          agent.agentName.trim().length > 0) ||
        (typeof agent?.stepName === "string" &&
          agent.stepName.trim().length > 0);
      return hasName;
    })
    .map((agent, index) => {
      const rawAgent = agent as MarketplaceAgentRecordWithMetadata;

      const name =
        typeof rawAgent.agentName === "string" &&
        rawAgent.agentName.trim().length > 0
          ? rawAgent.agentName.trim()
          : typeof rawAgent.name === "string" && rawAgent.name.trim().length > 0
            ? rawAgent.name.trim()
            : typeof rawAgent.stepName === "string"
              ? rawAgent.stepName.trim()
              : `Agent ${index + 1}`;

      const stepName =
        typeof rawAgent.stepName === "string" &&
        rawAgent.stepName.trim().length > 0
          ? rawAgent.stepName.trim()
          : name;

      const descriptionRaw = (rawAgent.shortDescription ??
        rawAgent.description ??
        rawAgent.catalogPolicies?.metaData?.summary ??
        "") as string;
      const description =
        typeof descriptionRaw === "string" ? descriptionRaw.trim() : "";
      const normalizedDescription =
        description || `Discover what ${name} can do.`;

      const performanceStats = normalizePerformanceStats(
        (rawAgent.performanceStats ?? rawAgent.performance_stats) as
          | PerformanceStat[]
          | undefined,
      );

      const status = (rawAgent.status || rawAgent.state || "")
        .toString()
        .toLowerCase()
        .trim();

      // tags may live under tag array or catalogPolicies.metaData.tagsAndkeywords (comma separated)
      let tags: string[] = [];
      if (Array.isArray(rawAgent.tag)) {
        tags = rawAgent.tag.filter(
          (t: unknown) => typeof t === "string" && t.trim().length > 0,
        );
      } else if (
        typeof rawAgent.catalogPolicies?.metaData?.tagsAndkeywords === "string"
      ) {
        tags = rawAgent.catalogPolicies.metaData.tagsAndkeywords
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean);
      }

      const normalizeToStrings = (arr: unknown): string[] => {
        if (!Array.isArray(arr)) return [];
        return arr
          .map((it) => {
            if (typeof it === "string") return it.trim();
            if (it && typeof it === "object") {
              const obj = it as Record<string, unknown>;
              const candidate =
                (typeof obj.title === "string" && obj.title) ||
                (typeof obj.label === "string" && obj.label) ||
                (typeof obj.name === "string" && obj.name) ||
                (typeof obj.value === "string" && obj.value) ||
                (obj.title ?? obj.name ?? obj.value ?? "").toString();
              return String(candidate).trim();
            }
            return "";
          })
          .map((s) => (typeof s === "string" ? s.trim() : ""))
          .filter(Boolean);
      };

      const category =
        rawAgent.category ??
        rawAgent.catalogPolicies?.metaData?.category ??
        tags;

      const ratingSource =
        rawAgent.rating ?? rawAgent.usage?.rating ?? rawAgent.usage?.rating;

      const userCountSource =
        rawAgent.userCount ??
        rawAgent.usage?.total_runs ??
        rawAgent.usage?.totalRuns ??
        rawAgent.metrics?.total_runs;

      const similar = Array.isArray(rawAgent.similarAgents)
        ? rawAgent.similarAgents
        : (rawAgent.similar_agents ?? []);

      // price fallback: roi/pricing fields or explicit cost
      const priceSource =
        rawAgent.roiAndValue?.pricing?.pricePerRun ??
        rawAgent.roiAndValue?.pricing?.basePrice ??
        rawAgent.roiAndValue?.pricing?.estimatedMonthlyPrice ??
        rawAgent.price ??
        rawAgent.cost;
      const price =
        typeof priceSource === "string" && priceSource.trim().length > 0
          ? priceSource.trim()
          : "FREE";

      const capabilitiesArr = normalizeToStrings(
        rawAgent.capabilities ??
          rawAgent.capability ??
          rawAgent.capabilities_list ??
          [],
      );
      const useCasesArr = normalizeToStrings(
        rawAgent.useCases ??
          rawAgent.usecases ??
          rawAgent.use_cases ??
          rawAgent.useCasesList ??
          [],
      );
      const integrationsArr = normalizeToStrings(
        rawAgent.integration ??
          rawAgent.integrations ??
          rawAgent.integrations_list ??
          [],
      );
      const tagsArr = normalizeToStrings(tags);

      // Extract category - prefer string, fallback to tags
      // categoryValue is not used, so removed unused variable

      return {
        id: slugify(`${name}-${stepName}`) || `marketplace-agent-${index + 1}`,
        serialNumber:
          typeof rawAgent.serialNumber === "number"
            ? rawAgent.serialNumber
            : index + 1,
        name,
        description: normalizedDescription,
        category: normalizeCategory(category),
        rating: normalizeRating(
          (ratingSource ?? agent.rating) as string | number | undefined,
          4.8,
        ),
        userCount: normalizeUserCount(
          (userCountSource ?? agent.userCount) as string | number | undefined,
        ),
        price: typeof price === "string" ? price : agent.cost?.trim() || "FREE",
        isInstalled: status === "installed" || rawAgent.isInstalled === true,
        similarAgents: normalizeSimilarAgentRefs(similar),
        details: {
          stepName,
          description:
            (typeof rawAgent.description === "string" &&
              rawAgent.description.trim()) ||
            normalizedDescription,
          about:
            (typeof rawAgent.about === "string" && rawAgent.about.trim()) ||
            (typeof rawAgent.roiAndValue?.roi?.roiImpactSummary === "string" &&
              rawAgent.roiAndValue.roi.roiImpactSummary.trim()) ||
            `${name} helps teams automate and accelerate outcomes.`,
          capabilities: capabilitiesArr,
          useCases: useCasesArr,
          performanceStats,
          integrations: integrationsArr,
          tags: tagsArr,
          configureInputs: normalizeConfigureItems(
            (rawAgent.Inputs ??
              rawAgent.input ??
              rawAgent.input_output?.input?.input_parameters?.required) as
              | ConfigureItem[]
              | undefined,
          ),
          configureOutputs: normalizeConfigureItems(
            (rawAgent.Outputs ??
              rawAgent.output ??
              rawAgent.input_output?.output) as ConfigureItem[] | undefined,
          ),
          provider:
            (typeof rawAgent.publisher === "string" &&
              rawAgent.publisher.trim()) ||
            (typeof rawAgent.provider === "string" &&
              rawAgent.provider.trim()) ||
            (typeof rawAgent.runtime?.runtime_platforms?.selected ===
              "string" &&
              rawAgent.runtime.runtime_platforms.selected.trim()) ||
            (typeof rawAgent.runtime?.runtime_name === "string" &&
              rawAgent.runtime.runtime_name.trim()) ||
            "Unknown",
          model:
            (typeof rawAgent.model === "string" && rawAgent.model.trim()) ||
            (typeof rawAgent.version === "string" && rawAgent.version.trim()) ||
            (typeof rawAgent.runtime?.model_deployment === "string" &&
              rawAgent.runtime.model_deployment.trim()) ||
            "Unknown",
        },
      };
    });

// Fallback for similar agents until backend supplies this data.
// Full fixture data lives in src/mocks/marketplaceFixtures.ts.
const DUMMY_SIMILAR_AGENTS: MarketplaceAgent[] =
  DUMMY_PANEL_SIMILAR_AGENTS as unknown as MarketplaceAgent[];

const MarketplaceChip: FC<{ label: string; className?: string }> = ({
  label,
  className = "",
}) => (
  <span
    className={`rounded-full border border-border-default px-spacing-sm py-spacing-xs text-helper text-text-primary ${className}`}
  >
    {label}
  </span>
);

const MarketplaceRating: FC<{ value: number }> = ({ value }) => (
  <span className="flex items-center gap-spacing-xs text-helper text-text-secondary">
    <IoStar
      className="h-spacing-md w-spacing-md text-accent-gold"
      aria-hidden="true"
    />
    {value.toFixed(1)}
  </span>
);

const MarketplaceStatusState: FC<{
  mode: "loading" | "error" | "no-agents";
}> = ({ mode }) => {
  const { t } = useTranslation("pages");
  if (mode === "loading") {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <EllipseLoader size={85} speed={2} />
      </div>
    );
  }

  return (
    <div className="flex w-full pt-spacing-xl px-spacing-xl">
      {mode === "error" && (
        <div className="flex h-[200px] w-full flex-col items-center justify-center rounded-xl border border-border-default bg-bg-muted px-spacing-xl text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full text-text-secondary">
            <IoAlertCircleOutline className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="mt-spacing-sm text-h3 font-medium text-text-primary">
            {t("marketplace?.unavailableTitle")}
          </h2>
          <p className="mt-spacing-sm text-body-md text-text-secondary">
            {t("marketplace?.unavailableMessage")}
          </p>
        </div>
      )}
      {mode === "no-agents" && (
        <div className="flex h-[200px] w-full flex-col items-center justify-center rounded-xl border border-border-default bg-bg-muted px-spacing-xl text-center">
          <h2 className="text-h3 font-medium text-text-primary">
            {t("marketplace?.noAgentAvailable")}
          </h2>
          <p className="mt-spacing-sm text-body-md text-text-secondary">
            {t("marketplace?.noAgentToDisplay")}
          </p>
        </div>
      )}
    </div>
  );
};

// const MarketplaceAgentIcon: FC = () => (
//   <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border-default bg-bg-muted text-text-secondary">
//     <HiOutlineChartBar className="h-5 w-5" aria-hidden="true" />
//   </div>
// );

const MARKETPLACE_PROFILE_TAB_ID = "marketplace-tab-profile";
const MARKETPLACE_MODEL_TAB_ID = "marketplace-tab-model";
const MARKETPLACE_PROFILE_PANEL_ID = "marketplace-panel-profile";
const MARKETPLACE_MODEL_PANEL_ID = "marketplace-panel-model";
const MARKETPLACE_AGENT_DETAILS_PANEL_ID = "marketplace-agent-details-panel";

const MarketplaceDetailsTabs: FC<{
  activeTab: MarketplaceDetailsTab;
  onChange: (tab: MarketplaceDetailsTab) => void;
}> = ({ activeTab, onChange }) => {
  const { t } = useTranslation("pages");
  return (
  <div
    className="flex gap-spacing-lg border-b border-border-muted"
    role="tablist"
    aria-label={t("marketplace?.aria?.detailsTabs")}
  >
    <button
      type="button"
      onClick={() => onChange("profile")}
      id={MARKETPLACE_PROFILE_TAB_ID}
      role="tab"
      aria-selected={activeTab === "profile"}
      aria-controls={MARKETPLACE_PROFILE_PANEL_ID}
      tabIndex={activeTab === "profile" ? 0 : -1}
      className={`pb-spacing-sm text-body-sm font-medium ${
        activeTab === "profile"
          ? "border-b-2 border-border-focus text-text-primary"
          : "text-text-secondary hover:text-text-primary"
      }`}
    >
      {t("marketplace?.profile")}
    </button>
    <button
      type="button"
      onClick={() => onChange("model")}
      id={MARKETPLACE_MODEL_TAB_ID}
      role="tab"
      aria-selected={activeTab === "model"}
      aria-controls={MARKETPLACE_MODEL_PANEL_ID}
      tabIndex={activeTab === "model" ? 0 : -1}
      className={`pb-spacing-sm text-body-sm font-medium ${
        activeTab === "model"
          ? "border-b-2 border-border-focus text-text-primary"
          : "text-text-secondary hover:text-text-primary"
      }`}
    >
      {t("marketplace?.modelTab")}
    </button>
  </div>
  );
};

const MarketplaceProfileTab: FC<{
  details: MarketplaceAgentDetails;
  similarAgents: MarketplaceAgent[];
}> = ({ details, similarAgents }) => {
  const { t } = useTranslation("pages");
  const [carouselIndex, setCarouselIndex] = useState(0);
  const AGENTS_PER_PAGE = 3;

  const visibleSimilarAgents = similarAgents.filter(
    (agent, index, list) =>
      list.findIndex((item) => item.id === agent.id) === index,
  );

  const totalPages = Math.ceil(visibleSimilarAgents.length / AGENTS_PER_PAGE);

  useEffect(() => {
    if (totalPages === 0) {
      if (carouselIndex !== 0) {
        setCarouselIndex(0);
      }
      return;
    }

    if (carouselIndex > totalPages - 1) {
      setCarouselIndex(totalPages - 1);
    }
  }, [carouselIndex, totalPages]);

  const handlePrevious = () => {
    if (totalPages <= 1) {
      return;
    }

    setCarouselIndex((prev) => (prev === 0 ? totalPages - 1 : prev - 1));
  };

  const handleNext = () => {
    if (totalPages <= 1) {
      return;
    }

    setCarouselIndex((prev) => (prev === totalPages - 1 ? 0 : prev + 1));
  };

  const getCarouselAgents = () => {
    if (visibleSimilarAgents.length === 0) {
      return [];
    }

    const startIndex = carouselIndex * AGENTS_PER_PAGE;
    return visibleSimilarAgents.slice(startIndex, startIndex + AGENTS_PER_PAGE);
  };

  return (
    <div className="space-y-spacing-md text-left">
      <div>
        <p className="text-body-sm font-normal text-text-secondary">
          Agent Name
        </p>
        <p className="text-body-md text-text-primary">{details.stepName}</p>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">
          Description
        </p>
        <p className="text-body-md leading-relaxed text-text-primary">
          {details.description}
        </p>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">{t("marketplace?.about")}</p>
        <p className="text-body-md text-text-primary">{details.about}</p>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">
          Capabilities
        </p>
        <div className="flex flex-wrap gap-spacing-sm">
          {details.capabilities.map((capability) => (
            <MarketplaceChip key={capability} label={capability} />
          ))}
        </div>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">
          Use Cases
        </p>
        <ul className="list-disc pl-spacing-lg space-y-spacing-xs text-body-md text-text-primary">
          {details.useCases.map((useCase) => (
            <li key={useCase}>{useCase}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">
          Performance
        </p>
        <div className="grid gap-spacing-md grid-cols-3">
          {details.performanceStats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-md text-center"
            >
              <p className="text-h4 font-medium text-text-primary">
                {stat.value}
              </p>
              <p className="text-helper text-text-secondary mt-spacing-xs">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">
          Integrations
        </p>
        <div className="flex flex-wrap gap-spacing-sm">
          {details.integrations.map((integration) => (
            <MarketplaceChip key={integration} label={integration} />
          ))}
        </div>
      </div>
      <div className="border-t border-border-default">
        <div className="mb-spacing-md mt-spacing-md">
          <p className="text-body-md font-medium text-text-primary">
            Similar Agent
          </p>
        </div>
        {visibleSimilarAgents.length === 0 ? (
          <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
            No similar agents available.
          </div>
        ) : (
          <div className="flex flex-col gap-spacing-md">
            <div className="grid grid-cols-1 gap-spacing-md sm:grid-cols-2 xl:grid-cols-3">
              {getCarouselAgents().map((agent) => (
                <div
                  key={agent.id}
                  className="min-w-0 rounded-lg border border-border-default bg-bg-elevated p-spacing-md"
                >
                  <p className="text-body-sm font-medium text-text-primary">
                    {agent.name}
                  </p>
                  <AppTooltip content={agent.description} multiline>
                    <p
                      className="mt-spacing-xs line-clamp-2 text-helper text-text-secondary"
                    >
                      {agent.description}
                    </p>
                  </AppTooltip>
                  <div className="mt-spacing-sm flex flex-wrap items-center gap-spacing-sm">
                    <MarketplaceChip
                      label={agent.category}
                      className="max-w-full truncate"
                    />
                    <div className="shrink-0">
                      <MarketplaceRating value={agent.rating} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <button
                className="!border-accent-teal border text-accent-teal circle h-[26px] w-[26px] p-0 rounded-full flex items-center justify-center"
                onClick={handlePrevious}
                aria-label="Previous similar agents"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="10"
                  viewBox="0 0 14 10"
                  fill="none"
                >
                  <path
                    d="M12.65 5.43613C13.009 5.43613 13.3 5.14512 13.3 4.78613C13.3 4.42715 13.009 4.13613 12.65 4.13613L12.65 4.78613L12.65 5.43613ZM0.190406 4.32651C-0.0634346 4.58036 -0.0634346 4.99191 0.190406 5.24575L4.32698 9.38233C4.58082 9.63617 4.99238 9.63617 5.24622 9.38233C5.50006 9.12849 5.50006 8.71693 5.24622 8.46309L1.56926 4.78613L5.24622 1.10918C5.50006 0.855338 5.50006 0.44378 5.24622 0.18994C4.99238 -0.0639012 4.58082 -0.0639012 4.32698 0.18994L0.190406 4.32651ZM12.65 4.78613L12.65 4.13613L0.650025 4.13613L0.650025 4.78613L0.650025 5.43613L12.65 5.43613L12.65 4.78613Z"
                    fill="#1D163D"
                  />
                </svg>
              </button>

              <div className="flex items-center justify-center gap-spacing-xs">
                {Array.from({ length: totalPages }, (_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setCarouselIndex(index)}
                    className={`h-spacing-xs rounded-full transition ${
                      index === carouselIndex
                        ? "w-spacing-md bg-accent-teal"
                        : "w-spacing-xs bg-border-default hover:bg-border-muted"
                    }`}
                    aria-label={`Go to similar agent ${index + 1}`}
                    aria-current={index === carouselIndex ? "true" : "false"}
                  />
                ))}
              </div>

              <button
                className="!bg-accent-teal text-white circle h-[26px] w-[26px] p-0 rounded-full flex items-center justify-center"
                onClick={handleNext}
                aria-label="Next similar agents"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="10"
                  viewBox="0 0 14 10"
                  fill="none"
                >
                  <path
                    d="M0.650024 4.13613C0.291039 4.13613 2.44379e-05 4.42715 2.44379e-05 4.78613C2.44379e-05 5.14512 0.291039 5.43613 0.650024 5.43613L0.650024 4.78613L0.650024 4.13613ZM13.1096 5.24575C13.3635 4.99191 13.3635 4.58035 13.1096 4.32651L8.97307 0.189939C8.71923 -0.0639019 8.30767 -0.0639019 8.05383 0.189939C7.79999 0.443779 7.79999 0.855337 8.05383 1.10918L11.7308 4.78613L8.05383 8.46309C7.79999 8.71693 7.79999 9.12849 8.05383 9.38233C8.30767 9.63617 8.71923 9.63617 8.97307 9.38233L13.1096 5.24575ZM0.650024 4.78613L0.650024 5.43613L12.65 5.43613L12.65 4.78613L12.65 4.13613L0.650024 4.13613L0.650024 4.78613Z"
                    fill="white"
                  />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const MarketplaceModelTab: FC<{ details: MarketplaceAgentDetails }> = ({
  details,
}) => {
  const { t } = useTranslation("pages");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [selectedModel, setSelectedModel] = useState("");

  const providerOptions: DropdownOption[] = [
    { id: "google", label: "Google", value: "Google" },
    { id: "openai", label: "OpenAI", value: "OpenAI" },
    { id: "anthropic", label: "Anthropic", value: "Anthropic" },
    { id: "aws", label: "AWS", value: "AWS" },
    { id: "microsoft", label: "Microsoft", value: "Microsoft" },
    { id: "accenture", label: "Accenture", value: "Accenture" },
  ];

  const modelsByProvider: Record<string, DropdownOption[]> = {
    Google: [
      { id: "gemini", label: "Gemini", value: "Gemini" },
      { id: "gemini-pro", label: "Gemini Pro", value: "Gemini Pro" },
      { id: "gemini-ultra", label: "Gemini Ultra", value: "Gemini Ultra" },
    ],
    OpenAI: [
      { id: "gpt-4", label: "GPT-4", value: "GPT-4" },
      { id: "gpt-4-turbo", label: "GPT-4 Turbo", value: "GPT-4 Turbo" },
      { id: "gpt-3?.5", label: "GPT-3?.5", value: "GPT-3?.5" },
      { id: "llama-3", label: "Llama 3", value: "Llama 3" },
    ],
    Anthropic: [
      { id: "claude-opus", label: "Claude 3 Opus", value: "Claude 3 Opus" },
      {
        id: "claude-sonnet",
        label: "Claude 3 Sonnet",
        value: "Claude 3 Sonnet",
      },
      { id: "claude-haiku", label: "Claude 3 Haiku", value: "Claude 3 Haiku" },
      { id: "mistral", label: "Mistral", value: "Mistral" },
    ],
    AWS: [{ id: "claude-3?.5", label: "Claude 3.5", value: "Claude 3.5" }],
    Microsoft: [{ id: "gpt-4o", label: "GPT-4o", value: "GPT-4o" }],
    Accenture: [{ id: "bedrock", label: "Bedrock", value: "Bedrock" }],
  };

  useEffect(() => {
    if (!details.provider) {
      return;
    }

    setSelectedProvider(details.provider);
    setSelectedModel(details.model);
  }, [details.provider, details.model]);

  const selectedProviderOption =
    providerOptions.find((option) => option.value === selectedProvider) ??
    (selectedProvider
      ? ({
          id: slugify(selectedProvider),
          label: selectedProvider,
          value: selectedProvider,
        } as const)
      : null);

  const providerOptionsWithSelected = selectedProviderOption
    ? [
        selectedProviderOption,
        ...providerOptions.filter(
          (option) => option.value !== selectedProvider,
        ),
      ]
    : providerOptions;

  const baseModelOptions = modelsByProvider[selectedProvider] || [];
  const availableModelOptions =
    selectedModel &&
    !baseModelOptions.some((option) => option.value === selectedModel)
      ? [
          {
            id: slugify(selectedModel),
            label: selectedModel,
            value: selectedModel,
          },
          ...baseModelOptions,
        ]
      : baseModelOptions;

  const handleProviderChange = (value: string, _: DropdownOption) => {
    setSelectedProvider(value);
    const defaultModel = modelsByProvider[value]?.[0];
    setSelectedModel(defaultModel?.value ?? details.model);
  };

  const handleModelChange = (value: string) => {
    setSelectedModel(value);
  };

  return (
    <div className="space-y-spacing-lg text-left">
      <div className="grid grid-cols-2 gap-spacing-lg">
        <div>
          <label className="text-body-sm font-medium text-text-secondary mb-spacing-sm block">
            Provider
          </label>
          <Dropdown
            options={providerOptionsWithSelected}
            value={selectedProvider}
            placeholder={t("marketplace?.selectProvider")}
            onChange={handleProviderChange}
            className="w-full"
          />
        </div>

        <div>
          <label className="text-body-sm font-medium text-text-secondary mb-spacing-sm block">
            Actual Model
          </label>
          <Dropdown
            options={availableModelOptions}
            value={selectedModel}
            placeholder={t("marketplace?.selectModel")}
            onChange={handleModelChange}
            className="w-full"
          />
        </div>
      </div>
    </div>
  );
};

const MarketplaceDetailsPanel: FC<{
  agent: MarketplaceAgent;
  details: MarketplaceAgentDetails;
  similarAgents: MarketplaceAgent[];
  activeTab: MarketplaceDetailsTab;
  onTabChange: (tab: MarketplaceDetailsTab) => void;
  onClose?: () => void;
  onInstall?: () => void;
  onUninstall?: () => void;
}> = ({
  agent,
  details,
  similarAgents,
  activeTab,
  onTabChange,
  onInstall,
  onUninstall,
}) => {
  const { t } = useTranslation("pages");
  const COLLAPSED_DESCRIPTION_HEIGHT_PX = 42;
  const descriptionRef = useRef<HTMLParagraphElement | null>(null);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [descriptionScrollHeight, setDescriptionScrollHeight] = useState(0);

  useEffect(() => {
    const updateDescriptionHeight = () => {
      if (!descriptionRef.current) return;
      setDescriptionScrollHeight(descriptionRef.current.scrollHeight);
    };

    updateDescriptionHeight();
    const raf = window.requestAnimationFrame(updateDescriptionHeight);

    return () => window.cancelAnimationFrame(raf);
  }, [agent.description]);

  useEffect(() => {
    setIsDescriptionExpanded(false);
  }, [agent.id]);

  const handleUninstall = () => {
    if (onUninstall) {
      onUninstall();
    }
  };

  const handleInstall = () => {
    if (onInstall) {
      onInstall();
    }
  };

  return (
    <div
      id={MARKETPLACE_AGENT_DETAILS_PANEL_ID}
      className="flex h-full flex-col bg-bg-default relative"
    >
      <div className="flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 bg-bg-default px-spacing-lg py-spacing-lg">
          {/* Top Section: Category, Installed Badge, Rating, Price */}
          <div className="flex items-center justify-between mb-spacing-md">
            <div className="flex items-center gap-spacing-sm">
              <span className="inline-block rounded-md border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper font-medium text-text-secondary">
                {agent.category}
              </span>
            </div>

            <div className="flex items-center gap-spacing-md">
              {agent.isInstalled && (
                <div className="flex items-center gap-spacing-xs text-success">
                  <IoCheckmarkCircle
                    className="h-size-16 w-size-16"
                    aria-hidden="true"
                  />
                  <span className="text-body-sm font-medium">{t("marketplace?.installed")}</span>
                </div>
              )}
              <MarketplaceRating value={agent.rating} />
              <span className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full">
                {agent.price}
              </span>
            </div>
          </div>

          {/* Agent Name and Description */}
          <div className="mb-spacing-md">
            <h2 className="text-h3 font-medium text-text-primary mb-spacing-sm">
              {agent.name}
            </h2>
            <div className="space-y-spacing-xs">
              <div
                className="overflow-hidden transition-[max-height] duration-300 ease-in-out"
                style={{
                  maxHeight: isDescriptionExpanded
                    ? `${Math.max(descriptionScrollHeight, COLLAPSED_DESCRIPTION_HEIGHT_PX)}px`
                    : `${COLLAPSED_DESCRIPTION_HEIGHT_PX}px`,
                }}
              >
                <p
                  ref={descriptionRef}
                  className="text-body-md leading-relaxed text-text-secondary"
                >
                  {agent.description}
                </p>
              </div>
              {descriptionScrollHeight > COLLAPSED_DESCRIPTION_HEIGHT_PX && (
                <button
                  type="button"
                  onClick={() => setIsDescriptionExpanded((prev) => !prev)}
                  className="text-body-sm font-medium text-accent-teal hover:text-accent-teal-hover transition-colors"
                >
                  {isDescriptionExpanded ? "Show less" : "Show more"}
                </button>
              )}
            </div>
          </div>

          {/* Usage Stats and Action Button */}
          <div className="flex items-center justify-between border-b border-b-border-default pb-spacing-md">
            <div className="flex items-center gap-spacing-md">
              <div className="flex items-center gap-spacing-xs text-text-secondary">
                <LuUsers className="h-size-16 w-size-16" aria-hidden="true" />
                <span className="text-body-sm">18,240</span>
              </div>
              {details.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full"
                >
                  {tag}
                </span>
              ))}
            </div>

            {agent.isInstalled ? (
              <button
                type="button"
                onClick={handleUninstall}
                className="flex items-center gap-spacing-xs rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-sm text-body-sm font-medium text-text-primary hover:bg-bg-hover transition-colors"
              >
                Uninstall
                <IoArrowDown
                  className="h-size-16 w-size-16 text-accent-teal"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleInstall}
                className="flex items-center gap-spacing-xs rounded-md bg-accent-teal px-spacing-md py-spacing-sm text-body-sm font-medium text-white hover:bg-accent-teal-hover transition-colors"
              >
                Install
                <IoArrowUp className="h-size-16 w-size-16" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="mt-spacing-lg">
            <MarketplaceDetailsTabs
              activeTab={activeTab}
              onChange={onTabChange}
            />
          </div>
        </div>

        <div className="px-spacing-lg">
          {activeTab === "profile" ? (
            <div
              role="tabpanel"
              id={MARKETPLACE_PROFILE_PANEL_ID}
              aria-labelledby={MARKETPLACE_PROFILE_TAB_ID}
            >
              <MarketplaceProfileTab
                details={details}
                similarAgents={similarAgents}
              />
            </div>
          ) : (
            <div
              role="tabpanel"
              id={MARKETPLACE_MODEL_PANEL_ID}
              aria-labelledby={MARKETPLACE_MODEL_TAB_ID}
            >
              <MarketplaceModelTab details={details} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// const AgentMarketplaceCard: FC<{
//   agent: MarketplaceAgent;
//   onSelect?: (agent: MarketplaceAgent) => void;
//   isSelected?: boolean;
// }> = ({ agent, onSelect, isSelected = false }) => {
//   const handleSelect = () => {
//     if (onSelect) {
//       onSelect(agent);
//     }
//   };

//   const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
//     if (!onSelect) return;
//     if (event.key === 'Enter' || event.key === ' ') {
//       event.preventDefault();
//       onSelect(agent);
//     }
//   };

//   return (
//     <div
//       className={`rounded-lg border bg-bg-elevated p-spacing-md transition-all ${
//         isSelected ? 'border-border-focus bg-bg-muted' : 'border-border-default'
//       } ${onSelect ? 'cursor-pointer hover:border-border-focus hover:shadow-sm' : ''}`}
//       role={onSelect ? 'button' : undefined}
//       tabIndex={onSelect ? 0 : undefined}
//       aria-label={onSelect ? `Open ${agent.name} details` : undefined}
//       onClick={handleSelect}
//       onKeyDown={handleKeyDown}
//     >
//       <div className="flex items-start justify-between gap-spacing-sm mb-spacing-md">
//         <div className="flex min-w-0 items-start gap-spacing-sm flex-1">
//           <MarketplaceAgentIcon />
//           <div className="min-w-0 flex-1">
//             <p className="text-body-md font-semibold text-text-primary">{agent.name}</p>
//             <p className="mt-spacing-xs text-body-sm text-text-secondary line-clamp-2">
//               {agent.description}
//             </p>
//           </div>
//         </div>
//         <span className="rounded-md border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper font-medium text-text-secondary whitespace-nowrap">
//           {agent.price}
//         </span>
//       </div>
//       <div className="flex items-center gap-spacing-sm">
//         <MarketplaceChip label={agent.category} />
//         <MarketplaceRating value={agent.rating} />
//       </div>
//     </div>
//   );
// };

const AgentMarketplaceCompactCard: FC<{
  agent: MarketplaceAgent;
  onSelect?: (agent: MarketplaceAgent) => void;
  isSelected?: boolean;
  showInstallButton?: boolean;
  showUninstallButton?: boolean;
  onInstall?: () => void;
  onUninstall?: () => void;
}> = ({
  agent,
  onSelect,
  isSelected = false,
  showInstallButton = false,
  showUninstallButton = false,
  onInstall,
  onUninstall,
}) => {
  const handleSelect = () => {
    if (onSelect) {
      onSelect(agent);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onSelect) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(agent);
    }
  };

  const handleInstallClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onInstall) {
      onInstall();
    }
  };

  const handleUninstallClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onUninstall) {
      onUninstall();
    }
  };

  return (
    <div
      className={`rounded-lg border my-spacing-md bg-bg-elevated p-spacing-md transition-all ${
        isSelected ? "border-accent-teal shadow-sm" : "border-border-default"
      } ${onSelect ? "cursor-pointer hover:border-accent-teal hover:shadow-sm" : ""}`}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={onSelect ? `Open ${agent.name} details` : undefined}
      onClick={handleSelect}
      onKeyDown={handleKeyDown}
    >
      {/* Category Chip at top */}
      <div className="mb-spacing-sm">
        <span className="inline-block rounded-md border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper font-medium text-text-secondary">
          {agent.category}
        </span>
      </div>

      {/* Agent Name */}
      <h4 className="text-body-md font-medium text-text-primary mb-spacing-xs">
        {agent.name}
      </h4>

      {/* Description */}
      <p className="text-body-sm text-text-secondary line-clamp-1 mb-spacing-md">
        {agent.description}
      </p>

      {/* Footer: Rating, Price, and Install Button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-spacing-md">
          <MarketplaceRating value={agent.rating} />
          <span className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full">
            {agent.price === "FREE" ? "FREE" : agent.price}
          </span>
        </div>

        {showInstallButton && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex items-center gap-spacing-xs text-body-sm font-medium text-text-primary hover:text-accent-teal-hover transition-colors"
          >
            Install
            <IoArrowUp
              className="h-size-16 w-size-16 text-accent-teal"
              aria-hidden="true"
            />
          </button>
        )}
        {showUninstallButton && (
          <button
            type="button"
            onClick={handleUninstallClick}
            className="flex items-center gap-spacing-xs text-body-sm font-medium text-text-primary hover:text-accent-teal-hover transition-colors"
          >
            Uninstall
            <IoArrowDown
              className="h-size-16 w-size-16 text-accent-teal"
              aria-hidden="true"
            />
          </button>
        )}
      </div>
    </div>
  );
};

const AgentMarketplacePanel: FC<{
  onBack?: () => void;
  embedded?: boolean;
  showHeader?: boolean;
  headerVariant?: "full" | "compact";
}> = ({ embedded = false, showHeader = true, headerVariant = "compact" }) => {
  const { t } = useTranslation("pages");
  const getMarketplaceAgents = useGetMarketplaceAgents();
  const marketplaceAgentsData = useMarketplaceAgentsStore(
    (state) => state.records,
  );
  const agentsLoading = useMarketplaceAgentsStore((state) => state.loading);
  const agentsError = useMarketplaceAgentsStore((state) => state.error);
  const fetchMarketplaceAgents = useMarketplaceAgentsStore(
    (state) => state.fetchAgents,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [activeDetailTab, setActiveDetailTab] =
    useState<MarketplaceDetailsTab>("profile");
  const [installedAgentIds, setInstalledAgentIds] = useState<Set<string>>(
    new Set(),
  );

  const marketplaceAgents = useMemo(
    () => toMarketplaceAgents(marketplaceAgentsData),
    [marketplaceAgentsData],
  );

  useEffect(() => {
    const loadMarketplaceAgents = async () => {
      await fetchMarketplaceAgents(async () => {
        const response = await getMarketplaceAgents();
        return { result: (response.result ?? []) as MarketplaceAgentRecord[] };
      });
    };

    void loadMarketplaceAgents();
  }, [getMarketplaceAgents, fetchMarketplaceAgents]);

  useEffect(() => {
    setInstalledAgentIds(
      new Set(
        marketplaceAgents
          .filter((agent) => agent.isInstalled)
          .map((agent) => agent.id),
      ),
    );
  }, [marketplaceAgents]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Update agents with dynamic installation status
  const agentsWithInstallStatus = useMemo(
    () =>
      marketplaceAgents.map((agent) => ({
        ...agent,
        isInstalled: installedAgentIds.has(agent.id),
      })),
    [installedAgentIds, marketplaceAgents],
  );

  const installedAgents = useMemo(() => {
    let agents = agentsWithInstallStatus.filter((agent) => agent.isInstalled);

    if (normalizedQuery) {
      agents = agents.filter((agent) => {
        const searchValue =
          `${agent.name} ${agent.description} ${agent.category}`.toLowerCase();
        return searchValue.includes(normalizedQuery);
      });
    }

    return agents;
  }, [normalizedQuery, agentsWithInstallStatus]);

  const recommendedAgents = useMemo(() => {
    let agents = agentsWithInstallStatus.filter((agent) => !agent.isInstalled);

    if (normalizedQuery) {
      agents = agents.filter((agent) => {
        const searchValue =
          `${agent.name} ${agent.description} ${agent.category}`.toLowerCase();
        return searchValue.includes(normalizedQuery);
      });
    }

    return agents;
  }, [normalizedQuery, agentsWithInstallStatus]);

  const selectedAgent = useMemo(
    () =>
      agentsWithInstallStatus.find((agent) => agent.id === selectedAgentId) ??
      null,
    [selectedAgentId, agentsWithInstallStatus],
  );

  const selectedDetails = useMemo(
    () => selectedAgent?.details ?? null,
    [selectedAgent],
  );

  const selectedSimilarAgents = useMemo(() => {
    if (!selectedAgent) {
      return [];
    }

    const selectedSerialNumber = selectedAgent.serialNumber;
    const sourceSimilarSerials = selectedAgent.similarAgents;

    const bySerial = new Map(
      marketplaceAgents.map((agent) => [agent.serialNumber, agent]),
    );
    const seenSerials = new Set<number>();

    const mappedSimilarAgents = sourceSimilarSerials.reduce<MarketplaceAgent[]>(
      (acc, serialNumber) => {
        if (
          seenSerials.has(serialNumber) ||
          serialNumber === selectedSerialNumber
        ) {
          return acc;
        }

        seenSerials.add(serialNumber);
        const candidate = bySerial.get(serialNumber);
        if (!candidate) {
          return acc;
        }

        acc.push(candidate);
        return acc;
      },
      [],
    );

    if (mappedSimilarAgents.length > 0) {
      return mappedSimilarAgents;
    }

    return DUMMY_SIMILAR_AGENTS.filter(
      (agent) => agent.id !== selectedAgent.id,
    );
  }, [selectedAgent, marketplaceAgentsData, marketplaceAgents]);

  useEffect(() => {
    const allAgents = [...installedAgents, ...recommendedAgents];
    if (allAgents.length === 0) {
      setSelectedAgentId(null);
      return;
    }
    if (
      !selectedAgentId ||
      !allAgents.some((agent) => agent.id === selectedAgentId)
    ) {
      setSelectedAgentId(allAgents[0].id);
      setActiveDetailTab("profile");
    }
  }, [installedAgents, recommendedAgents, selectedAgentId]);

  const handleSelectAgent = (agent: MarketplaceAgent) => {
    setSelectedAgentId(agent.id);
    setActiveDetailTab("profile");
  };

  const handleInstall = (agentId: string) => {
    setInstalledAgentIds((prev) => new Set(prev).add(agentId));
  };

  const handleUninstall = (agentId: string) => {
    setInstalledAgentIds((prev) => {
      const newSet = new Set(prev);
      newSet.delete(agentId);
      return newSet;
    });
  };

  return (
    <div
      className={`h-full w-full min-h-0 flex flex-col overflow-hidden bg-bg-default font-sans p-[var(--spacing-xl)] ${
        embedded ? "" : "border border-[var(--color-border-light)] rounded-lg"
      }`}
    >
      {showHeader && headerVariant === "full" && (
        <div className="bg-bg-default pl-0 pr-spacing-md pb-0">
          <header>
            <h1 className="text-[28px] font-normal text-text-primary">
              Marketplace
            </h1>
            <p className="text-sm leading-5 text-text-secondary">
              Explore agents, tools, and integrations
            </p>
          </header>
        </div>
      )}

      {showHeader && headerVariant === "compact" && (
        <div className="bg-bg-default py-spacing-md pl-0 pr-spacing-md">
          <header>
            <h1 className="text-[28px] font-normal text-text-primary">
              Marketplace
            </h1>
            <p className="text-sm leading-5 text-text-secondary">
              Define next move
            </p>
          </header>
        </div>
      )}

      {agentsError ? (
        <div
          className={`${showHeader ? "pt-[var(--spacing-md)]" : ""} flex flex-1 min-h-0`}
        >
          <MarketplaceStatusState mode="error" />
        </div>
      ) : agentsLoading && marketplaceAgentsData.length === 0 ? (
        <div
          className={`${showHeader ? "pt-[var(--spacing-md)]" : ""} flex flex-1 min-h-0`}
        >
          <MarketplaceStatusState mode="loading" />
        </div>
      ) : !agentsLoading && marketplaceAgents.length === 0 ? (
        <div
          className={`${showHeader ? "pt-[var(--spacing-md)]" : ""} flex flex-1 min-h-0`}
        >
          <MarketplaceStatusState mode="no-agents" />
        </div>
      ) : (
        <div
          className={`flex flex-1 min-h-0 overflow-hidden border-t border-[#DFE7E8] ${showHeader ? "mt-[var(--spacing-md)]" : ""}`}
        >
          {/* Left Panel - Agent List */}
          <div className="flex w-96 shrink-0 min-h-0 flex-col border-r border-[#DFE7E8] bg-bg-muted/30 pt-[var(--spacing-md)]">
            {/* Search and Filter Bar */}
            <div className="border-b border-border-muted pl-0 pr-spacing-md py-spacing-sm bg-bg-default">
              <div className="flex items-center gap-spacing-sm">
                <div className="flex-1">
                  <Input
                    type="text"
                    placeholder={t("marketplace?.search")}
                    value={searchQuery}
                    startIcon={
                      <IoSearchOutline
                        className="text-text-secondary"
                        aria-hidden="true"
                      />
                    }
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      setSearchQuery(event.target.value)
                    }
                    className="w-full bg-transparent text-body-sm text-text-primary placeholder:text-text-secondary focus:outline-none"
                  />
                </div>
                <IconButton
                  icon={() => <IoFilter aria-hidden="true" />}
                  aria-label={t("marketplace?.aria?.filterAgents")}
                  size="xl"
                  className="flex h-spacing-xl border border-border-default w-spacing-xl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {/* Installed Agents Section */}
              {installedAgents.length > 0 ? (
                <div className="pl-0 pr-spacing-md py-spacing-md">
                  <h3 className="text-body-sm text-text-primary mb-spacing-sm">
                    Installed Agent
                  </h3>
                  <div className="space-y-spacing-sm">
                    {installedAgents.map((agent) => (
                      <AgentMarketplaceCompactCard
                        key={agent.id}
                        agent={agent}
                        onSelect={handleSelectAgent}
                        isSelected={agent.id === selectedAgentId}
                        showInstallButton={false}
                        showUninstallButton={true}
                        onUninstall={() => handleUninstall(agent.id)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Recommended Agents Section */}
              <div
                className={`pl-0 pr-spacing-md py-spacing-md ${installedAgents.length > 0 ? "border-t border-border-muted" : ""}`}
              >
                <h3 className="text-body-sm text-text-primary mb-spacing-sm">
                  Recommended Agents
                </h3>
                <div className="space-y-spacing-md">
                  {recommendedAgents.length === 0 ? (
                    <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
                      No recommended agents match your search.
                    </div>
                  ) : (
                    recommendedAgents.map((agent) => (
                      <AgentMarketplaceCompactCard
                        key={agent.id}
                        agent={agent}
                        onSelect={handleSelectAgent}
                        isSelected={agent.id === selectedAgentId}
                        showInstallButton={true}
                        onInstall={() => handleInstall(agent.id)}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel - Agent Details */}
          <div className="flex-1 min-h-0 overflow-hidden pt-[var(--spacing-md)]">
            {selectedAgent && selectedDetails ? (
              <MarketplaceDetailsPanel
                agent={selectedAgent}
                details={selectedDetails}
                similarAgents={selectedSimilarAgents}
                activeTab={activeDetailTab}
                onTabChange={setActiveDetailTab}
                onInstall={() => handleInstall(selectedAgent.id)}
                onUninstall={() => handleUninstall(selectedAgent.id)}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-text-secondary">
                Select an agent to view details
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AgentMarketplacePanel;
