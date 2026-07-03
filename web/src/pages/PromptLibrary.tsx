import { EllipseLoader, Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import {
  LuArrowLeft,
  LuChevronDown,
  LuArrowDown,
  LuSearch,
} from "react-icons/lu";
import { useLocation, useNavigate } from "react-router-dom";

import {
  fetchJourneyTemplates,
  type JourneyTemplateItem,
  type JourneyTemplatesResponse,
  type FetchJourneyTemplatesParams,
  useCreateChatSession,
  cancelTemplateReview,
  discardTemplate,
} from "../api/session-api";
import PromptCard from "../components/PromptCard";
import PromptTemplateActionDialog from "../components/PromptTemplateActionDialog";
import { ROUTE_PATHS } from '../router/paths';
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
const defaultDisableReason =
  "The workflow has been replaced by a newer version with updated forecasting and inventory planning activities.";

const promptTabLabel: Record<PromptTab, string> = {
  ALL: "All",
  Journey: "Journey",
  Prompts: "Prompt",
};

const industryOptions: MultiSelectOption<IndustryFilter>[] = industries.map(
  (ind) => ({ value: ind, label: ind }),
);

const sellerRoleOptions: MultiSelectOption<SellerRoleFilter>[] =
  sellerRoles.map((role) => ({ value: role, label: role }));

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
};

