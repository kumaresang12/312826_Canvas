import { EllipseLoader, Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import {
  LuArrowLeft,
  LuChevronDown,
  LuChevronLeft,
  LuChevronRight,
  LuSearch,
} from "react-icons/lu";
import { useNavigate } from "react-router-dom";

import {
  fetchJourneyTemplates,
  type JourneyTemplateItem,
  type JourneyTemplatesResponse,
  type FetchJourneyTemplatesParams,
  useCreateChatSession,
} from "../api/session-api";
import PromptCard from "../components/PromptCard";
import { ROUTE_PATHS } from "../router/routes";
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

const tabs: PromptTab[] = ["ALL", "Journey", "Prompts"];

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

// Card item type for prompt library cards (both prompt and journey)
type PromptLibraryCardItem = {
  promptId: string;
  templateId?: string;
  promptName: string;
  prompt: string;
  industry: IndustryFilter;
  reinventionPartner: ReinventionPartnerFilter;
  sellerRole: SellerRoleFilter;
  cxoPersonas: string[];
  vpPersonas: string[];
  variant: "prompt" | "journey";
};

const getPromptCardChips = (item: PromptLibraryCardItem): string[] => {
  return [item.reinventionPartner, item.sellerRole, item.industry];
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

const mapJourneyTemplateToCardItem = (
  item: JourneyTemplateItem,
): PromptLibraryCardItem => {
  const industry = item.industry[0];
  const buyerPersonaData = item.buyer_persona?.[0];
  const reinventionPartner = buyerPersonaData?.group || "";
  const sellerRole = item.role[0];
  const cxoPersonas = buyerPersonaData?.cxo_level || [];
  const vpPersonas = buyerPersonaData?.vp_level || [];

  return {
    promptId: resolveStringValue(item.template_id, ""),
    templateId: resolveStringValue(item.template_id, ""),
    promptName: item.title,
    prompt: item.template_prompt,
    industry: industry && isIndustryFilter(industry) ? industry : "Others",
    reinventionPartner:
      reinventionPartner && isReinventionPartnerFilter(reinventionPartner)
        ? reinventionPartner
        : "Industry and Enterprise",
    sellerRole:
      sellerRole && isSellerRoleFilter(sellerRole) ? sellerRole : "CAL",
    cxoPersonas: cxoPersonas,
    vpPersonas: vpPersonas,
    variant: item.template_type === "prompt" ? "prompt" : "journey",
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

  const selectedCount = selectedValues.length;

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
          {selectedCount > 0 && (
            <span
              className="prompt-library-multiselect-count"
              aria-hidden="true"
            >
              {formatFilterCount(selectedCount)}
            </span>
          )}
        </span>
        <LuChevronDown className="prompt-library-multiselect-caret" />
      </button>

      {isOpen && (
        <div className="prompt-library-multiselect-menu" role="listbox">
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

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const [activeTab, setActiveTab] = React.useState<PromptTab>("ALL");
  const [selectedIndustries, setSelectedIndustries] =
    React.useState<IndustryFilter[]>(industries);
  const [selectedBuyerPersonas, setSelectedBuyerPersonas] = React.useState<
    string[]
  >([]);
  const [selectedSellerRoles, setSelectedSellerRoles] =
    React.useState<SellerRoleFilter[]>(sellerRoles);
  const [debouncedActiveTab, setDebouncedActiveTab] =
    React.useState<PromptTab>("ALL");
  const [debouncedSelectedIndustries, setDebouncedSelectedIndustries] =
    React.useState<IndustryFilter[]>(industries);
  const [debouncedSelectedBuyerPersonas, setDebouncedSelectedBuyerPersonas] =
    React.useState<string[]>([]);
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
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      setDebouncedSearchValue(searchValue);
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchValue]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentPage(1);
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
      page: currentPage,
      pageSize: 50,
    };

    // Add template type filter based on active tab
    if (debouncedActiveTab === "Journey") {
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
    if (debouncedSelectedBuyerPersonas.length > 0) {
      // Check if any selected values are groups
      const selectedGroups = debouncedSelectedBuyerPersonas.filter((p) =>
        buyerPersonaGroups.some((g) => g.partner === p),
      );
      const selectedPersonas = debouncedSelectedBuyerPersonas.filter(
        (p) => !buyerPersonaGroups.some((g) => g.partner === p),
      );

      if (selectedGroups.length > 0) {
        params.buyerPersonaGroup = selectedGroups[0];
      }

      if (selectedPersonas.length > 0) {
        const persona = selectedPersonas[0];
        // Try to infer if it's CxO or VP level
        const groupForPersona = buyerPersonaGroups.find((g) =>
          g.levels["CxO Level"].includes(persona),
        );
        if (groupForPersona) {
          params.cxoLevel = persona;
          params.buyerPersonaGroup = groupForPersona.partner;
        } else {
          params.vpLevel = persona;
          const groupForVp = buyerPersonaGroups.find((g) =>
            g.levels["VP Level"].includes(persona),
          );
          if (groupForVp) {
            params.buyerPersonaGroup = groupForVp.partner;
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

    console.log(
      "[PromptLibrary] Fetching templates with params:",
      JSON.stringify(fetchParams, null, 2),
    );

    fetchJourneyTemplates(fetchParams)
      .then((response) => {
        console.log("[PromptLibrary] API response received:", response);
        if (!cancelled) {
          setApiResponse(response);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.error("[PromptLibrary] Failed to fetch templates:", err);
        if (!cancelled) {
          setIsLoading(false);
          setErrorToast({
            title: "Failed to load templates",
            message: "Unable to fetch templates. Please try again.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchParams]);

  const activeRoleFilterCount =
    selectedSellerRoles.length === sellerRoles.length
      ? 0
      : selectedSellerRoles.length;
  const activeIndustryFilterCount =
    selectedIndustries.length === industries.length
      ? 0
      : selectedIndustries.length;

  const totalSelectedFilters =
    selectedBuyerPersonas.length +
    activeRoleFilterCount +
    activeIndustryFilterCount;
  const hasActiveSearch = searchValue.trim().length > 0;
  const hasActiveFilters = totalSelectedFilters > 0 || activeTab !== "ALL";
  const shouldShowResultsCount =
    (hasActiveSearch || hasActiveFilters || apiResponse) && !isLoading;

  const allPrompts = React.useMemo(() => {
    if (!apiResponse) {
      return [];
    }
    return apiResponse.items.map(mapJourneyTemplateToCardItem);
  }, [apiResponse]);

  const paginationItems = React.useMemo(() => {
    if (!apiResponse || apiResponse.total_pages <= 1) {
      return [] as Array<number | "ellipsis">;
    }

    const totalPages = apiResponse.total_pages;
    const current = apiResponse.page;
    const pages = new Set<number>([1, totalPages, current]);

    for (let page = current - 1; page <= current + 1; page += 1) {
      if (page > 1 && page < totalPages) {
        pages.add(page);
      }
    }

    const sortedPages = Array.from(pages).sort((a, b) => a - b);
    const items: Array<number | "ellipsis"> = [];

    for (let index = 0; index < sortedPages.length; index += 1) {
      const page = sortedPages[index];
      const prevPage = sortedPages[index - 1];

      if (index > 0 && prevPage && page - prevPage > 1) {
        items.push("ellipsis");
      }

      items.push(page);
    }

    return items;
  }, [apiResponse]);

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
      const response = await createChatSession();
      const navState = {
        sessionId: response.chat_id,
        initialMessage: prompt.prompt,
        askMode: false,
        ...(prompt.templateId && { templateId: prompt.templateId }),
      };
      navigate(`${ROUTE_PATHS.PLAYGROUND}/${response.chat_id}`, {
        state: navState,
      });
    } catch (error) {
      console.error("Failed to create session:", error);
      setIsCreatingSession(false);
      setErrorToast({
        title: "Failed to start session",
        message: "Unable to create a new session. Please try again.",
      });
    }
  };

  const handleClearAllFilters = (): void => {
    setSelectedBuyerPersonas([]);
    setSelectedSellerRoles(sellerRoles);
    setSelectedIndustries(industries);
    setDebouncedSelectedBuyerPersonas([]);
    setDebouncedSelectedSellerRoles(sellerRoles);
    setDebouncedSelectedIndustries(industries);
    setDebouncedActiveTab(activeTab);
    setCurrentPage(1);
    setSearchValue("");
    setDebouncedSearchValue("");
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
              {shouldShowResultsCount && !isLoading && apiResponse && (
                <p className="prompt-library-results-count" aria-live="polite">
                  Showing {allPrompts.length} of {apiResponse.total} result
                  {apiResponse.total !== 1 ? "s" : ""} (Page {apiResponse.page}{" "}
                  of {apiResponse.total_pages})
                </p>
              )}
            </div>

            <section className="prompt-library-grid" aria-label="Prompt cards">
              {isLoading && (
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
              {!isLoading && allPrompts.length === 0 && apiResponse && (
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
              {allPrompts.map((prompt) => (
                <PromptCard
                  key={prompt.promptId}
                  variant={prompt.variant}
                  title={prompt.promptName}
                  description={prompt.prompt}
                  chips={getPromptCardChips(prompt)}
                  onClick={() => handlePromptClick(prompt)}
                />
              ))}
            </section>

            {apiResponse && apiResponse.total_pages > 1 && !isLoading && (
              <nav
                className="prompt-library-pagination"
                aria-label="Pagination"
              >
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="prompt-library-pagination-btn is-nav"
                >
                  <LuChevronLeft aria-hidden="true" />
                  <span>Previous</span>
                </button>

                <div className="prompt-library-pagination-pages">
                  {paginationItems.map((item, index) => {
                    if (item === "ellipsis") {
                      return (
                        <span
                          key={`ellipsis-${index}`}
                          className="prompt-library-pagination-ellipsis"
                          aria-hidden="true"
                        >
                          ...
                        </span>
                      );
                    }

                    return (
                      <button
                        key={`page-${item}`}
                        type="button"
                        className={`prompt-library-pagination-btn ${item === currentPage ? "is-active" : ""}`}
                        onClick={() => setCurrentPage(item)}
                        aria-current={item === currentPage ? "page" : undefined}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage((p) =>
                      Math.min(apiResponse.total_pages, p + 1),
                    )
                  }
                  disabled={currentPage === apiResponse.total_pages}
                  className="prompt-library-pagination-btn is-nav"
                >
                  <span>Next</span>
                  <LuChevronRight aria-hidden="true" />
                </button>
              </nav>
            )}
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
      </div>
    </div>
  );
};

export default PromptLibrary;
