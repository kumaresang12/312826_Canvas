import { IconButton, Typography } from "@reinvention-ai/canvas-core";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type KeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { HiOutlineChartBar } from "react-icons/hi";
import {
  IoArrowBackOutline,
  // IoCheckmarkCircle,
  IoEyeOutline,
  IoStar,
} from "react-icons/io5";

import { useGetAgentById, type AgentDetailsResponse } from "../api/session-api";
import AppTooltip from "./AppTooltip";
import cpuChipIcon from "../icons/cpu-chip-02.svg";
import linkBrokenIcon from "../icons/link-broken.svg";
import linkIcon from "../icons/link.svg";
import type { StrategyFlowStep } from "../utils/journeyFlowTypes";

interface StepAgentProps {
  /** Step data from strategy flow (contains agent when assigned). */
  step?: StrategyFlowStep | null;
  /** Called when a user selects an agent but hasn't saved yet (pending selection) */
  onSelectPendingAgent?: (
    agent: { name?: string; description?: string; category?: string } | null,
  ) => void;
  /** The currently committed agent for the step (from store). Used to render committed vs pending state. */
  committedAgent?: StrategyFlowStep["agent"] | null;
}

type AgentTab = "profile" | "configure";
type PerformanceStat = {
  label: string;
  value: string;
};
type ConfigureItem = {
  title: string;
  description: string;
  options: string[];
};
type AgentViewModel = {
  name: string;
  description?: string;
  badge: string;
  ratingDisplay: number;
  about: string;
  capabilities: string[];
  price?: string;
  useCases: string[];
  performanceStats: PerformanceStat[];
  integrations: string[];
  configureInputs: ConfigureItem[];
  configureOutputs: ConfigureItem[];
};

type AgentSkillPayload = {
  id?: string;
  name?: string;
  description?: string;
  examples?: string[];
};

type AgentCardPayload = {
  name?: string;
  description?: string;
  provider?: string;
  version?: string;
  capabilities?: Record<string, boolean>;
  region?: string[];
  defaultInputModes?: string[];
  defaultOutputModes?: string[];
  model?: {
    name?: string;
  };
  pricing?: Record<string, unknown>;
  skills?: AgentSkillPayload[];
};

type AgentMatchPayload = {
  agentId?: string;
  agentName?: string;
  agentType?: string;
  description?: string;
  provider?: string;
  version?: string;
  tags?: string[];
  supportedInputModes?: string[];
  supportedOutputModes?: string[];
  skills?: AgentSkillPayload[];
  agentCard?: AgentCardPayload;
  marketplaceUseCases?: { title?: string; description?: string }[];
  marketplaceDescription?: string;
  marketplaceIntegration?: string[];
  marketplaceCapabilities?: string[];
  marketplaceRoiAndValue?: Record<string, unknown>;
};

type SecondaryAgentMatchPayload = {
  agent?: AgentMatchPayload;
  agentId?: string;
  score?: number;
};

type AgentMatchesPayload = {
  primaryAgent?: AgentMatchPayload;
  primaryScore?: number;
  secondaryAgents?: SecondaryAgentMatchPayload[];
};

const DEFAULT_TOOL_LABEL = "Genwizard";

// Shared in-flight cache to avoid duplicate network calls for the same agent id.
const agentDetailsInFlight = new Map<string, Promise<AgentDetailsResponse>>();
const agentDetailsResolved = new Map<string, AgentDetailsResponse>();

const fetchAgentDetailsOnce = (
  agentId: string,
  fetcher: (id: string) => Promise<AgentDetailsResponse>,
): Promise<AgentDetailsResponse> => {
  const normalizedId = agentId.trim();
  const cachedDetails = agentDetailsResolved.get(normalizedId);

  if (cachedDetails) {
    return Promise.resolve(cachedDetails);
  }

  const existingRequest = agentDetailsInFlight.get(normalizedId);
  if (existingRequest) {
    return existingRequest;
  }

  const request = fetcher(normalizedId)
    .then((details) => {
      agentDetailsResolved.set(normalizedId, details);
      return details;
    })
    .finally(() => {
      agentDetailsInFlight.delete(normalizedId);
    });

  agentDetailsInFlight.set(normalizedId, request);
  return request;
};

const getString = (value: unknown) =>
  typeof value === "string" && value.trim().length > 0 ? value : undefined;
const getStringArray = (value: unknown) =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is string =>
          typeof entry === "string" && entry.trim().length > 0,
      )
    : [];
const getPerformanceStats = (value: unknown): PerformanceStat[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return undefined;
      const record = entry as Record<string, unknown>;
      const label = getString(record.label);
      const data = getString(record.value);
      if (!label || !data) return undefined;
      return { label, value: data };
    })
    .filter((entry): entry is PerformanceStat => Boolean(entry));
};
const getConfigureItems = (value: unknown): ConfigureItem[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return undefined;
      const record = entry as Record<string, unknown>;
      const title = getString(record.title) ?? getString(record.label);
      const description =
        getString(record.description) ?? getString(record.subtitle);
      const options = getStringArray(record.options ?? record.values);
      if (!title || !description || options.length === 0) return undefined;
      return { title, description, options };
    })
    .filter((entry): entry is ConfigureItem => Boolean(entry));
};

const getToolNameFromAgentMatches = (value: unknown): string | undefined => {
  const resolveFromRecord = (record: Record<string, unknown>) => {
    const toolMetadata = record.toolMetadata;
    if (!toolMetadata || typeof toolMetadata !== "object") return undefined;
    return getString((toolMetadata as Record<string, unknown>).tool_name);
  };

  if (typeof value === "string") {
    const normalized = value.trim();
    if (!normalized) return undefined;
    try {
      const parsed = JSON.parse(normalized);
      if (!parsed || typeof parsed !== "object") return undefined;
      return resolveFromRecord(parsed as Record<string, unknown>);
    } catch {
      return undefined;
    }
  }

  if (value && typeof value === "object") {
    return resolveFromRecord(value as Record<string, unknown>);
  }

  return undefined;
};

const getToolDisplayName = (
  toolName: string | undefined,
): string | undefined => {
  if (!toolName) return undefined;
  const normalized = toolName.trim();
  if (!normalized) return undefined;
  return normalized.toLowerCase().startsWith("mcp:")
    ? normalized
    : `mcp: ${normalized}`;
};

const getObject = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;

