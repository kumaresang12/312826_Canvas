import { Dropdown, IconButton, Input, type DropdownOption } from '@reinvention-ai/canvas-core';
import { useEffect, useMemo, useState, type FC, type KeyboardEvent } from 'react';
import {
  IoArrowBack,
  IoArrowBackOutline,
  IoArrowDown,
  IoArrowForward,
  IoArrowUp,
  IoCheckmarkCircle,
  IoFilter,
  IoSearchOutline,
  IoStar,
} from 'react-icons/io5';
import { LuUsers } from 'react-icons/lu';

type MarketplaceAgent = {
  id: string;
  name: string;
  description: string;
  category: string;
  rating: number;
  price: string;
  isInstalled: boolean;
};
type MarketplaceDetailsTab = 'profile' | 'model';
type PerformanceStat = {
  label: string;
  value: string;
};
type ConfigureItem = {
  title: string;
  description: string;
  options: string[];
};
type MarketplaceAgentDetails = {
  stepName: string;
  description: string;
  about: string;
  capabilities: string[];
  useCases: string[];
  performanceStats: PerformanceStat[];
  integrations: string[];
  configureInputs: ConfigureItem[];
  configureOutputs: ConfigureItem[];
};

const MARKETPLACE_AGENTS: MarketplaceAgent[] = [
  {
    id: 'market-intelligence',
    name: 'Global Leave & PTO Assistant',
    description: 'Automate leave requests, PTO tracking',
    category: 'HR',
    rating: 4.9,
    price: '$23.00',
    isInstalled: true,
  },
  {
    id: 'workforce-analytics',
    name: 'Workforce Analytics Copilot',
    description: 'Automate leave requests, PTO tracking',
    category: 'Sales',
    rating: 4.9,
    price: 'FREE',
    isInstalled: false,
  },
  {
    id: 'internal-mobility',
    name: 'Internal Mobility Advisor',
    description: 'Automate leave requests, PTO tracking',
    category: 'Finance',
    rating: 4.9,
    price: '$23.00',
    isInstalled: false,
  },
  {
    id: 'global-leave-pto',
    name: 'Global Leave & PTO Assistant',
    description: 'Automate leave requests, PTO tracking',
    category: 'HR',
    rating: 4.9,
    price: '$23.00',
    isInstalled: false,
  },
];

const buildMarketplaceDetails = (agent: MarketplaceAgent): MarketplaceAgentDetails => ({
  stepName: "Understand the Client's Application Landscape",
  description:
    'I want to reinvent a supply chain process to explore how organizations can eliminate operational inefficiencies and accelerate the Collect-to-Cash cycle.',
  about: `The ${agent.name} continuously analyzes market data to uncover trends, competitor movements, and customer signals. It helps teams make data-backed strategic decisions faster by turning raw market information into clear, actionable insights.`,
  capabilities: ['Market Analysis', 'Trend Detection'],
  useCases: [
    'Strategic market entry analysis',
    'Competitor monitoring',
    'Industry trend identification',
  ],
  performanceStats: [
    { label: 'Accuracy', value: '94%' },
    { label: 'Speed', value: '2s' },
    { label: 'Reliability', value: '99.5%' },
  ],
  integrations: ['Bloomberg', 'Reuters', 'LinkedIn'],
  configureInputs: [
    {
      title: 'Industry',
      description: 'Target industry or sector',
      options: ['FinTech', 'Healthcare', 'Retail'],
    },
    {
      title: 'Market Region',
      description: 'Geographic focus',
      options: ['India', 'APAC', 'North America'],
    },
  ],
  configureOutputs: [
    {
      title: 'Market Trends',
      description: 'Emerging and declining trends',
      options: ['AI-led automation growing 28% QoQ'],
    },
    {
      title: 'Competitor Insights',
      description: 'Key competitor moves',
      options: ['Competitor X reduced pricing by 12%'],
    },
  ],
});

const MarketplaceChip: FC<{ label: string }> = ({ label }) => (
  <span className="rounded-full border border-border-default px-spacing-sm py-spacing-xs text-helper text-text-primary">
    {label}
  </span>
);

const MarketplaceRating: FC<{ value: number }> = ({ value }) => (
  <span className="flex items-center gap-spacing-xs text-helper text-text-secondary">
    <IoStar className="h-spacing-md w-spacing-md text-accent-gold" aria-hidden="true" />
    {value.toFixed(1)}
  </span>
);

