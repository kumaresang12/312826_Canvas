import { EllipseLoader, Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { useTranslation } from "react-i18next";
import {
  LuArrowLeft,
  LuChevronDown,
  LuArrowDown,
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
type BuyerPersonaChildFilter = {
  group: ReinventionPartnerFilter;
  level: BuyerPersonaLevel;
  persona: string;
};

type MultiSelectOption<T extends string> = { value: T; label: string };
const BUYER_PERSONA_CHILD_SEPARATOR = "|||";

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

const buyerPersonaPartners: ReinventionPartnerFilter[] = buyerPersonaGroups.map(
  (group) => group.partner,
);

// Card item type for prompt library cards (both prompt and journey)
type PromptLibraryCardItem = {
  promptId: string;
  templateId?: string;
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

const formatBuyerPersonaChildValue = (
  group: ReinventionPartnerFilter,
  level: BuyerPersonaLevel,
  persona: string,
): string => [group, level, persona].join(BUYER_PERSONA_CHILD_SEPARATOR);

const parseBuyerPersonaChildValue = (
  value: string,
): BuyerPersonaChildFilter | null => {
  const [group, level, persona] = value.split(BUYER_PERSONA_CHILD_SEPARATOR);
  if (
    !group ||
    !persona ||
    !isReinventionPartnerFilter(group) ||
    (level !== "CxO Level" && level !== "VP Level")
  ) {
    return null;
  }

  const personaGroup = buyerPersonaGroups.find((item) => item.partner === group);
  if (!personaGroup?.levels[level].includes(persona)) {
    return null;
  }

  return { group, level, persona };
};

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

  return {
    promptId: resolveStringValue(item.template_id, ""),
    templateId: resolveStringValue(item.template_id, ""),
    promptName: item.title,
    prompt: item.template_prompt,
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

type MultiSelectDropdownProps<T extends string> = {
  label: string;
  options: MultiSelectOption<T>[];
  selectedValues: T[];
  onApply: (values: T[]) => void;
};

type BuyerPersonaDropdownProps = {
  label: string;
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
  label,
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
                      if (allPartnersSelected && selectedChildCount === 0) {
                        onApply([group.partner]);
                      } else if (!nextSelected) {
                        const allChildPersonas = (
                          ["CxO Level", "VP Level"] as BuyerPersonaLevel[]
                        ).flatMap((level) =>
                          group.levels[level].map((persona) =>
                            formatBuyerPersonaChildValue(
                              group.partner,
                              level,
                              persona,
                            ),
                          ),
                        );
                        const toRemove = new Set([
                          group.partner,
                          ...allChildPersonas,
                        ]);
                        onApply(selectedValues.filter((v) => !toRemove.has(v)));
                      } else {
                        toggleValue(group.partner);
                      }
                      setExpandedPartner((current) => {
                        if (!nextSelected && !allPartnersSelected) {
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
                      {levelOptions.map((option) => {
                        const childValue = formatBuyerPersonaChildValue(
                          group.partner,
                          activeLevel,
                          option,
                        );
                        const isChildSelected =
                          selectedValues.includes(childValue);

                        return (
                          <button
                            key={childValue}
                            type="button"
                            className="prompt-library-multiselect-option prompt-library-persona-child-option"
                            onClick={() => toggleValue(childValue)}
                          >
                            <span
                              className={`prompt-library-option-checkbox ${isChildSelected ? "is-checked" : ""}`}
                            >
                              {isChildSelected ? "✓" : ""}
                            </span>
                            <span>{option}</span>
                          </button>
                        );
                      })}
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
  const { t } = useTranslation("status");
  const { t: tPages } = useTranslation("pages");
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const [activeTab, setActiveTab] = React.useState<PromptTab>("ALL");
  const [selectedIndustries, setSelectedIndustries] =
    React.useState<IndustryFilter[]>(industries);
  const [selectedBuyerPersonas, setSelectedBuyerPersonas] = React.useState<
    string[]
  >(buyerPersonaPartners);
  const [selectedSellerRoles, setSelectedSellerRoles] =
    React.useState<SellerRoleFilter[]>(sellerRoles);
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
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isInitialLoad, setIsInitialLoad] = React.useState(true);
  const translatedPromptTabLabel: Record<PromptTab, string> = {
    ALL: tPages("promptLibrary.tabs.all"),
    Journey: tPages("promptLibrary.tabs.journey"),
    Prompts: tPages("promptLibrary.tabs.prompts"),
  };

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
    if (
      debouncedSelectedBuyerPersonas.length > 0 &&
      debouncedSelectedBuyerPersonas.length !== buyerPersonaPartners.length
    ) {
      const selectedGroups = debouncedSelectedBuyerPersonas.filter((p) =>
        buyerPersonaGroups.some((g) => g.partner === p),
      );
      const filteredGroups =
        selectedGroups.length === buyerPersonaPartners.length
          ? []
          : selectedGroups;
      const selectedChildFilters = debouncedSelectedBuyerPersonas
        .map(parseBuyerPersonaChildValue)
        .filter((filter): filter is BuyerPersonaChildFilter => filter !== null);

      if (filteredGroups.length > 0) {
        params.buyerPersonas = filteredGroups.map((group) => ({ group }));
      }

      if (selectedChildFilters.length > 0) {
        params.buyerPersonas = [
          ...(params.buyerPersonas || []),
          ...selectedChildFilters.map((filter) =>
            filter.level === "CxO Level"
              ? { group: filter.group, cxoLevels: [filter.persona] }
              : { group: filter.group, vpLevels: [filter.persona] },
          ),
        ];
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

    fetchJourneyTemplates(fetchParams)
      .then((response) => {
        if (!cancelled) {
          const mappedItems = response.items.map(mapJourneyTemplateToCardItem);
          setApiResponse(response);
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
          setIsLoading(false);
          setIsInitialLoad(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsLoading(false);
          setIsInitialLoad(false);
          setErrorToast({
            title: tPages("promptLibrary.errors.loadTemplatesTitle"),
            message: tPages("promptLibrary.errors.loadTemplatesMessage"),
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
  const activeBuyerPersonaFilterCount =
    selectedBuyerPersonas.length === buyerPersonaPartners.length
      ? 0
      : selectedBuyerPersonas.length;

  const totalSelectedFilters =
    activeBuyerPersonaFilterCount +
    activeRoleFilterCount +
    activeIndustryFilterCount;
  const hasActiveSearch = searchValue.trim().length > 0;
  const hasActiveFilters = totalSelectedFilters > 0 || activeTab !== "ALL";
  const shouldShowResultsCount =
    (hasActiveSearch || hasActiveFilters || apiResponse) &&
    (!isLoading || allPrompts.length > 0);

  const hasNextPage = React.useMemo(() => {
    if (!apiResponse) {
      return false;
    }
    return currentPage < apiResponse.total_pages;
  }, [apiResponse, currentPage]);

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

    setIsCreatingSession(true);
    setErrorToast(null);
    try {
      const response = await createChatSession();
      const navState = {
        sessionId: response.chat_id,
        initialMessage: prompt.prompt,
        askMode: prompt.mode === "ask",
        ...(prompt.variant === "journey" &&
          prompt.templateId && { templateId: prompt.templateId }),
      };
      navigate(`${ROUTE_PATHS.PLAYGROUND}/${response.chat_id}`, {
        state: navState,
      });
    } catch {
      setIsCreatingSession(false);
      setErrorToast({
        title: tPages("promptLibrary.errors.startSessionTitle"),
        message: tPages("promptLibrary.errors.startSessionMessage"),
      });
    }
  };

  const handleClearAllFilters = (): void => {
    setSelectedBuyerPersonas(buyerPersonaPartners);
    setSelectedSellerRoles(sellerRoles);
    setSelectedIndustries(industries);
    setDebouncedSelectedBuyerPersonas(buyerPersonaPartners);
    setDebouncedSelectedSellerRoles(sellerRoles);
    setDebouncedSelectedIndustries(industries);
    setDebouncedActiveTab(activeTab);
    setCurrentPage(1);
    setAllPrompts([]);
    setApiResponse(null);
    setIsInitialLoad(true);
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
              aria-label={tPages("promptLibrary.backToHomeAria")}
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
              {tPages("promptLibrary.title")}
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
          <aside className="prompt-library-sidebar" aria-label={tPages("promptLibrary.filterLibraryAria")}>
            <div className="prompt-library-sidebar-header">
              <Typography className="prompt-library-sidebar-title">
                {tPages("promptLibrary.sidebarTitle")}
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
                    {tPages("promptLibrary.clearAll")}
                  </button>
                )}
              </div>
            </div>

            <div
              className="prompt-library-filter-bar"
              role="group"
              aria-label={tPages("promptLibrary.filterPromptsAria")}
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
                      {tPages("promptLibrary.libraryType")}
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
                        {translatedPromptTabLabel[tab]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="prompt-library-filter-group">
                <BuyerPersonaDropdown
                  label={tPages("promptLibrary.buyerPersona")}
                  selectedValues={selectedBuyerPersonas}
                  onApply={setSelectedBuyerPersonas}
                />
              </div>

              <div className="prompt-library-filter-group">
                <MultiSelectDropdown
                  label={tPages("promptLibrary.roles")}
                  options={sellerRoleOptions}
                  selectedValues={selectedSellerRoles}
                  onApply={setSelectedSellerRoles}
                />
              </div>

              <div className="prompt-library-filter-group">
                <MultiSelectDropdown
                  label={tPages("promptLibrary.industry")}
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
                  placeholder={tPages("promptLibrary.searchPlaceholder")}
                  className="prompt-library-search-input"
                />
              </label>
              {shouldShowResultsCount && apiResponse && (
                <p className="prompt-library-results-count" aria-live="polite">
                  {tPages("promptLibrary.resultsCount", {
                    shown: allPrompts.length,
                    total: apiResponse.total,
                    suffix: apiResponse.total !== 1 ? "s" : "",
                    page: apiResponse.page,
                    totalPages: apiResponse.total_pages,
                  })}
                </p>
              )}
            </div>

            <section className="prompt-library-grid" aria-label={tPages("promptLibrary.cardsAria")}>
              {isLoading && isInitialLoad && (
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
                  <p>{tPages("promptLibrary.emptyTemplates")}</p>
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

              {apiResponse && hasNextPage && (
                <div className="prompt-library-load-more-row">
                  <button
                    type="button"
                    className="prompt-library-load-more"
                    onClick={handleLoadMore}
                    disabled={isLoading}
                  >
                    <span>{isLoading ? t("loading.more") : t("loading.loadMore")}</span>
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
      </div>
    </div>
  );
};

export default PromptLibrary;
