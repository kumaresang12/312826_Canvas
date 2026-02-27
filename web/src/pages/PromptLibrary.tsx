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
  category: 'CALS / Sales' | 'Consulting' | 'Solutioning' | 'Multi-Service Delivery';
};

type PromptTab = 'ALL' | PromptLibraryItem['category'];

const promptLibraryData: PromptLibraryItem[] = [
  {
    id: 1,
    title: 'Identifies stalled accounts and recommends growth plays',
    category: 'CALS / Sales',
  },
  {
    id: 2,
    title: 'Translates technology into client-specific executive outcomes',
    category: 'Solutioning',
  },
  {
    id: 3,
    title: 'Defines a multi-year reinvention roadmap for the accounts',
    category: 'Consulting',
  },
  {
    id: 4,
    title: 'Identifies stalled accounts and recommends growth plays',
    category: 'Multi-Service Delivery',
  },
  {
    id: 5,
    title: 'Tracks signals to surface reinvention opportunities early',
    category: 'CALS / Sales',
  },
  {
    id: 6,
    title: 'Defines a multi-year reinvention roadmap for the accounts',
    category: 'Solutioning',
  },
  {
    id: 7,
    title: 'Translates technology into client-specific executive outcomes',
    category: 'Consulting',
  },
  {
    id: 8,
    title: 'Tracks signals to surface reinvention opportunities early',
    category: 'Multi-Service Delivery',
  },
  {
    id: 9,
    title: 'Defines a multi-year reinvention roadmap for the accounts',
    category: 'Multi-Service Delivery',
  },
];

const tabs: PromptTab[] = [
  'ALL',
  'CALS / Sales',
  'Consulting',
  'Solutioning',
  'Multi-Service Delivery',
];

const PromptLibrary: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = React.useState<PromptTab>('ALL');
  const [searchValue, setSearchValue] = React.useState('');

  const tabCounts = React.useMemo(() => {
    return {
      ALL: promptLibraryData.length,
      'CALS / Sales': promptLibraryData.filter((item) => item.category === 'CALS / Sales').length,
      Consulting: promptLibraryData.filter((item) => item.category === 'Consulting').length,
      Solutioning: promptLibraryData.filter((item) => item.category === 'Solutioning').length,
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

          <div className="prompt-library-toolbar mt-spacing-md">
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