type MyTemplateCardItem = PromptLibraryCardItem & {
  visibility: TemplateVisibility;
  status: TemplateStatus;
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

const getUniqueNonEmpty = (values: Array<string | null | undefined>): string[] => {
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
  const prompt = resolveStringValue(item.template_prompt ?? item.template_description, "");

  return {
    promptId: resolveStringValue(item.template_id, ""),
    templateId: resolveStringValue(item.template_id, ""),
    templateName: item.template_name,
    creatorId: item.creator_id ?? null,
    approverId: item.approver_id ?? null,
    chatId: item.chat_id,
    newJourneyId: item.new_journey_id,
    sourceChatId: item.source_chat_id,
    creatorName: item.creator_name,
    createdAt: item.created_at,
    promptName,
    prompt,
    mode,
    industryChips: normalizedIndustries.length > 0 ? normalizedIndustries : [industry],
    sellerRoleChips: normalizedRoles.length > 0 ? normalizedRoles : [sellerRole],
    buyerPersonaChips:
      normalizedBuyerPersonaGroups.length > 0
        ? normalizedBuyerPersonaGroups
        : [reinventionPartner],
    industry,
    reinventionPartner,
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

type MultiSelectDropdownProps<T extends string> = {
  label: string;
  options: MultiSelectOption<T>[];
  selectedValues: T[];
  onApply: (values: T[]) => void;
};

type BuyerPersonaDropdownProps = {
  selectedValues: string[];
  onApply: (values: string[]) => void;
};

type TemplateFilterSectionProps<T extends string> = {
  label: string;
  options: T[];
  selectedValues: T[];
  onApply: (values: T[]) => void;
  defaultOpen?: boolean;
};

const formatFilterCount = (count: number): string =>
  count.toString().padStart(2, "0");

const MultiSelectDropdown = <T extends string>({
  label,
  options,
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
            <span>All</span>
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
  selectedValues,
  onApply,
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
  const allPartnersSelected = selectedPartnerCount === buyerPersonaPartners.length;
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
            Buyer Persona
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
            <span>All</span>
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
                    <span>{group.partner}</span>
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
                            {level}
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
              <span>{option}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const createChatSession = useCreateChatSession();
  const [activeLibraryView, setActiveLibraryView] =
    React.useState<LibraryView>(() => {
      const params = new URLSearchParams(location.search);
      return params.get("view") === "my" ? "my" : "template";
    });
  const [activeTab, setActiveTab] = React.useState<PromptTab>("ALL");
  const [selectedIndustries, setSelectedIndustries] =
    React.useState<IndustryFilter[]>(industries);
  const [selectedBuyerPersonas, setSelectedBuyerPersonas] = React.useState<
    string[]
  >(buyerPersonaPartners);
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
  const [apiResponse, setApiResponse] =
    React.useState<JourneyTemplatesResponse | null>(null);
  const [allPrompts, setAllPrompts] = React.useState<PromptLibraryCardItem[]>(
    [],
  );
  const [myTemplates, setMyTemplates] = React.useState<MyTemplateCardItem[]>([]);
  const [disableDialogTemplate, setDisableDialogTemplate] =
    React.useState<MyTemplateCardItem | null>(null);

  React.useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const requestedView = searchParams.get("view");
    if (requestedView === "my") {
      setActiveLibraryView("my");
    }
  }, [location.search]);
  const [disableReason, setDisableReason] =
    React.useState(defaultDisableReason);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isInitialLoad, setIsInitialLoad] = React.useState(true);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      setAllPrompts([]);
      setApiResponse(null);
      setIsInitialLoad(true);
      setDebouncedSearchValue(searchValue);
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchValue]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      setAllPrompts([]);
      setApiResponse(null);
      setIsInitialLoad(true);
      setDebouncedActiveTab(activeTab);
      setDebouncedSelectedIndustries(selectedIndustries);
      setDebouncedSelectedBuyerPersonas(selectedBuyerPersonas);
      setDebouncedSelectedSellerRoles(selectedSellerRoles);
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    activeTab,
    selectedIndustries,
    selectedBuyerPersonas,
    selectedSellerRoles,
  ]);

  // Memoized fetch params builder
  const fetchParams = React.useMemo((): FetchJourneyTemplatesParams => {
    const params: FetchJourneyTemplatesParams = {
      myTemplates: activeLibraryView === "my",
      page: currentPage,
      pageSize: 50,
    };

    // Add template type filter based on active tab.
    // My Templates defaults to journey templates when no specific tab is selected.
    if (activeLibraryView === "my" && debouncedActiveTab === "ALL") {
      params.templateType = "journey";
    } else if (debouncedActiveTab === "Journey") {
      params.templateType = "journey";
    } else if (debouncedActiveTab === "Prompts") {
      params.templateType = "prompt";
    }

    // Add selected filters
    if (
      debouncedSelectedSellerRoles.length > 0 &&
      debouncedSelectedSellerRoles.length !== sellerRoles.length
    ) {
      params.roles = debouncedSelectedSellerRoles;
    }

    if (
      debouncedSelectedIndustries.length > 0 &&
      debouncedSelectedIndustries.length !== industries.length
    ) {
      params.industries = debouncedSelectedIndustries;
    }

    // Add buyer persona filters
    if (
      debouncedSelectedBuyerPersonas.length > 0 &&
      debouncedSelectedBuyerPersonas.length !== buyerPersonaPartners.length
    ) {
      const buyerPersonaGroupNames = new Set<string>(buyerPersonaPartners);
      const cxoPersonaValues = new Set(
        buyerPersonaGroups.flatMap((group) => group.levels["CxO Level"]),
      );
      const vpPersonaValues = new Set(
        buyerPersonaGroups.flatMap((group) => group.levels["VP Level"]),
      );

      const selectedGroups = debouncedSelectedBuyerPersonas.filter((value) =>
        buyerPersonaGroupNames.has(value),
      );
      const selectedPersonas = debouncedSelectedBuyerPersonas.filter(
        (value) => !buyerPersonaGroupNames.has(value),
      );
      const selectedCxoLevels = selectedPersonas.filter((value) =>
        cxoPersonaValues.has(value),
      );
      const selectedVpLevels = selectedPersonas.filter((value) =>
        vpPersonaValues.has(value),
      );

      if (selectedGroups.length > 0) {
        params.buyerPersonaGroups = selectedGroups;
      }

      if (selectedPersonas.length > 0) {
        const persona = selectedPersonas[0];
        // Try to infer if it's CxO or VP level
        const groupForPersona = buyerPersonaGroups.find((g) =>
          g.levels["CxO Level"].includes(persona),
        );
        if (groupForPersona) {
          params.cxoLevel = persona;
          params.buyerPersonaGroups = Array.from(
            new Set([...(params.buyerPersonaGroups ?? []), groupForPersona.partner]),
          );
        } else {
          params.vpLevel = persona;
          const groupForVp = buyerPersonaGroups.find((g) =>
            g.levels["VP Level"].includes(persona),
          );
          if (groupForVp) {
            params.buyerPersonaGroups = Array.from(
              new Set([...(params.buyerPersonaGroups ?? []), groupForVp.partner]),
            );
          }
        }
      }
    }

    // Add search as description filter
    if (debouncedSearchValue.trim().length > 0) {
      params.description = debouncedSearchValue;
    }

    return params;
  }, [
    activeLibraryView,
    currentPage,
    debouncedActiveTab,
    debouncedSelectedSellerRoles,
    debouncedSelectedIndustries,
    debouncedSelectedBuyerPersonas,
    debouncedSearchValue,
  ]);

  // Fetch templates whenever params change
  React.useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    fetchJourneyTemplates(fetchParams)
      .then((response) => {
        if (!cancelled) {
          setApiResponse(response);

          if (activeLibraryView === "my") {
            setMyTemplates(response.items.map(mapJourneyTemplateToMyTemplateCardItem));
          } else {
            const mappedItems = response.items
              .filter((item) =>
                String(item.visibility ?? "public").trim().toLowerCase() !== "private",
              )
              .map(mapJourneyTemplateToCardItem);
            setAllPrompts((previousItems) => {
              if (response.page <= 1) {
                return mappedItems;
              }

              const seenIds = new Set(previousItems.map((item) => item.promptId));
              const nextItems = mappedItems.filter(
                (item) => !seenIds.has(item.promptId),
              );

              return [...previousItems, ...nextItems];
            });
          }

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

    return () => {
      cancelled = true;
    };
  }, [activeLibraryView, fetchParams]);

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
      ? activeBuyerPersonaFilterCount +
        activeRoleFilterCount +
        activeIndustryFilterCount +
        activeTemplateVisibilityFilterCount +
        activeTemplateStatusFilterCount
      : activeBuyerPersonaFilterCount +
        activeRoleFilterCount +
        activeIndustryFilterCount;
  const hasActiveSearch = searchValue.trim().length > 0;
  const hasActiveFilters =
    totalSelectedFilters > 0 ||
    (activeLibraryView === "template" && activeTab !== "ALL");
  const shouldShowResultsCount =
    (hasActiveSearch || hasActiveFilters || apiResponse) &&
    (!isLoading || allPrompts.length > 0);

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

  const openDisableTemplateDialog = React.useCallback(
    (prompt: MyTemplateCardItem): void => {
      setDisableDialogTemplate(prompt);
      setDisableReason(defaultDisableReason);
    },
    [],
  );

  const closeDisableTemplateDialog = React.useCallback((): void => {
    setDisableDialogTemplate(null);
  }, []);

  const confirmDisableTemplate = React.useCallback((): void => {
    if (!disableDialogTemplate) {
      return;
    }

    handleMyTemplateStatusChange(disableDialogTemplate.promptId, "Disabled");
    setDisableDialogTemplate(null);
  }, [disableDialogTemplate, handleMyTemplateStatusChange]);

  const handleLoadMore = (): void => {
    if (activeLibraryView !== "template" || !hasNextPage || isLoading) {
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
    setIsCreatingSession(true);
    setErrorToast(null);
    try {
      // Journey template: navigate to the pre-created template chat session.
      // Canvas loads the existing journey from HTML; no IH stream is triggered.
      // templateContext is passed so the status bar renders at the bottom.
      if (prompt.variant === "journey" && prompt.chatId) {
        const asMyTemplate = prompt as Partial<MyTemplateCardItem>;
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
              buyerPersona: prompt.buyerPersonaChips?.map((group) => ({ group, cxo_level: prompt.cxoPersonas ?? [], vp_level: prompt.vpPersonas ?? [] })),
              sourceChatId: prompt.sourceChatId,
            }
          : undefined;
        navigate(`${ROUTE_PATHS.PLAYGROUND}/${prompt.chatId}`, {
          state: {
            sessionId: prompt.chatId,
            welcomeMessage: `Welcome! You are exploring "${prompt.templateName ?? prompt.promptName}"`,
            ...(templateContext && { templateContext }),
          },
        });
        setIsCreatingSession(false);
        return;
      }

      const response = await createChatSession();
      console.log("response-------------------------------------", response);
      const navState = {
        sessionId: response.chat_id,
        initialMessage: prompt.prompt,
        askMode: prompt.mode === "ask",
        ...(prompt.variant === "journey" &&
          prompt.templateId && { templateId: prompt.templateId }),
        ...(prompt.variant === "journey" && {
          welcomeMessage: `Welcome! You are exploring "${prompt.templateName ?? prompt.promptName}"`,
        }),
      };
      navigate(`${ROUTE_PATHS.PLAYGROUND}/${response.chat_id}`, {
        state: navState,
      });
    } catch {
      setIsCreatingSession(false);
      setErrorToast({
        title: "Failed to start session",
        message: "Unable to create a new session. Please try again.",
      });
    }
  };

  const getMyTemplateMenuActions = (
    prompt: MyTemplateCardItem,
  ): Array<{ label: string; onClick: () => void }> => {
    const viewAction = {
      label: "View",
      onClick: () => {
        void handlePromptClick(prompt);
      },
    };
    const commentsAction = {
      label: "Comments",
      onClick: () => {},
    };

    if (prompt.status === "Pending Approval") {
      return [
        viewAction,
        { ...commentsAction, disabled: true },
        {
          label: "Discard",
          onClick: () => {
            const { sourceChatId } = prompt;
            discardTemplate(prompt.promptId)
              .then(() => {
                setMyTemplates((prev) => prev.filter((t) => t.promptId !== prompt.promptId));
                if (sourceChatId) {
                  navigate(`${ROUTE_PATHS.PLAYGROUND}/${sourceChatId}`);
                }
              })
              .catch((err: unknown) => {
                console.error("Failed to discard template:", err);
              });
          },
        },
      ];
    }

    if (prompt.visibility === "Private") {
      if (prompt.status === "Published") {
        return [
          {
            label: "Disable",
            onClick: () => openDisableTemplateDialog(prompt),
          },
        ];
      }

      if (prompt.status === "Disabled") {
        return [
          {
            label: "Re-enable",
            onClick: () =>
              handleMyTemplateStatusChange(prompt.promptId, "Published"),
          },
        ];
      }

      return [];
    }

    if (prompt.status === "Disabled") {
      return [
        viewAction,
        {
          label: "Edit",
          onClick: () => {},
        },
        {
          label: "Re-enable",
          onClick: () =>
            handleMyTemplateStatusChange(prompt.promptId, "Published"),
        },
        commentsAction,
      ];
    }

    const statusActionLabel =
      prompt.status === "Pending Removal"
        ? "Withdraw removal"
        : "Disable";
    const nextStatus = "Published";

    return [
      viewAction,
      {
        label: statusActionLabel,
        onClick: () =>
          statusActionLabel === "Disable"
            ? openDisableTemplateDialog(prompt)
            : handleMyTemplateStatusChange(prompt.promptId, nextStatus),
      },
      commentsAction,
    ];
  };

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

  return (
    <div className="home-page prompt-library-page relative w-full h-full min-h-0">
      <div className="prompt-library-container mx-auto w-full">
        <header className="prompt-library-header">
          <div className="prompt-library-title-row">
            <button
              type="button"
              aria-label="Back to home"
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
              Library
            </Typography>
            <div
              className="prompt-library-view-toggle"
              role="group"
              aria-label="Library view"
            >
              <button
                type="button"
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
          <aside className="prompt-library-sidebar" aria-label="Filter library">
            <div className="prompt-library-sidebar-header">
              <Typography className="prompt-library-sidebar-title">
                Filter Library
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
                    Clear all
                  </button>
                )}
              </div>
            </div>

            <div
              className="prompt-library-filter-bar"
              role="group"
              aria-label="Filter prompts"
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
                      Library Type
                    </span>
                  </span>
                  <LuChevronDown className="prompt-library-multiselect-caret" />
                </button>
                {isLibraryTypeOpen && (
                  <div className="prompt-library-type-pills">
                    {tabs.map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`prompt-library-type-pill ${activeTab === tab ? "is-active" : ""}`}
                        aria-current={activeTab === tab ? "page" : undefined}
                      >
                        {promptTabLabel[tab]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="prompt-library-filter-group">
                <BuyerPersonaDropdown
                  selectedValues={selectedBuyerPersonas}
                  onApply={setSelectedBuyerPersonas}
                />
              </div>

              <div className="prompt-library-filter-group">
                <MultiSelectDropdown
                  label="Roles"
                  options={sellerRoleOptions}
                  selectedValues={selectedSellerRoles}
                  onApply={setSelectedSellerRoles}
                />
              </div>

              <div className="prompt-library-filter-group">
                <MultiSelectDropdown
                  label="Industry"
                  options={industryOptions}
                  selectedValues={selectedIndustries}
                  onApply={setSelectedIndustries}
                />
              </div>

              {activeLibraryView === "my" && (
                <div className="prompt-library-template-filters">
                  <TemplateFilterSection
                    label="Visibility"
                    options={templateVisibilities}
                    selectedValues={selectedTemplateVisibilities}
                    onApply={setSelectedTemplateVisibilities}
                    defaultOpen={false}
                  />
                  <TemplateFilterSection
                    label="Status"
                    options={templateStatuses}
                    selectedValues={selectedTemplateStatuses}
                    onApply={setSelectedTemplateStatuses}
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
                  placeholder="Search"
                  className="prompt-library-search-input"
                />
              </label>
              {shouldShowResultsCount && apiResponse && (
                <p className="prompt-library-results-count" aria-live="polite">
                  Showing {allPrompts.length} of {apiResponse.total} result
                  {apiResponse.total !== 1 ? "s" : ""} (Page {apiResponse.page}{" "}
                  of {apiResponse.total_pages})
                </p>
              )}
              {activeLibraryView === "my" &&
                (hasActiveSearch || hasActiveFilters) && (
                  <p className="prompt-library-results-count" aria-live="polite">
                    Showing {filteredMyTemplates.length} of{" "}
                    {myTemplates.length} template
                    {myTemplates.length !== 1 ? "s" : ""}
                  </p>
                )}
            </div>

            <section className="prompt-library-grid" aria-label="Prompt cards">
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
                      chips={getPromptCardChips(prompt)}
                      visibility={prompt.visibility}
                      status={prompt.status}
                      menuActions={getMyTemplateMenuActions(prompt)}
                      onClick={() => handlePromptClick(prompt)}
                      disabled={!isReady}
                      disabledReason={
                        !isReady
                          ? "Journey is still being generated, please check back shortly."
                          : undefined
                      }
                    />
                  );
                })}
              {activeLibraryView === "template" && isLoading && isInitialLoad && (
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
                    chips={getPromptCardChips(prompt)}
                    visibility={undefined}
                    status={undefined}
                    onClick={() => handlePromptClick(prompt)}
                  />
                ))}

              {activeLibraryView === "template" && apiResponse && hasNextPage && (
                <div className="prompt-library-load-more-row">
                  <button
                    type="button"
                    className="prompt-library-load-more"
                    onClick={handleLoadMore}
                    disabled={isLoading}
                  >
                    <span>{isLoading ? "Loading more..." : "Load more"}</span>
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

        <PromptTemplateActionDialog
          isOpen={Boolean(disableDialogTemplate)}
          title="Disable Template"
          confirmLabel="Confirm"
          fields={[
            {
              id: "name",
              label: "Name",
              value: disableDialogTemplate?.promptName ?? "",
              readOnly: true,
            },
            {
              id: "reason",
              label: "Reason",
              value: disableReason,
              multiline: true,
              onChange: setDisableReason,
            },
          ]}
          onClose={closeDisableTemplateDialog}
          onConfirm={confirmDisableTemplate}
        />
      </div>
    </div>
  );
};

export default PromptLibrary;
