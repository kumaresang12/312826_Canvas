import { Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { LuArrowLeft, LuListFilter, LuSearch } from "react-icons/lu";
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
};

type PromptTab =
  | "ALL"
  | "CALs"
  | "Sales"
  | "Solution Architect"
  | "Multi-Service Delivery";

const MULTI_SERVICE_CATEGORIES: PromptLibraryItem["category"][] = [
  "Consulting",
  "Technology",
  "Operations",
];

const promptLibraryData: PromptLibraryItem[] = [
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

const tabs: PromptTab[] = [
  "ALL",
  "CALs",
  "Sales",
  "Solution Architect",
  "Multi-Service Delivery",
];

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const [activeTab, setActiveTab] = React.useState<PromptTab>("ALL");
  const [searchValue, setSearchValue] = React.useState("");
  const [isCreatingSession, setIsCreatingSession] = React.useState(false);
  const [errorToast, setErrorToast] = React.useState<{
    title: string;
    message: string;
  } | null>(null);

  const tabCounts = React.useMemo(() => {
    return {
      ALL: promptLibraryData.length,
      CALs: promptLibraryData.filter((item) => item.category === "CALs").length,
      Sales: promptLibraryData.filter((item) => item.category === "Sales")
        .length,
      "Solution Architect": promptLibraryData.filter(
        (item) => item.category === "Solution Architect",
      ).length,
      "Multi-Service Delivery": promptLibraryData.filter((item) =>
        MULTI_SERVICE_CATEGORIES.includes(item.category),
      ).length,
    } as Record<PromptTab, number>;
  }, []);

  const filteredPrompts = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLowerCase();
    const multiServiceCategories = MULTI_SERVICE_CATEGORIES;

    return promptLibraryData.filter((item) => {
      const matchesTab =
        activeTab === "ALL" ||
        (activeTab === "Multi-Service Delivery" &&
          multiServiceCategories.includes(item.category)) ||
        item.category === activeTab;

      const matchesSearch =
        normalizedSearch.length === 0 ||
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch);

      return matchesTab && matchesSearch;
    });
  }, [activeTab, searchValue]);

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

            <button
              type="button"
              aria-label="Filter prompts"
              className="prompt-library-filter-btn"
              title="Filter"
            >
              <LuListFilter className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <section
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
        </section>

        <div className="prompt-library-tabs-divider" aria-hidden="true" />

        <section className="prompt-library-grid" aria-label="Prompt cards">
          {filteredPrompts.map((prompt) => (
            <PromptCard
              key={prompt.id}
              category={prompt.category}
              title={prompt.title}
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