// const MarketplaceAgentIcon: FC = () => (
//   <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border-default bg-bg-muted text-text-secondary">
//     <HiOutlineChartBar className="h-5 w-5" aria-hidden="true" />
//   </div>
// );

const MARKETPLACE_PROFILE_TAB_ID = 'marketplace-tab-profile';
const MARKETPLACE_MODEL_TAB_ID = 'marketplace-tab-model';
const MARKETPLACE_PROFILE_PANEL_ID = 'marketplace-panel-profile';
const MARKETPLACE_MODEL_PANEL_ID = 'marketplace-panel-model';
const MARKETPLACE_AGENT_DETAILS_PANEL_ID = 'marketplace-agent-details-panel';

const MarketplaceDetailsTabs: FC<{
  activeTab: MarketplaceDetailsTab;
  onChange: (tab: MarketplaceDetailsTab) => void;
}> = ({ activeTab, onChange }) => (
  <div
    className="flex gap-spacing-lg border-b border-border-muted"
    role="tablist"
    aria-label="Agent details tabs"
  >
    <button
      type="button"
      onClick={() => onChange('profile')}
      id={MARKETPLACE_PROFILE_TAB_ID}
      role="tab"
      aria-selected={activeTab === 'profile'}
      aria-controls={MARKETPLACE_PROFILE_PANEL_ID}
      tabIndex={activeTab === 'profile' ? 0 : -1}
      className={`pb-spacing-sm text-body-sm font-medium ${
        activeTab === 'profile'
          ? 'border-b-2 border-border-focus text-text-primary'
          : 'text-text-secondary hover:text-text-primary'
      }`}
    >
      Profile
    </button>
    <button
      type="button"
      onClick={() => onChange('model')}
      id={MARKETPLACE_MODEL_TAB_ID}
      role="tab"
      aria-selected={activeTab === 'model'}
      aria-controls={MARKETPLACE_MODEL_PANEL_ID}
      tabIndex={activeTab === 'model' ? 0 : -1}
      className={`pb-spacing-sm text-body-sm font-medium ${
        activeTab === 'model'
          ? 'border-b-2 border-border-focus text-text-primary'
          : 'text-text-secondary hover:text-text-primary'
      }`}
    >
      Model
    </button>
  </div>
);

