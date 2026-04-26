import { Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { LuArrowLeft, LuChevronDown, LuSearch } from "react-icons/lu";
import { useNavigate } from "react-router-dom";

import {
  fetchJourneyTemplates,
  type JourneyTemplateItem,
  useCreateChatSession,
} from "../api/session-api";
import PromptCard from "../components/PromptCard";
import { excelPromptData } from "../data/promptData";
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

const groupPromptLibraryItems = (
  items: typeof excelPromptData,
): PromptLibraryCardItem[] => {
  return items.map((item) => ({
    promptId: item.promptId,
    promptName: item.promptName,
    prompt: item.prompt,
    industry: item.industry as IndustryFilter,
    reinventionPartner: item.reinventionPartner as ReinventionPartnerFilter,
    sellerRole: item.sellerRole as SellerRoleFilter,
    cxoPersonas: item.cxoPersonas,
    vpPersonas: item.vpPersonas,
    variant: "prompt",
  }));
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
    variant: "journey",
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

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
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

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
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
  const [searchValue, setSearchValue] = React.useState("");
  const [isCreatingSession, setIsCreatingSession] = React.useState(false);
  const [isLibraryTypeOpen, setIsLibraryTypeOpen] = React.useState(true);
  const [errorToast, setErrorToast] = React.useState<{
    title: string;
    message: string;
  } | null>(null);
  const [apiTemplates, setApiTemplates] = React.useState<JourneyTemplateItem[]>(
    [],
  );

  React.useEffect(() => {
    let cancelled = false;
    fetchJourneyTemplates()
      .then((data) => {
        if (!cancelled) {
          setApiTemplates(data);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch journey templates:", err);
      });

    return () => {
      cancelled = true;
    };
  }, []);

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
  const shouldShowResultsCount = hasActiveSearch || hasActiveFilters;

  const allPrompts = React.useMemo(() => {
    const localPrompts = groupPromptLibraryItems(excelPromptData);

    if (apiTemplates.length === 0) {
      return localPrompts;
    }

    const journeyItems = apiTemplates.map(mapJourneyTemplateToCardItem);
    return [...journeyItems, ...localPrompts];
  }, [apiTemplates]);

  const filteredPrompts = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLowerCase();

    const matchingItems = allPrompts.filter((item) => {
      const matchesTab =
        activeTab === "ALL" ||
        (activeTab === "Journey" && item.variant === "journey") ||
        (activeTab === "Prompts" && item.variant === "prompt");

      const matchesIndustry =
        selectedIndustries.length === 0 ||
        selectedIndustries.includes(item.industry);

      const matchesBuyerPersona =
        selectedBuyerPersonas.length === 0 ||
        selectedBuyerPersonas.some((selectedPersona) => {
          // Check if it's a domain/partner name
          if (selectedPersona === item.reinventionPartner) {
            return true;
          }
          // Check if it's in cxoPersonas or vpPersonas
          return (
            item.cxoPersonas.includes(selectedPersona) ||
            item.vpPersonas.includes(selectedPersona)
          );
        });

      const matchesSellerRole =
        selectedSellerRoles.length === 0 ||
        selectedSellerRoles.includes(item.sellerRole);

      const matchesSearch =
        normalizedSearch.length === 0 ||
        item.prompt.toLowerCase().includes(normalizedSearch) ||
        item.industry.toLowerCase().includes(normalizedSearch) ||
        item.promptName.toLowerCase().includes(normalizedSearch) ||
        item.sellerRole.toLowerCase().includes(normalizedSearch) ||
        item.reinventionPartner.toLowerCase().includes(normalizedSearch);

      return (
        matchesTab &&
        matchesIndustry &&
        matchesBuyerPersona &&
        matchesSellerRole &&
        matchesSearch
      );
    });

    return matchingItems;
  }, [
    activeTab,
    allPrompts,
    searchValue,
    selectedBuyerPersonas,
    selectedIndustries,
    selectedSellerRoles,
  ]);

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
        askMode: prompt.variant === "journey" ? false : undefined,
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
              {shouldShowResultsCount && (
                <p className="prompt-library-results-count" aria-live="polite">
                  Showing {filteredPrompts.length} result
                  {filteredPrompts.length !== 1 ? "s" : ""}
                </p>
              )}
            </div>

            <section className="prompt-library-grid" aria-label="Prompt cards">
              {filteredPrompts.map((prompt) => (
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
