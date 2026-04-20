import { Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { LuArrowLeft, LuChevronDown, LuSearch } from "react-icons/lu";
import { useNavigate } from "react-router-dom";

import { useCreateChatSession } from "../api/session-api";
import { fetchJourneyTemplates } from "../api/session-api";
import type { JourneyTemplateItem } from "../api/session-api";
import PromptCard from "../components/PromptCard";
import { ROUTE_PATHS } from "../router/routes";
import "../styles/home-page.scss";
import "../styles/prompt-library.scss";

type PromptLibraryItem = {
  id: number;
  templateId?: string;
  industry:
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
  buyerPersona:
    | "HR Leader"
    | "Finance Leader"
    | "Marketing Leader"
    | "Operations Leader"
    | "Technology Leader"
    | "Business Leader";
  sellerRole:
    | "CAL"
    | "Sales"
    | "Solution Architect"
    | "Consulting"
    | "Technology"
    | "Operations";
  prompt: string;
};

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

type BuyerPersonaFilter =
  | "HR Leader"
  | "Finance Leader"
  | "Marketing Leader"
  | "Operations Leader"
  | "Technology Leader"
  | "Business Leader";

type SellerRoleFilter =
  | "CAL"
  | "Sales"
  | "Solution Architect"
  | "Consulting"
  | "Technology"
  | "Operations";

type MultiSelectOption<T extends string> = { value: T; label: string };

type PromptLibraryCardItem = {
  id: string;
  templateId?: string;
  prompt: string;
  industries: IndustryFilter[];
  buyerPersonas: BuyerPersonaFilter[];
  sellerRoles: SellerRoleFilter[];
  variant: "journey" | "prompt";
};

const JOURNEY_CATEGORIES: PromptLibraryItem["sellerRole"][] = [
  "CAL",
  "Sales",
  "Solution Architect",
];

const PROMPT_CATEGORIES: PromptLibraryItem["sellerRole"][] = [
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

const buyerPersonas: BuyerPersonaFilter[] = [
  "HR Leader",
  "Finance Leader",
  "Marketing Leader",
  "Operations Leader",
  "Technology Leader",
  "Business Leader",
];

// Prompt templates based on buyer persona and seller role
const promptTemplates: Record<
  BuyerPersonaFilter,
  Record<SellerRoleFilter, string>
> = {
  "HR Leader": {
    CAL: "Identify workforce challenges, improve employee experience, and recommend actions to strengthen talent strategy.",
    Sales:
      "Highlight workforce challenges, improve employee experience, and suggest deal-oriented actions to strengthen talent strategy.",
    "Solution Architect":
      "Identify workforce challenges, improve employee experience, and define solution approach and architecture to strengthen talent strategy.",
    Consulting:
      "Identify workforce challenges, improve employee experience, and define strategic recommendations and roadmap to strengthen talent strategy.",
    Technology:
      "Identify workforce challenges, improve employee experience, and define technology implementation approach to strengthen talent strategy.",
    Operations:
      "Identify workforce challenges, improve employee experience, and define execution and delivery improvements to strengthen talent strategy.",
  },
  "Finance Leader": {
    CAL: "Identify cost, margin, and financial planning improvements, and recommend actions to increase profitability.",
    Sales:
      "Highlight cost, margin, and financial planning improvements, and suggest deal-oriented actions to increase profitability.",
    "Solution Architect":
      "Identify cost, margin, and financial planning improvements, and define solution approach and architecture to increase profitability.",
    Consulting:
      "Identify cost, margin, and financial planning improvements, and define strategic recommendations and roadmap to increase profitability.",
    Technology:
      "Identify cost, margin, and financial planning improvements, and define technology implementation approach to increase profitability.",
    Operations:
      "Identify cost, margin, and financial planning improvements, and define execution and delivery improvements to increase profitability.",
  },
  "Marketing Leader": {
    CAL: "Identify customer growth opportunities, improve engagement, and recommend actions to increase market impact.",
    Sales:
      "Highlight customer growth opportunities, improve engagement, and suggest deal-oriented actions to increase market impact.",
    "Solution Architect":
      "Identify customer growth opportunities, improve engagement, and define solution approach and architecture to increase market impact.",
    Consulting:
      "Identify customer growth opportunities, improve engagement, and define strategic recommendations and roadmap to increase market impact.",
    Technology:
      "Identify customer growth opportunities, improve engagement, and define technology implementation approach to increase market impact.",
    Operations:
      "Identify customer growth opportunities, improve engagement, and define execution and delivery improvements to increase market impact.",
  },
  "Operations Leader": {
    CAL: "Identify efficiency gaps, improve processes, and recommend actions to enhance operational performance.",
    Sales:
      "Highlight efficiency gaps, improve processes, and suggest deal-oriented actions to enhance operational performance.",
    "Solution Architect":
      "Identify efficiency gaps, improve processes, and define solution approach and architecture to enhance operational performance.",
    Consulting:
      "Identify efficiency gaps, improve processes, and define strategic recommendations and roadmap to enhance operational performance.",
    Technology:
      "Identify efficiency gaps, improve processes, and define technology implementation approach to enhance operational performance.",
    Operations:
      "Identify efficiency gaps, improve processes, and define execution and delivery improvements to enhance operational performance.",
  },
  "Technology Leader": {
    CAL: "Identify technology gaps, improve systems, and recommend actions to modernize platforms and architecture.",
    Sales:
      "Highlight technology gaps, improve systems, and suggest deal-oriented actions to modernize platforms and architecture.",
    "Solution Architect":
      "Identify technology gaps, improve systems, and define solution approach and architecture to modernize platforms and architecture.",
    Consulting:
      "Identify technology gaps, improve systems, and define strategic recommendations and roadmap to modernize platforms and architecture.",
    Technology:
      "Identify technology gaps, improve systems, and define technology implementation approach to modernize platforms and architecture.",
    Operations:
      "Identify technology gaps, improve systems, and define execution and delivery improvements to modernize platforms and architecture.",
  },
  "Business Leader": {
    CAL: "Identify growth opportunities, improve business performance, and recommend actions to drive enterprise value.",
    Sales:
      "Highlight growth opportunities, improve business performance, and suggest deal-oriented actions to drive enterprise value.",
    "Solution Architect":
      "Identify growth opportunities, improve business performance, and define solution approach and architecture to drive enterprise value.",
    Consulting:
      "Identify growth opportunities, improve business performance, and define strategic recommendations and roadmap to drive enterprise value.",
    Technology:
      "Identify growth opportunities, improve business performance, and define technology implementation approach to drive enterprise value.",
    Operations:
      "Identify growth opportunities, improve business performance, and define execution and delivery improvements to drive enterprise value.",
  },
};

const journeyTemplatesSeed: Omit<PromptLibraryItem, "id">[] = [
  // {
  //   industry: "Communications & Media",
  //   buyerPersona: "HR Leader",
  //   sellerRole: "CAL",
  //   prompt:
  //     "Identify workforce challenges, improve employee experience, and recommend actions to strengthen talent strategy.",
  // },
  // {
  //   industry: "Software & Platforms",
  //   buyerPersona: "Technology Leader",
  //   sellerRole: "Solution Architect",
  //   prompt:
  //     "Identify technology gaps, improve systems, and define solution approach and architecture to modernize platforms and architecture.",
  // },
  // {
  //   industry: "Banking",
  //   buyerPersona: "Finance Leader",
  //   sellerRole: "Sales",
  //   prompt:
  //     "Highlight cost, margin, and financial planning improvements, and suggest deal-oriented actions to increase profitability.",
  // },
  // {
  //   industry: "Capital Markets",
  //   buyerPersona: "Operations Leader",
  //   sellerRole: "CAL",
  //   prompt:
  //     "Identify efficiency gaps, improve processes, and recommend actions to enhance operational performance.",
  // },
  // {
  //   industry: "Insurance",
  //   buyerPersona: "Business Leader",
  //   sellerRole: "Solution Architect",
  //   prompt:
  //     "Identify growth opportunities, improve business performance, and define solution approach and architecture to drive enterprise value.",
  // },
  // {
  //   industry: "Health",
  //   buyerPersona: "Marketing Leader",
  //   sellerRole: "Sales",
  //   prompt:
  //     "Highlight customer growth opportunities, improve engagement, and suggest deal-oriented actions to increase market impact.",
  // },
  // {
  //   industry: "Public Service",
  //   buyerPersona: "Finance Leader",
  //   sellerRole: "CAL",
  //   prompt:
  //     "Identify cost, margin, and financial planning improvements, and recommend actions to increase profitability.",
  // },
  // {
  //   industry: "Aerospace & Defense",
  //   buyerPersona: "Technology Leader",
  //   sellerRole: "CAL",
  //   prompt:
  //     "Identify technology gaps, improve systems, and recommend actions to modernize platforms and architecture.",
  // },
  // {
  //   industry: "Retail",
  //   buyerPersona: "Operations Leader",
  //   sellerRole: "Solution Architect",
  //   prompt:
  //     "Identify efficiency gaps, improve processes, and define solution approach and architecture to enhance operational performance.",
  // },
  // {
  //   industry: "Energy",
  //   buyerPersona: "Business Leader",
  //   sellerRole: "Sales",
  //   prompt:
  //     "Highlight growth opportunities, improve business performance, and suggest deal-oriented actions to drive enterprise value.",
  // },
];

// Generate all prompt library items
const generatePromptLibraryData = (): PromptLibraryItem[] => {
  const data: PromptLibraryItem[] = [];
  let id = 1;

  for (const industry of industries) {
    for (const buyerPersona of buyerPersonas) {
      for (const sellerRole of [...JOURNEY_CATEGORIES, ...PROMPT_CATEGORIES]) {
        data.push({
          id,
          industry,
          buyerPersona,
          sellerRole,
          prompt: promptTemplates[buyerPersona][sellerRole],
        });
        id++;
      }
    }
  }

  return data;
};

const promptLibraryData: PromptLibraryItem[] = generatePromptLibraryData();

type PromptTab = "ALL" | "Journey" | "Prompts";

const tabs: PromptTab[] = ["ALL", "Journey", "Prompts"];

const promptTabLabel: Record<PromptTab, string> = {
  ALL: "All",
  Journey: "Journey",
  Prompts: "Prompt",
};

const industryOptions: MultiSelectOption<IndustryFilter>[] = [
  { value: "Communications & Media", label: "Communications & Media" },
  { value: "Software & Platforms", label: "Software & Platforms" },
  { value: "Banking", label: "Banking" },
  { value: "Capital Markets", label: "Capital Markets" },
  { value: "Insurance", label: "Insurance" },
  { value: "Health", label: "Health" },
  { value: "Public Service", label: "Public Service" },
  { value: "Aerospace & Defense", label: "Aerospace & Defense" },
  { value: "Automotive & Mobility", label: "Automotive & Mobility" },
  {
    value: "Industrial Equipment, Infrastructure & Services",
    label: "Industrial Equipment, Infrastructure & Services",
  },
  { value: "Consumer Goods & Services", label: "Consumer Goods & Services" },
  { value: "Retail", label: "Retail" },
  { value: "Travel", label: "Travel" },
  { value: "Life Sciences", label: "Life Sciences" },
  { value: "Chemicals", label: "Chemicals" },
  { value: "Natural Resources", label: "Natural Resources" },
  { value: "Energy", label: "Energy" },
  { value: "Utilities", label: "Utilities" },
  { value: "Others", label: "Others" },
];

const buyerPersonaOptions: MultiSelectOption<BuyerPersonaFilter>[] = [
  { value: "HR Leader", label: "HR Leader" },
  { value: "Finance Leader", label: "Finance Leader" },
  { value: "Marketing Leader", label: "Marketing Leader" },
  { value: "Operations Leader", label: "Operations Leader" },
  { value: "Technology Leader", label: "Technology Leader" },
  { value: "Business Leader", label: "Business Leader" },
];

const sellerRoleOptions: MultiSelectOption<SellerRoleFilter>[] = [
  { value: "CAL", label: "CAL" },
  { value: "Sales", label: "Sales" },
  { value: "Solution Architect", label: "Solution Architect" },
  { value: "Consulting", label: "Consulting" },
  { value: "Technology", label: "Technology" },
  { value: "Operations", label: "Operations" },
];

const getPromptCardChips = (item: PromptLibraryCardItem): string[] => {
  const chips = [
    ...item.buyerPersonas,
    ...item.sellerRoles,
    ...item.industries,
  ];

  return [...new Set(chips)];
};

const groupPromptLibraryItems = (
  items: PromptLibraryItem[],
): PromptLibraryCardItem[] => {
  const groupedItems = new Map<
    string,
    {
      templateId?: string;
      prompt: string;
      industries: Set<IndustryFilter>;
      buyerPersonas: Set<BuyerPersonaFilter>;
      sellerRoles: Set<SellerRoleFilter>;
      variant: "journey" | "prompt";
    }
  >();

  for (const item of items) {
    const existingItem = groupedItems.get(item.prompt);
    if (existingItem) {
      existingItem.industries.add(item.industry);
      existingItem.buyerPersonas.add(item.buyerPersona);
      existingItem.sellerRoles.add(item.sellerRole);
      continue;
    }

    groupedItems.set(item.prompt, {
      templateId: item.templateId,
      prompt: item.prompt,
      industries: new Set([item.industry]),
      buyerPersonas: new Set([item.buyerPersona]),
      sellerRoles: new Set([item.sellerRole]),
      variant: JOURNEY_CATEGORIES.includes(item.sellerRole)
        ? "journey"
        : "prompt",
    });
  }

  return Array.from(groupedItems.values()).map((item) => ({
    id: item.prompt,
    templateId: item.templateId,
    prompt: item.prompt,
    industries: industries.filter((industry) => item.industries.has(industry)),
    buyerPersonas: buyerPersonas.filter((persona) =>
      item.buyerPersonas.has(persona),
    ),
    sellerRoles: sellerRoleOptions
      .map((option) => option.value)
      .filter((role) => item.sellerRoles.has(role)),
    variant: item.variant,
  }));
};

type MultiSelectDropdownProps<T extends string> = {
  label: string;
  options: MultiSelectOption<T>[];
  selectedValues: T[];
  onApply: (values: T[]) => void;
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

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const [activeTab, setActiveTab] = React.useState<PromptTab>("ALL");
  const [selectedIndustries, setSelectedIndustries] = React.useState<
    IndustryFilter[]
  >([]);
  const [selectedBuyerPersonas, setSelectedBuyerPersonas] = React.useState<
    BuyerPersonaFilter[]
  >([]);
  const [selectedSellerRoles, setSelectedSellerRoles] = React.useState<
    SellerRoleFilter[]
  >([]);
  const [searchValue, setSearchValue] = React.useState("");
  const [isCreatingSession, setIsCreatingSession] = React.useState(false);
  const [errorToast, setErrorToast] = React.useState<{
    title: string;
    message: string;
  } | null>(null);

  const totalSelectedFilters =
    selectedBuyerPersonas.length +
    selectedSellerRoles.length +
    selectedIndustries.length;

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

  const allPrompts: PromptLibraryItem[] = React.useMemo(() => {
    if (apiTemplates.length === 0) return promptLibraryData;

    const apiItems: PromptLibraryItem[] = apiTemplates.map(
      (template, index) => ({
        id: promptLibraryData.length + index + 1,
        templateId: template.template_id,
        industry: (template.industry[0] ??
          "Others") as PromptLibraryItem["industry"],
        buyerPersona: (template.function[0] ??
          "Business Leader") as PromptLibraryItem["buyerPersona"],
        sellerRole: (template.role[0] ??
          "CAL") as PromptLibraryItem["sellerRole"],
        prompt: template.template_prompt,
      }),
    );
    return [...promptLibraryData, ...apiItems];
  }, [apiTemplates]);

  const filteredPrompts = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLowerCase();

    const matchingItems = allPrompts.filter((item) => {
      const matchesTab =
        activeTab === "ALL" ||
        (activeTab === "Journey" &&
          JOURNEY_CATEGORIES.includes(item.sellerRole)) ||
        (activeTab === "Prompts" &&
          PROMPT_CATEGORIES.includes(item.sellerRole));

      const matchesIndustry =
        selectedIndustries.length === 0 ||
        selectedIndustries.includes(item.industry);
      const matchesBuyerPersona =
        selectedBuyerPersonas.length === 0 ||
        selectedBuyerPersonas.includes(item.buyerPersona);
      const matchesSellerRole =
        selectedSellerRoles.length === 0 ||
        selectedSellerRoles.includes(item.sellerRole);

      const matchesSearch =
        normalizedSearch.length === 0 ||
        item.prompt.toLowerCase().includes(normalizedSearch) ||
        item.industry.toLowerCase().includes(normalizedSearch) ||
        item.buyerPersona.toLowerCase().includes(normalizedSearch) ||
        item.sellerRole.toLowerCase().includes(normalizedSearch);

      return (
        matchesTab &&
        matchesIndustry &&
        matchesBuyerPersona &&
        matchesSellerRole &&
        matchesSearch
      );
    });

    const grouped = groupPromptLibraryItems(matchingItems);

    return grouped;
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
    setSelectedSellerRoles([]);
    setSelectedIndustries([]);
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
              Prompt Library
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
                <span className="prompt-library-filter-label">
                  Library Type
                </span>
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
              </div>

              <div className="prompt-library-filter-group">
                <MultiSelectDropdown
                  label="Persona"
                  options={buyerPersonaOptions}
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
            </div>

            <section className="prompt-library-grid" aria-label="Prompt cards">
              {filteredPrompts.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  variant={prompt.variant}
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
