import { Button, IconButton, Input } from "@reinvention-ai/canvas-core";
import {
  useEffect,
  useMemo,
  useState,
  type FC,
  type KeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import { BsArrowsAngleExpand } from "react-icons/bs";
import { HiOutlineChartBar } from "react-icons/hi";
import {
  IoAlertCircleOutline,
  IoArrowBackOutline,
  IoEyeOutline,
  IoSearchOutline,
  IoStar,
} from "react-icons/io5";
import { MdFilterList } from "react-icons/md";

import { useGetMarketplaceAgents } from "../api/session-api";
import GridIcon from "../icons/grid-01.svg";
import { DUMMY_GRID_SIMILAR_AGENTS } from "../mocks/marketplaceFixtures";
import {
  useMarketplaceAgentsStore,
  type MarketplaceConfigureItem as ConfigureItem,
  type MarketplaceAgentRecord,
  type MarketplacePerformanceStat as PerformanceStat,
} from "../stores/marketplaceAgentsStore";
import type { StrategyFlowStep } from "../utils/journeyFlowTypes";

type MarketplaceTabId = "all" | "tenants" | "mine";
type MarketplaceAgent = {
  id: string;
  serialNumber: number;
  name: string;
  description: string;
  category: string;
  rating: number;
  status: string;
  price?: string;
  model?: string;
  type?: string;
  similarAgents: number[];
  details: MarketplaceAgentDetails;
};
type MarketplaceDetailsTab = "profile" | "configure";
type MarketplaceAgentDetails = {
  about: string;
  capabilities: string[];
  useCases: string[];
  performanceStats: PerformanceStat[];
  integrations: string[];
  configureInputs: ConfigureItem[];
  configureOutputs: ConfigureItem[];
};

const MARKETPLACE_TAB_IDS: MarketplaceTabId[] = ["all", "tenants", "mine"];

const INSTALLED_STATUS = "installed";
const isInstalledAgent = (agent: Pick<MarketplaceAgent, "status">) =>
  agent.status.toLowerCase() === INSTALLED_STATUS;

const toStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((it) => {
      if (typeof it === "string") return it.trim();
      if (it && typeof it === "object") {
        const obj = it as Record<string, unknown>;
        const candidate =
          (typeof obj.title === "string" && obj.title) ||
          (typeof obj.label === "string" && obj.label) ||
          (typeof obj.name === "string" && obj.name) ||
          (typeof obj.value === "string" && obj.value) ||
          "";
        return String(candidate).trim();
      }
      return "";
    })
    .filter(Boolean);
};

const toConfigureItems = (value: unknown): ConfigureItem[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const it = item as Record<string, unknown>;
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
        ? toStringArray(it.options)
        : Array.isArray(it.enum)
          ? toStringArray(it.enum)
          : toStringArray(it.values ?? it.choices ?? []);

      if (!title || !description) return null;
      return { title, description, options } as ConfigureItem;
    })
    .filter(Boolean) as ConfigureItem[];
};

const toPerformanceStats = (value: unknown): PerformanceStat[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const label =
        (typeof obj.label === "string" && obj.label) ||
        (typeof obj.Label === "string" && obj.Label) ||
        (typeof obj.name === "string" && obj.name) ||
        "";
      const val =
        (typeof obj.value === "string" && obj.value) ||
        (typeof obj.Value === "string" && obj.Value) ||
        (typeof obj.val === "string" && obj.val) ||
        (typeof obj.v === "string" && obj.v) ||
        (typeof obj.value === "number" && String(obj.value)) ||
        "";
      if (!label || !val) return null;
      return {
        label: String(label).trim(),
        value: String(val).trim(),
      } as PerformanceStat;
    })
    .filter(Boolean) as PerformanceStat[];
};