const getPricingDisplay = (value: unknown): string | undefined => {
  const record = getObject(value);
  if (!record) return undefined;

  const pricingObj = getObject(record.pricing) ?? record;
  const currency = getString(pricingObj.currency) ?? "USD";

  const pricePerRun = pricingObj.pricePerRun;
  if (typeof pricePerRun === "number" && Number.isFinite(pricePerRun)) {
    return String(pricePerRun);
  }
  if (typeof pricePerRun === "string" && pricePerRun.trim()) {
    return pricePerRun.trim();
  }

  const ratePerRequestRaw =
    typeof pricingObj.ratePerRequest === "number"
      ? pricingObj.ratePerRequest
      : typeof pricingObj.ratePerRequest === "string" &&
          pricingObj.ratePerRequest.trim()
        ? Number(pricingObj.ratePerRequest)
        : undefined;

  if (
    typeof ratePerRequestRaw === "number" &&
    Number.isFinite(ratePerRequestRaw)
  ) {
    return `${currency} ${ratePerRequestRaw}`;
  }

  return undefined;
};

const toSkillPayloadList = (value: unknown): AgentSkillPayload[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const skills: AgentSkillPayload[] = [];
  value.forEach((entry) => {
    const record = getObject(entry);
    if (!record) {
      return;
    }

    skills.push({
      id: getString(record.id),
      name: getString(record.name),
      description: getString(record.description),
      examples: getStringArray(record.examples),
    });
  });

  return skills;
};

const toAgentMatchPayload = (value: unknown): AgentMatchPayload | null => {
  const record = getObject(value);
  if (!record) {
    return null;
  }

  const agentCardRecord = getObject(record.agentCard);
  const modelRecord = getObject(agentCardRecord?.model);
  const marketplaceRecord = getObject(record.marketplaceInfo);

  return {
    agentId: getString(record.agentId ?? record.agent_id),
    agentName: getString(record.agentName ?? record.agent_name),
    agentType: getString(record.agentType ?? record.agent_type),
    description: getString(record.description),
    provider: getString(record.provider),
    version: getString(record.version),
    tags: getStringArray(record.tags),
    supportedInputModes: getStringArray(
      record.supportedInputModes ?? record.supported_input_modes,
    ),
    supportedOutputModes: getStringArray(
      record.supportedOutputModes ?? record.supported_output_modes,
    ),
    skills: toSkillPayloadList(record.skills),
    agentCard: agentCardRecord
      ? {
          name: getString(agentCardRecord.name),
          description: getString(agentCardRecord.description),
          provider: getString(agentCardRecord.provider),
          version: getString(agentCardRecord.version),
          capabilities: Object.entries(
            agentCardRecord.capabilities ?? {},
          ).reduce<Record<string, boolean>>((acc, [key, entry]) => {
            if (typeof entry === "boolean") {
              acc[key] = entry;
            }
            return acc;
          }, {}),
          region: getStringArray(agentCardRecord.region),
          defaultInputModes: getStringArray(agentCardRecord.defaultInputModes),
          defaultOutputModes: getStringArray(
            agentCardRecord.defaultOutputModes,
          ),
          skills: toSkillPayloadList(agentCardRecord.skills),
          pricing: getObject(agentCardRecord.pricing) ?? undefined,
          model: modelRecord
            ? {
                name: getString(modelRecord.name),
              }
            : undefined,
        }
      : undefined,
    marketplaceUseCases: Array.isArray(marketplaceRecord?.usecases)
      ? (marketplaceRecord!.usecases as unknown[])
          .map((uc) => {
            const r = getObject(uc);
            if (!r) return undefined;
            return {
              title: getString(r.title),
              description: getString(r.description),
            } as { title?: string; description?: string } | undefined;
          })
          .filter((entry): entry is { title?: string; description?: string } =>
            Boolean(entry),
          )
      : undefined,
    marketplaceDescription: getString(marketplaceRecord?.description),
    marketplaceIntegration: getStringArray(marketplaceRecord?.integration),
    marketplaceCapabilities: getStringArray(marketplaceRecord?.capabilities),
    marketplaceRoiAndValue: getObject(marketplaceRecord?.roiAndValue),
  };
};

const parseAgentMatchesPayload = (
  value: unknown,
): AgentMatchesPayload | null => {
  let parsed: unknown = value;

  if (typeof value === "string") {
    const normalized = value.trim();
    if (!normalized) {
      return null;
    }

    try {
      parsed = JSON.parse(normalized);
    } catch {
      return null;
    }
  }

  const record = getObject(parsed);
  if (!record) {
    return null;
  }

  const primaryAgent = toAgentMatchPayload(
    record.primaryAgent ?? record.primary_agent,
  );
  const primaryScore =
    typeof record.primaryScore === "number"
      ? record.primaryScore
      : typeof record.primary_score === "number"
        ? record.primary_score
        : undefined;
  const secondaryAgents: SecondaryAgentMatchPayload[] = [];

  const secondaryAgentEntries =
    (Array.isArray(record.secondaryAgents)
      ? record.secondaryAgents
      : Array.isArray(record.secondary_agents)
        ? record.secondary_agents
        : []) as unknown[];

  if (secondaryAgentEntries.length > 0) {
    secondaryAgentEntries.forEach((entry) => {
      const entryRecord = getObject(entry);
      if (!entryRecord) {
        return;
      }

      const nestedAgent = toAgentMatchPayload(entryRecord.agent);
      const directAgentId = getString(
        entryRecord.agentId ?? entryRecord.agent_id,
      );
      const resolvedAgentId = directAgentId ?? nestedAgent?.agentId;

      if (!nestedAgent && !resolvedAgentId) {
        return;
      }

      secondaryAgents.push({
        agent: nestedAgent ?? undefined,
        agentId: resolvedAgentId,
        score:
          typeof entryRecord.score === "number"
            ? entryRecord.score
            : typeof entryRecord.agentScore === "number"
              ? entryRecord.agentScore
              : typeof entryRecord.agent_score === "number"
                ? entryRecord.agent_score
                : undefined,
      });
    });
  }

  if (!primaryAgent && secondaryAgents.length === 0) {
    return null;
  }

  return {
    primaryAgent: primaryAgent ?? undefined,
    primaryScore,
    secondaryAgents,
  };
};

const toRatingDisplay = (score: number | undefined): number => {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return 4.9;
  }

  const normalized = score <= 1 ? score * 5 : score;
  return Math.max(0, Math.min(5, normalized));
};

const normalizeName = (value: string | undefined): string =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const toReadableCapabilityLabel = (value: string): string =>
  value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

const getAgentIdFromStep = (
  step?: StrategyFlowStep | null,
): string | undefined => {
  if (!step) return undefined;

  const stepRecord = step as Record<string, unknown>;
  const topLevelAgentId = getString(stepRecord.agent_id ?? stepRecord.agentId);
  if (topLevelAgentId) {
    return topLevelAgentId;
  }

  const agentRecord = getObject(step.agent);
  const nestedAgentId = getString(
    agentRecord?.agent_id ?? agentRecord?.agentId ?? agentRecord?.id,
  );
  return nestedAgentId;
};

