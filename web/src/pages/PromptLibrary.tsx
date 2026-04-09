import { Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { LuArrowLeft, LuChevronDown, LuSearch, LuX } from "react-icons/lu";
import { useNavigate } from "react-router-dom";

import { useCreateChatSession } from "../api/session-api";
import PromptCard from "../components/PromptCard";
import { ROUTE_PATHS } from "../router/routes";
import "../styles/home-page.scss";
import "../styles/prompt-library.scss";

type PromptLibraryItem = {
  id: number;
  title: string;
  category:
    | "CALs"
    | "Sales"
    | "Solution Architect"
    | "Consulting"
    | "Technology"
    | "Operations";
  role:
    | "CALs"
    | "Sales"
    | "Solution Architect"
    | "Consulting"
    | "Technology"
    | "Operations";
  function: "HR" | "Finance" | "General";
  industry: "Communications" | "Banking" | "General";
};

type PromptTab = "ALL" | "Journey" | "Prompts";
type RoleFilter =
  | "CALs"
  | "Sales"
  | "Solution Architect"
  | "Consulting"
  | "Technology"
  | "Operations";
type FunctionFilter = "HR" | "Finance";
type IndustryFilter = "Communications" | "Banking";
type MultiSelectOption<T extends string> = { value: T; label: string };

const JOURNEY_CATEGORIES: PromptLibraryItem["category"][] = [
  "CALs",
  "Sales",
  "Solution Architect",
];

const PROMPT_CATEGORIES: PromptLibraryItem["category"][] = [
  "Consulting",
  "Technology",
  "Operations",
];

const mapFunctionFromTitle = (title: string): PromptLibraryItem["function"] => {
  const normalized = title.toLowerCase();
  if (
    normalized.includes("hr") ||
    normalized.includes("talent") ||
    normalized.includes("workforce")
  ) {
    return "HR";
  }
  if (
    normalized.includes("finance") ||
    normalized.includes("margin") ||
    normalized.includes("deal")
  ) {
    return "Finance";
  }

  return "General";
};

const mapIndustryFromTitle = (title: string): PromptLibraryItem["industry"] => {
  const normalized = title.toLowerCase();
  if (
    normalized.includes("customer") ||
    normalized.includes("marketing") ||
    normalized.includes("engagement")
  ) {
    return "Communications";
  }
  if (
    normalized.includes("finance") ||
    normalized.includes("margin") ||
    normalized.includes("deal")
  ) {
    return "Banking";
  }

  return "General";
};

const basePromptLibraryData: Omit<
  PromptLibraryItem,
  "role" | "function" | "industry"
>[] = [
  {
    id: 1,
    title:
      "Identify workforce transformation opportunities aligned to business strategy",
    category: "CALs",
  },
  {
    id: 2,
    title: "Identify margin improvement opportunities",
    category: "CALs",
  },
  {
    id: 3,
    title: "Identify customer growth opportunities",
    category: "CALs",
  },
  {
    id: 4,
    title: "Identify operational efficiency opportunities",
    category: "CALs",
  },
  {
    id: 5,
    title: "Identify digital transformation opportunities",
    category: "CALs",
  },
  {
    id: 6,
    title: "Identify growth opportunities across business units",
    category: "CALs",
  },
  {
    id: 7,
    title:
      "Qualify HR transformation opportunity and define talent-related buying triggers",
    category: "Sales",
  },
  {
    id: 8,
    title: "Develop a finance transformation value proposition",
    category: "Sales",
  },
  {
    id: 9,
    title: "Develop targeted marketing strategy",
    category: "Sales",
  },
  {
    id: 10,
    title: "Position operations transformation",
    category: "Sales",
  },
  {
    id: 11,
    title: "Develop platform transformation strategy",
    category: "Sales",
  },
  {
    id: 12,
    title: "Develop a deal strategy",
    category: "Sales",
  },
  {
    id: 13,
    title: "Design AI-led workforce planning solution",
    category: "Solution Architect",
  },
  {
    id: 14,
    title: "Design intelligent finance architecture",
    category: "Solution Architect",
  },
  {
    id: 15,
    title: "Design market architecture",
    category: "Solution Architect",
  },
  {
    id: 16,
    title: "Design intelligent supply chain architecture",
    category: "Solution Architect",
  },
  {
    id: 17,
    title: "Design cloud-native architecture",
    category: "Solution Architect",
  },
  {
    id: 18,
    title: "Design end-to-end transformation",
    category: "Solution Architect",
  },
  {
    id: 19,
    title: "Define HR transformation roadmap",
    category: "Consulting",
  },
  {
    id: 20,
    title: "Build finance transformation business case",
    category: "Consulting",
  },
  {
    id: 21,
    title: "Redesign customer engagement model",
    category: "Consulting",
  },
  {
    id: 22,
    title: "Conduct operations assessment",
    category: "Consulting",
  },
  {
    id: 23,
    title: "Define enterprise architecture roadmap",
    category: "Consulting",
  },
  {
    id: 24,
    title: "Define enterprise transformation roadmap",
    category: "Consulting",
  },
  {
    id: 25,
    title: "Build AI-driven talent analytics platform",
    category: "Technology",
  },
  {
    id: 26,
    title: "Implement AI-enabled financial planning platform",
    category: "Technology",
  },
  {
    id: 27,
    title: "Build AI-driven personalization engine",
    category: "Technology",
  },
  {
    id: 28,
    title: "Implement AI-driven operations systems",
    category: "Technology",
  },
  {
    id: 29,
    title: "Modernize legacy platforms",
    category: "Technology",
  },
  {
    id: 30,
    title: "Build digital platforms",
    category: "Technology",
  },
  {
    id: 31,
    title: "Optimize HR operations through automation",
    category: "Operations",
  },
  {
    id: 32,
    title: "Optimize finance operations",
    category: "Operations",
  },
  {
    id: 33,
    title: "Optimize marketing operations",
    category: "Operations",
  },
  {
    id: 34,
    title: "Automate operations workflows",
    category: "Operations",
  },
  {
    id: 35,
    title: "Manage IT operations with AI",
    category: "Operations",
  },
  {
    id: 36,
    title: "Execute transformation programs",
    category: "Operations",
  },
];

const promptLibraryData: PromptLibraryItem[] = basePromptLibraryData.map(
  (item) => ({
    ...item,
    role: item.category,
    function: mapFunctionFromTitle(item.title),
    industry: mapIndustryFromTitle(item.title),
  }),
);

// const tabs: PromptTab[] = [
//   "ALL",
//   "CALs",
//   "Sales",
//   "Solution Architect",
//   "Multi-Service Delivery",
// ];

const tabs: PromptTab[] = ["ALL", "Journey", "Prompts"];
const roleOptions: MultiSelectOption<RoleFilter>[] = [
  { value: "CALs", label: "CAL" },
  { value: "Sales", label: "Sales" },
  { value: "Solution Architect", label: "Solutioning" },
  { value: "Consulting", label: "Consulting" },
  { value: "Technology", label: "Technology" },
  { value: "Operations", label: "Operations" },
];
const functionOptions: MultiSelectOption<FunctionFilter>[] = [
  { value: "HR", label: "HR" },
  { value: "Finance", label: "Finance" },
];
const industryOptions: MultiSelectOption<IndustryFilter>[] = [
  { value: "Communications", label: "Communications" },
  { value: "Banking", label: "Banking" },
];

const getRoleChipLabel = (role: PromptLibraryItem["role"]): string => {
  if (role === "CALs") {
    return "CAL";
  }
  if (role === "Solution Architect") {
    return "Solutioning";
  }

  return role;
};

const getPromptCardChips = (item: PromptLibraryItem): string[] => {
  const chips = [getRoleChipLabel(item.role)];

  if (item.function !== "General") {
    chips.push(item.function);
  }
  if (item.industry !== "General") {
    chips.push(item.industry);
  }

  chips.push(item.category);

  return [...new Set(chips)];
};

type MultiSelectDropdownProps<T extends string> = {
  label: string;
  placeholder: string;
  options: MultiSelectOption<T>[];
  selectedValues: T[];
  onApply: (values: T[]) => void;
};

const MultiSelectDropdown = <T extends string>({
  label,
  placeholder,
  options,
  selectedValues,
  onApply,
}: MultiSelectDropdownProps<T>): React.JSX.Element => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [draftValues, setDraftValues] = React.useState<T[]>(selectedValues);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const labelByValue = React.useMemo(() => {
    return options.reduce(
      (accumulator, option) => {
        accumulator[option.value] = option.label;
        return accumulator;
      },
      {} as Record<T, string>,
    );
  }, [options]);

  React.useEffect(() => {
    setDraftValues(selectedValues);
  }, [selectedValues]);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setDraftValues(selectedValues);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [selectedValues]);

  const toggleDraftValue = (value: T): void => {
    setDraftValues((currentValues) =>
      currentValues.includes(value)
        ? currentValues.filter((currentValue) => currentValue !== value)
        : [...currentValues, value],
    );
  };

  const removeSelectedValue = (value: T): void => {
    onApply(selectedValues.filter((selectedValue) => selectedValue !== value));
  };

  return (
    <div className="prompt-library-multiselect" ref={containerRef}>
      <span className="prompt-library-filter-label">{label}</span>

      <button
        type="button"
        className={`prompt-library-multiselect-trigger ${isOpen ? "is-open" : ""}`}
        onClick={() => {
          setDraftValues(selectedValues);
          setIsOpen((current) => !current);
        }}
        aria-expanded={isOpen}
      >
        <span className="prompt-library-multiselect-value-wrap">
          {selectedValues.length === 0 ? (
            <span className="prompt-library-multiselect-placeholder">
              {placeholder}
            </span>
          ) : (
            selectedValues.map((value) => (
              <span key={value} className="prompt-library-selected-chip">
                <span>{labelByValue[value]}</span>
                <span
                  role="button"
                  tabIndex={0}
                  className="prompt-library-selected-chip-remove"
                  onClick={(event) => {
                    event.stopPropagation();
                    removeSelectedValue(value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      removeSelectedValue(value);
                    }
                  }}
                >
                  <LuX aria-hidden="true" />
                </span>
              </span>
            ))
          )}
        </span>
        <LuChevronDown className="prompt-library-multiselect-caret" />
      </button>

      {isOpen && (
        <div className="prompt-library-multiselect-menu" role="listbox">
          <div className="prompt-library-multiselect-menu-title">
            {label.toUpperCase()}
          </div>
          <button
            type="button"
            className="prompt-library-multiselect-option"
            onClick={() => setDraftValues([])}
          >
            <span
              className={`prompt-library-option-checkbox ${draftValues.length === 0 ? "is-checked" : ""}`}
            >
              {draftValues.length === 0 ? "✓" : ""}
            </span>
            <span>All</span>
          </button>

          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className="prompt-library-multiselect-option"
              onClick={() => toggleDraftValue(option.value)}
            >
              <span
                className={`prompt-library-option-checkbox ${draftValues.includes(option.value) ? "is-checked" : ""}`}
              >
                {draftValues.includes(option.value) ? "✓" : ""}
              </span>
              <span>{option.label}</span>
            </button>
          ))}

          <div className="prompt-library-multiselect-menu-footer">
            <button
              type="button"
              className="prompt-library-multiselect-clear"
              onClick={() => setDraftValues([])}
            >
              Clear All
            </button>
            <button
              type="button"
              className="prompt-library-multiselect-apply"
              onClick={() => {
                onApply(draftValues);
                setIsOpen(false);
              }}
            >
              Apply({draftValues.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const [activeTab, setActiveTab] = React.useState<PromptTab>("ALL");
  const [selectedRoles, setSelectedRoles] = React.useState<RoleFilter[]>([]);
  const [selectedFunctions, setSelectedFunctions] = React.useState<
    FunctionFilter[]
  >([]);
  const [selectedIndustries, setSelectedIndustries] = React.useState<
    IndustryFilter[]
  >([]);
  const [searchValue, setSearchValue] = React.useState("");
  const [isCreatingSession, setIsCreatingSession] = React.useState(false);
  const [errorToast, setErrorToast] = React.useState<{
    title: string;
    message: string;
  } | null>(null);

  const tabCounts = React.useMemo(() => {
    return {
      ALL: promptLibraryData.length,
      Journey: promptLibraryData.filter((item) =>
        JOURNEY_CATEGORIES.includes(item.category),
      ).length,
      Prompts: promptLibraryData.filter((item) =>
        PROMPT_CATEGORIES.includes(item.category),
      ).length,
    } as Record<PromptTab, number>;
  }, []);

  const filteredPrompts = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLowerCase();

    return promptLibraryData.filter((item) => {
      const matchesTab =
        activeTab === "ALL" ||
        (activeTab === "Journey" &&
          JOURNEY_CATEGORIES.includes(item.category)) ||
        (activeTab === "Prompts" && PROMPT_CATEGORIES.includes(item.category));

      const matchesRole =
        selectedRoles.length === 0 || selectedRoles.includes(item.role);
      const matchesFunction =
        selectedFunctions.length === 0 ||
        selectedFunctions.includes(item.function as FunctionFilter);
      const matchesIndustry =
        selectedIndustries.length === 0 ||
        selectedIndustries.includes(item.industry as IndustryFilter);

      const matchesSearch =
        normalizedSearch.length === 0 ||
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch) ||
        item.role.toLowerCase().includes(normalizedSearch) ||
        item.function.toLowerCase().includes(normalizedSearch) ||
        item.industry.toLowerCase().includes(normalizedSearch);

      return (
        matchesTab &&
        matchesRole &&
        matchesFunction &&
        matchesIndustry &&
        matchesSearch
      );
    });
  }, [
    activeTab,
    searchValue,
    selectedFunctions,
    selectedIndustries,
    selectedRoles,
  ]);

  const handlePromptClick = async (
    prompt: PromptLibraryItem,
  ): Promise<void> => {
    if (isCreatingSession) {
      return;
    }

    setIsCreatingSession(true);
    setErrorToast(null);
    try {
      const response = await createChatSession();
      navigate(`${ROUTE_PATHS.PLAYGROUND}/${response.chat_id}`, {
        state: {
          sessionId: response.chat_id,
          initialMessage: prompt.title,
        },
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

  return (
    <div className="home-page prompt-library-page relative w-full h-full min-h-0 overflow-y-auto">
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

          <div className="prompt-library-toolbar mt-spacing-lg">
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

        <div
          className="prompt-library-filter-bar"
          role="group"
          aria-label="Filter prompts"
        >
          <div className="prompt-library-filter-group">
            <span className="prompt-library-filter-label">Select by Type</span>
            <div className="prompt-library-type-pills">
              {tabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`prompt-library-type-pill ${activeTab === tab ? "is-active" : ""}`}
                  aria-current={activeTab === tab ? "page" : undefined}
                >
                  {tab === "ALL"
                    ? `All(${tabCounts[tab]})`
                    : `${tab}(${tabCounts[tab]})`}
                </button>
              ))}
            </div>
          </div>

          <div className="prompt-library-filter-group">
            <MultiSelectDropdown
              label="Select by Role"
              placeholder="Select role"
              options={roleOptions}
              selectedValues={selectedRoles}
              onApply={setSelectedRoles}
            />
          </div>

          <div className="prompt-library-filter-group">
            <MultiSelectDropdown
              label="Select by Function"
              placeholder="Select function"
              options={functionOptions}
              selectedValues={selectedFunctions}
              onApply={setSelectedFunctions}
            />
          </div>

          <div className="prompt-library-filter-group">
            <MultiSelectDropdown
              label="Select by Industry"
              placeholder="Select industry"
              options={industryOptions}
              selectedValues={selectedIndustries}
              onApply={setSelectedIndustries}
            />
          </div>
        </div>

        <section className="prompt-library-grid" aria-label="Prompt cards">
          {filteredPrompts.map((prompt) => (
            <PromptCard
              key={prompt.id}
              variant={
                JOURNEY_CATEGORIES.includes(prompt.category)
                  ? "journey"
                  : "prompt"
              }
              description={prompt.title}
              chips={getPromptCardChips(prompt)}
              onClick={() => handlePromptClick(prompt)}
            />
          ))}
        </section>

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