const toMarketplaceDetails = (
  agent: MarketplaceAgentRecord,
): MarketplaceAgentDetails => ({
  about:
    (typeof agent.about === "string" && agent.about) ||
    (typeof agent.description === "string" && agent.description) ||
    (typeof agent.shortDescription === "string" && agent.shortDescription) ||
    (agent.catalogPolicies?.metaData?.summary as string) ||
    "No details available.",
  capabilities: toStringArray(agent.capabilities ?? []),
  useCases: Array.isArray(agent.usecases)
    ? (agent.usecases as unknown[])
        .map((u) => {
          if (typeof u === "string") return u;
          if (u && typeof u === "object") {
            const o = u as Record<string, unknown>;
            return (
              (o.title as string) ||
              (o.name as string) ||
              (o.description as string) ||
              ""
            );
          }
          return "";
        })
        .filter(Boolean)
    : toStringArray(agent.useCases ?? []),
  performanceStats: toPerformanceStats(
    agent.performanceStats ?? agent.performance_stats,
  ),
  integrations: toStringArray(agent.integration ?? agent.integrations ?? []),
  configureInputs: toConfigureItems(
    (agent.Inputs ??
      agent.input_output?.input?.input_parameters?.required) as unknown,
  ),
  configureOutputs: toConfigureItems(
    (agent.Outputs ?? agent.input_output?.output) as unknown,
  ),
});

const titleCase = (value: string): string =>
  value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");