const toAgentMatchPayloadFromDetails = (
  details: AgentDetailsResponse,
): AgentMatchPayload => {
  const card = details.agent_card;
  const capabilities = getStringArray(details.marketplace_info?.capabilities);
  const integrations = getStringArray(details.marketplace_info?.integration);
  const useCases = Array.isArray(details.marketplace_info?.usecases)
    ? details
        .marketplace_info!.usecases.map((entry) => ({
          title: getString(entry?.title),
          description: getString(entry?.description),
        }))
        .filter((entry) => Boolean(entry.title || entry.description))
    : [];

  return {
    agentId: details.agent_id,
    agentName: details.display_name ?? details.agent_name ?? card?.name,
    agentType: details.agent_type,
    description: details.description ?? card?.description,
    provider: details.provider ?? card?.provider,
    version: details.version ?? card?.version,
    tags: getStringArray(details.tags),
    supportedInputModes: getStringArray(details.supported_input_modes),
    supportedOutputModes: getStringArray(details.supported_output_modes),
    skills: toSkillPayloadList(details.skills ?? card?.skills),
    agentCard: card
      ? {
          name: getString(card.name),
          description: getString(card.description),
          provider: getString(card.provider),
          version: getString(card.version),
          capabilities: Object.entries(card.capabilities ?? {}).reduce<
            Record<string, boolean>
          >((acc, [key, value]) => {
            if (typeof value === "boolean") {
              acc[key] = value;
            }
            return acc;
          }, {}),
          region: getStringArray(card.region),
          defaultInputModes: getStringArray(card.defaultInputModes),
          defaultOutputModes: getStringArray(card.defaultOutputModes),
          pricing: getObject(card.pricing),
          skills: toSkillPayloadList(card.skills),
          model: card.model
            ? {
                name: getString(card.model.name),
              }
            : undefined,
        }
      : undefined,
    marketplaceDescription: getString(details.marketplace_info?.description),
    marketplaceCapabilities: capabilities,
    marketplaceIntegration: integrations,
    marketplaceUseCases: useCases,
    marketplaceRoiAndValue:
      getObject(details.marketplace_info?.roiAndValue) ??
      getObject(details["pricing"]),
  };
};

const buildAgentViewModelFromMatchPayload = (
  payload: AgentMatchPayload,
  score?: number,
): AgentViewModel => {
  const card = payload.agentCard;
  const skills =
    (payload.skills && payload.skills.length > 0
      ? payload.skills
      : undefined) ??
    card?.skills ??
    [];
  const capabilityFlags = Object.entries(card?.capabilities ?? {})
    .filter(([, enabled]) => enabled)
    .map(([key]) => toReadableCapabilityLabel(key));
  const skillCapabilities = skills
    .map((skill) => skill.name)
    .filter(
      (entry): entry is string =>
        typeof entry === "string" && entry.trim().length > 0,
    );
  const marketplaceCapabilities = (payload.marketplaceCapabilities ?? []).map(
    (c) => toReadableCapabilityLabel(c),
  );
  const capabilities =
    marketplaceCapabilities.length > 0
      ? marketplaceCapabilities
      : capabilityFlags.length > 0
        ? capabilityFlags
        : skillCapabilities;
  const useCases = skills
    .map((skill) => skill.description)
    .filter(
      (entry): entry is string =>
        typeof entry === "string" && entry.trim().length > 0,
    );
  const badge = payload.agentType ?? "Strategy";
  // Prefer marketplace usecases/description/integration when available
  const marketplaceUseCases =
    payload.marketplaceUseCases
      ?.map((uc) => uc.description ?? uc.title ?? "")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0) ?? [];
  const marketplaceDescription = payload.marketplaceDescription;
  const marketplaceIntegration =
    payload.marketplaceIntegration ?? card?.region ?? [];

  return {
    name: payload.agentName || card?.name || "Agent",
    description:
      payload.description ||
      card?.description ||
      marketplaceDescription ||
      "Market Intelligence Agent provides comprehensive market analysis and insights to help you make informed decisions.",
    badge,
    ratingDisplay: toRatingDisplay(score),
    about:
      card?.description ||
      payload.description ||
      marketplaceDescription ||
      "The Market Intelligence Agent continuously analyzes market data to uncover trends, competitor movements, and customer signals. It helps teams make data-backed strategic decisions faster by turning raw market information into clear, actionable insights.",
    capabilities:
      capabilities.length > 0
        ? capabilities
        : ["Market Analysis", "Trend Detection"],
    price:
      getPricingDisplay(card?.pricing ?? payload.marketplaceRoiAndValue) ??
      "FREE",
    useCases:
      marketplaceUseCases.length > 0
        ? marketplaceUseCases
        : useCases.length > 0
          ? useCases
          : [
              "Strategic market entry analysis",
              "Competitor monitoring",
              "Industry trend identification",
            ],
    performanceStats: [
      { label: "Accuracy", value: "94%" },
      { label: "Speed", value: "2s" },
      { label: "Reliability", value: "99.5%" },
    ],
    integrations:
      marketplaceIntegration && marketplaceIntegration.length > 0
        ? marketplaceIntegration
        : card?.region && card.region.length > 0
          ? card.region
          : ["Bloomberg", "Reuters", "LinkedIn"],
    configureInputs: [
      {
        title: "Industry",
        description: "Target industry or sector",
        options: ["FinTech", "Healthcare", "Retail"],
      },
      {
        title: "Market Region",
        description: "Geographic focus",
        options: ["India", "APAC", "North America"],
      },
    ],
    configureOutputs: [
      {
        title: "Market Trends",
        description: "Emerging and declining trends",
        options: ["AI-led automation growing 28% QoQ"],
      },
      {
        title: "Competitor Insights",
        description: "Key competitor moves",
        options: ["Competitor X reduced pricing by 12%"],
      },
    ],
  };
};