const MarketplaceProfileTab: FC<{ details: MarketplaceAgentDetails }> = ({ details }) => {
  const [carouselIndex, setCarouselIndex] = useState(0);
  const similarAgents = [
    {
      id: 1,
      name: 'Market Intelligence Agent',
      category: 'Strategy',
      rating: 4.9,
      description: 'Market Intelligence Agent',
    },
    {
      id: 2,
      name: 'Industry Trends Agent',
      category: 'Strategy',
      rating: 4.8,
      description: 'Intelligence Agent',
    },
    {
      id: 3,
      name: 'Business Signals Agent',
      category: 'Strategy',
      rating: 4.7,
      description: 'Intelligence Agent',
    },
  ];

  const handlePrevious = () => {
    setCarouselIndex((prev) => (prev === 0 ? similarAgents.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCarouselIndex((prev) => (prev === similarAgents.length - 1 ? 0 : prev + 1));
  };

  const getVisibleAgents = () => {
    const visible = [];
    for (let i = 0; i < 3; i++) {
      visible.push(similarAgents[(carouselIndex + i) % similarAgents.length]);
    }
    return visible;
  };

  return (
    <div className="space-y-spacing-md text-left">
      <div>
        <p className="text-body-sm font-normal text-text-secondary">Step Name</p>
        <p className="text-body-md text-text-primary">{details.stepName}</p>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">Description</p>
        <p className="text-body-md text-text-primary">{details.description}</p>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">About</p>
        <p className="text-body-md text-text-primary">{details.about}</p>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">Capabilities</p>
        <div className="flex flex-wrap gap-spacing-sm">
          {details.capabilities.map((capability) => (
            <MarketplaceChip key={capability} label={capability} />
          ))}
        </div>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">Use Cases</p>
        <ul className="list-disc pl-spacing-lg space-y-spacing-xs text-body-md text-text-primary">
          {details.useCases.map((useCase) => (
            <li key={useCase}>{useCase}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">Performance</p>
        <div className="grid gap-spacing-md grid-cols-3">
          {details.performanceStats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-md text-center"
            >
              <p className="text-h4 font-semibold text-text-primary">{stat.value}</p>
              <p className="text-helper text-text-secondary mt-spacing-xs">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="text-body-sm font-normal text-text-secondary">Integrations</p>
        <div className="flex flex-wrap gap-spacing-sm">
          {details.integrations.map((integration) => (
            <MarketplaceChip key={integration} label={integration} />
          ))}
        </div>
      </div>
      <div className="border-t border-border-default">
        <div className="mb-spacing-md mt-spacing-md">
          <p className="text-body-md font-semibold text-text-primary">Similar Agent</p>
        </div>
        <div className="flex flex-col gap-spacing-md">
          <div className="grid grid-cols-3 gap-spacing-md">
            {getVisibleAgents().map((agent, index) => (
              <div
                key={`${carouselIndex}-${index}`}
                className="rounded-lg border border-border-default bg-bg-elevated p-spacing-md"
              >
                <p className="text-body-sm font-semibold text-text-primary">{agent.name}</p>
                <p className="mt-spacing-xs text-helper text-text-secondary">{agent.description}</p>
                <div className="mt-spacing-sm flex items-center gap-spacing-sm">
                  <MarketplaceChip label={agent.category} />
                  <MarketplaceRating value={agent.rating} />
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <IconButton
              icon={IoArrowBack}
              variant="outlined"
              shape="circle"
              size="md"
              onClick={handlePrevious}
              aria-label="Previous similar agents"
              className="!border-accent-teal text-accent-teal"
            />

            <div className="flex items-center justify-center gap-spacing-xs">
              {similarAgents.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setCarouselIndex(index)}
                  className={`h-spacing-xs rounded-full transition ${
                    index === carouselIndex
                      ? 'w-spacing-md bg-accent-teal'
                      : 'w-spacing-xs bg-border-default hover:bg-border-muted'
                  }`}
                  aria-label={`Go to similar agent ${index + 1}`}
                  aria-current={index === carouselIndex ? 'true' : 'false'}
                />
              ))}
            </div>

            <IconButton
              icon={IoArrowForward}
              variant="filled"
              shape="circle"
              size="md"
              onClick={handleNext}
              aria-label="Next similar agents"
              className="!bg-accent-teal text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const MarketplaceModelTab: FC<{ details: MarketplaceAgentDetails }> = () => {
  const [selectedProvider, setSelectedProvider] = useState('google');
  const [selectedModel, setSelectedModel] = useState('gemini');

  const providerOptions: DropdownOption[] = [
    { id: 'google', label: 'Google', value: 'google' },
    { id: 'openai', label: 'OpenAI', value: 'openai' },
    { id: 'anthropic', label: 'Anthropic', value: 'anthropic' },
    { id: 'meta', label: 'Meta', value: 'meta' },
  ];

  const modelsByProvider: Record<string, DropdownOption[]> = {
    google: [
      { id: 'gemini', label: 'Gemini', value: 'gemini' },
      { id: 'gemini-pro', label: 'Gemini Pro', value: 'gemini-pro' },
      { id: 'gemini-ultra', label: 'Gemini Ultra', value: 'gemini-ultra' },
    ],
    openai: [
      { id: 'gpt-4', label: 'GPT-4', value: 'gpt-4' },
      { id: 'gpt-4-turbo', label: 'GPT-4 Turbo', value: 'gpt-4-turbo' },
      { id: 'gpt-3.5', label: 'GPT-3.5', value: 'gpt-3.5' },
    ],
    anthropic: [
      { id: 'claude-opus', label: 'Claude 3 Opus', value: 'claude-opus' },
      { id: 'claude-sonnet', label: 'Claude 3 Sonnet', value: 'claude-sonnet' },
      { id: 'claude-haiku', label: 'Claude 3 Haiku', value: 'claude-haiku' },
    ],
    meta: [
      { id: 'llama-2', label: 'Llama 2', value: 'llama-2' },
      { id: 'llama-2-70b', label: 'Llama 2 70B', value: 'llama-2-70b' },
      { id: 'llama-2-13b', label: 'Llama 2 13B', value: 'llama-2-13b' },
    ],
  };

  const availableModelOptions = modelsByProvider[selectedProvider] || [];

  const handleProviderChange = (value: string, _: DropdownOption) => {
    setSelectedProvider(value);
    // Reset model to first available option
    const defaultModel = modelsByProvider[value]?.[0];
    if (defaultModel) {
      setSelectedModel(defaultModel.value);
    }
  };

  const handleModelChange = (value: string) => {
    setSelectedModel(value);
  };

  return (
    <div className="space-y-spacing-lg text-left">
      <div className="grid grid-cols-2 gap-spacing-lg">
        <div>
          <label className="text-body-sm font-medium text-text-secondary mb-spacing-sm block">
            Provider
          </label>
          <Dropdown
            options={providerOptions}
            value={selectedProvider}
            placeholder="Select provider"
            onChange={handleProviderChange}
            className="w-full"
          />
        </div>

        <div>
          <label className="text-body-sm font-medium text-text-secondary mb-spacing-sm block">
            Actual Model
          </label>
          <Dropdown
            options={availableModelOptions}
            value={selectedModel}
            placeholder="Select model"
            onChange={handleModelChange}
            className="w-full"
          />
        </div>
      </div>
    </div>
  );
};

const MarketplaceDetailsPanel: FC<{
  agent: MarketplaceAgent;
  details: MarketplaceAgentDetails;
  activeTab: MarketplaceDetailsTab;
  onTabChange: (tab: MarketplaceDetailsTab) => void;
  onClose?: () => void;
  onInstall?: () => void;
  onUninstall?: () => void;
}> = ({ agent, details, activeTab, onTabChange, onInstall, onUninstall }) => {
  const handleUninstall = () => {
    if (onUninstall) {
      onUninstall();
    }
  };

  const handleInstall = () => {
    if (onInstall) {
      onInstall();
    }
  };

  return (
    <div id={MARKETPLACE_AGENT_DETAILS_PANEL_ID} className="flex h-full flex-col bg-bg-default">
      <div className="flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 bg-bg-default px-spacing-md py-spacing-lg">
          {/* Top Section: Category, Installed Badge, Rating, Price */}
          <div className="flex items-center justify-between mb-spacing-md">
            <div className="flex items-center gap-spacing-sm">
              <span
                className="inline-block rounded-md px-spacing-sm py-spacing-xs text-helper font-medium"
                style={{
                  backgroundColor:
                    agent.category === 'HR'
                      ? '#E8F5F3'
                      : agent.category === 'Sales'
                        ? '#FFF4E6'
                        : agent.category === 'Finance'
                          ? '#F3E8FF'
                          : '#E8F5F3',
                  color:
                    agent.category === 'HR'
                      ? '#115E59'
                      : agent.category === 'Sales'
                        ? '#92400E'
                        : agent.category === 'Finance'
                          ? '#5B21B6'
                          : '#115E59',
                }}
              >
                {agent.category}
              </span>
            </div>

            <div className="flex items-center gap-spacing-md">
              {agent.isInstalled && (
                <div className="flex items-center gap-spacing-xs text-success">
                  <IoCheckmarkCircle className="h-4 w-4" aria-hidden="true" />
                  <span className="text-body-sm font-medium">Installed</span>
                </div>
              )}
              <MarketplaceRating value={agent.rating} />
              <span className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full">
                {agent.price}
              </span>
            </div>
          </div>

          {/* Agent Name and Description */}
          <div className="mb-spacing-md">
            <h2 className="text-h3 font-semibold text-text-primary mb-spacing-sm">{agent.name}</h2>
            <p className="text-body-md text-text-secondary">{agent.description}</p>
          </div>

          {/* Usage Stats and Action Button */}
          <div className="flex items-center justify-between border-b border-b-border-default pb-spacing-md">
            <div className="flex items-center gap-spacing-md">
              <div className="flex items-center gap-spacing-xs text-text-secondary">
                <LuUsers className="h-4 w-4" aria-hidden="true" />
                <span className="text-body-sm">18,240</span>
              </div>
              <span className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full">
                Workday
              </span>
              <span className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full">
                SAP
              </span>
            </div>

            {agent.isInstalled ? (
              <button
                type="button"
                onClick={handleUninstall}
                className="flex items-center gap-spacing-xs rounded-md border border-border-default bg-white px-spacing-md py-spacing-sm text-body-sm font-medium text-text-primary hover:bg-bg-hover transition-colors"
              >
                Uninstall
                <IoArrowDown className="h-4 w-4 text-accent-teal" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleInstall}
                className="flex items-center gap-spacing-xs rounded-md bg-accent-teal px-spacing-md py-spacing-sm text-body-sm font-medium text-white hover:bg-accent-teal-hover transition-colors"
              >
                Install
                <IoArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="mt-spacing-lg">
            <MarketplaceDetailsTabs activeTab={activeTab} onChange={onTabChange} />
          </div>
        </div>

        <div className="px-spacing-md">
          {activeTab === 'profile' ? (
            <div
              role="tabpanel"
              id={MARKETPLACE_PROFILE_PANEL_ID}
              aria-labelledby={MARKETPLACE_PROFILE_TAB_ID}
            >
              <MarketplaceProfileTab details={details} />
            </div>
          ) : (
            <div
              role="tabpanel"
              id={MARKETPLACE_MODEL_PANEL_ID}
              aria-labelledby={MARKETPLACE_MODEL_TAB_ID}
            >
              <MarketplaceModelTab details={details} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// const AgentMarketplaceCard: FC<{
//   agent: MarketplaceAgent;
//   onSelect?: (agent: MarketplaceAgent) => void;
//   isSelected?: boolean;
// }> = ({ agent, onSelect, isSelected = false }) => {
//   const handleSelect = () => {
//     if (onSelect) {
//       onSelect(agent);
//     }
//   };

//   const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
//     if (!onSelect) return;
//     if (event.key === 'Enter' || event.key === ' ') {
//       event.preventDefault();
//       onSelect(agent);
//     }
//   };

//   return (
//     <div
//       className={`rounded-lg border bg-bg-elevated p-spacing-md transition-all ${
//         isSelected ? 'border-border-focus bg-bg-muted' : 'border-border-default'
//       } ${onSelect ? 'cursor-pointer hover:border-border-focus hover:shadow-sm' : ''}`}
//       role={onSelect ? 'button' : undefined}
//       tabIndex={onSelect ? 0 : undefined}
//       aria-label={onSelect ? `Open ${agent.name} details` : undefined}
//       onClick={handleSelect}
//       onKeyDown={handleKeyDown}
//     >
//       <div className="flex items-start justify-between gap-spacing-sm mb-spacing-md">
//         <div className="flex min-w-0 items-start gap-spacing-sm flex-1">
//           <MarketplaceAgentIcon />
//           <div className="min-w-0 flex-1">
//             <p className="text-body-md font-semibold text-text-primary">{agent.name}</p>
//             <p className="mt-spacing-xs text-body-sm text-text-secondary line-clamp-2">
//               {agent.description}
//             </p>
//           </div>
//         </div>
//         <span className="rounded-md border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper font-medium text-text-secondary whitespace-nowrap">
//           {agent.price}
//         </span>
//       </div>
//       <div className="flex items-center gap-spacing-sm">
//         <MarketplaceChip label={agent.category} />
//         <MarketplaceRating value={agent.rating} />
//       </div>
//     </div>
//   );
// };

const AgentMarketplaceCompactCard: FC<{
  agent: MarketplaceAgent;
  onSelect?: (agent: MarketplaceAgent) => void;
  isSelected?: boolean;
  showInstallButton?: boolean;
  onInstall?: () => void;
}> = ({ agent, onSelect, isSelected = false, showInstallButton = false, onInstall }) => {
  const handleSelect = () => {
    if (onSelect) {
      onSelect(agent);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onSelect) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(agent);
    }
  };

  const handleInstallClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onInstall) {
      onInstall();
    }
  };

  return (
    <div
      className={`rounded-lg border bg-white p-spacing-md transition-all ${
        isSelected ? 'border-accent-teal shadow-sm' : 'border-border-default'
      } ${onSelect ? 'cursor-pointer hover:border-accent-teal hover:shadow-sm' : ''}`}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={onSelect ? `Open ${agent.name} details` : undefined}
      onClick={handleSelect}
      onKeyDown={handleKeyDown}
    >
      {/* Category Chip at top */}
      <div className="mb-spacing-sm">
        <span
          className="inline-block rounded-md px-spacing-sm py-spacing-xs text-helper font-medium"
          style={{
            backgroundColor:
              agent.category === 'HR'
                ? '#E8F5F3'
                : agent.category === 'Sales'
                  ? '#FFF4E6'
                  : agent.category === 'Finance'
                    ? '#F3E8FF'
                    : '#E8F5F3',
            color:
              agent.category === 'HR'
                ? '#115E59'
                : agent.category === 'Sales'
                  ? '#92400E'
                  : agent.category === 'Finance'
                    ? '#5B21B6'
                    : '#115E59',
          }}
        >
          {agent.category}
        </span>
      </div>

      {/* Agent Name */}
      <h4 className="text-body-md font-semibold text-text-primary mb-spacing-xs">{agent.name}</h4>

      {/* Description */}
      <p className="text-body-sm text-text-secondary line-clamp-2 mb-spacing-md">
        {agent.description}
      </p>

      {/* Footer: Rating, Price, and Install Button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-spacing-md">
          <MarketplaceRating value={agent.rating} />
          <span className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full">
            {agent.price === 'FREE' ? 'FREE' : agent.price}
          </span>
        </div>

        {showInstallButton && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex items-center gap-spacing-xs text-body-sm font-medium text-accent-teal hover:text-accent-teal-hover transition-colors"
          >
            Install
            <IoArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

const AgentMarketplacePanel: FC<{
  onBack: () => void;
  embedded?: boolean;
  showHeader?: boolean;
  headerVariant?: 'full' | 'compact';
}> = ({ onBack, embedded = false, showHeader = true, headerVariant = 'compact' }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
    MARKETPLACE_AGENTS[0]?.id ?? null
  );
  const [activeDetailTab, setActiveDetailTab] = useState<MarketplaceDetailsTab>('profile');
  const [installedAgentIds, setInstalledAgentIds] = useState<Set<string>>(
    new Set(MARKETPLACE_AGENTS.filter((agent) => agent.isInstalled).map((agent) => agent.id))
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Update agents with dynamic installation status
  const agentsWithInstallStatus = useMemo(
    () =>
      MARKETPLACE_AGENTS.map((agent) => ({
        ...agent,
        isInstalled: installedAgentIds.has(agent.id),
      })),
    [installedAgentIds]
  );

  const installedAgents = useMemo(() => {
    let agents = agentsWithInstallStatus.filter((agent) => agent.isInstalled);

    if (normalizedQuery) {
      agents = agents.filter((agent) => {
        const searchValue = `${agent.name} ${agent.description} ${agent.category}`.toLowerCase();
        return searchValue.includes(normalizedQuery);
      });
    }

    return agents;
  }, [normalizedQuery, agentsWithInstallStatus]);

  const recommendedAgents = useMemo(() => {
    let agents = agentsWithInstallStatus.filter((agent) => !agent.isInstalled);

    if (normalizedQuery) {
      agents = agents.filter((agent) => {
        const searchValue = `${agent.name} ${agent.description} ${agent.category}`.toLowerCase();
        return searchValue.includes(normalizedQuery);
      });
    }

    return agents;
  }, [normalizedQuery, agentsWithInstallStatus]);

  const selectedAgent = useMemo(
    () => agentsWithInstallStatus.find((agent) => agent.id === selectedAgentId) ?? null,
    [selectedAgentId, agentsWithInstallStatus]
  );

  const selectedDetails = useMemo(
    () => (selectedAgent ? buildMarketplaceDetails(selectedAgent) : null),
    [selectedAgent]
  );

  useEffect(() => {
    const allAgents = [...installedAgents, ...recommendedAgents];
    if (allAgents.length === 0) {
      setSelectedAgentId(null);
      return;
    }
    if (!selectedAgentId || !allAgents.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(allAgents[0].id);
      setActiveDetailTab('profile');
    }
  }, [installedAgents, recommendedAgents, selectedAgentId]);

  const handleSelectAgent = (agent: MarketplaceAgent) => {
    setSelectedAgentId(agent.id);
    setActiveDetailTab('profile');
  };

  const handleInstall = (agentId: string) => {
    setInstalledAgentIds((prev) => new Set(prev).add(agentId));
  };

  const handleUninstall = (agentId: string) => {
    setInstalledAgentIds((prev) => {
      const newSet = new Set(prev);
      newSet.delete(agentId);
      return newSet;
    });
  };

  return (
    <div
      className={`h-[98%] min-h-0 flex flex-col overflow-hidden bg-bg-default font-sans p-[32px] ${
        embedded ? '' : 'border border-[var(--color-border-light)] rounded-[12px]'
      }`}
    >
      {showHeader && headerVariant === 'full' && (
        <div className="border-b-2 border-[var(--color-brand-teal)] bg-bg-default pl-0 pr-spacing-md pb-spacing-md pt-spacing-md">
          <div className="flex items-center gap-spacing-md">
            <button
              type="button"
              data-ignore-sidebar-close
              onClick={(e) => {
                e.stopPropagation();
                onBack();
              }}
              aria-label="Back"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-brand-teal)] text-white transition hover:bg-[var(--color-brand-teal-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-teal)] focus:ring-offset-2"
            >
              <IoArrowBackOutline className="h-5 w-5" aria-hidden />
            </button>
            <h1 className="heading-section">Marketplace</h1>
            <span
              className="tag-label rounded-md bg-bg-muted px-spacing-sm py-spacing-xs"
              aria-hidden
            >
              Reinvention Examples
            </span>
          </div>
        </div>
      )}

      {showHeader && headerVariant === 'compact' && (
        <div className="border-b border-border-muted bg-bg-default py-spacing-md">
          <div className="flex flex-col">
            <h1 className="text-body-xl font-semibold text-text-primary">Marketplace</h1>
            <h2 className="text-body-sm text-text-secondary">Define next move</h2>
          </div>
        </div>
      )}

      <div
        className={`flex flex-1 ${showHeader ? 'pt-[16px]' : ''} ${embedded ? 'overflow-hidden' : 'overflow-auto'}`}
      >
        {/* Left Panel - Agent List */}
        <div className="flex flex-col w-[380px] border-r border-border-muted bg-bg-muted/30">
          {/* Search and Filter Bar */}
          <div className="border-b border-border-muted pl-0 pr-spacing-md py-spacing-sm bg-bg-default">
            <div className="flex items-center gap-spacing-sm">
              <div className="flex-1">
                <Input
                  type="text"
                  placeholder="Search"
                  value={searchQuery}
                  startIcon={<IoSearchOutline className="text-text-secondary" aria-hidden="true" />}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="w-full bg-transparent text-body-sm text-text-primary placeholder:text-text-secondary focus:outline-none"
                />
              </div>
              <IconButton
                icon={() => <IoFilter aria-hidden="true" />}
                aria-label="Filter agents"
                size="xl"
                className="flex h-spacing-xl border border-border-default w-spacing-xl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {/* Installed Agents Section */}
            <div className="pl-0 pr-spacing-md py-spacing-md">
              <h3 className="text-body-sm text-text-primary mb-spacing-sm">Installed Agent</h3>
              <div className="space-y-spacing-sm">
                {installedAgents.length === 0 ? (
                  <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
                    No installed agents match your search.
                  </div>
                ) : (
                  installedAgents.map((agent) => (
                    <AgentMarketplaceCompactCard
                      key={agent.id}
                      agent={agent}
                      onSelect={handleSelectAgent}
                      isSelected={agent.id === selectedAgentId}
                      showInstallButton={false}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Recommended Agents Section */}
            <div className="pl-0 pr-spacing-md py-spacing-md border-t border-border-muted">
              <h3 className="text-body-sm text-text-primary mb-spacing-sm">Recommended Agents</h3>
              <div className="space-y-spacing-sm">
                {recommendedAgents.length === 0 ? (
                  <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
                    No recommended agents match your search.
                  </div>
                ) : (
                  recommendedAgents.map((agent) => (
                    <AgentMarketplaceCompactCard
                      key={agent.id}
                      agent={agent}
                      onSelect={handleSelectAgent}
                      isSelected={agent.id === selectedAgentId}
                      showInstallButton={true}
                      onInstall={() => handleInstall(agent.id)}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel - Agent Details */}
        <div className={`flex-1 ${embedded ? 'overflow-hidden' : 'overflow-auto'}`}>
          {selectedAgent && selectedDetails ? (
            <MarketplaceDetailsPanel
              agent={selectedAgent}
              details={selectedDetails}
              activeTab={activeDetailTab}
              onTabChange={setActiveDetailTab}
              onInstall={() => handleInstall(selectedAgent.id)}
              onUninstall={() => handleUninstall(selectedAgent.id)}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-text-secondary">
              Select an agent to view details
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AgentMarketplacePanel;
