import { EllipseLoader, Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { useTranslation } from "react-i18next";
import {
  LuArrowLeft,
  LuChevronDown,
  LuArrowDown,
  LuSearch,
} from "react-icons/lu";
import { useLocation, useNavigate } from "react-router-dom";

import {
  fetchPrompts,
  fetchJourneyTemplates,
  type FetchPromptsParams,
  type JourneyTemplateItem,
  type FetchJourneyTemplatesParams,
  type PromptLibraryItem,
  useCreateChatSession,
  cancelTemplateReview,
  discardTemplate,
  useApproveJourneyTemplate,
  requestTemplateRemoval,
  getJourneyTemplateDetails,
} from "../api/session-api";
import { useAuth } from "../auth/hooks/useAuth";
import PromptCard from "../components/PromptCard";
import { ROUTE_PATHS } from "../router/paths";
import { useTabContentStore } from "../stores/useTabContentStore";
import "../styles/home-page.scss";
import "../styles/prompt-library.scss";

type IndustryFilter =
  | "Communications & Media"
  | "Software & Platforms"
  | "Banking"
  | "Capital Markets"
  | "Insurance"
  | "Health"
  | "Public Service"
  | "Aerospace & Defense"
  | "Automotive & Mobility"
  | "Industrial Equipment, Infrastructure & Services"
  | "Consumer Goods & Services"
  | "Retail"
  | "Travel"
  | "Life Sciences"
  | "Chemicals"
  | "Natural Resources"
  | "Energy"
  | "Utilities"
  | "Others";

type ReinventionPartnerFilter =
  | "Cybersecurity"
  | "Digital Core"
  | "Finance"
  | "Industry and Enterprise"
  | "Song"
  | "Supply Chain and Engineering"
  | "Talent";

type SellerRoleFilter =
  | "CAL"
  | "Sales"
  | "Solution Architect"
  | "Consulting"
  | "Technology"
  | "Operations";

type BuyerPersonaLevel = "CxO Level" | "VP Level";

type MultiSelectOption<T extends string> = { value: T; label: string };
type CommonTranslateFn = (
  key: string,
  options?: Record<string, unknown>,
) => string;

const _JOURNEY_CATEGORIES: SellerRoleFilter[] = [
  "CAL",
  "Sales",
  "Solution Architect",
];

const _PROMPT_CATEGORIES: SellerRoleFilter[] = [
  "Consulting",
  "Technology",
  "Operations",
];

const industries: IndustryFilter[] = [
  "Communications & Media",
  "Software & Platforms",
  "Banking",
  "Capital Markets",
  "Insurance",
  "Health",
  "Public Service",
  "Aerospace & Defense",
  "Automotive & Mobility",
  "Industrial Equipment, Infrastructure & Services",
  "Consumer Goods & Services",
  "Retail",
  "Travel",
  "Life Sciences",
  "Chemicals",
  "Natural Resources",
  "Energy",
  "Utilities",
  "Others",
];

const sellerRoles: SellerRoleFilter[] = [
  "CAL",
  "Sales",
  "Solution Architect",
  "Consulting",
  "Technology",
  "Operations",
];

const buyerPersonaGroups: {
  partner: ReinventionPartnerFilter;
  levels: Record<BuyerPersonaLevel, string[]>;
}[] = [
  {
    partner: "Cybersecurity",
    levels: {
      "CxO Level": ["CIO", "CISO", "CRO", "CSO"],
      "VP Level": [
        "VP Cloud Security",
        "VP Cybersecurity",
        "VP IAM",
        "VP InfoSec",
        "VP Risk & Compliance",
        "VP SOC",
      ],
    },
  },
  {
    partner: "Digital Core",
    levels: {
      "CxO Level": ["CDO", "CIO", "CTO", "Chief AI Officer"],
      "VP Level": [
        "VP AI/ML",
        "VP Cloud & Infra",
        "VP Data & Analytics",
        "VP Engineering",
        "VP Enterprise Architecture",
      ],
    },
  },
  {
    partner: "Finance",
    levels: {
      "CxO Level": ["CAO", "CFO", "Chief Audit Executive"],
      "VP Level": [
        "VP Controllership",
        "VP FP&A",
        "VP Finance",
        "VP Financial Transformation",
        "VP Shared Services",
        "VP Treasury",
      ],
    },
  },
  {
    partner: "Industry and Enterprise",
    levels: {
      "CxO Level": [
        "CEO",
        "COO",
        "Chief Strategy Officer",
        "Chief Transformation Officer",
      ],
      "VP Level": [
        "VP Growth",
        "VP Operations",
        "VP Program Management",
        "VP Strategy",
        "VP Transformation",
      ],
    },
  },
  {
    partner: "Song",
    levels: {
      "CxO Level": [
        "CMO",
        "Chief Customer Officer",
        "Chief Experience Officer",
        "Chief Growth Officer",
      ],
      "VP Level": [
        "VP Brand",
        "VP Customer Analytics",
        "VP Customer Experience",
        "VP Digital Marketing",
        "VP E-commerce",
        "VP Marketing",
      ],
    },
  },
  {
    partner: "Supply Chain and Engineering",
    levels: {
      "CxO Level": [
        "COO",
        "CSCO",
        "Chief Engineering Officer",
        "Chief Procurement Officer",
      ],
      "VP Level": [
        "VP Engineering & R&D",
        "VP Logistics",
        "VP Manufacturing",
        "VP PLM",
        "VP Procurement",
        "VP Supply Chain",
      ],
    },
  },
  {
    partner: "Talent",
    levels: {
      "CxO Level": ["CHRO", "CLO", "CPO", "Chief Talent Officer"],
      "VP Level": [
        "VP HR",
        "VP HR Operations",
        "VP L&D",
        "VP Talent Acquisition",
        "VP Talent Management",
        "VP Workforce Transformation",
      ],
    },
  },
];

type PromptTab = "ALL" | "Journey" | "Prompts";
type LibraryView = "template" | "my";
type TemplateVisibility = "Public" | "Private";
type TemplateStatus =
  | "Published"
  | "Pending Approval"
  | "Pending Removal"
  | "Rejected"
  | "Disabled";

const tabs: PromptTab[] = ["ALL", "Journey", "Prompts"];
const templateVisibilities: TemplateVisibility[] = ["Public", "Private"];
const templateStatuses: TemplateStatus[] = [
  "Published",
  "Pending Approval",
  "Pending Removal",
  "Rejected",
  "Disabled",
];

const PROMPT_LIBRARY_FILTER_TRANSLATION_KEYS: Record<string, string> = {
  All: "all",
  "CxO Level": "buyerPersonaLevels.cxoLevel",
  "VP Level": "buyerPersonaLevels.vpLevel",
  "Communications & Media": "industries.communicationsMedia",
  "Software & Platforms": "industries.softwareAndPlatforms",
  Banking: "industries.banking",
  "Capital Markets": "industries.capitalMarkets",
  Insurance: "industries.insurance",
  Health: "industries.health",
  "Public Service": "industries.publicService",
  "Aerospace & Defense": "industries.aerospaceAndDefense",
  "Automotive & Mobility": "industries.automotiveAndMobility",
  "Industrial Equipment, Infrastructure & Services": "industries.industrialEquipmentInfrastructureAndServices",
  "Consumer Goods & Services": "industries.consumerGoodsAndServices",
  Retail: "industries.retail",
  Travel: "industries.travel",
  "Life Sciences": "industries.lifeSciences",
  Chemicals: "industries.chemicals",
  "Natural Resources": "industries.naturalResources",
  Energy: "industries.energy",
  Utilities: "industries.utilities",
  Others: "industries.others",
  Cybersecurity: "partners.cybersecurity",
  "Digital Core": "partners.digitalCore",
  Finance: "partners.finance",
  "Industry and Enterprise": "partners.industryAndEnterprise",
  Song: "partners.song",
  "Supply Chain and Engineering": "partners.supplyChainAndEngineering",
  Talent: "partners.talent",
  CAL: "sellerRoles.cal",
  Sales: "sellerRoles.sales",
  "Solution Architect": "sellerRoles.solutionArchitect",
  Consulting: "sellerRoles.consulting",
  Technology: "sellerRoles.technology",
  Operations: "sellerRoles.operations",
  Public: "templateVisibility.public",
  Private: "templateVisibility.private",
  Published: "templateStatus.published",
  "Pending Approval": "templateStatus.pendingApproval",
  "Pending Removal": "templateStatus.pendingRemoval",
  Rejected: "templateStatus.rejected",
  Disabled: "templateStatus.disabled",
};

const translatePromptLibraryFilterLabel = (
  value: string,
  tCommon: CommonTranslateFn,
): string => {
  const translationKey = PROMPT_LIBRARY_FILTER_TRANSLATION_KEYS[value];

  if (!translationKey) {
    return value;
  }

  return tCommon(`promptLibraryFilters?.${translationKey.replace(/\./g, "?.")}`, {
    defaultValue: value,
  });
};

const buyerPersonaPartners: ReinventionPartnerFilter[] = buyerPersonaGroups.map(
  (group) => group.partner,
);

// Card item type for prompt library cards (both prompt and journey)
type PromptLibraryCardItem = {
  promptId: string;
  templateId?: string;
  templateName?: string;
  creatorId?: string | null;
  approverId?: string | null;
  approverName?: string;
  approverComments?: string;
  chatId?: string;
  newJourneyId?: string;
  sourceChatId?: string;
  creatorName?: string;
  createdAt?: string;
  promptName: string;
  prompt: string;
  mode: "ask" | "agent";
  industryChips: string[];
  sellerRoleChips: string[];
  buyerPersonaChips: string[];
  industry: IndustryFilter;
  reinventionPartner: ReinventionPartnerFilter;
  sellerRole: SellerRoleFilter;
  cxoPersonas: string[];
  vpPersonas: string[];
  variant: "prompt" | "journey";
  chatSessionType?: string | null;
  approvedJourneyVersionId?: string | null;
  pendingJourneyVersionId?: string | null;
  version?: number | null;
  sourceType?: string | null;
};

export type MyTemplateCardItem = PromptLibraryCardItem & {
  visibility: TemplateVisibility;
  status: TemplateStatus;
  approverName?: string;
  approverComments?: string;
};

export type MyTemplateMenuAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
};