const normalizeCategory = (categoryField: unknown): string => {
  if (!categoryField) return "General";

  // array of objects [{ name, values: [...] }]
  if (Array.isArray(categoryField) && categoryField.length > 0) {
    const first = categoryField[0] as
      | { name?: string; values?: unknown[] }
      | string
      | undefined;
    if (first && typeof first === "object") {
      const obj = first as { name?: unknown; values?: unknown[] };
      if (
        Array.isArray(obj.values) &&
        obj.values.length > 0 &&
        typeof obj.values[0] === "string"
      ) {
        return titleCase(obj.values[0]);
      }
      if (typeof obj.name === "string") return titleCase(obj.name);
    }

    // array of strings
    const firstString = categoryField.find(
      (c: unknown) => typeof c === "string" && c.trim().length > 0,
    );
    if (firstString) return titleCase(firstString);
  }

  if (typeof categoryField === "object" && categoryField !== null) {
    // object with name
    const obj = categoryField as { name?: unknown };
    if (typeof obj.name === "string") return titleCase(obj.name);
  }

  if (typeof categoryField === "string" && categoryField.trim().length > 0) {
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
  if (typeof value === "number" && Number.isFinite(value))
    return Math.max(0, Math.min(5, value));
  if (typeof value === "string") {
    const match = value.match(/([0-9]+\.?[0-9]*)/);
    if (match) {
      const n = Number.parseFloat(match[1]);
      if (Number.isFinite(n)) return Math.max(0, Math.min(5, n));
    }
  }
  return fallback;
};

const toMarketplaceAgents = (
  records: MarketplaceAgentRecord[],
): MarketplaceAgent[] =>
  records
    .filter(
      (agent) =>
        (typeof agent?.agentName === "string" &&
          agent.agentName.trim().length > 0) ||
        (typeof agent?.stepName === "string" &&
          agent.stepName.trim().length > 0),
    )
    .map((agent, index) => {
      const name = agent.agentName || agent.stepName || `Agent ${index + 1}`;
      const description =
        agent.shortDescription?.trim() ||
        agent.description ||
        "No description available.";

      return {
        id: String(
          agent.serialNumber ??
            `${name.toLowerCase().replace(/\s+/g, "-")}-${index}`,
        ),
        serialNumber:
          typeof agent.serialNumber === "number"
            ? agent.serialNumber
            : index + 1,
        name,
        description,
        category: normalizeCategory(
          agent.category ??
            (
              agent as {
                catalogPolicies?: { metaData?: { category?: unknown } };
              }
            ).catalogPolicies?.metaData?.category ??
            agent.tag ??
            "General",
        ),
        // Prefer usage.rating if present; accept string formats
        rating: normalizeRating(agent.rating ?? agent.usage?.rating, 4.8), // default 4.8
        status: agent.status || "available",
        // Prefer pricing info in roiAndValue.pricing, then price/cost fields
        price: (() => {
          const p =
            agent.roiAndValue?.pricing?.pricePerRun ??
            agent.roiAndValue?.pricing?.basePrice ??
            agent.cost;
          return typeof p === "string" && p.trim().length > 0
            ? p.trim()
            : "FREE";
        })(),
        model:
          agent.model ??
          agent.runtime?.model_deployment ??
          agent.version ??
          undefined,
        type: agent.type ?? agent.runtime?.language ?? undefined,
        similarAgents: Array.isArray(agent.similarAgents)
          ? agent.similarAgents.filter(
              (serial: unknown) =>
                typeof serial === "number" && Number.isInteger(serial),
            )
          : [],
        details: toMarketplaceDetails(agent),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

// Fallback for similar agents until backend supplies this data.
// Full fixture data lives in src/mocks/marketplaceFixtures.ts.
const DUMMY_SIMILAR_AGENTS: MarketplaceAgent[] =
  DUMMY_GRID_SIMILAR_AGENTS as unknown as MarketplaceAgent[];

const MarketplaceChip: FC<{ label: string }> = ({ label }) => (
  <span className="rounded-full border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper text-text-secondary">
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

const MarketplaceAgentIcon: FC = () => (
  <div className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-md border border-border-default bg-bg-muted text-text-secondary">
    <HiOutlineChartBar
      className="h-spacing-lg w-spacing-lg"
      aria-hidden="true"
    />
  </div>
);

const MARKETPLACE_PROFILE_TAB_ID = "marketplace-tab-profile";
const MARKETPLACE_CONFIGURE_TAB_ID = "marketplace-tab-configure";
const MARKETPLACE_PROFILE_PANEL_ID = "marketplace-panel-profile";
const MARKETPLACE_CONFIGURE_PANEL_ID = "marketplace-panel-configure";
const MARKETPLACE_AGENT_DETAILS_PANEL_ID = "marketplace-agent-details-panel";
const MARKETPLACE_DETAILS_TITLE_ID = "marketplace-details-title";

const MarketplaceDetailsTabs: FC<{
  activeTab: MarketplaceDetailsTab;
  onChange: (tab: MarketplaceDetailsTab) => void;
}> = ({ activeTab, onChange }) => {
  const { t } = useTranslation("pages");
  return (
  <div
    className="flex gap-spacing-md border-b border-border-muted"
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
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === "profile"
          ? "border-b border-border-focus text-text-primary"
          : "text-text-secondary"
      }`}
    >
      {t("marketplace?.profile")}
    </button>
    <button
      type="button"
      onClick={() => onChange("configure")}
      id={MARKETPLACE_CONFIGURE_TAB_ID}
      role="tab"
      aria-selected={activeTab === "configure"}
      aria-controls={MARKETPLACE_CONFIGURE_PANEL_ID}
      tabIndex={activeTab === "configure" ? 0 : -1}
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === "configure"
          ? "border-b border-border-focus text-text-primary"
          : "text-text-secondary"
      }`}
    >
      {t("marketplace?.configure")}
    </button>
  </div>
  );
};

const MarketplaceProfileTab: FC<{ details: MarketplaceAgentDetails }> = ({
  details,
}) => {
  const { t } = useTranslation("pages");
  return (
  <div className="mt-spacing-md space-y-spacing-md text-left">
    <div>
      <p className="text-body-sm text-text-caption">{t("marketplace?.about")}</p>
      <p className="mt-spacing-xs text-body-sm text-text-primary">
        {details.about}
      </p>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">{t("marketplace?.capabilities")}</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {details.capabilities.map((capability) => (
          <MarketplaceChip key={capability} label={capability} />
        ))}
      </div>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">{t("marketplace?.useCases")}</p>
      <ul className="mt-spacing-xs list-disc pl-spacing-md text-body-sm text-text-secondary">
        {details.useCases.map((useCase) => (
          <li key={useCase}>{useCase}</li>
        ))}
      </ul>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">{t("marketplace?.performance")}</p>
      <div className="mt-spacing-xs grid gap-spacing-sm sm:grid-cols-3">
        {details.performanceStats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-sm text-center"
          >
            <p className="text-body-md font-medium text-text-primary">
              {stat.value}
            </p>
            <p className="text-helper text-text-secondary">{stat.label}</p>
          </div>
        ))}
      </div>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">{t("marketplace?.integrations")}</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {details.integrations.map((integration) => (
          <MarketplaceChip key={integration} label={integration} />
        ))}
      </div>
    </div>
  </div>
  );
};