const buildAgentViewModel = (
  agentMeta: Record<string, unknown>,
): AgentViewModel => {
  const name = getString(agentMeta.name) ?? "Agent";
  const description =
    getString(agentMeta.description) ??
    "Market Intelligence Agent provides comprehensive market analysis and insights to help you make informed decisions.";
  const badge =
    getString(agentMeta.category) ?? getString(agentMeta.type) ?? "Strategy";
  const ratingValue =
    typeof agentMeta.rating === "number"
      ? agentMeta.rating
      : typeof agentMeta.score === "number"
        ? agentMeta.score
        : undefined;
  const ratingDisplay = ratingValue ?? 4.9;
  const about =
    getString(agentMeta.about) ??
    "The Market Intelligence Agent continuously analyzes market data to uncover trends, competitor movements, and customer signals. It helps teams make data-backed strategic decisions faster by turning raw market information into clear, actionable insights.";
  const capabilities = getStringArray(agentMeta.capabilities);
  const useCases = getStringArray(agentMeta.useCases);
  const integrations = getStringArray(agentMeta.integrations);
  const performanceStats = getPerformanceStats(agentMeta.performanceStats);
  const configureInputs = getConfigureItems(
    agentMeta.configureInputs ?? agentMeta.inputs,
  );
  const configureOutputs = getConfigureItems(
    agentMeta.configureOutputs ?? agentMeta.outputs,
  );
  const price =
    getPricingDisplay(
      agentMeta.pricing ?? getObject(agentMeta.agentCard)?.pricing ?? agentMeta,
    ) ??
    getString(agentMeta.price) ??
    getString(agentMeta.cost) ??
    "FREE";

  return {
    name,
    description,
    badge,
    ratingDisplay,
    about,
    capabilities:
      capabilities.length > 0
        ? capabilities
        : ["Market Analysis", "Trend Detection"],
    price,
    useCases:
      useCases.length > 0
        ? useCases
        : [
            "Strategic market entry analysis",
            "Competitor monitoring",
            "Industry trend identification",
          ],
    performanceStats:
      performanceStats.length > 0
        ? performanceStats
        : [
            { label: "Accuracy", value: "94%" },
            { label: "Speed", value: "2s" },
            { label: "Reliability", value: "99.5%" },
          ],
    integrations:
      integrations.length > 0
        ? integrations
        : ["Bloomberg", "Reuters", "LinkedIn"],
    configureInputs:
      configureInputs.length > 0
        ? configureInputs
        : [
            {
              title: "Industry",
              description: "Target industry or sector",
              options: ["FinTech", "Healthcare", "Retail"],
            },
            {
              title: "Market Region",
              description: "Geographic focus",
              options: ["India", "APAC", "North America"],
            },
          ],
    configureOutputs:
      configureOutputs.length > 0
        ? configureOutputs
        : [
            {
              title: "Market Trends",
              description: "Emerging and declining trends",
              options: ["AI-led automation growing 28% QoQ"],
            },
            {
              title: "Competitor Insights",
              description: "Key competitor moves",
              options: ["Competitor X reduced pricing by 12%"],
            },
          ],
  };
};

const EmptyState: FC<{ message: string }> = ({ message }) => (
  <div className="rounded-md border border-border-muted bg-bg-elevated px-spacing-md py-spacing-md">
    <p className="mt-spacing-xs text-body-md text-text-secondary">{message}</p>
  </div>
);

const AgentLoadingCard: FC<{ label?: string }> = ({ label }) => {
  const { t } = useTranslation('status');
  return (
  <div className="rounded-md border border-border-default bg-bg-muted px-spacing-md py-spacing-md shadow-sm animate-pulse">
    <div className="flex items-center gap-spacing-md">
      <div className="h-spacing-xxl w-spacing-xxl rounded-md border border-border-default bg-bg-default" />
      <div className="min-w-0 flex-1">
        <div className="h-4 w-48 rounded bg-bg-elevated" />
        <div className="mt-spacing-xs h-3 w-32 rounded bg-bg-elevated" />
        <div className="mt-spacing-sm h-3 w-64 rounded bg-bg-elevated" />
      </div>
    </div>
    <p className="mt-spacing-sm text-helper text-text-secondary">
      {label ?? t('loading?.agentDetails')}
    </p>
  </div>
  );
};

const AgentChip: FC<{ label: string; className?: string }> = ({
  label,
  className,
}) => (
  <span
    className={`rounded-full border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper text-text-secondary ${className ?? ""}`}
  >
    {label}
  </span>
);

const AgentRating: FC<{ value: number }> = ({ value }) => (
  <span className="flex items-center gap-spacing-xs text-helper text-text-secondary">
    <IoStar
      className="h-spacing-md w-spacing-md text-accent-gold"
      aria-hidden="true"
    />
    {value.toFixed(1)}
  </span>
);

const AgentIcon: FC = () => (
  <div className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-md border border-border-default bg-bg-default text-text-secondary sm:h-spacing-xxl sm:w-spacing-xxl">
    <HiOutlineChartBar
      className="h-spacing-lg w-spacing-lg"
      aria-hidden="true"
    />
  </div>
);