export type MyTemplateMenuSource = {
  visibility: "Public" | "Private";
  status:
    | "Published"
    | "Pending Approval"
    | "Pending Removal"
    | "Rejected"
    | "Disabled";
  approverComments?: string;
  approvedJourneyVersionId?: string | null;
};

export type MyTemplateMenuHandlers = {
  onView: () => void;
  onEdit: () => void;
  onComments: () => void;
  onDisable: () => void;
  onReEnable: () => void;
  onDiscard: () => void;
};

export const buildMyTemplateMenuActions = (
  prompt: MyTemplateMenuSource,
  handlers: MyTemplateMenuHandlers,
): MyTemplateMenuAction[] => {
  const viewAction = {
    label: "View",
    onClick: handlers.onView,
  };
  const editAction = {
    label: "Edit",
    onClick: handlers.onEdit,
  };
  const commentsAction = {
    label: "Comments",
    onClick: handlers.onComments,
    disabled: !prompt.approverComments,
  };

  if (prompt.status === "Pending Approval") {
    // approvedJourneyVersionId is only set by approve_template (admin approval),
    // making it the reliable indicator that this template was previously
    // publicly approved. approverComments covers the rejected re-submission case.
    // First-time submissions have neither set, so they get "Discard".
    const isRepublished =
      Boolean(prompt.approverComments) || Boolean(prompt.approvedJourneyVersionId);
    return [
      viewAction,
      commentsAction,
      {
        label: isRepublished ? "Withdraw Request" : "Discard",
        onClick: handlers.onDiscard,
      },
    ];
  }

  if (prompt.status === "Disabled") {
    if (prompt.visibility === "Private") {
      return [
        viewAction,
        {
          label: "Enable Template",
          onClick: handlers.onReEnable,
        },
      ];
    }

    return [viewAction, commentsAction];
  }

  if (prompt.status === "Published") {
    return [
      viewAction,
      {
        label: "Disable",
        onClick: handlers.onDisable,
      },
    ];
  }

  if (prompt.status === "Rejected") {
    return [
      viewAction,
      editAction,
      commentsAction,
    ];
  }
  if (prompt.visibility === "Private") {
    return [];
  }

  const statusActionLabel =
    prompt.status === "Pending Removal" ? "Withdraw Request" : "Disable";

  return [
    viewAction,
    {
      label: statusActionLabel,
      onClick:
        statusActionLabel === "Disable"
          ? handlers.onDisable
          : handlers.onDiscard,
    },
    commentsAction,
  ];
};

const getPromptCardChips = (item: PromptLibraryCardItem): string[] => {
  const chips = [
    ...item.sellerRoleChips,
    ...item.industryChips,
    ...item.buyerPersonaChips,
  ];
  return Array.from(new Set(chips));
};

const isIndustryFilter = (value: string): value is IndustryFilter =>
  industries.includes(value as IndustryFilter);

const isSellerRoleFilter = (value: string): value is SellerRoleFilter =>
  sellerRoles.includes(value as SellerRoleFilter);

const isReinventionPartnerFilter = (
  value: string,
): value is ReinventionPartnerFilter =>
  buyerPersonaGroups.some((group) => group.partner === value);

const resolveStringValue = (value: unknown, fallback = ""): string => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const candidate = value as { label?: unknown; value?: unknown };
    if (typeof candidate.label === "string") return candidate.label;
    if (typeof candidate.value === "string") return candidate.value;
  }
  return fallback;
};

const _resolveFirstString = (value: unknown): string => {
  if (!Array.isArray(value) || value.length === 0) return "";
  return resolveStringValue(value[0], "");
};

const getUniqueNonEmpty = (
  values: Array<string | null | undefined>,
): string[] => {
  const normalizedValues = values
    .map((value) => value?.trim() ?? "")
    .filter((value) => value.length > 0);
  return Array.from(new Set(normalizedValues));
};

const mapJourneyTemplateToCardItem = (
  item: JourneyTemplateItem,
): PromptLibraryCardItem => {
  const normalizedRoles = getUniqueNonEmpty(item.role);
  const normalizedIndustries = getUniqueNonEmpty(item.industry);
  const normalizedBuyerPersonaGroups = getUniqueNonEmpty(
    (item.buyer_persona || []).map((persona) => persona.group),
  );
  const normalizedCxoPersonas = getUniqueNonEmpty(
    (item.buyer_persona || []).flatMap((persona) => persona.cxo_level || []),
  );
  const normalizedVpPersonas = getUniqueNonEmpty(
    (item.buyer_persona || []).flatMap((persona) => persona.vp_level || []),
  );

  const industry = normalizedIndustries.find(isIndustryFilter) || "Others";
  const reinventionPartner =
    normalizedBuyerPersonaGroups.find(isReinventionPartnerFilter) ||
    "Industry and Enterprise";
  const sellerRole = normalizedRoles.find(isSellerRoleFilter) || "CAL";
  const variant = item.template_type === "prompt" ? "prompt" : "journey";
  const mode = item.mode === "ask" ? "ask" : "agent";
  const promptName = resolveStringValue(
    item.title ?? item.template_name,
    "Untitled Template",
  );
  const prompt = resolveStringValue(
    item.template_prompt ?? item.template_description,
    "",
  );

  return {
    promptId: resolveStringValue(item.template_id, ""),
    templateId: resolveStringValue(item.template_id, ""),
    templateName: item.template_name,
    creatorId: item.creator_id ?? null,
    approverId: item.approver_id ?? null,
    chatId: item.chat_id,
    newJourneyId: item.new_journey_id,
    sourceChatId: item.source_chat_id,
    sourceType: item.source_type,
    creatorName: item.creator_name,
    createdAt: item.created_at,
    approverName: item.approver_name,
    approverComments: item.approver_comments,
    approvedJourneyVersionId: item.approved_journey_version_id ?? null,
    pendingJourneyVersionId: item.pending_journey_version_id ?? null,
    promptName,
    prompt,
    mode,
    industryChips:
      normalizedIndustries.length > 0 ? normalizedIndustries : [industry],
    sellerRoleChips:
      normalizedRoles.length > 0 ? normalizedRoles : [sellerRole],
    buyerPersonaChips:
      normalizedBuyerPersonaGroups.length > 0
        ? normalizedBuyerPersonaGroups
        : [reinventionPartner],
    industry,
    reinventionPartner,
    version: item.version ?? item.em_version_no ?? null,
    sellerRole,
    cxoPersonas: normalizedCxoPersonas,
    vpPersonas: normalizedVpPersonas,
    variant,
  };
};

const mapTemplateVisibility = (visibility: unknown): TemplateVisibility => {
  const normalized = String(visibility ?? "")
    .trim()
    .toLowerCase();
  return normalized === "public" ? "Public" : "Private";
};

