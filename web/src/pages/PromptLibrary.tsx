import { Toast, Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { LuArrowLeft, LuListFilter, LuSearch } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import { useCreateChatSession } from '../api/session-api';
import PromptCard from '../components/PromptCard';
import { ROUTE_PATHS } from '../router/routes';
import '../styles/home-page.scss';
import '../styles/prompt-library.scss';

type PromptLibraryItem = {
  id: number;
  title: string;
  category: 'CALs' | 'Sales' | 'Consulting' | 'Multi-Service Delivery';
};

type PromptTab = 'ALL' | PromptLibraryItem['category'];

const promptLibraryData: PromptLibraryItem[] = [
  {
    id: 1,
    title: 'Identify account growth opportunities aligned to strategic priorities',
    category: 'CALs',
  },
  {
    id: 2,
    title: 'Create integrated account plan targeting revenue expansion opportunities',
    category: 'CALs',
  },
  {
    id: 3,
    title: 'Develop executive engagement strategy for key client stakeholders',
    category: 'CALs',
  },
  {
    id: 4,
    title: 'Build cross-service collaboration plan to maximize account value',
    category: 'CALs',
  },
  {
    id: 5,
    title: 'Analyze account performance and recommend margin improvement actions',
    category: 'CALs',
  },
  {
    id: 6,
    title: 'Design client value roadmap aligned to transformation objectives',
    category: 'CALs',
  },
  {
    id: 7,
    title: 'Prepare quarterly business review highlighting outcomes and opportunities',
    category: 'CALs',
  },
  {
    id: 8,
    title: 'Identify whitespace opportunities across client portfolio services',
    category: 'CALs',
  },
  {
    id: 9,
    title: 'Develop risk mitigation plan for strategic accounts',
    category: 'CALs',
  },
  {
    id: 10,
    title: 'Craft compelling account narrative for leadership alignment',
    category: 'CALs',
  },
  {
    id: 11,
    title: 'Qualify opportunity and define clear customer buying triggers',
    category: 'Sales',
  },
  {
    id: 12,
    title: 'Build tailored value proposition addressing client pain points',
    category: 'Sales',
  },
  {
    id: 13,
    title: 'Develop win strategy against identified competitors in deal',
    category: 'Sales',
  },
  {
    id: 14,
    title: 'Create executive-ready proposal with quantified business impact',
    category: 'Sales',
  },
  {
    id: 15,
    title: 'Identify upsell and cross-sell opportunities within account',
    category: 'Sales',
  },
  {
    id: 16,
    title: 'Map stakeholders and design targeted influence strategy',
    category: 'Sales',
  },
  {
    id: 17,
    title: 'Prepare sales pitch deck with outcome-driven messaging',
    category: 'Sales',
  },
  {
    id: 18,
    title: 'Develop pricing strategy aligned to deal positioning',
    category: 'Sales',
  },
  {
    id: 19,
    title: 'Create objection handling guide for competitive situations',
    category: 'Sales',
  },
  {
    id: 20,
    title: 'Analyze pipeline health and recommend acceleration actions',
    category: 'Sales',
  },
  {
    id: 21,
    title: 'Define business problem statement and desired transformation outcomes',
    category: 'Consulting',
  },
  {
    id: 22,
    title: 'Conduct current state assessment across people, process & technology',
    category: 'Consulting',
  },
  {
    id: 23,
    title: 'Develop future state operating model and roadmap',
    category: 'Consulting',
  },
  {
    id: 24,
    title: 'Identify quick wins delivering measurable business value',
    category: 'Consulting',
  },
  {
    id: 25,
    title: 'Build transformation business case with financial impact',
    category: 'Consulting',
  },
  {
    id: 26,
    title: 'Design governance structure supporting program execution success',
    category: 'Consulting',
  },
  {
    id: 27,
    title: 'Facilitate leadership alignment workshop on strategic priorities',
    category: 'Consulting',
  },
  {
    id: 28,
    title: 'Develop change management plan driving stakeholder adoption',
    category: 'Consulting',
  },
  {
    id: 29,
    title: 'Create KPI framework to measure transformation progress',
    category: 'Consulting',
  },
  {
    id: 30,
    title: 'Conduct risk assessment and mitigation planning workshop',
    category: 'Consulting',
  },
  {
    id: 31,
    title: 'Design integrated AI-enabled product engineering and operations model',
    category: 'Multi-Service Delivery',
  },
  {
    id: 32,
    title: 'Modernize legacy platforms through cloud migration and reengineering',
    category: 'Multi-Service Delivery',
  },
  {
    id: 33,
    title: 'Embed AI delivery frameworks across software development lifecycle',
    category: 'Multi-Service Delivery',
  },
  {
    id: 34,
    title: 'Establish product-centric governance spanning solutioning through operations',
    category: 'Multi-Service Delivery',
  },
  {
    id: 35,
    title: 'Implement DevSecOps enabling secure scalable AI-powered releases',
    category: 'Multi-Service Delivery',
  },
  {
    id: 36,
    title: 'Drive legacy application migration to cloud-native architectures',
    category: 'Multi-Service Delivery',
  },
  {
    id: 37,
    title: 'Align AI solutions with enterprise platform engineering strategy',
    category: 'Multi-Service Delivery',
  },
  {
    id: 38,
    title: 'Automate operations using AI-driven monitoring remediation capabilities',
    category: 'Multi-Service Delivery',
  },
  {
    id: 39,
    title: 'Integrate solutioning engineering migration and managed services delivery',
    category: 'Multi-Service Delivery',
  },
  {
    id: 40,
    title: 'Accelerate digital transformation through AI-led engineering modernization',
    category: 'Multi-Service Delivery',
  },
];

const tabs: PromptTab[] = ['ALL', 'CALs', 'Sales', 'Consulting', 'Multi-Service Delivery'];

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const [activeTab, setActiveTab] = React.useState<PromptTab>('ALL');
  const [searchValue, setSearchValue] = React.useState('');
  const [isCreatingSession, setIsCreatingSession] = React.useState(false);
  const [errorToast, setErrorToast] = React.useState<{ title: string; message: string } | null>(
    null
  );

  const tabCounts = React.useMemo(() => {
    return {
      ALL: promptLibraryData.length,
      CALs: promptLibraryData.filter((item) => item.category === 'CALs').length,
      Sales: promptLibraryData.filter((item) => item.category === 'Sales').length,
      Consulting: promptLibraryData.filter((item) => item.category === 'Consulting').length,
      'Multi-Service Delivery': promptLibraryData.filter(
        (item) => item.category === 'Multi-Service Delivery'
      ).length,
    } as Record<PromptTab, number>;
  }, []);

  const filteredPrompts = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLowerCase();

    return promptLibraryData.filter((item) => {
      const matchesTab = activeTab === 'ALL' || item.category === activeTab;
      const matchesSearch =
        normalizedSearch.length === 0 ||
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch);

      return matchesTab && matchesSearch;
    });
  }, [activeTab, searchValue]);

  const handlePromptClick = async (prompt: PromptLibraryItem): Promise<void> => {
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
      console.error('Failed to create session:', error);
      setIsCreatingSession(false);
      setErrorToast({
        title: 'Failed to start session',
        message: 'Unable to create a new session. Please try again.',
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
            <Typography variant="h2" as="h1" className="prompt-library-title text-text-primary">
              Prompt Library
            </Typography>
          </div>

          <div className="prompt-library-title-divider" aria-hidden="true" />

          <div className="prompt-library-toolbar mt-spacing-lg">
            <label htmlFor="prompt-library-search" className="prompt-library-search-field">
              <LuSearch className="prompt-library-search-icon" aria-hidden="true" />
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

        <section className="prompt-library-tabs" aria-label="Prompt library categories">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`prompt-library-tab ${activeTab === tab ? 'is-active' : ''}`}
              aria-current={activeTab === tab ? 'page' : undefined}
            >
              <span>{tab}</span>
              <span className="prompt-library-tab-count is-pill" aria-hidden="true">
                {tab === 'ALL' ? tabCounts[tab] : tabCounts[tab].toString().padStart(2, '0')}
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