const AgentCard: FC<{
  model: AgentViewModel;
  onOpen: () => void;
  onMap?: () => void;
  isSelected: boolean;
  isMapped?: boolean;
  isPending?: boolean;
  toolName?: string;
}> = ({
  model,
  onOpen,
  onMap,
  isSelected,
  isMapped = false,
  isPending = false,
  toolName = DEFAULT_TOOL_LABEL,
}) => {
  const { t: tAgent } = useTranslation('agentCreation');
  const handleCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <div
      className={`relative rounded-md border bg-bg-muted px-spacing-md py-spacing-md shadow-sm sm:px-spacing-md ${
        isSelected ? "border-border-focus" : "border-border-default"
      }`}
      role="button"
      tabIndex={0}
      aria-label={tAgent('stepAgent?.openDetailsFor', { name: model.name })}
      onClick={onOpen}
      onKeyDown={handleCardKeyDown}
    >
      {isSelected && (
        <div className="pointer-events-none absolute right-0 top-0 flex h-spacing-xl w-spacing-xl items-center justify-center text-text-primary">
          {/* <IoCheckmarkCircle
            className="h-spacing-lg w-spacing-lg text-accent-teal"
            aria-hidden="true"
          /> */}
        </div>
      )}
      {model.description ? (
        <div className="flex items-start gap-spacing-md">
          <AgentIcon />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-spacing-sm">
              <div className="min-w-0 flex-1" style={{ minWidth: '140px' }}>
                <p className="text-body-md font-normal text-text-primary truncate">
                  {model.name}
                </p>
                {/* <p className="mt-spacing-xs truncate text-body-sm text-text-secondary">
                  {model.description}
                </p> */}
                <div className="mt-spacing-xs flex flex-wrap items-center gap-spacing-sm">
                  <AgentChip
                    label={model.badge}
                    className="inline-block max-w-[8rem] truncate align-middle"
                  />
                  <AgentRating value={model.ratingDisplay} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-spacing-sm">
                <div
                  className="flex h-8 min-w-0 w-fit max-w-[8.5rem] items-center gap-2 rounded border border-border-default bg-bg-white px-2.5 select-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  <img
                    src={cpuChipIcon}
                    alt=""
                    width="14"
                    height="14"
                    aria-hidden="true"
                  />
                  <AppTooltip content={toolName}>
                    <Typography
                      variant="body-sm"
                      as="span"
                      className="block truncate text-helper text-text-secondary"
                    >
                      {toolName}
                    </Typography>
                  </AppTooltip>
                </div>
                <div
                  className="inline-flex h-8 items-center gap-1 rounded border border-border-default bg-bg-white px-3 select-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="justify-start text-text-primary text-helper font-medium font-sans leading-6">
                    {model.price}
                  </div>
                  <Typography
                    variant="body-sm"
                    as="span"
                    className="text-text-secondary text-sidebar-section font-normal font-sans leading-5"
                  >
                    {tAgent('stepAgent?.perRequest')}
                  </Typography>
                </div>
                {isMapped || isPending ? (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-md border border-border-focus bg-bg-white px-4 text-helper font-medium text-text-primary transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <img
                      src={linkBrokenIcon}
                      alt=""
                      width="16"
                      height="16"
                      className="mr-2"
                      aria-hidden="true"
                    />
                    {tAgent('stepAgent?.removeMappedAgent')}
                  </button>
                ) : (
                  onMap && (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      onClick={(e) => {
                        e.stopPropagation();
                      }}
                      className="inline-flex h-8 items-center justify-center rounded-md px-4 border border-border-focus bg-bg-default text-text-primary text-helper font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <img
                        src={linkIcon}
                        alt=""
                        width="16"
                        height="16"
                        className="mr-2"
                        aria-hidden="true"
                      />
                      {tAgent('stepAgent?.mapAgent')}
                    </button>
                  )
                )}
                <div className="h-8 w-8 flex items-center justify-center rounded-md border border-border-default bg-bg-white text-text-secondary flex-shrink-0">
                  <IconButton
                    icon={IoEyeOutline}
                    aria-label={tAgent('stepAgent?.openDetails')}
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen();
                    }}
                    className="h-6 w-6 flex items-center justify-center rounded text-text-secondary transition hover:bg-bg-hover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-spacing-md">
          <AgentIcon />
          <div className="min-w-0 flex-1">
            <p className="text-body-md font-normal text-text-primary truncate">
              {model.name}
            </p>
            <div className="mt-spacing-xs flex flex-wrap items-center gap-spacing-sm">
              <AgentChip
                label={model.badge}
                className="inline-block max-w-[8rem] truncate align-middle"
              />
              <AgentRating value={model.ratingDisplay} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-spacing-sm">
            <div
              className="flex h-8 min-w-0 w-fit max-w-[8.5rem] items-center gap-2 rounded border border-border-default bg-bg-white px-2.5 select-none"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={cpuChipIcon}
                alt=""
                width="14"
                height="14"
                aria-hidden="true"
              />
              <AppTooltip content={toolName}>
                <Typography
                  variant="body-sm"
                  as="span"
                  className="block truncate text-helper text-text-secondary"
                >
                  {toolName}
                </Typography>
              </AppTooltip>
            </div>
            <div
              className="inline-flex h-8 items-center rounded border border-border-default bg-bg-white px-3 select-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="justify-start text-text-primary text-helper font-medium font-sans leading-6">
                FREE
              </div>
            </div>
            {isMapped || isPending ? (
              <button
                type="button"
                disabled
                aria-disabled="true"
                onClick={(e) => {
                  e.stopPropagation();
                }}
                className="inline-flex h-8 items-center justify-center rounded-md border border-border-focus bg-bg-white px-4 text-helper font-medium text-text-primary transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                <img
                  src={linkBrokenIcon}
                  alt=""
                  width="14"
                  height="14"
                  className="mr-2"
                  aria-hidden="true"
                />
                {tAgent('stepAgent?.removeMappedAgent')}
              </button>
            ) : (
              onMap && (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  className="inline-flex h-8 items-center justify-center rounded-md border border-border-focus bg-bg-white px-4 text-helper font-medium text-text-primary transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <img
                    src={linkIcon}
                    alt=""
                    width="14"
                    height="14"
                    className="mr-2"
                    aria-hidden="true"
                  />
                  {tAgent('stepAgent?.mapAgent')}
                </button>
              )
            )}
            <div className="h-8 w-8 flex items-center justify-center rounded-md border border-border-default bg-bg-white text-text-secondary flex-shrink-0">
              <IconButton
                icon={IoEyeOutline}
                aria-label={tAgent('stepAgent?.openDetails')}
                size="sm"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen();
                }}
                className="h-6 w-6 flex items-center justify-center rounded text-text-secondary transition hover:bg-bg-hover"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const AgentDetailsHeader: FC<{
  onClose: () => void;
  title?: string;
  subtitle?: string;
}> = ({
  onClose,
  title,
  subtitle,
}) => {
  const { t: tAgent } = useTranslation('agentCreation');
  const resolvedTitle = title ?? tAgent('stepAgent?.mappedAgentDetails');
  const resolvedSubtitle = subtitle ?? tAgent('stepAgent?.defineNextAction');
  return (
  <div className="border-b border-border-muted px-spacing-md py-spacing-md sm:px-spacing-md">
    <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-spacing-sm min-w-0">
        <IconButton
          icon={IoArrowBackOutline}
          aria-label={tAgent('stepAgent?.backToAgentCard')}
          size="sm"
          onClick={onClose}
          className="h-10 w-10 flex items-center justify-center rounded-md text-text-secondary transition hover:bg-bg-hover flex-shrink-0"
        />
        <div className="min-w-0">
          <p className="text-h3 font-semibold text-text-primary text-left break-words">
            {resolvedTitle}
          </p>
          <p className="text-body-sm text-text-secondary text-left break-words">
            {resolvedSubtitle}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center">
        {/* Explore action moved to StepsList header */}
        <div />
      </div>
    </div>
  </div>
  );
};