const MarketplaceConfigureTab: FC<{ details: MarketplaceAgentDetails }> = ({
  details,
}) => {
  const { t } = useTranslation("pages");
  const [activeSection, setActiveSection] = useState<"inputs" | "outputs">(
    "inputs",
  );
  const items =
    activeSection === "inputs"
      ? details.configureInputs
      : details.configureOutputs;

  return (
    <div className="mt-spacing-md space-y-spacing-md text-left">
      <div className="inline-flex rounded-md border border-border-default bg-bg-elevated p-spacing-xs">
        <button
          type="button"
          onClick={() => setActiveSection("inputs")}
          className={`px-spacing-sm py-spacing-xs text-body-sm font-medium ${
            activeSection === "inputs"
              ? "rounded-sm bg-text-primary text-text-inverse"
              : "text-text-secondary"
          }`}
        >
          {t("marketplace?.inputs")}
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("outputs")}
          className={`px-spacing-sm py-spacing-xs text-body-sm font-medium ${
            activeSection === "outputs"
              ? "rounded-sm bg-text-primary text-text-inverse"
              : "text-text-secondary"
          }`}
        >
          {t("marketplace?.outputs")}
        </button>
      </div>
      <div className="rounded-md border border-border-muted">
        {items.map((item, index) => (
          <div
            key={`${item.title}-${index}`}
            className={`flex flex-col gap-spacing-sm border-b border-border-muted px-spacing-md py-spacing-sm sm:flex-row sm:items-center sm:justify-between ${
              index === items.length - 1 ? "border-b-0" : ""
            }`}
          >
            <div>
              <p className="text-body-sm font-medium text-text-primary">
                {item.title}
              </p>
              <p className="text-helper text-text-secondary">
                {item.description}
              </p>
            </div>
            <div className="flex flex-wrap gap-spacing-sm">
              {item.options.map((option, optionIndex) => (
                <MarketplaceChip
                  key={`${item.title}-${option}-${optionIndex}`}
                  label={option}
                />
              ))}
            </div>
          </div>
        ))}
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
  onUseAgent?: () => void;
}> = ({
  agent,
  details,
  similarAgents,
  activeTab,
  onTabChange,
  onClose,
  onUseAgent,
}) => {
  const { t } = useTranslation("pages");
  return (
  <div
    id={MARKETPLACE_AGENT_DETAILS_PANEL_ID}
    className="flex h-full flex-col bg-bg-default"
  >
    {onClose && (
      <div className="border-b border-border-muted px-spacing-md py-spacing-md">
        <div className="flex items-start gap-spacing-sm">
          <IconButton
            icon={IoArrowBackOutline}
            aria-label={t("marketplace?.aria?.closeDetails")}
            size="sm"
            onClick={onClose}
            className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
          />
          <div>
            <p
              id={MARKETPLACE_DETAILS_TITLE_ID}
              className="text-body-md font-medium text-text-primary"
            >
              {t("marketplace?.agentDetails")}
            </p>
            <p className="text-body-sm text-text-secondary">
              {t("marketplace?.defineNextAction")}
            </p>
          </div>
        </div>
      </div>
    )}
    <div className="flex-1 overflow-y-auto px-spacing-md py-spacing-md">
      <div className="flex items-start justify-between gap-spacing-md">
        <div className="flex items-start gap-spacing-sm">
          <MarketplaceAgentIcon />
          <div className="min-w-0">
            <p className="text-body-md font-medium text-text-primary">
              {agent.name}
            </p>
            <p className="mt-spacing-xs truncate text-body-sm text-text-secondary">
              {agent.description}
            </p>
            <div className="mt-spacing-sm flex flex-wrap items-center gap-spacing-sm">
              <MarketplaceChip label={agent.category} />
              <MarketplaceRating value={agent.rating} />
            </div>
          </div>
        </div>
        <span className="rounded-md border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper text-text-secondary whitespace-nowrap">
          {agent.price || t("marketplace?.free")}
        </span>
      </div>
      <div className="mt-spacing-md">
        <MarketplaceDetailsTabs activeTab={activeTab} onChange={onTabChange} />
        {activeTab === "profile" ? (
          <div
            role="tabpanel"
            id={MARKETPLACE_PROFILE_PANEL_ID}
            aria-labelledby={MARKETPLACE_PROFILE_TAB_ID}
          >
            <MarketplaceProfileTab details={details} />
          </div>
        ) : (
          <div
            role="tabpanel"
            id={MARKETPLACE_CONFIGURE_PANEL_ID}
            aria-labelledby={MARKETPLACE_CONFIGURE_TAB_ID}
          >
            <MarketplaceConfigureTab details={details} />
          </div>
        )}
      </div>
      {onClose && (
        <div className="mt-spacing-lg flex flex-col gap-spacing-sm sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="primary"
            size="sm"
            className="w-full sm:w-auto !rounded-sm"
            onClick={onUseAgent}
          >
            {t("marketplace?.useThisAgent")}
          </Button>
        </div>
      )}
      <div className="mt-spacing-lg border-t border-border-muted pt-spacing-md">
        <p className="text-body-sm text-text-caption">{t("marketplace?.similarAgents")}</p>
        {similarAgents.length === 0 ? (
          <div className="mt-spacing-sm rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
            {t("marketplace?.noSimilarAgents")}
          </div>
        ) : (
          <div className="mt-spacing-sm space-y-spacing-sm">
            {similarAgents.map((similarAgent) => (
              <div
                key={similarAgent.id}
                className="rounded-md border border-border-default bg-bg-muted p-spacing-sm"
              >
                <div className="flex items-start justify-between gap-spacing-sm">
                  <div className="flex min-w-0 items-start gap-spacing-sm">
                    <div className="flex h-spacing-xl w-spacing-xl items-center justify-center rounded-md border border-border-default bg-bg-elevated text-text-secondary">
                      <HiOutlineChartBar
                        className="h-spacing-md w-spacing-md"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-body-sm font-medium text-text-primary">
                        {similarAgent.name}
                      </p>
                      <p className="mt-spacing-xs truncate text-helper text-text-secondary">
                        {similarAgent.description}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="mt-spacing-sm flex items-center gap-spacing-sm">
                  <MarketplaceChip label={similarAgent.category} />
                  <MarketplaceRating value={similarAgent.rating} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  </div>
  );
};

const AgentMarketplaceCard: FC<{
  agent: MarketplaceAgent;
  onSelect?: (agent: MarketplaceAgent) => void;
  isSelected?: boolean;
}> = ({ agent, onSelect, isSelected = false }) => {
  const { t } = useTranslation("pages");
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

  return (
    <div
      className={`rounded-md border bg-bg-elevated p-spacing-md shadow-sm ${
        isSelected ? "border-border-focus" : "border-border-default"
      } ${onSelect ? "cursor-pointer" : ""}`}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={onSelect ? t("marketplace?.aria?.openAgentDetails", { name: agent.name }) : undefined}
      onClick={handleSelect}
      onKeyDown={handleKeyDown}
    >
      <div className="flex items-start justify-between gap-spacing-sm">
        <div className="flex min-w-0 items-start gap-spacing-sm">
          <div className="flex h-spacing-xl w-spacing-xl items-center justify-center rounded-md border border-border-default bg-bg-muted text-text-secondary">
            <HiOutlineChartBar
              className="h-spacing-md w-spacing-md"
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <p className="text-body-md font-medium text-text-primary">
              {agent.name}
            </p>
            <p className="mt-spacing-xs truncate text-body-sm text-text-secondary">
              {agent.description}
            </p>
          </div>
        </div>
        <IconButton
          icon={IoEyeOutline}
          aria-label={t("marketplace?.aria?.previewAgent", { name: agent.name })}
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            handleSelect();
          }}
          className="flex h-spacing-lg w-spacing-lg items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
        />
      </div>
      <div className="mt-spacing-sm flex items-center gap-spacing-sm">
        <MarketplaceChip label={agent.category} />
        <MarketplaceRating value={agent.rating} />
      </div>
    </div>
  );
};

interface AgentMarketplaceGridProps {
  onBack: () => void;
  onUseAgent?: (agent: StrategyFlowStep["agent"]) => void;
}

const AgentMarketplaceGrid: FC<AgentMarketplaceGridProps> = ({
  onBack,
  onUseAgent,
}) => {
  const { t } = useTranslation("pages");
  const marketplaceTabs = useMemo(
    () =>
      MARKETPLACE_TAB_IDS.map((id) => ({
        id,
        label: t(`marketplace?.tabs?.${id}`),
      })),
    [t],
  );
  const getMarketplaceAgents = useGetMarketplaceAgents();
  const marketplaceAgentsData = useMarketplaceAgentsStore(
    (state) => state.records,
  );
  const agentsLoading = useMarketplaceAgentsStore((state) => state.loading);
  const agentsError = useMarketplaceAgentsStore((state) => state.error);
  const fetchMarketplaceAgents = useMarketplaceAgentsStore(
    (state) => state.fetchAgents,
  );

  const [activeTab, setActiveTab] = useState<MarketplaceTabId>("all");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [activeDetailTab, setActiveDetailTab] =
    useState<MarketplaceDetailsTab>("profile");
  const normalizedQuery = searchQuery.trim().toLowerCase();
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

  // Get all installed agents (By Tenant tab)
  const installedAgents = useMemo(
    () => marketplaceAgents.filter(isInstalledAgent),
    [marketplaceAgents],
  );

  // Recommended agents = not yet installed (same logic as AgentMarketplacePanel)
  const recommendedAgents = useMemo(
    () => marketplaceAgents.filter((agent) => !isInstalledAgent(agent)),
    [marketplaceAgents],
  );

  const tabCounts = useMemo<Record<MarketplaceTabId, number>>(
    () => ({
      all: marketplaceAgents.length,
      tenants: installedAgents.length,
      mine: recommendedAgents.length,
    }),
    [
      marketplaceAgents.length,
      installedAgents.length,
      recommendedAgents.length,
    ],
  );

  const filteredAgents = useMemo(() => {
    let agents: MarketplaceAgent[];

    // Filter by tab
    if (activeTab === "all") {
      agents = marketplaceAgents;
    } else if (activeTab === "mine") {
      agents = recommendedAgents;
    } else if (activeTab === "tenants") {
      agents = installedAgents;
    } else {
      agents = [];
    }

    // Filter by search query
    if (normalizedQuery) {
      agents = agents.filter((agent) => {
        const searchValue =
          `${agent.name} ${agent.description} ${agent.category}`.toLowerCase();
        return searchValue.includes(normalizedQuery);
      });
    }

    return agents;
  }, [
    activeTab,
    normalizedQuery,
    marketplaceAgents,
    installedAgents,
    recommendedAgents,
  ]);

  const selectedAgent = useMemo(
    () =>
      marketplaceAgents.find((agent) => agent.id === selectedAgentId) ?? null,
    [selectedAgentId, marketplaceAgents],
  );
  const selectedDetails = useMemo(
    () => selectedAgent?.details ?? null,
    [selectedAgent],
  );
  const selectedSimilarAgents = useMemo(() => {
    if (!selectedAgent) {
      return [];
    }

    const sourceAgentRecord = marketplaceAgentsData.find(
      (agent) => agent.serialNumber === selectedAgent.serialNumber,
    );
    const sourceSimilarSerials = Array.isArray(sourceAgentRecord?.similarAgents)
      ? sourceAgentRecord.similarAgents
      : [];

    const bySerial = new Map(
      marketplaceAgents.map((agent) => [agent.serialNumber, agent]),
    );
    const seenSerials = new Set<number>();

    const mappedSimilarAgents = sourceSimilarSerials.reduce<MarketplaceAgent[]>(
      (acc, serialNumber) => {
        if (
          seenSerials.has(serialNumber) ||
          serialNumber === selectedAgent.serialNumber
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
    if (filteredAgents.length === 0) {
      setSelectedAgentId(null);
      setIsDetailsOpen(false);
      return;
    }
    if (
      !selectedAgentId ||
      !filteredAgents.some((agent) => agent.id === selectedAgentId)
    ) {
      setSelectedAgentId(filteredAgents[0].id);
      setActiveDetailTab("profile");
      setIsDetailsOpen(false);
    }
  }, [filteredAgents, selectedAgentId]);

  const handleSelectAgent = (agent: MarketplaceAgent) => {
    setSelectedAgentId(agent.id);
    setActiveDetailTab("profile");
    setIsDetailsOpen(true);
  };
  const handleCloseDetails = () => setIsDetailsOpen(false);
  const handleUseSelectedAgent = () => {
    if (!selectedAgent || !selectedDetails) return;

    if (selectedAgent.model && selectedAgent.type) {
      onUseAgent?.({
        model: selectedAgent.model,
        name: selectedAgent.name,
        type: selectedAgent.type,
      });

      setIsDetailsOpen(false);
      setActiveDetailTab("profile");
      onBack();
      return;
    }

    onUseAgent?.({
      name: selectedAgent.name,
      description: selectedAgent.description,
      category: selectedAgent.category,
      rating: selectedAgent.rating,
      price: selectedAgent.price,
      about: selectedDetails.about,
      capabilities: selectedDetails.capabilities,
      useCases: selectedDetails.useCases,
      performanceStats: selectedDetails.performanceStats,
      integrations: selectedDetails.integrations,
      configureInputs: selectedDetails.configureInputs,
      configureOutputs: selectedDetails.configureOutputs,
    });

    setIsDetailsOpen(false);
    setActiveDetailTab("profile");
    onBack();
  };

  if (isExpanded) {
    if (typeof document === "undefined") {
      return null;
    }

    return createPortal(
      <div className="fixed inset-0 z-[2147483647] flex flex-col bg-bg-default">
        {/* Header */}
        <div className="border-b border-border-muted bg-bg-elevated px-spacing-lg py-spacing-md">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-heading-lg font-medium text-text-primary">
                {t("marketplace?.title")}
              </h1>
              <p className="mt-spacing-xs text-body-sm text-text-secondary">
                {t("marketplace?.subtitle")}
              </p>
            </div>
            <IconButton
              icon={BsArrowsAngleExpand}
              aria-label={t("marketplace?.aria?.closeMarketplace")}
              size="md"
              onClick={() => setIsExpanded(false)}
              className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
            />
          </div>

          {/* Search Bar */}
          <div className="mt-spacing-md flex items-center gap-spacing-sm">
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
              onChange={(event) => setSearchQuery(event.target.value)}
              className="w-full bg-transparent text-body-sm text-text-primary placeholder:text-text-secondary focus:outline-none"
            />
            <IconButton
              icon={MdFilterList}
              aria-label={t("marketplace?.aria?.filterAgents")}
              size="md"
              className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg border border-border-default text-text-secondary transition hover:bg-bg-hover"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border-muted bg-bg-elevated px-spacing-lg">
          <div className="flex gap-spacing-lg">
            {marketplaceTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-spacing-sm pt-spacing-xs text-body-sm font-medium ${
                  activeTab === tab.id
                    ? "border-b-2 border-border-focus text-text-primary"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <span>{tab.label}</span>
                <span className="ml-spacing-xs text-text-tertiary">
                  {tabCounts[tab.id].toString().padStart(2, "0")}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto bg-bg-default px-spacing-lg py-spacing-lg">
          {agentsLoading && marketplaceAgentsData.length === 0 ? (
            <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
              {t("marketplace?.loadingAgents")}
            </div>
          ) : agentsError ? (
            <div role="alert" className="flex h-[200px] flex-col items-center justify-center rounded-xl border border-border-default bg-bg-muted px-spacing-xl text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full text-text-secondary">
                <IoAlertCircleOutline className="h-8 w-8" aria-hidden="true" />
              </div>
              <h2 className="mt-spacing-sm text-h3 font-medium text-text-primary">
                Marketplace Unavailable
              </h2>
              <p className="mt-spacing-sm text-body-md text-text-secondary">
                The marketplace is currently down. Try again later.
              </p>
            </div>
          ) : filteredAgents.length === 0 ? (
            <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
              {t("marketplace?.noSearchMatch")}
            </div>
          ) : (
            <div className="grid gap-spacing-md sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredAgents.map((agent) => (
                <AgentMarketplaceCard
                  key={agent.id}
                  agent={agent}
                  onSelect={handleSelectAgent}
                  isSelected={agent.id === selectedAgentId}
                />
              ))}
            </div>
          )}
        </div>

        {isDetailsOpen && selectedAgent && selectedDetails && (
          <div className="absolute inset-0 z-[60]">
            <div
              className="absolute inset-0 bg-black/40"
              onClick={handleCloseDetails}
            />
            <div
              className="absolute right-0 top-0 h-full w-full max-w-md border-l border-border-muted bg-bg-default shadow-xl sm:max-w-lg"
              role="dialog"
              aria-modal="true"
              aria-labelledby={MARKETPLACE_DETAILS_TITLE_ID}
              onClick={(event) => event.stopPropagation()}
            >
              <MarketplaceDetailsPanel
                agent={selectedAgent}
                details={selectedDetails}
                similarAgents={selectedSimilarAgents}
                activeTab={activeDetailTab}
                onTabChange={setActiveDetailTab}
                onClose={handleCloseDetails}
                onUseAgent={handleUseSelectedAgent}
              />
            </div>
          </div>
        )}
      </div>,
      document.body,
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-lg bg-bg-muted/70 font-sans">
      <div className="flex items-center justify-between border-b border-border-muted px-spacing-md py-spacing-sm shrink-0">
        <div className="flex items-center gap-spacing-sm">
          <IconButton
            icon={IoArrowBackOutline}
            aria-label={t("marketplace?.aria?.backToStepConfig")}
            size="sm"
            onClick={onBack}
            className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
          />
          <div className="flex flex-row gap-spacing-8">
            <img src={GridIcon} alt="grid-icon" />
            <p className="text-body-md text-text-primary">{t("marketplace?.projectWorkspace")}</p>
          </div>
        </div>
        <div className="flex items-center gap-spacing-xs">
          <IconButton
            icon={IoSearchOutline}
            aria-label={t("marketplace?.aria?.searchAgents")}
            size="sm"
            onClick={() => setIsSearchOpen((prev) => !prev)}
            className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
          />
          <IconButton
            icon={BsArrowsAngleExpand}
            aria-label={t("marketplace?.aria?.expandMarketplace")}
            size="sm"
            onClick={() => setIsExpanded(true)}
            className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
          />
        </div>
      </div>

      {isSearchOpen && (
        <div className="border-b border-border-muted px-spacing-md py-spacing-sm shrink-0">
          <Input
            type="text"
            placeholder={t("marketplace?.searchAgents")}
            value={searchQuery}
            startIcon={
              <IoSearchOutline
                className="text-text-secondary"
                aria-hidden="true"
              />
            }
            onChange={(event) => setSearchQuery(event.target.value)}
            className="w-full bg-transparent text-body-sm text-text-primary placeholder:text-text-secondary focus:outline-none"
          />
        </div>
      )}

      <div className="px-spacing-md pt-spacing-md shrink-0">
        <div className="flex flex-wrap gap-spacing-md border-b border-border-muted">
          {marketplaceTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-spacing-xs text-body-sm font-medium ${
                activeTab === tab.id
                  ? "border-b-2 border-border-focus text-text-primary"
                  : "text-text-secondary"
              }`}
            >
              <span>{tab.label}</span>
              <span className="ml-spacing-xs rounded-full border border-border-default bg-bg-muted px-spacing-xs py-spacing-xs text-helper text-text-secondary">
                {tabCounts[tab.id].toString().padStart(2, "0")}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-spacing-md py-spacing-md min-h-0">
        {agentsLoading && marketplaceAgentsData.length === 0 ? (
          <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
            {t("marketplace?.loadingAgents")}
          </div>
        ) : agentsError ? (
          <div role="alert" className="flex h-[200px] flex-col items-center justify-center rounded-xl border border-border-default bg-bg-muted px-spacing-xl text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full text-text-secondary">
              <IoAlertCircleOutline className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2 className="mt-spacing-sm text-h3 font-medium text-text-primary">
              Marketplace Unavailable
            </h2>
            <p className="mt-spacing-sm text-body-md text-text-secondary">
              The marketplace is currently down. Try again later.
            </p>
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
            {t("marketplace?.noSearchMatch")}
          </div>
        ) : (
          <div className="grid gap-spacing-md sm:grid-cols-2 lg:grid-cols-3 pb-spacing-lg">
            {filteredAgents.map((agent) => (
              <AgentMarketplaceCard
                key={agent.id}
                agent={agent}
                onSelect={handleSelectAgent}
                isSelected={agent.id === selectedAgentId}
              />
            ))}
          </div>
        )}
      </div>

      {isDetailsOpen && selectedAgent && selectedDetails && (
        <div className="absolute inset-0 z-[60]">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={handleCloseDetails}
          />
          <div
            className="absolute right-0 top-0 h-full w-full max-w-md border-l border-border-muted bg-bg-default shadow-xl sm:max-w-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby={MARKETPLACE_DETAILS_TITLE_ID}
            onClick={(event) => event.stopPropagation()}
          >
            <MarketplaceDetailsPanel
              agent={selectedAgent}
              details={selectedDetails}
              similarAgents={selectedSimilarAgents}
              activeTab={activeDetailTab}
              onTabChange={setActiveDetailTab}
              onClose={handleCloseDetails}
              onUseAgent={handleUseSelectedAgent}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default AgentMarketplaceGrid;
