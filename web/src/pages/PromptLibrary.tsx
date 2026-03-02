import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { LuArrowLeft, LuListFilter, LuSearch } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import PromptCard from '../components/PromptCard';
import { ROUTE_PATHS } from '../router/routes';
import '../styles/home-page.scss';
import '../styles/prompt-library.scss';

type PromptLibraryItem = {
  id: number;
  title: string;
  category: 'CALs' | 'Sales' | 'Multi-Service Delivery' | 'Operations';
};

type PromptTab = 'ALL' | PromptLibraryItem['category'];

const promptLibraryData: PromptLibraryItem[] = [
  {
    id: 1,
    title:
      'Identifies high-propensity accounts and whitespace opportunities, recommending next-best sales plays based on client signals, install base, and spend patterns.',
    category: 'Sales',
  },
  {
    id: 2,
    title:
      'Converts a sales opportunity into an executive-ready value narrative with quantified ROI, business outcomes, and tailored messaging for CFO/CTO stakeholders.',
    category: 'Sales',
  },
  {
    id: 3,
    title:
      'Produces a deal-specific win strategy with battlecards, differentiators, objection handling, and "why us/why now" positioning to improve win probability.',
    category: 'Sales',
  },
  {
    id: 4,
    title:
      "Cost & Productivity pitch to reimagine the client's value chain and unlock 360 degree value (cost, productivity, people, sustainability).",
    category: 'CALs',
  },
  {
    id: 5,
    title:
      'Transformation Strategy & Integrated Roadmap to align leaders on a bold reinvention ambition and an integrated transformation plan for specific business area.',
    category: 'CALs',
  },
  {
    id: 6,
    title:
      'Client-ready Engagement Proposal (RFI/RFP response) to define the solution, scope, timeline, resourcing, deliverables, and pricing articulating values.',
    category: 'CALs',
  },
  {
    id: 7,
    title:
      'Rehost applications by migrating servers to a target (often cloud) environment without changing the architecture.',
    category: 'Multi-Service Delivery',
  },
  {
    id: 8,
    title: 'Standard agile approach to deliver custom software so teams can run iterative sprints.',
    category: 'Multi-Service Delivery',
  },
  {
    id: 9,
    title: 'Standard stage-gated delivery approach for a D365 ERP implementation.',
    category: 'Multi-Service Delivery',
  },
  {
    id: 10,
    title:
      'Defining a Continuous Threat Exposure Management (CTEM) program to continuously find, validate, prioritize, and remediate attacker-reachable exposures.',
    category: 'Operations',
  },
  {
    id: 11,
    title:
      'Reinvent operations across managed services using GenAI and hyperautomation plus data-driven process reinvention to boost productivity.',
    category: 'Operations',
  },
  {
    id: 12,
    title:
      'Operations Managed Services approach to transition into steady-state managed services with strong governance and risk control.',
    category: 'Operations',
  },
];

const tabs: PromptTab[] = ['ALL', 'CALs', 'Sales', 'Multi-Service Delivery', 'Operations'];

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = React.useState<PromptTab>('ALL');
  const [searchValue, setSearchValue] = React.useState('');

  const tabCounts = React.useMemo(() => {
    return {
      ALL: promptLibraryData.length,
      CALs: promptLibraryData.filter((item) => item.category === 'CALs').length,
      Sales: promptLibraryData.filter((item) => item.category === 'Sales').length,
      'Multi-Service Delivery': promptLibraryData.filter(
        (item) => item.category === 'Multi-Service Delivery'
      ).length,
      Operations: promptLibraryData.filter((item) => item.category === 'Operations').length,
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
            <PromptCard key={prompt.id} category={prompt.category} title={prompt.title} />
          ))}
        </section>
      </div>
    </div>
  );
};

export default PromptLibrary;