const AgentSummaryCard: FC<{
  model: AgentViewModel;
  onMapAgent?: () => void;
  onRemoveMapping?: () => void;
  isMapped?: boolean;
  isPending?: boolean;
  toolName?: string;
}> = ({
  model,
  onMapAgent,
  onRemoveMapping,
  isMapped = false,
  isPending = false,
  toolName = DEFAULT_TOOL_LABEL,
}) => {
  const { t: tAgent } = useTranslation('agentCreation');
  return (
  <div className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-md">
    <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-start sm:justify-between sm:gap-spacing-md">
      <div className="flex items-start gap-spacing-sm" style={{ minWidth: '140px' }}>
        <AgentIcon />
        <div className="min-w-0">
          <p className="text-body-md font-normal text-text-primary">
            {model.name}
          </p>
          <div className="mt-spacing-xs flex flex-wrap items-center gap-spacing-sm">
            <AgentChip label={model.badge} />
            <AgentRating value={model.ratingDisplay} />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-spacing-sm sm:shrink-0">
        <div className="flex h-10 min-w-0 w-fit max-w-[12rem] items-center gap-2 rounded border border-border-default bg-bg-default px-2">
          <img
            src={cpuChipIcon}
            alt=""
            width="16"
            height="16"
            aria-hidden="true"
          />
          <AppTooltip content={toolName}>
            <Typography
              variant="body-sm"
              as="span"
              className="block truncate text-text-secondary text-helper font-normal font-sans leading-5"
            >
              {toolName}
            </Typography>
          </AppTooltip>
        </div>
        <div className="inline-flex h-10 items-center gap-2 rounded border border-border-default bg-bg-default px-3">
          <div className="justify-start text-text-primary text-helper font-medium font-sans leading-6">
            {model.price}
          </div>
          <Typography
            variant="body-sm"
            as="span"
            className="text-text-secondary text-sidebar-section font-normal font-sans leading-5"
          >
            {tAgent('stepAgent?.perRequest')}
          </Typography>
        </div>
        {(isMapped || isPending) && onRemoveMapping ? (
          <div className="ml-2">
            <button
              type="button"
              disabled
              aria-disabled="true"
              onClick={(e) => {
                e.stopPropagation();
              }}
              className="inline-flex h-8 items-center justify-center rounded-md border border-border-focus bg-bg-white px-4 text-helper font-medium text-text-primary transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            >
              <img
                src={linkBrokenIcon}
                alt=""
                width="14"
                height="14"
                className="mr-2"
                aria-hidden="true"
              />
              {tAgent('stepAgent?.removeMappedAgent')}
            </button>
          </div>
        ) : onMapAgent ? (
          <div className="ml-2">
            <button
              type="button"
              disabled
              aria-disabled="true"
              onClick={(e) => {
                e.stopPropagation();
              }}
              className="inline-flex h-8 items-center justify-center rounded-md border border-border-focus bg-bg-white px-4 text-helper font-medium text-text-primary transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            >
              <img
                src={linkIcon}
                alt=""
                width="14"
                height="14"
                className="mr-2"
                aria-hidden="true"
              />
              {tAgent('stepAgent?.mapAgent')}
            </button>
          </div>
        ) : null}
        <div />
      </div>
    </div>
  </div>
  );
};

const AgentTabs: FC<{
  activeTab: AgentTab;
  onChange: (tab: AgentTab) => void;
}> = ({ activeTab, onChange }) => {
  const { t: tAgent } = useTranslation('agentCreation');
  return (
  <div
    className="flex gap-spacing-md border-b border-border-muted overflow-x-auto whitespace-nowrap"
    role="tablist"
    aria-label={tAgent('stepAgent?.tabsAria')}
  >
    <button
      type="button"
      onClick={() => onChange("profile")}
      id={AGENT_PROFILE_TAB_ID}
      role="tab"
      aria-selected={activeTab === "profile"}
      aria-controls={AGENT_PROFILE_PANEL_ID}
      tabIndex={activeTab === "profile" ? 0 : -1}
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === "profile"
          ? "border-b border-border-focus text-text-primary"
          : "text-text-secondary"
      }`}
    >
      {tAgent('stepAgent?.profile')}
    </button>
    <button
      type="button"
      onClick={() => onChange("configure")}
      id={AGENT_CONFIGURE_TAB_ID}
      role="tab"
      aria-selected={activeTab === "configure"}
      aria-controls={AGENT_CONFIGURE_PANEL_ID}
      tabIndex={activeTab === "configure" ? 0 : -1}
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === "configure"
          ? "border-b border-border-focus text-text-primary"
          : "text-text-secondary"
      }`}
    >
      {tAgent('stepAgent?.configure')}
    </button>
  </div>
  );
};

const AGENT_PROFILE_TAB_ID = "agent-tab-profile";
const AGENT_CONFIGURE_TAB_ID = "agent-tab-configure";
const AGENT_PROFILE_PANEL_ID = "agent-panel-profile";
const AGENT_CONFIGURE_PANEL_ID = "agent-panel-configure";