const mapTemplateStatus = (status: unknown): TemplateStatus => {
  const normalized = String(status ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");

  if (normalized === "pending_approval") return "Pending Approval";
  if (normalized === "pending_removal") return "Pending Removal";
  if (normalized === "rejected") return "Rejected";
  if (normalized === "disabled") return "Disabled";
  return "Published";
};

const normalizeReEnableTemplateStatus = (status: unknown): TemplateStatus => {
  const mapped = mapTemplateStatus(status);
  return mapped === "Disabled" ? "Published" : mapped;
};

const mapJourneyTemplateToMyTemplateCardItem = (
  item: JourneyTemplateItem,
): MyTemplateCardItem => {
  const base = mapJourneyTemplateToCardItem(item);
  return {
    ...base,
    visibility: mapTemplateVisibility(item.visibility),
    status: mapTemplateStatus(item.status),
  };
};

const mapPromptLibraryItemToCardItem = (
  item: PromptLibraryItem,
): PromptLibraryCardItem => {
  const normalizedRoles = getUniqueNonEmpty(item.role);
  const normalizedIndustries = getUniqueNonEmpty(item.industry);
  const normalizedBuyerPersonaGroups = getUniqueNonEmpty(
    (item.buyer_persona || []).map((persona) =>
      resolveStringValue(persona?.group, ""),
    ),
  );
  const normalizedCxoPersonas = getUniqueNonEmpty(
    (item.buyer_persona || []).flatMap((persona) => persona?.cxo_level || []),
  );
  const normalizedVpPersonas = getUniqueNonEmpty(
    (item.buyer_persona || []).flatMap((persona) => persona?.vp_level || []),
  );

  const industry = normalizedIndustries.find(isIndustryFilter) || "Others";
  const reinventionPartner =
    normalizedBuyerPersonaGroups.find(isReinventionPartnerFilter) ||
    "Industry and Enterprise";
  const sellerRole = normalizedRoles.find(isSellerRoleFilter) || "CAL";

  return {
    promptId: resolveStringValue(item.prompt_template_id, ""),
    promptName: resolveStringValue(item.template_title, "Untitled Prompt"),
    prompt: resolveStringValue(item.template_description, ""),
    mode: item.mode === "ask" ? "ask" : "agent",
    industryChips:
      normalizedIndustries.length > 0 ? normalizedIndustries : [industry],
    sellerRoleChips:
      normalizedRoles.length > 0 ? normalizedRoles : [sellerRole],
    buyerPersonaChips:
      normalizedBuyerPersonaGroups.length > 0
        ? normalizedBuyerPersonaGroups
        : [reinventionPartner],
    industry,
    reinventionPartner,
    sellerRole,
    cxoPersonas: normalizedCxoPersonas,
    vpPersonas: normalizedVpPersonas,
    variant: "prompt",
  };
};

type MultiSelectDropdownProps<T extends string> = {
  label: string;
  options: MultiSelectOption<T>[];
  allLabel: string;
  selectedValues: T[];
  onApply: (values: T[]) => void;
};

type BuyerPersonaDropdownProps = {
  label: string;
  allLabel: string;
  selectedValues: string[];
  onApply: (values: string[]) => void;
  getPartnerLabel: (value: ReinventionPartnerFilter) => string;
  getLevelLabel: (value: BuyerPersonaLevel) => string;
};

type TemplateFilterSectionProps<T extends string> = {
  label: string;
  options: T[];
  selectedValues: T[];
  onApply: (values: T[]) => void;
  getOptionLabel?: (value: T) => string;
  defaultOpen?: boolean;
};

const formatFilterCount = (count: number): string =>
  count.toString().padStart(2, "0");

const MultiSelectDropdown = <T extends string>({
  label,
  options,
  allLabel,
  selectedValues,
  onApply,
}: MultiSelectDropdownProps<T>): React.JSX.Element => {
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const selectedCount = selectedValues.length;
  const activeSelectedCount =
    selectedCount === options.length ? 0 : selectedCount;

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, []);

  const toggleValue = (value: T): void => {
    const nextValues = selectedValues.includes(value)
      ? selectedValues.filter((currentValue) => currentValue !== value)
      : [...selectedValues, value];
    onApply(nextValues);
  };

  return (
    <div className="prompt-library-multiselect" ref={containerRef}>
      <button
        type="button"
        className={`prompt-library-multiselect-trigger ${isOpen ? "is-open" : ""}`}
        onClick={() => {
          setIsOpen((current) => !current);
        }}
        aria-expanded={isOpen}
      >
        <span className="prompt-library-multiselect-trigger-content">
          <span className="prompt-library-multiselect-label">{label}</span>
          {activeSelectedCount > 0 && (
            <span
              className="prompt-library-multiselect-count"
              aria-hidden="true"
            >
              {formatFilterCount(activeSelectedCount)}
            </span>
          )}
        </span>
        <LuChevronDown className="prompt-library-multiselect-caret" />
      </button>

      {isOpen && (
        <div className="prompt-library-multiselect-menu" role="listbox">
          <button
            type="button"
            className="prompt-library-multiselect-option"
            onClick={() =>
              onApply(
                selectedValues.length === options.length
                  ? []
                  : options.map((o) => o.value),
              )
            }
          >
            <span
              className={`prompt-library-option-checkbox ${selectedValues.length === options.length ? "is-checked" : ""}`}
            >
              {selectedValues.length === options.length ? "✓" : ""}
            </span>
            <span>{allLabel}</span>
          </button>

          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className="prompt-library-multiselect-option"
              onClick={() => toggleValue(option.value)}
            >
              <span
                className={`prompt-library-option-checkbox ${selectedValues.includes(option.value) ? "is-checked" : ""}`}
              >
                {selectedValues.includes(option.value) ? "✓" : ""}
              </span>
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const BuyerPersonaDropdown = ({
  label,
  allLabel,
  selectedValues,
  onApply,
  getPartnerLabel,
  getLevelLabel,
}: BuyerPersonaDropdownProps): React.JSX.Element => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [expandedPartner, setExpandedPartner] =
    React.useState<ReinventionPartnerFilter | null>(null);
  const [levelByPartner, setLevelByPartner] = React.useState<
    Record<ReinventionPartnerFilter, BuyerPersonaLevel>
  >(() =>
    buyerPersonaGroups.reduce<
      Record<ReinventionPartnerFilter, BuyerPersonaLevel>
    >(
      (acc, group) => {
        acc[group.partner] = "CxO Level";
        return acc;
      },
      {} as Record<ReinventionPartnerFilter, BuyerPersonaLevel>,
    ),
  );
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, []);

  const selectedPartnerCount = buyerPersonaPartners.filter((partner) =>
    selectedValues.includes(partner),
  ).length;
  const selectedChildCount = selectedValues.length - selectedPartnerCount;
  const allPartnersSelected =
    selectedPartnerCount === buyerPersonaPartners.length;
  const activeSelectedCount =
    allPartnersSelected && selectedChildCount === 0 ? 0 : selectedValues.length;

  const toggleValue = (value: string): void => {
    const nextValues = selectedValues.includes(value)
      ? selectedValues.filter((currentValue) => currentValue !== value)
      : [...selectedValues, value];
    onApply(nextValues);
  };

  return (
    <div className="prompt-library-multiselect" ref={containerRef}>
      <button
        type="button"
        className={`prompt-library-multiselect-trigger ${isOpen ? "is-open" : ""}`}
        onClick={() => {
          setIsOpen((current) => !current);
        }}
        aria-expanded={isOpen}
      >
        <span className="prompt-library-multiselect-trigger-content">
          <span className="prompt-library-multiselect-label">
            {label}
          </span>
          {activeSelectedCount > 0 && (
            <span
              className="prompt-library-multiselect-count"
              aria-hidden="true"
            >
              {formatFilterCount(activeSelectedCount)}
            </span>
          )}
        </span>
        <LuChevronDown className="prompt-library-multiselect-caret" />
      </button>

      {isOpen && (
        <div className="prompt-library-multiselect-menu" role="listbox">
          <button
            type="button"
            className="prompt-library-multiselect-option"
            onClick={() =>
              onApply(
                allPartnersSelected && selectedChildCount === 0
                  ? []
                  : buyerPersonaPartners,
              )
            }
          >
            <span
              className={`prompt-library-option-checkbox ${allPartnersSelected && selectedChildCount === 0 ? "is-checked" : ""}`}
            >
              {allPartnersSelected && selectedChildCount === 0 ? "✓" : ""}
            </span>
            <span>{allLabel}</span>
          </button>

          {buyerPersonaGroups.map((group) => {
            const activeLevel = levelByPartner[group.partner];
            const levelOptions = group.levels[activeLevel];
            const isPartnerSelected = selectedValues.includes(group.partner);
            const isExpanded =
              isPartnerSelected && expandedPartner === group.partner;

            return (
              <div
                key={group.partner}
                className={`prompt-library-persona-group ${isExpanded ? "is-expanded" : ""}`}
              >
                <div className="prompt-library-persona-row">
                  <button
                    type="button"
                    className="prompt-library-persona-row-main"
                    onClick={() => {
                      const nextSelected = !isPartnerSelected;
                      if (!nextSelected) {
                        // Deselect partner + all its child personas
                        const allChildPersonas = [
                          ...group.levels["CxO Level"],
                          ...group.levels["VP Level"],
                        ];
                        const toRemove = new Set([
                          group.partner,
                          ...allChildPersonas,
                        ]);
                        onApply(selectedValues.filter((v) => !toRemove.has(v)));
                      } else {
                        toggleValue(group.partner);
                      }
                      setExpandedPartner((current) => {
                        if (!nextSelected) {
                          return current === group.partner ? null : current;
                        }
                        return group.partner;
                      });
                    }}
                  >
                    <span
                      className={`prompt-library-option-checkbox ${isPartnerSelected ? "is-checked" : ""}`}
                    >
                      {isPartnerSelected ? "✓" : ""}
                    </span>
                    <span>{getPartnerLabel(group.partner)}</span>
                  </button>
                </div>

                {isExpanded && (
                  <div className="prompt-library-persona-details">
                    <div className="prompt-library-persona-level-tabs">
                      {(["CxO Level", "VP Level"] as BuyerPersonaLevel[]).map(
                        (level) => (
                          <button
                            key={level}
                            type="button"
                            className={`prompt-library-persona-level-tab ${activeLevel === level ? "is-active" : ""}`}
                            onClick={() => {
                              setLevelByPartner((current) => ({
                                ...current,
                                [group.partner]: level,
                              }));
                            }}
                          >
                            {getLevelLabel(level)}
                          </button>
                        ),
                      )}
                    </div>

                    <div className="prompt-library-persona-children">
                      {levelOptions.map((option) => (
                        <button
                          key={option}
                          type="button"
                          className="prompt-library-multiselect-option prompt-library-persona-child-option"
                          onClick={() => toggleValue(option)}
                        >
                          <span
                            className={`prompt-library-option-checkbox ${selectedValues.includes(option) ? "is-checked" : ""}`}
                          >
                            {selectedValues.includes(option) ? "✓" : ""}
                          </span>
                          <span>{option}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const TemplateFilterSection = <T extends string>({
  label,
  options,
  selectedValues,
  onApply,
  getOptionLabel,
  defaultOpen = true,
}: TemplateFilterSectionProps<T>): React.JSX.Element => {
  const [isOpen, setIsOpen] = React.useState(defaultOpen);
  const activeSelectedCount = selectedValues.length;

  React.useEffect(() => {
    setIsOpen(defaultOpen);
  }, [defaultOpen, label]);

  const toggleValue = (value: T): void => {
    const nextValues = selectedValues.includes(value)
      ? selectedValues.filter((currentValue) => currentValue !== value)
      : [...selectedValues, value];
    onApply(nextValues);
  };

  return (
    <div className="prompt-library-filter-group">
      <button
        type="button"
        className={`prompt-library-multiselect-trigger ${isOpen ? "is-open" : ""}`}
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
      >
        <span className="prompt-library-multiselect-trigger-content">
          <span className="prompt-library-multiselect-label">{label}</span>
          {activeSelectedCount > 0 && (
            <span
              className="prompt-library-multiselect-count"
              aria-hidden="true"
            >
              {formatFilterCount(activeSelectedCount)}
            </span>
          )}
        </span>
        <LuChevronDown className="prompt-library-multiselect-caret" />
      </button>

      {isOpen && (
        <div className="prompt-library-multiselect-menu">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              className="prompt-library-multiselect-option"
              onClick={() => toggleValue(option)}
            >
              <span
                className={`prompt-library-option-checkbox ${selectedValues.includes(option) ? "is-checked" : ""}`}
              >
                {selectedValues.includes(option) ? "✓" : ""}
              </span>
              <span>{getOptionLabel ? getOptionLabel(option) : option}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const PromptLibrary: React.FC = () => {
  const { t } = useTranslation("status");
  const { t: tCommon } = useTranslation("common");
  const { t: tPages } = useTranslation("pages");
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const createChatSession = useCreateChatSession();
  const approveTemplate = useApproveJourneyTemplate();
  const [activeLibraryView, setActiveLibraryView] = React.useState<LibraryView>(
    () => {
      const params = new URLSearchParams(location.search);
      return params.get("view") === "my" ? "my" : "template";
    },
  );
  const [activeTab, setActiveTab] = React.useState<PromptTab>(() => {
    const params = new URLSearchParams(location.search);
    return params.get("tab")?.toLowerCase() === "journey" ? "Journey" : "ALL";
  });
  const [selectedIndustries, setSelectedIndustries] =
    React.useState<IndustryFilter[]>(industries);
  const [selectedBuyerPersonas, setSelectedBuyerPersonas] =
    React.useState<string[]>(buyerPersonaPartners);
  const [selectedSellerRoles, setSelectedSellerRoles] =
    React.useState<SellerRoleFilter[]>(sellerRoles);
  const [selectedTemplateVisibilities, setSelectedTemplateVisibilities] =
    React.useState<TemplateVisibility[]>([]);
  const [selectedTemplateStatuses, setSelectedTemplateStatuses] =
    React.useState<TemplateStatus[]>([]);
  const [debouncedActiveTab, setDebouncedActiveTab] =
    React.useState<PromptTab>("ALL");
  const [debouncedSelectedIndustries, setDebouncedSelectedIndustries] =
    React.useState<IndustryFilter[]>(industries);
  const [debouncedSelectedBuyerPersonas, setDebouncedSelectedBuyerPersonas] =
    React.useState<string[]>(buyerPersonaPartners);
  const [debouncedSelectedSellerRoles, setDebouncedSelectedSellerRoles] =
    React.useState<SellerRoleFilter[]>(sellerRoles);
  const [searchValue, setSearchValue] = React.useState("");
  const [debouncedSearchValue, setDebouncedSearchValue] = React.useState("");
  const [isCreatingSession, setIsCreatingSession] = React.useState(false);
  const [isLibraryTypeOpen, setIsLibraryTypeOpen] = React.useState(true);
  const [errorToast, setErrorToast] = React.useState<{
    title: string;
    message: string;
  } | null>(null);
  const [successToast, setSuccessToast] = React.useState<{
    title: string;
    message: string;
  } | null>(null);
  const [apiResponse, setApiResponse] = React.useState<{
    page: number;
    total: number;
    total_pages: number;
  } | null>(null);
  const [allPrompts, setAllPrompts] = React.useState<PromptLibraryCardItem[]>(
    [],
  );
  const [myTemplates, setMyTemplates] = React.useState<MyTemplateCardItem[]>(
    [],
  );
  const [templateListRefreshVersion, setTemplateListRefreshVersion] =
    React.useState(0);
  const [disableDialogTemplate, setDisableDialogTemplate] =
    React.useState<MyTemplateCardItem | null>(null);
  const [disableConfirmationStep, setDisableConfirmationStep] =
    React.useState(false);
  const [isDisabling, setIsDisabling] = React.useState(false);
  const [discardDialogTemplate, setDiscardDialogTemplate] =
    React.useState<MyTemplateCardItem | null>(null);
  const [isDiscarding, setIsDiscarding] = React.useState(false);
  const [withdrawDialogTemplate, setWithdrawDialogTemplate] =
    React.useState<MyTemplateCardItem | null>(null);
  const [isWithdrawing, setIsWithdrawing] = React.useState(false);
  const [commentsDialogTemplate, setCommentsDialogTemplate] =
    React.useState<MyTemplateCardItem | null>(null);
  const [disableReason, setDisableReason] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isInitialLoad, setIsInitialLoad] = React.useState(true);
  const translatedPromptTabLabel: Record<PromptTab, string> = {
    ALL: tPages("promptLibrary?.tabs?.all"),
    Journey: tPages("promptLibrary?.tabs?.journey"),
    Prompts: tPages("promptLibrary?.tabs?.prompts"),
  };
  const allFilterLabel = tCommon("promptLibraryFilters?.all", {
    defaultValue: "All",
  });
  const industryOptions = React.useMemo(
    (): MultiSelectOption<IndustryFilter>[] =>
      industries.map((industry) => ({
        value: industry,
        label: translatePromptLibraryFilterLabel(industry, tCommon),
      })),
    [tCommon],
  );
  const sellerRoleOptions = React.useMemo(
    (): MultiSelectOption<SellerRoleFilter>[] =>
      sellerRoles.map((role) => ({
        value: role,
        label: translatePromptLibraryFilterLabel(role, tCommon),
      })),
    [tCommon],
  );
  const getTranslatedFilterLabel = React.useCallback(
    (value: string) => translatePromptLibraryFilterLabel(value, tCommon),
    [tCommon],
  );
  const getDisplayPromptCardChips = React.useCallback(
    (item: PromptLibraryCardItem): string[] =>
      getPromptCardChips(item).map((chip) => getTranslatedFilterLabel(chip)),
    [getTranslatedFilterLabel],
  );

  React.useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const requestedView = searchParams.get("view");
    setActiveLibraryView(requestedView === "my" ? "my" : "template");
    setActiveTab(
      searchParams.get("tab")?.toLowerCase() === "journey"
        ? "Journey"
        : "ALL",
    );
  }, [location.search]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      setDebouncedSearchValue(searchValue);
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchValue]);

  // Handle active tab and library view changes immediately (no debounce) to prevent race condition
  React.useEffect(() => {
    setCurrentPage(1);
    setDebouncedActiveTab(activeTab);
    setAllPrompts([]);
    setApiResponse(null);
    setIsInitialLoad(true);
  }, [activeTab, activeLibraryView]);

  // Handle filter changes with debounce
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      setDebouncedSelectedIndustries(selectedIndustries);
      setDebouncedSelectedBuyerPersonas(selectedBuyerPersonas);
      setDebouncedSelectedSellerRoles(selectedSellerRoles);
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [selectedIndustries, selectedBuyerPersonas, selectedSellerRoles]);

  // Memoized fetch params builder for journey template fetches (My Templates view,
  // Template Library ALL tab, and Template Library Journey tab).
  const journeyTemplateFetchParams = React.useMemo(
    (): FetchJourneyTemplatesParams => {
      const params: FetchJourneyTemplatesParams = {
        page: currentPage,
        pageSize: 20,
      };

      if (activeLibraryView === "my") {
        params.myTemplates = true;
        // My Templates: journey type by default; prompt type only on Prompts tab
        params.templateType = debouncedActiveTab === "Prompts" ? "prompt" : "journey";
      } else if (debouncedActiveTab === "Journey") {
        // Template Library Journey tab: filter by journey type
        params.templateType = "journey";
      }
      // Template Library ALL tab: no templateType — API returns all types

      // Search maps to the description param on the journey templates API
      if (debouncedSearchValue.trim().length > 0) {
        params.description = debouncedSearchValue;
      }

      return params;
    },
    [activeLibraryView, currentPage, debouncedActiveTab, debouncedSearchValue],
  );

  // Memoized fetch params builder for Prompt Library API.
  const promptFetchParams = React.useMemo((): FetchPromptsParams => {
    const params: FetchPromptsParams = {
      page: currentPage,
      pageSize: 20,
    };
    const promptParams: FetchPromptsParams = {
      page: params.page,
      pageSize: params.pageSize,
    };

    // Add selected filters only for Template Library view.
    if (activeLibraryView !== "my") {
      if (
        debouncedSelectedSellerRoles.length > 0 &&
        debouncedSelectedSellerRoles.length !== sellerRoles.length
      ) {
        promptParams.roles = debouncedSelectedSellerRoles;
      }

      if (
        debouncedSelectedIndustries.length > 0 &&
        debouncedSelectedIndustries.length !== industries.length
      ) {
        promptParams.industries = debouncedSelectedIndustries;
      }

      if (
        debouncedSelectedBuyerPersonas.length > 0 &&
        debouncedSelectedBuyerPersonas.length !== buyerPersonaPartners.length
      ) {
        const buyerPersonaGroupNames = new Set<string>(buyerPersonaPartners);

        const selectedGroups = debouncedSelectedBuyerPersonas.filter((value) =>
          buyerPersonaGroupNames.has(value),
        );
        const selectedPersonas = debouncedSelectedBuyerPersonas.filter(
          (value) => !buyerPersonaGroupNames.has(value),
        );

        if (selectedGroups.length > 0) {
          promptParams.buyerPersonaGroups = selectedGroups;
        }

        if (selectedPersonas.length > 0) {
          const persona = selectedPersonas[0];
          const groupForPersona = buyerPersonaGroups.find((g) =>
            g.levels["CxO Level"].includes(persona),
          );
          if (groupForPersona) {
            promptParams.cxoLevel = persona;
            promptParams.buyerPersonaGroups = Array.from(
              new Set([
                ...(promptParams.buyerPersonaGroups ?? []),
                groupForPersona.partner,
              ]),
            );
          } else {
            promptParams.vpLevel = persona;
            const groupForVp = buyerPersonaGroups.find((g) =>
              g.levels["VP Level"].includes(persona),
            );
            if (groupForVp) {
              promptParams.buyerPersonaGroups = Array.from(
                new Set([
                  ...(promptParams.buyerPersonaGroups ?? []),
                  groupForVp.partner,
                ]),
              );
            }
          }
        }
      }
    }

    // Add search filter
    if (debouncedSearchValue.trim().length > 0) {
      promptParams.search = debouncedSearchValue;
    }

    return promptParams;
  }, [
    activeLibraryView,
    currentPage,
    debouncedSelectedSellerRoles,
    debouncedSelectedIndustries,
    debouncedSelectedBuyerPersonas,
    debouncedSearchValue,
  ]);

  // Fetch templates whenever params change.
  // My Templates view      → fetchJourneyTemplates (myTemplates: true)
  // Template Library ALL   → fetchJourneyTemplates (no templateType filter)
  // Template Library Journey → fetchJourneyTemplates (templateType: "journey")
  // Template Library Prompts → fetchPrompts (static-prompts endpoint)
  React.useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    if (activeLibraryView === "my") {
      fetchJourneyTemplates(journeyTemplateFetchParams)
        .then((response) => {
          if (!cancelled) {
            setApiResponse({
              page: response.page,
              total: response.total,
              total_pages: response.total_pages,
            });
            const mappedItems = response.items.map(
              mapJourneyTemplateToMyTemplateCardItem,
            );
            setMyTemplates((previousItems) => {
              if (response.page <= 1) {
                return mappedItems;
              }

              const seenIds = new Set(
                previousItems.map((item) => item.promptId),
              );
              return [
                ...previousItems,
                ...mappedItems.filter((item) => !seenIds.has(item.promptId)),
              ];
            });
            setIsLoading(false);
            setIsInitialLoad(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setIsLoading(false);
            setIsInitialLoad(false);
            setErrorToast({
              title: "Failed to load templates",
              message: "Unable to fetch templates. Please try again.",
            });
          }
        });
    } else if (
      debouncedActiveTab === "ALL" ||
      debouncedActiveTab === "Prompts"
    ) {
      fetchPrompts(promptFetchParams)
        .then((response) => {
          if (!cancelled) {
            setApiResponse({
              page: response.page,
              total: response.total,
              total_pages: response.total_pages,
            });

            const mappedItems = response.items.map(mapPromptLibraryItemToCardItem);
            setAllPrompts((previousItems) => {
              if (response.page <= 1) {
                return mappedItems;
              }

              const seenIds = new Set(previousItems.map((item) => item.promptId));
              return [
                ...previousItems,
                ...mappedItems.filter((item) => !seenIds.has(item.promptId)),
              ];
            });

            setIsLoading(false);
            setIsInitialLoad(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setIsLoading(false);
            setIsInitialLoad(false);
            setErrorToast({
              title: "Failed to load prompts",
              message: "Unable to fetch prompts. Please try again.",
            });
          }
        });
    } else {
      // Template Library Journey tab (templateType: "journey")
      fetchJourneyTemplates(journeyTemplateFetchParams)
        .then((response) => {
          if (!cancelled) {
            setApiResponse({
              page: response.page,
              total: response.total,
              total_pages: response.total_pages,
            });

            const mappedItems = response.items.map(mapJourneyTemplateToCardItem);
            setAllPrompts((previousItems) => {
              if (response.page <= 1) {
                return mappedItems;
              }

              const seenIds = new Set(previousItems.map((item) => item.promptId));
              return [
                ...previousItems,
                ...mappedItems.filter((item) => !seenIds.has(item.promptId)),
              ];
            });

            setIsLoading(false);
            setIsInitialLoad(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setIsLoading(false);
            setIsInitialLoad(false);
            setErrorToast({
              title: tPages("promptLibrary?.errors?.loadTemplatesTitle"),
              message: tPages("promptLibrary?.errors?.loadTemplatesMessage"),
            });
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [
    activeLibraryView,
    journeyTemplateFetchParams,
    promptFetchParams,
    debouncedActiveTab,
    templateListRefreshVersion,
  ]);

  const activeRoleFilterCount =
    selectedSellerRoles.length === sellerRoles.length
      ? 0
      : selectedSellerRoles.length;
  const activeIndustryFilterCount =
    selectedIndustries.length === industries.length
      ? 0
      : selectedIndustries.length;
  const activeBuyerPersonaFilterCount =
    selectedBuyerPersonas.length === buyerPersonaPartners.length
      ? 0
      : selectedBuyerPersonas.length;
  const activeTemplateVisibilityFilterCount =
    selectedTemplateVisibilities.length;
  const activeTemplateStatusFilterCount = selectedTemplateStatuses.length;

  const totalSelectedFilters =
    activeLibraryView === "my"
      ? activeTemplateVisibilityFilterCount + activeTemplateStatusFilterCount
      : activeBuyerPersonaFilterCount +
        activeRoleFilterCount +
        activeIndustryFilterCount;
  const hasActiveSearch = searchValue.trim().length > 0;
  const hasActiveFilters =
    totalSelectedFilters > 0 ||
    (activeLibraryView === "template" && activeTab !== "ALL");
  const shouldShowResultsCount =
    (hasActiveSearch || hasActiveFilters || apiResponse) &&
    (!isLoading ||
      (activeLibraryView === "my"
        ? myTemplates.length > 0
        : allPrompts.length > 0));

  const hasNextPage = React.useMemo(() => {
    if (!apiResponse) {
      return false;
    }
    return currentPage < apiResponse.total_pages;
  }, [apiResponse, currentPage]);

  const filteredMyTemplates = React.useMemo(() => {
    const normalizedSearch = debouncedSearchValue.trim().toLowerCase();

    return myTemplates.filter((template) => {
      const matchesTab =
        activeTab === "ALL" ||
        (activeTab === "Journey" && template.variant === "journey") ||
        (activeTab === "Prompts" && template.variant === "prompt");
      const matchesRole =
        selectedSellerRoles.length === sellerRoles.length ||
        template.sellerRoleChips.some((role) =>
          selectedSellerRoles.includes(role as SellerRoleFilter),
        );
      const matchesIndustry =
        selectedIndustries.length === industries.length ||
        template.industryChips.some((industry) =>
          selectedIndustries.includes(industry as IndustryFilter),
        );
      const selectedAllBuyerPersonas =
        selectedBuyerPersonas.length === buyerPersonaPartners.length;
      const templateBuyerPersonas = [
        template.reinventionPartner,
        ...template.buyerPersonaChips,
        ...template.cxoPersonas,
        ...template.vpPersonas,
      ];
      const matchesBuyerPersona =
        selectedAllBuyerPersonas ||
        templateBuyerPersonas.some((persona) =>
          selectedBuyerPersonas.includes(persona),
        );
      const matchesVisibility =
        selectedTemplateVisibilities.length === 0 ||
        selectedTemplateVisibilities.includes(template.visibility);
      const matchesStatus =
        selectedTemplateStatuses.length === 0 ||
        selectedTemplateStatuses.includes(template.status);
      const matchesSearch =
        normalizedSearch.length === 0 ||
        template.promptName.toLowerCase().includes(normalizedSearch) ||
        template.prompt.toLowerCase().includes(normalizedSearch);

      return (
        matchesTab &&
        matchesRole &&
        matchesIndustry &&
        matchesBuyerPersona &&
        matchesVisibility &&
        matchesStatus &&
        matchesSearch
      );
    });
  }, [
    activeTab,
    debouncedSearchValue,
    myTemplates,
    selectedBuyerPersonas,
    selectedIndustries,
    selectedSellerRoles,
    selectedTemplateStatuses,
    selectedTemplateVisibilities,
  ]);

  const handleMyTemplateStatusChange = React.useCallback(
    (promptId: string, status: TemplateStatus): void => {
      setMyTemplates((currentTemplates) =>
        currentTemplates.map((template) =>
          template.promptId === promptId ? { ...template, status } : template,
        ),
      );
    },
    [],
  );

  const refreshTemplateList = React.useCallback((): void => {
    setTemplateListRefreshVersion((currentVersion) => currentVersion + 1);
  }, []);

  const handleReEnableTemplate = React.useCallback(
    (prompt: MyTemplateCardItem): void => {
      approveTemplate(prompt.promptId, {
        comment: undefined,
      })
        .then((response) => {
          handleMyTemplateStatusChange(
            prompt.promptId,
            normalizeReEnableTemplateStatus(response.status),
          );
        })
        .catch((err: unknown) => {
          console.error("Failed to re-enable template:", err);
        });
    },
    [approveTemplate, handleMyTemplateStatusChange],
  );

  const openDisableTemplateDialog = React.useCallback(
    (prompt: MyTemplateCardItem): void => {
      if (prompt.visibility === "Private") {
        requestTemplateRemoval(prompt.promptId)
          .then((response) => {
            handleMyTemplateStatusChange(
              prompt.promptId,
              mapTemplateStatus(response.status),
            );
            refreshTemplateList();
          })
          .catch((err: unknown) => {
            console.error("Failed to disable private template:", err);
          });
        return;
      }

      setDisableDialogTemplate(prompt);
      setDisableConfirmationStep(true);
      setDisableReason("");
    },
    [handleMyTemplateStatusChange, refreshTemplateList],
  );

  const closeDisableTemplateDialog = React.useCallback((): void => {
    setDisableDialogTemplate(null);
    setDisableConfirmationStep(false);
    setIsDisabling(false);
    setDisableReason("");
  }, []);

  const proceedToDisableForm = React.useCallback((): void => {
    setDisableConfirmationStep(false);
  }, []);

  const confirmDisableTemplate = React.useCallback((): void => {
    if (!disableDialogTemplate) {
      return;
    }

    setIsDisabling(true);
    requestTemplateRemoval(
      disableDialogTemplate.promptId,
      disableReason.trim() || undefined,
    )
      .then((response) => {
        handleMyTemplateStatusChange(
          disableDialogTemplate.promptId,
          mapTemplateStatus(response.status),
        );
        refreshTemplateList();
        setDisableDialogTemplate(null);
        setDisableConfirmationStep(false);
        setIsDisabling(false);
      })
      .catch((err: unknown) => {
        console.error("Failed to request template removal:", err);
        setIsDisabling(false);
      });
  }, [
    disableDialogTemplate,
    disableReason,
    handleMyTemplateStatusChange,
    refreshTemplateList,
  ]);

  const closeDiscardTemplateDialog = React.useCallback((): void => {
    setDiscardDialogTemplate(null);
    setIsDiscarding(false);
  }, []);

  const closeCommentsDialog = React.useCallback((): void => {
    setCommentsDialogTemplate(null);
  }, []);

  const openWithdrawDialog = React.useCallback(
    (prompt: MyTemplateCardItem): void => {
      setWithdrawDialogTemplate(prompt);
    },
    [],
  );

  const closeWithdrawDialog = React.useCallback((): void => {
    setWithdrawDialogTemplate(null);
    setIsWithdrawing(false);
  }, []);

  const confirmWithdrawal = React.useCallback((): void => {
    if (!withdrawDialogTemplate) {
      return;
    }

    setIsWithdrawing(true);
    cancelTemplateReview(withdrawDialogTemplate.promptId)
      .then((result) => {
        handleMyTemplateStatusChange(
          withdrawDialogTemplate.promptId,
          result.status === "rejected" ? "Rejected" : "Published",
        );
        setWithdrawDialogTemplate(null);
        setSuccessToast({
          title:
            result.status === "published"
              ? "Your template removal request has been withdrawn successfully."
              : "Your template review request has been withdrawn successfully.",
          message: "",
        });
        setIsWithdrawing(false);
      })
      .catch((err: unknown) => {
        console.error("Failed to withdraw removal request:", err);
        setIsWithdrawing(false);
        setErrorToast({
          title: "Withdrawal Failed",
          message: "Unable to withdraw the request. Please try again.",
        });
      });
  }, [withdrawDialogTemplate, handleMyTemplateStatusChange]);

  const confirmDiscardTemplate = React.useCallback((): void => {
    if (!discardDialogTemplate) {
      return;
    }

    setIsDiscarding(true);
    const { sourceChatId, chatId } = discardDialogTemplate;
    discardTemplate(discardDialogTemplate.promptId)
      .then(() => {
        setMyTemplates((prev) =>
          prev.filter((t) => t.promptId !== discardDialogTemplate.promptId),
        );
        setDiscardDialogTemplate(null);
        setIsDiscarding(false);
        // Navigate to source journey if available, otherwise to the template chat
        const navigationId = sourceChatId || chatId;
        if (navigationId) {
          navigate(`${ROUTE_PATHS.PLAYGROUND}/${navigationId}`);
        }
      })
      .catch((err: unknown) => {
        console.error("Failed to discard template:", err);
        setIsDiscarding(false);
      });
  }, [discardDialogTemplate, navigate]);

  const handleLoadMore = (): void => {
    if (!hasNextPage || isLoading) {
      return;
    }

    setCurrentPage((page) => page + 1);
  };

  // Note: filteredPrompts is no longer needed - API now returns only the requested template type

  const handlePromptClick = async (
    prompt: PromptLibraryCardItem,
  ): Promise<void> => {
    if (isCreatingSession) {
      return;
    }

    // Template Library is a published-library surface. Only the creator may
    // open their template chat here; approvers must use Worklist to review it.
    // Everyone else, including the assigned approver, sees the same approved,
    // read-only preview and never gets an editable/chat session from the
    // library.
    if (
      activeLibraryView === "template" &&
      prompt.variant === "journey" &&
      prompt.creatorId !== user?.id
    ) {
      navigate(ROUTE_PATHS.PLAYGROUND, {
        state: { sharedTemplatePreview: { templateId: prompt.templateId } },
      });
      return;
    }

    setIsCreatingSession(true);
    setErrorToast(null);
    try {
      const tempDetails = await getJourneyTemplateDetails(
        prompt.templateId ?? "",
      );
      // Journey template: navigate to the pre-created template chat session.
      // Canvas loads the existing journey from HTML; no IH stream is triggered.
      // templateContext is passed so the status bar renders at the bottom.
      if (prompt.variant === "journey" && prompt.chatId) {
        const asMyTemplate = prompt as Partial<MyTemplateCardItem>;
        const sourceTypeChip = getPromptCardChips(prompt).find((chip) =>
          /generated|user-created|user created/i.test(chip),
        );
        const templateContext = asMyTemplate.status
          ? {
              templateId: prompt.templateId,
              templateName: prompt.templateName ?? prompt.promptName,
              templateStatus: asMyTemplate.status,
              creatorId: prompt.creatorId ?? null,
              approverId: prompt.approverId ?? null,
              creatorName: prompt.creatorName,
              createdAt: prompt.createdAt,
              templateDescription: prompt.prompt,
              visibility: asMyTemplate.visibility?.toLowerCase(),
              role: prompt.sellerRoleChips,
              industry: prompt.industryChips,
              sourceType: sourceTypeChip,
              buyerPersona: prompt.buyerPersonaChips?.map((group) => ({
                group,
                cxo_level: prompt.cxoPersonas ?? [],
                vp_level: prompt.vpPersonas ?? [],
              })),
              sourceChatId: prompt.sourceChatId,
              approvedJourneyVersionId: tempDetails.approved_journey_version_id,
              chatSessionType: tempDetails.type,
              approverComments: asMyTemplate.approverComments,
              version: prompt.version ?? tempDetails.version ?? tempDetails.em_version_no ?? null,
            }
          : undefined;
        navigate(`${ROUTE_PATHS.PLAYGROUND}/${prompt.chatId}`, {
          state: {
            sessionId: prompt.chatId,
            ...(templateContext && { templateContext }),
            templateDetailsFromApi: tempDetails,
          },
        });
        setIsCreatingSession(false);
        return;
      }

      const response = await createChatSession();
      const navState = {
        sessionId: response.chat_id,
        initialMessage: prompt.prompt,
        askMode: prompt.mode === "ask",
        ...(prompt.variant === "journey" &&
          prompt.templateId && { templateId: prompt.templateId }),
      };
      navigate(ROUTE_PATHS.PLAYGROUND, {
        state: navState,
      });
    } catch {
      setIsCreatingSession(false);
      setErrorToast({
        title: tPages("promptLibrary?.errors?.startSessionTitle"),
        message: tPages("promptLibrary?.errors?.startSessionMessage"),
      });
    }
  };

  const getMyTemplateMenuActions = React.useCallback(
    (prompt: MyTemplateCardItem) =>
      buildMyTemplateMenuActions(prompt, {
        onView: () => {
          void handlePromptClick(prompt);
        },
        onEdit: () => {
          if (prompt.chatId) {
            useTabContentStore
              .getState()
              .setSessionSnapshot(prompt.chatId, { chatType: "template" });
            sessionStorage.setItem("openPublishTemplateDialog", "1");
            navigate(`${ROUTE_PATHS.PLAYGROUND}/${prompt.chatId}`, {
              state: { sessionId: prompt.chatId },
            });
          }
        },
        onComments: () => {
          if (prompt.approverComments) {
            setCommentsDialogTemplate(prompt);
          }
        },
        onDisable: () => openDisableTemplateDialog(prompt),
        onReEnable: () => {
          handleReEnableTemplate(prompt);
        },
        onDiscard: () => {
          if (prompt.status === "Pending Approval") {
            if (prompt.approverComments || prompt.approvedJourneyVersionId) {
              openWithdrawDialog(prompt);
            } else {
              setDiscardDialogTemplate(prompt);
            }
            return;
          }

          if (prompt.status === "Pending Removal") {
            openWithdrawDialog(prompt);
            return;
          }

          requestTemplateRemoval(prompt.promptId)
            .then((response) => {
              handleMyTemplateStatusChange(
                prompt.promptId,
                mapTemplateStatus(response.status),
              );
              refreshTemplateList();
            })
            .catch((err: unknown) => {
              console.error("Failed to request template removal:", err);
            });
        },
      }),
    [
      handleMyTemplateStatusChange,
      handlePromptClick,
      handleReEnableTemplate,
      navigate,
      openDisableTemplateDialog,
      refreshTemplateList,
      openWithdrawDialog,
      setCommentsDialogTemplate,
    ],
  );

  const handleClearAllFilters = (): void => {
    setSelectedBuyerPersonas(buyerPersonaPartners);
    setSelectedSellerRoles(sellerRoles);
    setSelectedIndustries(industries);
    setDebouncedSelectedBuyerPersonas(buyerPersonaPartners);
    setDebouncedSelectedSellerRoles(sellerRoles);
    setDebouncedSelectedIndustries(industries);
    setDebouncedActiveTab(activeTab);
    setSelectedTemplateVisibilities([]);
    setSelectedTemplateStatuses([]);
    setCurrentPage(1);
    setAllPrompts([]);
    setApiResponse(null);
    setIsInitialLoad(true);
    setSearchValue("");
    setDebouncedSearchValue("");
  };

  const handleLibraryViewChange = (view: LibraryView): void => {
    if (view === activeLibraryView) {
      return;
    }

    setActiveLibraryView(view);
    setCurrentPage(1);
    setAllPrompts([]);
    setApiResponse(null);
    setIsInitialLoad(view === "template");
  };

  const isToggleDisabled = activeTab !== "Journey";

  return (
    <div className="home-page prompt-library-page relative w-full h-full min-h-0">
      <div className="prompt-library-container mx-auto w-full">
        <header className="prompt-library-header">
          <div className="prompt-library-title-row">
            <button
              type="button"
              aria-label={tPages("promptLibrary?.backToHomeAria")}
              className="prompt-library-back-btn"
              onClick={() => navigate(ROUTE_PATHS.HOME)}
            >
              <LuArrowLeft className="h-8 w-8" aria-hidden="true" />
            </button>
            <Typography
              variant="h2"
              as="h1"
              className="prompt-library-title text-text-primary"
            >
              {tPages("promptLibrary?.title")}
            </Typography>
            <div
              className={`prompt-library-view-toggle ${isToggleDisabled ? "is-disabled" : ""}`}
              role="group"
              aria-label="Library view"
            >
              <button
                type="button"
                disabled={isToggleDisabled}
                className={`prompt-library-view-toggle-label ${
                  activeLibraryView === "template" ? "is-active" : ""
                }`}
                onClick={() => handleLibraryViewChange("template")}
              >
                Template Library
              </button>
              <button
                type="button"
                role="switch"
                disabled={isToggleDisabled}
                aria-checked={activeLibraryView === "my"}
                aria-label="Toggle my templates"
                className={`prompt-library-view-switch ${
                  activeLibraryView === "my" ? "is-my-templates" : ""
                }`}
                onClick={() =>
                  handleLibraryViewChange(
                    activeLibraryView === "template" ? "my" : "template",
                  )
                }
              >
                <span className="prompt-library-view-switch-thumb" />
              </button>
              <button
                type="button"
                disabled={isToggleDisabled}
                className={`prompt-library-view-toggle-label ${
                  activeLibraryView === "my" ? "is-active" : ""
                }`}
                onClick={() => handleLibraryViewChange("my")}
              >
                My Templates
              </button>
            </div>
          </div>

          <div className="prompt-library-title-divider" aria-hidden="true" />
        </header>

        {/* <section
          className="prompt-library-tabs"
          aria-label="Prompt library categories"
        >
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`prompt-library-tab ${activeTab === tab ? "is-active" : ""}`}
              aria-current={activeTab === tab ? "page" : undefined}
            >
              <span>{tab}</span>
              <span
                className="prompt-library-tab-count is-pill"
                aria-hidden="true"
              >
                {tab === "ALL"
                  ? tabCounts[tab]
                  : tabCounts[tab].toString().padStart(2, "0")}
              </span>
            </button>
          ))}
        </section> */}

        {/* <div className="prompt-library-tabs-divider" aria-hidden="true" /> */}

        <div className="prompt-library-layout">
          <aside className="prompt-library-sidebar" aria-label={tPages("promptLibrary?.filterLibraryAria")}>
            <div className="prompt-library-sidebar-header">
              <Typography className="prompt-library-sidebar-title">
                {tPages("promptLibrary?.sidebarTitle")}
              </Typography>

              <div className="prompt-library-sidebar-meta">
                {totalSelectedFilters > 0 && (
                  <span
                    className="prompt-library-sidebar-count"
                    aria-hidden="true"
                  >
                    {formatFilterCount(totalSelectedFilters)}
                  </span>
                )}
                {totalSelectedFilters > 0 && (
                  <button
                    type="button"
                    className="prompt-library-clear-all"
                    onClick={handleClearAllFilters}
                  >
                    {tPages("promptLibrary?.clearAll")}
                  </button>
                )}
              </div>
            </div>

            <div
              className="prompt-library-filter-bar"
              role="group"
              aria-label={tPages("promptLibrary?.filterPromptsAria")}
            >
              <div className="prompt-library-filter-group">
                <button
                  type="button"
                  className={`prompt-library-multiselect-trigger ${isLibraryTypeOpen ? "is-open" : ""}`}
                  onClick={() => setIsLibraryTypeOpen((prev) => !prev)}
                  aria-expanded={isLibraryTypeOpen}
                >
                  <span className="prompt-library-multiselect-trigger-content">
                    <span className="prompt-library-multiselect-label">
                      {tPages("promptLibrary?.libraryType")}
                    </span>
                  </span>
                  <LuChevronDown className="prompt-library-multiselect-caret" />
                </button>
                {isLibraryTypeOpen && (
                  <div className="prompt-library-type-pills">
                    {tabs
                      .filter((tab) => tab !== "ALL")
                      .map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab);
                          if (tab !== "Journey" && activeLibraryView !== "template") {
                            handleLibraryViewChange("template");
                          }
                        }}
                        className={`prompt-library-type-pill ${activeTab === tab ? "is-active" : ""}`}
                        aria-current={activeTab === tab ? "page" : undefined}
                      >
                        {translatedPromptTabLabel[tab]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeLibraryView !== "my" && activeTab === "Prompts" && (
                <>
                  <div className="prompt-library-filter-group">
                    <BuyerPersonaDropdown
                      label={tPages("promptLibrary?.buyerPersona")}
                      allLabel={allFilterLabel}
                      selectedValues={selectedBuyerPersonas}
                      onApply={setSelectedBuyerPersonas}
                      getPartnerLabel={getTranslatedFilterLabel}
                      getLevelLabel={getTranslatedFilterLabel}
                    />
                  </div>

                  <div className="prompt-library-filter-group">
                    <MultiSelectDropdown
                      label={tPages("promptLibrary?.roles")}
                      options={sellerRoleOptions}
                      allLabel={allFilterLabel}
                      selectedValues={selectedSellerRoles}
                      onApply={setSelectedSellerRoles}
                    />
                  </div>

                  <div className="prompt-library-filter-group">
                    <MultiSelectDropdown
                      label={tPages("promptLibrary?.industry")}
                      options={industryOptions}
                      allLabel={allFilterLabel}
                      selectedValues={selectedIndustries}
                      onApply={setSelectedIndustries}
                    />
                  </div>
                </>
              )}

              {activeLibraryView === "my" && (
                <div className="prompt-library-template-filters">
                  <TemplateFilterSection
                    label={tCommon("promptLibraryFilters?.sections?.visibility", {
                      defaultValue: "Visibility",
                    })}
                    options={templateVisibilities}
                    selectedValues={selectedTemplateVisibilities}
                    onApply={setSelectedTemplateVisibilities}
                    getOptionLabel={getTranslatedFilterLabel}
                    defaultOpen={false}
                  />
                  <TemplateFilterSection
                    label={tCommon("promptLibraryFilters?.sections?.status", {
                      defaultValue: "Status",
                    })}
                    options={templateStatuses}
                    selectedValues={selectedTemplateStatuses}
                    onApply={setSelectedTemplateStatuses}
                    getOptionLabel={getTranslatedFilterLabel}
                    defaultOpen={false}
                  />
                </div>
              )}
            </div>
          </aside>

          <div className="prompt-library-main">
            <div className="prompt-library-main-toolbar">
              <label
                htmlFor="prompt-library-search"
                className="prompt-library-search-field"
              >
                <LuSearch
                  className="prompt-library-search-icon"
                  aria-hidden="true"
                />
                <input
                  id="prompt-library-search"
                  type="text"
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder={tPages("promptLibrary?.searchPlaceholder")}
                  className="prompt-library-search-input"
                />
              </label>
              {shouldShowResultsCount && apiResponse && (
                <p className="prompt-library-results-count" aria-live="polite">
                  {tPages("promptLibrary?.resultsCount", {
                    shown:
                      activeLibraryView === "my"
                        ? filteredMyTemplates.length
                        : allPrompts.length,
                    total: apiResponse.total,
                    suffix: apiResponse.total !== 1 ? "s" : "",
                    page: apiResponse.page,
                    totalPages: apiResponse.total_pages,
                  })}
                </p>
              )}
            </div>

            <section className="prompt-library-grid" aria-label={tPages("promptLibrary?.cardsAria")}>
              {activeLibraryView === "my" && isLoading && (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    minHeight: "45vh",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <EllipseLoader size={56} speed={2} />
                </div>
              )}
              {activeLibraryView === "my" &&
                !isLoading &&
                filteredMyTemplates.length === 0 && (
                  <div className="prompt-library-empty-state">
                    <p className="prompt-library-empty-title">
                      No templates found
                    </p>
                    <p className="prompt-library-empty-description">
                      Try adjusting your visibility or status filters.
                    </p>
                  </div>
                )}
              {activeLibraryView === "my" &&
                filteredMyTemplates.map((prompt) => {
                  const isReady = Boolean(prompt.chatId);
                  return (
                    <PromptCard
                      key={prompt.promptId}
                      variant={prompt.variant}
                      title={prompt.promptName}
                      description={prompt.prompt}
                      chips={getDisplayPromptCardChips(prompt)}
                      visibility={prompt.visibility}
                      status={prompt.status}
                      menuActions={getMyTemplateMenuActions(prompt)}
                      onViewComments={
                        prompt.approverComments
                          ? () => setCommentsDialogTemplate(prompt)
                          : undefined
                      }
                      onClick={() => handlePromptClick(prompt)}
                      disabled={!isReady}
                      disabledReason={
                        !isReady
                          ? "Journey is still being generated, please check back shortly."
                          : undefined
                      }
                      version={prompt.version}
                      sourceType={prompt.sourceType}
                    />
                  );
                })}
              {activeLibraryView === "template" &&
                isLoading &&
                isInitialLoad && (
                  <div
                    style={{
                      gridColumn: "1 / -1",
                      minHeight: "45vh",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <EllipseLoader size={56} speed={2} />
                  </div>
                )}
              {activeLibraryView === "template" &&
                !isLoading &&
                allPrompts.length === 0 &&
                apiResponse && (
                  <div
                    style={{
                      gridColumn: "1 / -1",
                      textAlign: "center",
                      padding: "2rem",
                    }}
                  >
                    <p>No templates found. Try adjusting your filters.</p>
                  </div>
                )}
              {activeLibraryView === "template" &&
                allPrompts.map((prompt) => (
                  <PromptCard
                    key={prompt.promptId}
                    variant={prompt.variant}
                    title={prompt.promptName}
                    description={prompt.prompt}
                    chips={getDisplayPromptCardChips(prompt)}
                    visibility={undefined}
                    status={undefined}
                    version={prompt.version}
                    sourceType={prompt.sourceType}
                    onClick={() => handlePromptClick(prompt)}
                  />
                ))}

              {apiResponse && hasNextPage && (
                <div className="prompt-library-load-more-row">
                  <button
                    type="button"
                    className="prompt-library-load-more"
                    onClick={handleLoadMore}
                    disabled={isLoading}
                  >
                    <span>{isLoading ? t("loading?.more") : t("loading?.loadMore")}</span>
                    <LuArrowDown
                      className="prompt-library-load-more-icon"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>

        {errorToast && (
          <Toast
            title={errorToast.title}
            message={errorToast.message}
            variant="error"
            onClose={() => setErrorToast(null)}
          />
        )}
        {successToast && (
          <Toast
            title={successToast.title}
            message={successToast.message}
            variant="success"
            position="bottom-left"
            onClose={() => setSuccessToast(null)}
          />
        )}

        {disableDialogTemplate && disableConfirmationStep && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
            <div
              className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
              onClick={isDisabling ? undefined : closeDisableTemplateDialog}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-[1201] w-full max-w-[25.5rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:px-6 sm:pb-6 sm:pt-5"
            >
              <button
                type="button"
                aria-label="Close disable confirmation"
                className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
                onClick={closeDisableTemplateDialog}
                disabled={isDisabling}
              >
                <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
                  ×
                </span>
              </button>

              <div className="flex flex-col items-center text-center">
                <div className="mt-6 flex size-[2.25rem] items-center justify-center rounded-full text-text-primary sm:mt-7 sm:size-[2.5rem]">
                  <svg
                    viewBox="0 0 32 32"
                    width="32"
                    height="32"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="16"
                      cy="16"
                      r="14"
                      stroke="#FF6B6B"
                      strokeWidth="2"
                    />
                    <path
                      d="M16 10v8M16 22h0.01"
                      stroke="#FF6B6B"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <h2 className="text-[0.9375rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1rem]">
                  Disable Template?
                </h2>

                <p className="mt-2 max-w-[23rem] text-[0.75rem] font-normal leading-[1.45] text-text-secondary sm:mt-1 sm:max-w-[23rem] sm:text-[0.75rem]">
                  Are you sure you want to request to disable this template?
                  Once submitted, the request will be sent for approval.
                </p>

                <div className="mt-5 flex w-full max-w-[14.5rem] flex-col gap-2.5 sm:mt-6 sm:max-w-[15.5rem] sm:flex-row sm:justify-center sm:gap-3">
                  <button
                    type="button"
                    className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] border border-text-primary bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                    onClick={closeDisableTemplateDialog}
                    disabled={isDisabling}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                    onClick={proceedToDisableForm}
                    disabled={isDisabling}
                  >
                    Disable
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {disableDialogTemplate && !disableConfirmationStep && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
            <div
              className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
              onClick={isDisabling ? undefined : closeDisableTemplateDialog}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-[1201] w-full max-w-[30rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:px-6 sm:pb-6 sm:pt-5"
            >
              <button
                type="button"
                aria-label="Close disable form"
                className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
                onClick={closeDisableTemplateDialog}
                disabled={isDisabling}
              >
                <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
                  ×
                </span>
              </button>

              <h2 className="text-[1rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1.125rem]">
                Disable Template
              </h2>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-[0.875rem] font-medium text-text-primary">
                    Name
                  </label>
                  <input
                    type="text"
                    value={disableDialogTemplate?.promptName ?? ""}
                    readOnly
                    className="mt-2 w-full rounded-[0.5rem] border border-border-default bg-bg-muted px-3 py-2 text-[0.875rem] text-text-primary outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[0.875rem] font-medium text-text-primary">
                    Reason
                  </label>
                  <textarea
                    value={disableReason}
                    onChange={(e) => setDisableReason(e.target.value)}
                    placeholder="Enter reason for disabling this template"
                    rows={4}
                    className="mt-2 w-full rounded-[0.5rem] border border-border-default bg-bg-white px-3 py-2 text-[0.875rem] text-text-primary outline-none placeholder:text-text-secondary focus:border-accent-teal"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  className="inline-flex h-[2rem] items-center justify-center rounded-[0.5rem] border border-border-default bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={closeDisableTemplateDialog}
                  disabled={isDisabling}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="inline-flex h-[2rem] items-center justify-center rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={confirmDisableTemplate}
                  disabled={isDisabling || !disableReason.trim()}
                >
                  {isDisabling ? "Submitting..." : "Submit"}
                </button>
              </div>
            </div>
          </div>
        )}
        {discardDialogTemplate && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
            <div
              className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
              onClick={isDiscarding ? undefined : closeDiscardTemplateDialog}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-[1201] w-full max-w-[25.5rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:px-6 sm:pb-6 sm:pt-5"
            >
              <button
                type="button"
                aria-label="Close discard confirmation"
                className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
                onClick={closeDiscardTemplateDialog}
                disabled={isDiscarding}
              >
                <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
                  ×
                </span>
              </button>

              <div className="flex flex-col items-center text-center">
                <div className="mt-6 flex size-[2.25rem] items-center justify-center rounded-full text-text-primary sm:mt-7 sm:size-[2.5rem]">
                  <svg
                    viewBox="0 0 32 32"
                    width="32"
                    height="32"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="16"
                      cy="16"
                      r="14"
                      stroke="#FF6B6B"
                      strokeWidth="2"
                    />
                    <path
                      d="M16 10v8M16 22h0.01"
                      stroke="#FF6B6B"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <h2 className="text-[0.9375rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1rem]">
                  Discard Template?
                </h2>

                <p className="mt-2 max-w-[23rem] text-[0.75rem] font-normal leading-[1.45] text-text-secondary sm:mt-1 sm:max-w-[23rem] sm:text-[0.75rem]">
                  Discarding this template will remove it from the approval
                  queue and permanently delete it. You won't be able to recover
                  it.
                </p>

                <div className="mt-5 flex w-full max-w-[14.5rem] flex-col gap-2.5 sm:mt-6 sm:max-w-[15.5rem] sm:flex-row sm:justify-center sm:gap-3">
                  <button
                    type="button"
                    className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] border border-text-primary bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                    onClick={closeDiscardTemplateDialog}
                    disabled={isDiscarding}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                    onClick={confirmDiscardTemplate}
                    disabled={isDiscarding}
                  >
                    {isDiscarding ? "Discarding..." : "Discard"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {commentsDialogTemplate && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
            <div
              className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
              onClick={closeCommentsDialog}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-[1201] w-full max-w-[36rem] rounded-[0.75rem] bg-bg-white px-6 pb-6 pt-5 shadow-[0_16px_40px_rgba(15,23,42,0.16)]"
            >
              <div className="flex items-center justify-between border-b border-border-default pb-4">
                <h2 className="text-[1.125rem] font-semibold leading-[1.3] text-text-primary">
                  View Comments
                </h2>
                <button
                  type="button"
                  aria-label="Close comments dialog"
                  className="flex size-[1.75rem] items-center justify-center text-text-secondary transition-colors hover:text-text-primary"
                  onClick={closeCommentsDialog}
                >
                  <span className="text-[1.25rem] leading-none">×</span>
                </button>
              </div>

              <div className="mt-5">
                <div className="flex gap-3">
                  <div className="flex size-[2.25rem] shrink-0 items-center justify-center rounded-full bg-[#C75EFF] text-[0.875rem] font-semibold text-white">
                    {(
                      commentsDialogTemplate.approverName?.[0] || "A"
                    ).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.9375rem] text-text-primary">
                      {commentsDialogTemplate.approverName || "Admin"}
                    </p>
                    <p className="mt-2 text-[0.875rem] leading-[1.5] text-text-primary break-words">
                      <span className="font-semibold">Reason:</span>{" "}
                      {commentsDialogTemplate.approverComments}
                    </p>
                    <p className="mt-1 text-[0.875rem] text-text-primary">
                      <span className="font-semibold">Request Type:</span>{" "}
                      Approval Template
                    </p>
                    <div className="mt-3 flex items-center gap-2 text-[0.8125rem] text-text-secondary">
                      <span>{commentsDialogTemplate.status || "Pending"}</span>
                      <span>•</span>
                      <span>
                        {commentsDialogTemplate.visibility || "Public"}
                      </span>
                      <span>•</span>
                      <span>
                        {commentsDialogTemplate.createdAt
                          ? new Date(
                              commentsDialogTemplate.createdAt,
                            ).toLocaleDateString("en-US", {
                              month: "short",
                              day: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        {withdrawDialogTemplate && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
            <div
              className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
              onClick={isWithdrawing ? undefined : closeWithdrawDialog}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-[1201] w-full max-w-[25.5rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:px-6 sm:pb-6 sm:pt-5"
            >
              <button
                type="button"
                aria-label="Close withdraw confirmation"
                className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
                onClick={closeWithdrawDialog}
                disabled={isWithdrawing}
              >
                <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
                  ×
                </span>
              </button>

              <div className="flex flex-col items-center text-center">
                <div className="mt-6 flex size-[2.25rem] items-center justify-center rounded-full text-text-primary sm:mt-7 sm:size-[2.5rem]">
                  <svg
                    viewBox="0 0 32 32"
                    width="32"
                    height="32"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="16"
                      cy="16"
                      r="14"
                      stroke="#FF6B6B"
                      strokeWidth="2"
                    />
                    <path
                      d="M16 10v8M16 22h0.01"
                      stroke="#FF6B6B"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <h2 className="text-[0.9375rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1rem]">
                  Withdraw Request!
                </h2>

                <p className="mt-2 max-w-[23rem] text-[0.75rem] font-normal leading-[1.45] text-text-secondary sm:mt-1 sm:max-w-[23rem] sm:text-[0.75rem]">
                  Withdrawing the request will remove it from the approval
                  queue.
                </p>

                <div className="mt-5 flex w-full max-w-[14.5rem] flex-col gap-2.5 sm:mt-6 sm:max-w-[15.5rem] sm:flex-row sm:justify-center sm:gap-3">
                  <button
                    type="button"
                    className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] border border-text-primary bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                    onClick={closeWithdrawDialog}
                    disabled={isWithdrawing}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-[2rem] flex-1 items-center justify-center whitespace-nowrap rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                    onClick={confirmWithdrawal}
                    disabled={isWithdrawing}
                  >
                    {isWithdrawing ? "Withdrawing..." : "Withdraw Request"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PromptLibrary;