const AgentProfileTab: FC<{ model: AgentViewModel }> = ({ model }) => {
  const { t: tAgent } = useTranslation('agentCreation');
  return (
  <div className="mt-spacing-md space-y-spacing-md text-left">
    <div>
      <p className="text-body-sm text-text-caption">{tAgent('stepAgent?.about')}</p>
      <p className="mt-spacing-xs text-text-primary text-body-sm">
        {model.about}
      </p>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">{tAgent('stepAgent?.capabilities')}</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {model.capabilities.map((capability) => (
          <AgentChip key={capability} label={capability} />
        ))}
      </div>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">{tAgent('stepAgent?.useCases')}</p>
      <ul className="mt-spacing-xs list-disc pl-spacing-md text-body-sm text-text-secondary">
        {model.useCases.map((useCase) => (
          <li key={useCase}>{useCase}</li>
        ))}
      </ul>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">{tAgent('stepAgent?.performance')}</p>
      <div className="mt-spacing-xs grid grid-cols-2 gap-spacing-sm sm:grid-cols-3 lg:grid-cols-5">
        {model.performanceStats.map((stat) => (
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
      <p className="text-body-sm text-text-caption">{tAgent('stepAgent?.integrations')}</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {model.integrations.map((integration) => (
          <AgentChip key={integration} label={integration} />
        ))}
      </div>
    </div>
  </div>
  );
};

const AgentConfigureTab: FC<{ model: AgentViewModel }> = ({ model }) => {
  const { t: tAgent } = useTranslation('agentCreation');
  const [activeSection, setActiveSection] = useState<"inputs" | "outputs">(
    "inputs",
  );
  const items =
    activeSection === "inputs" ? model.configureInputs : model.configureOutputs;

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
          {tAgent('stepAgent?.inputs')}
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
          {tAgent('stepAgent?.outputs')}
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
              <p className="text-body-sm font-semibold text-text-primary">
                {item.title}
              </p>
              <p className="text-helper text-text-secondary">
                {item.description}
              </p>
            </div>
            <div className="flex flex-wrap gap-spacing-sm">
              {item.options.map((option, optionIndex) => (
                <AgentChip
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

const AgentDetails: FC<{
  model: AgentViewModel;
  activeTab: AgentTab;
  onClose: () => void;
  onTabChange: (tab: AgentTab) => void;
  onUse?: () => void;
  onRemoveMapping?: () => void;
  isMapped?: boolean;
  isPending?: boolean;
  headerTitle?: string;
  headerSubtitle?: string;
  toolName?: string;
}> = ({
  model,
  activeTab,
  onClose,
  onTabChange,
  onUse,
  onRemoveMapping,
  isMapped = false,
  isPending = false,
  headerTitle,
  headerSubtitle,
  toolName,
}) => (
  <div className="rounded-md border border-border-default bg-bg-elevated shadow-sm">
    <AgentDetailsHeader
      onClose={onClose}
      title={headerTitle}
      subtitle={headerSubtitle}
    />
    <div className="px-spacing-md py-spacing-md sm:px-spacing-md">
      <AgentSummaryCard
        model={model}
        onMapAgent={onUse}
        onRemoveMapping={onRemoveMapping}
        isMapped={isMapped}
        isPending={isPending}
        toolName={toolName}
      />
      <div className="mt-spacing-md">
        <AgentTabs activeTab={activeTab} onChange={onTabChange} />
        {activeTab === "profile" ? (
          <div
            role="tabpanel"
            id={AGENT_PROFILE_PANEL_ID}
            aria-labelledby={AGENT_PROFILE_TAB_ID}
          >
            <AgentProfileTab model={model} />
          </div>
        ) : (
          <div
            role="tabpanel"
            id={AGENT_CONFIGURE_PANEL_ID}
            aria-labelledby={AGENT_CONFIGURE_TAB_ID}
          >
            <AgentConfigureTab model={model} />
          </div>
        )}
      </div>
    </div>
  </div>
);

const SimilarAgents: FC<{
  agents: AgentViewModel[];
  isLoading?: boolean;
  onMap?: (agent: AgentViewModel) => void;
  onOpen?: (agent: AgentViewModel) => void;
}> = ({ agents, isLoading = false, onMap, onOpen }) => {
  const { t } = useTranslation('status');
  const { t: tEmpty } = useTranslation('emptyState');
  const { t: tAgent } = useTranslation('agentCreation');

  return (
  <div className="mt-spacing-lg">
    <div className="mb-spacing-sm flex items-center gap-spacing-sm">
      <p className="text-body-md text-text-secondary">{tAgent('stepAgent?.similarAgents')}</p>
      <span className="inline-flex h-5 min-w-6 items-center justify-center rounded-full border border-border-default px-1.5 text-helper text-text-secondary">
        {String(agents.length).padStart(2, "0")}
      </span>
    </div>
    {isLoading ? (
      <div className="grid gap-spacing-sm grid-cols-1">
        <AgentLoadingCard label={t('loading?.similarAgents')} />
        <AgentLoadingCard label={t('loading?.fetchingRecommendations')} />
      </div>
    ) : agents.length === 0 ? (
      <div className="rounded-md border border-border-muted bg-bg-elevated px-spacing-md py-spacing-md text-body-sm text-text-secondary">
        {tEmpty('agents?.noSimilar')}
      </div>
    ) : (
      <div className="grid gap-spacing-sm grid-cols-1">
        {agents.map((agent) => (
          <AgentCard
            key={agent.name}
            model={agent}
            onOpen={() => onOpen?.(agent)}
            onMap={() => onMap?.(agent)}
            isSelected={false}
          />
        ))}
      </div>
    )}
  </div>
  );
};

const StepAgent: FC<StepAgentProps> = ({
  step,
  onSelectPendingAgent,
  committedAgent,
}) => {
  const { t: tEmpty } = useTranslation('emptyState');
  const { t: tAgent } = useTranslation('agentCreation');
  const getAgentById = useGetAgentById();
  const getAgentByIdRef = useRef(getAgentById);
  const agent = step?.agent;
  const stepStatus =
    typeof step?.status === "string" ? step.status.trim().toLowerCase() : "";
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AgentTab>("profile");
  const [selectedStepIds, setSelectedStepIds] = useState<
    Record<string, boolean>
  >({});
  const [selectedSimilarAgent, setSelectedSimilarAgent] =
    useState<AgentViewModel | null>(null);
  const [modelFromAgentId, setModelFromAgentId] =
    useState<AgentViewModel | null>(null);
  const [isPrimaryAgentLoading, setIsPrimaryAgentLoading] = useState(false);
  const [secondaryModelsFromAgentIds, setSecondaryModelsFromAgentIds] =
    useState<AgentViewModel[]>([]);
  const [isSecondaryAgentsLoading, setIsSecondaryAgentsLoading] =
    useState(false);
  const stepId = step?.id;
  const isSelected = Boolean(stepId && selectedStepIds[stepId]);
  const stepRecord = step as Record<string, unknown> | undefined;
  const rawAgentMatches =
    stepRecord?.agent_matches ?? stepRecord?.agentMatches ?? stepRecord;
  const parsedAgentMatches = useMemo(
    () => parseAgentMatchesPayload(rawAgentMatches),
    [rawAgentMatches],
  );
  const stepAgentId = useMemo(() => {
    const idFromStep = getAgentIdFromStep(step);
    if (idFromStep) return idFromStep;
    return parsedAgentMatches?.primaryAgent?.agentId;
  }, [parsedAgentMatches, step]);
  const modelFromStepAgent = useMemo(
    () =>
      agent ? buildAgentViewModel(agent as Record<string, unknown>) : null,
    [agent],
  );
  const modelFromPrimaryMatch = useMemo(
    () =>
      parsedAgentMatches?.primaryAgent
        ? buildAgentViewModelFromMatchPayload(
            parsedAgentMatches.primaryAgent,
            parsedAgentMatches.primaryScore,
          )
        : null,
    [parsedAgentMatches],
  );

  useEffect(() => {
    getAgentByIdRef.current = getAgentById;
  }, [getAgentById]);

  useEffect(() => {
    let cancelled = false;

    if (!stepAgentId) {
      setIsPrimaryAgentLoading(false);
      setModelFromAgentId(null);
      return () => {
        cancelled = true;
      };
    }

    setIsPrimaryAgentLoading(true);
    setModelFromAgentId(null);

    fetchAgentDetailsOnce(stepAgentId, getAgentByIdRef.current)
      .then((details) => {
        if (cancelled) return;
        const payload = toAgentMatchPayloadFromDetails(details);
        setModelFromAgentId(buildAgentViewModelFromMatchPayload(payload));
        setIsPrimaryAgentLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        if (process.env.NODE_ENV !== "production") {
          console.warn(
            `[StepAgent] Failed to fetch agent details for agent_id=${stepAgentId}`,
            error,
          );
        }
        setModelFromAgentId(null);
        setIsPrimaryAgentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [stepAgentId]);

  useEffect(() => {
    let cancelled = false;
    const normalizedPrimaryAgentId = getString(stepAgentId);

    const secondaryWithIds = (parsedAgentMatches?.secondaryAgents ?? []).reduce<
      Array<{
        agentId: string;
        score: number | undefined;
      }>
    >((acc, entry) => {
      const agentId = getString(entry.agentId ?? entry.agent?.agentId);
      if (!agentId) {
        return acc;
      }
      if (normalizedPrimaryAgentId && agentId === normalizedPrimaryAgentId) {
        return acc;
      }
      acc.push({ agentId, score: entry.score });
      return acc;
    }, []);

    if (secondaryWithIds.length === 0) {
      setIsSecondaryAgentsLoading(false);
      setSecondaryModelsFromAgentIds([]);
      return () => {
        cancelled = true;
      };
    }

    setIsSecondaryAgentsLoading(true);
    setSecondaryModelsFromAgentIds([]);

    const uniqueSecondaryWithIds = Array.from(
      new Map(
        secondaryWithIds.map((entry) => [entry.agentId, entry] as const),
      ).values(),
    );

    Promise.all(
      uniqueSecondaryWithIds.map(async ({ agentId, score }) => {
        try {
          const details = await fetchAgentDetailsOnce(
            agentId,
            getAgentByIdRef.current,
          );
          const payload = toAgentMatchPayloadFromDetails(details);
          return buildAgentViewModelFromMatchPayload(payload, score);
        } catch (error) {
          if (process.env.NODE_ENV !== "production") {
            console.warn(
              `[StepAgent] Failed to fetch secondary agent details for agent_id=${agentId}`,
              error,
            );
          }
          return null;
        }
      }),
    ).then((models) => {
      if (cancelled) return;
      setSecondaryModelsFromAgentIds(
        models.filter((entry): entry is AgentViewModel => Boolean(entry)),
      );
      setIsSecondaryAgentsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [parsedAgentMatches, stepAgentId]);

  const modelsFromMatches = useMemo(() => {
    const models: AgentViewModel[] = [];
    if (modelFromPrimaryMatch) {
      models.push(modelFromPrimaryMatch);
    }

    (parsedAgentMatches?.secondaryAgents ?? []).forEach((entry) => {
      if (!entry.agent) {
        return;
      }
      models.push(
        buildAgentViewModelFromMatchPayload(entry.agent, entry.score),
      );
    });

    return models;
  }, [modelFromPrimaryMatch, parsedAgentMatches]);
  const modelFromMatchedStepAgent = useMemo(() => {
    const stepAgentName = normalizeName(
      getString((agent as Record<string, unknown> | undefined)?.name),
    );
    if (!stepAgentName) {
      return null;
    }

    return (
      modelsFromMatches.find(
        (entry) => normalizeName(entry.name) === stepAgentName,
      ) ?? null
    );
  }, [agent, modelsFromMatches]);
  const model = useMemo(() => {
    // When agent_id exists, render from agent details API first.
    if (stepAgentId) {
      return modelFromAgentId;
    }

    return (
      modelFromMatchedStepAgent ?? modelFromPrimaryMatch ?? modelFromStepAgent
    );
  }, [
    stepAgentId,
    modelFromAgentId,
    modelFromMatchedStepAgent,
    modelFromPrimaryMatch,
    modelFromStepAgent,
  ]);
  const similarAgents = useMemo(() => {
    return secondaryModelsFromAgentIds;
  }, [secondaryModelsFromAgentIds]);
  const toolDisplayName = getToolDisplayName(
    getToolNameFromAgentMatches(rawAgentMatches),
  );

  // Note: mapping to document is handled by StepsList via pending selection; no direct document updates here.

  useEffect(() => {
    setIsDetailOpen(false);
    setActiveTab("profile");
    setSelectedSimilarAgent(null);
  }, [stepId]);

  if (!step) {
    return <EmptyState message={tEmpty('agents?.selectStep')} />;
  }

  if (!model) {
    if (stepAgentId && isPrimaryAgentLoading) {
      return <AgentLoadingCard />;
    }

    return (
      <EmptyState
        message={
          stepStatus === "review"
            ? tEmpty('agents?.noMapped')
            : tEmpty('agents?.noAssigned')
        }
      />
    );
  }

  const committed = committedAgent ?? null;
  const pendingAgent = agent ?? null;
  const isPending = Boolean(
    pendingAgent && (!committed || committed?.name !== pendingAgent?.name),
  );
  const hasPrimaryMappedAgent = Boolean(
    committed ||
      stepAgentId ||
      parsedAgentMatches?.primaryAgent ||
      modelFromStepAgent ||
      modelFromMatchedStepAgent,
  );
  const toPendingAgent = (agentModel: AgentViewModel) => ({
    name: agentModel.name,
    description: agentModel.about,
    category: agentModel.badge,
  });

  if (isDetailOpen) {
    const isModelMapped = Boolean(
      committed &&
      (!selectedSimilarAgent || committed.name === selectedSimilarAgent.name),
    );
    const isModelPending = Boolean(
      isPending &&
      (!selectedSimilarAgent ||
        pendingAgent?.name === selectedSimilarAgent.name),
    );

    return (
      <AgentDetails
        model={selectedSimilarAgent ?? model}
        activeTab={activeTab}
        toolName={selectedSimilarAgent ? undefined : toolDisplayName}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedSimilarAgent(null);
        }}
        onTabChange={setActiveTab}
        isMapped={isModelMapped}
        isPending={isModelPending}
        onRemoveMapping={
          isModelMapped || isModelPending
            ? () => {
                if (onSelectPendingAgent) onSelectPendingAgent(null);
                setIsDetailOpen(false);
                setSelectedSimilarAgent(null);
              }
            : undefined
        }
        onUse={
          isModelMapped || isModelPending
            ? undefined
            : () => {
                // When Use This Agent is clicked in the details, make it a pending selection
                const pending = {
                  name: (selectedSimilarAgent ?? model).name,
                  description: (selectedSimilarAgent ?? model).about,
                  category: (selectedSimilarAgent ?? model).badge,
                };
                if (onSelectPendingAgent) onSelectPendingAgent(pending);
                // Close details and mark selected for UI
                if (stepId) {
                  setSelectedStepIds((prev) => ({ ...prev, [stepId]: true }));
                }
                setIsDetailOpen(false);
                setSelectedSimilarAgent(null);
              }
        }
        headerTitle={selectedSimilarAgent ? tAgent('stepAgent?.agentDetails') : undefined}
        headerSubtitle={
          selectedSimilarAgent
            ? tAgent('stepAgent?.viewProfileAndConfiguration')
            : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-spacing-md">
      <AgentCard
        model={model}
        toolName={toolDisplayName}
        onOpen={() => {
          setSelectedSimilarAgent(null);
          setIsDetailOpen(true);
        }}
        onMap={() => {
          if (!onSelectPendingAgent) {
            return;
          }

          if (hasPrimaryMappedAgent || isPending) {
            onSelectPendingAgent(null);
            return;
          }

          onSelectPendingAgent(toPendingAgent(model));
        }}
        isSelected={isSelected}
        isMapped={hasPrimaryMappedAgent}
        isPending={isPending}
      />
      <SimilarAgents
        agents={similarAgents}
        isLoading={isSecondaryAgentsLoading}
        onOpen={(agentModel) => {
          setSelectedSimilarAgent(agentModel);
          setActiveTab("profile");
          setIsDetailOpen(true);
        }}
        onMap={(agentModel) => {
          // Instead of mapping immediately, set a pending selection so Save can commit
          if (onSelectPendingAgent) {
            onSelectPendingAgent(toPendingAgent(agentModel));
          }
          if (stepId) {
            setSelectedStepIds((prev) => ({ ...prev, [stepId]: true }));
          }
          setSelectedSimilarAgent(null);
          setIsDetailOpen(false);
        }}
      />
    </div>
  );
};

export default StepAgent;
