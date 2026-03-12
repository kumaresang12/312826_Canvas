import { Dropdown, IconButton, Input, type DropdownOption } from '@reinvention-ai/canvas-core';
import { useEffect, useMemo, useState, type ChangeEvent, type FC, type KeyboardEvent } from 'react';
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

import { useGetMarketplaceAgents } from '../api/session-api';
import {
  useMarketplaceAgentsStore,
  type MarketplaceConfigureItem as ConfigureItem,
  type MarketplaceAgentRecord,
  type MarketplacePerformanceStat as PerformanceStat,
} from '../stores/marketplaceAgentsStore';

type MarketplaceAgent = {
  id: string;
  serialNumber: number;
  name: string;
  description: string;
  category: string;
  rating: number;
  userCount: number;
  price: string;
  isInstalled: boolean;
  similarAgents: number[];
  details: MarketplaceAgentDetails;
};
type MarketplaceDetailsTab = 'profile' | 'model';
type MarketplaceAgentDetails = {
  stepName: string;
  description: string;
  about: string;
  capabilities: string[];
  useCases: string[];
  performanceStats: PerformanceStat[];
  integrations: string[];
  tags: string[];
  configureInputs: ConfigureItem[];
  configureOutputs: ConfigureItem[];
  provider: string;
  model: string;
};

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const titleCase = (value: string): string =>
  value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(' ');

const normalizePerformanceStats = (stats: PerformanceStat[] | undefined): PerformanceStat[] =>
  Array.isArray(stats)
    ? stats.filter(
        (stat) =>
          typeof stat?.label === 'string' &&
          stat.label.trim().length > 0 &&
          typeof stat?.value === 'string' &&
          stat.value.trim().length > 0
      )
    : [];

const normalizeConfigureItems = (items: ConfigureItem[] | undefined): ConfigureItem[] =>
  Array.isArray(items)
    ? items.filter(
        (item) =>
          typeof item?.title === 'string' &&
          item.title.trim().length > 0 &&
          typeof item?.description === 'string' &&
          item.description.trim().length > 0 &&
          Array.isArray(item.options)
      )
    : [];

const normalizeCategory = (tags: string[] | undefined): string => {
  if (!Array.isArray(tags) || tags.length === 0) {
    return 'General';
  }

  const firstTag = tags.find((tag) => typeof tag === 'string' && tag.trim().length > 0);
  return firstTag ? titleCase(firstTag) : 'General';
};

const normalizeRating = (value: number | undefined, fallback: number): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(5, value));
  }

  return fallback;
};

const normalizeUserCount = (value: number | undefined): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.round(value));
  }

  return 15410; // Default to 15410 users if not provided
};

const toMarketplaceAgents = (records: MarketplaceAgentRecord[]): MarketplaceAgent[] =>
  records
    .filter(
      (agent) =>
        (typeof agent?.agentName === 'string' && agent.agentName.trim().length > 0) ||
        (typeof agent?.stepName === 'string' && agent.stepName.trim().length > 0)
    )
    .map((agent, index) => {
      const name = (agent.agentName || agent.stepName || '').trim();
      const stepName = agent.stepName?.trim() || name;
      const description = (agent.shortDescription || agent.description || '').trim();
      const normalizedDescription = description || `Discover what ${name} can do.`;
      const performanceStats = normalizePerformanceStats(agent.performanceStats);
      const status = agent.status?.toLowerCase().trim();
      const tags = Array.isArray(agent.tag)
        ? agent.tag.filter((tag) => typeof tag === 'string' && tag.trim().length > 0)
        : [];

      return {
        id: slugify(`${name}-${stepName}`) || `marketplace-agent-${index + 1}`,
        serialNumber: typeof agent.serialNumber === 'number' ? agent.serialNumber : index + 1,
        name,
        description: normalizedDescription,
        category: agent.category?.trim() || normalizeCategory(tags),
        rating: normalizeRating(agent.rating, 0),
        userCount: normalizeUserCount(agent.userCount),
        price: agent.cost?.trim() || 'FREE',
        isInstalled: status === 'installed',
        similarAgents: Array.isArray(agent.similarAgents)
          ? agent.similarAgents.filter((serial) => Number.isInteger(serial))
          : [],
        details: {
          stepName,
          description: agent.description?.trim() || normalizedDescription,
          about: agent.about?.trim() || `${name} helps teams automate and accelerate outcomes.`,
          capabilities: Array.isArray(agent.capabilities) ? agent.capabilities : [],
          useCases: Array.isArray(agent.useCases) ? agent.useCases : [],
          performanceStats,
          integrations: Array.isArray(agent.integrations) ? agent.integrations : [],
          tags,
          configureInputs: normalizeConfigureItems(agent.Inputs),
          configureOutputs: normalizeConfigureItems(agent.Outputs),
          provider: agent.provider?.trim() || 'Unknown',
          model: agent.model?.trim() || 'Unknown',
        },
      };
    });

const DUMMY_SIMILAR_AGENTS: MarketplaceAgent[] = [
  {
    id: 'dummy-outage-detection-response-agent',
    serialNumber: 10001,
    name: 'Dummy Similar Agent',
    description:
      'Automatically detect, classify, and prioritize outages using smart meter data and weather feeds.',
    category: 'HR',
    rating: 4.8,
    userCount: 28400,
    price: '$38 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Outage Detection & Response Agent',
      description:
        'Automatically detect, classify, and prioritize outages using smart meter data and weather feeds.',
      about:
        'Enterprise-grade outage response agent for faster triage and restoration coordination.',
      capabilities: ['Real-time Monitoring', 'Predictive Analytics', 'SCADA Integration'],
      useCases: ['Outage classification', 'Priority restoration planning'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '1.2s' },
        { label: 'Reliability', value: '98.8%' },
      ],
      integrations: ['SCADA', 'OMS', 'Weather API'],
      tags: ['scada', 'oms'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'Google',
      model: 'Gemini',
    },
  },
  {
    id: 'dummy-load-forecasting-copilot',
    serialNumber: 10002,
    name: 'Load Forecasting Copilot',
    description:
      'Generate 24-hour and seasonal load forecasts using historical demand, temperature, and event data.',
    category: 'Sales',
    rating: 4.7,
    userCount: 15200,
    price: '$25 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Load Forecasting Copilot',
      description:
        'Generate 24-hour and seasonal load forecasts using historical demand, temperature, and event data.',
      about: 'Forecast assistant for better grid balancing and peak preparedness.',
      capabilities: ['Predictive Analytics', 'Demand Forecasting', 'Weather-Aware Modeling'],
      useCases: ['Day-ahead planning', 'Seasonal demand outlook'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '1.8s' },
        { label: 'Reliability', value: '98.6%' },
      ],
      integrations: ['EMS', 'Weather API'],
      tags: ['ems', 'weather'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'Accenture',
      model: 'GPT-4o',
    },
  },
  {
    id: 'dummy-distribution-fault-locator',
    serialNumber: 10003,
    name: 'Distribution Fault Locator',
    description:
      'Pinpoint fault locations on distribution feeders using impedance analysis and sensor telemetry.',
    category: 'Finance',
    rating: 4.6,
    userCount: 11800,
    price: '$22 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Distribution Fault Locator',
      description:
        'Pinpoint fault locations on distribution feeders using impedance analysis and sensor telemetry.',
      about: 'Speeds up field dispatch by narrowing likely fault locations in near real-time.',
      capabilities: ['Fault Analytics', 'Telemetry Correlation', 'Grid Event Detection'],
      useCases: ['Feeder fault localization', 'Dispatch prioritization'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '2.4s' },
        { label: 'Reliability', value: '98.4%' },
      ],
      integrations: ['SCADA', 'GIS'],
      tags: ['scada', 'gis'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'Microsoft',
      model: 'Claude 3.5',
    },
  },
  {
    id: 'dummy-customer-billing-inquiry-agent',
    serialNumber: 10004,
    name: 'Customer Billing Inquiry Agent',
    description:
      'Resolve billing questions, payment arrangements, and account disputes with intelligent case routing.',
    category: 'HR',
    rating: 4.9,
    userCount: 42300,
    price: '$52 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Customer Billing Inquiry Agent',
      description:
        'Resolve billing questions, payment arrangements, and account disputes with intelligent case routing.',
      about: 'Improves customer issue resolution with guided workflows and context-aware routing.',
      capabilities: ['Case Routing', 'Sentiment Analysis', 'NLP'],
      useCases: ['Billing inquiry handling', 'Dispute management'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '3.0s' },
        { label: 'Reliability', value: '98.8%' },
      ],
      integrations: ['CIS', 'IVR', 'Salesforce'],
      tags: ['cis', 'ivr'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'AWS',
      model: 'Bedrock',
    },
  },
  {
    id: 'dummy-outage-communication-bot',
    serialNumber: 10005,
    name: 'Outage Communication Bot',
    description:
      'Send proactive ETR updates, restoration notifications, and safety alerts to affected customers.',
    category: 'Sales',
    rating: 4.7,
    userCount: 35600,
    price: '$46 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Outage Communication Bot',
      description:
        'Send proactive ETR updates, restoration notifications, and safety alerts to affected customers.',
      about: 'Automates timely outage communication across channels to reduce call volume.',
      capabilities: ['Multi-channel Notifications', 'Customer Segmentation', 'Status Broadcasting'],
      useCases: ['Proactive outage messaging', 'Restoration updates'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '3.6s' },
        { label: 'Reliability', value: '98.6%' },
      ],
      integrations: ['OMS', 'CIS', 'SMS Gateway'],
      tags: ['oms', 'cis'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'OpenAI',
      model: 'Llama 3',
    },
  },
];

const MarketplaceChip: FC<{ label: string; className?: string }> = ({ label, className = '' }) => (
  <span
    className={`rounded-full border border-border-default px-spacing-sm py-spacing-xs text-helper text-text-primary ${className}`}
  >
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

const MarketplaceProfileTab: FC<{
  details: MarketplaceAgentDetails;
  similarAgents: MarketplaceAgent[];
}> = ({ details, similarAgents }) => {
  const [carouselIndex, setCarouselIndex] = useState(0);
  const AGENTS_PER_PAGE = 3;

  const visibleSimilarAgents = similarAgents.filter(
    (agent, index, list) => list.findIndex((item) => item.id === agent.id) === index
  );

  const totalPages = Math.ceil(visibleSimilarAgents.length / AGENTS_PER_PAGE);

  useEffect(() => {
    if (totalPages === 0) {
      if (carouselIndex !== 0) {
        setCarouselIndex(0);
      }
      return;
    }

    if (carouselIndex > totalPages - 1) {
      setCarouselIndex(totalPages - 1);
    }
  }, [carouselIndex, totalPages]);

  const handlePrevious = () => {
    if (totalPages <= 1) {
      return;
    }

    setCarouselIndex((prev) => (prev === 0 ? totalPages - 1 : prev - 1));
  };

  const handleNext = () => {
    if (totalPages <= 1) {
      return;
    }

    setCarouselIndex((prev) => (prev === totalPages - 1 ? 0 : prev + 1));
  };

  const getCarouselAgents = () => {
    if (visibleSimilarAgents.length === 0) {
      return [];
    }

    const startIndex = carouselIndex * AGENTS_PER_PAGE;
    return visibleSimilarAgents.slice(startIndex, startIndex + AGENTS_PER_PAGE);
  };

  return (
    <div className="space-y-spacing-md text-left">
      <div>
        <p className="text-body-sm font-normal text-text-secondary">Agent Name</p>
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
        {visibleSimilarAgents.length === 0 ? (
          <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
            No similar agents available.
          </div>
        ) : (
          <div className="flex flex-col gap-spacing-md">
            <div className="grid grid-cols-1 gap-spacing-md sm:grid-cols-2 xl:grid-cols-3">
              {getCarouselAgents().map((agent) => (
                <div
                  key={agent.id}
                  className="min-w-0 rounded-lg border border-border-default bg-bg-elevated p-spacing-md"
                >
                  <p className="text-body-sm font-semibold text-text-primary">{agent.name}</p>
                  <p
                    className="mt-spacing-xs line-clamp-2 text-helper text-text-secondary"
                    title={agent.description}
                  >
                    {agent.description}
                  </p>
                  <div className="mt-spacing-sm flex flex-wrap items-center gap-spacing-sm">
                    <MarketplaceChip label={agent.category} className="max-w-full truncate" />
                    <div className="shrink-0">
                      <MarketplaceRating value={agent.rating} />
                    </div>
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
                {Array.from({ length: totalPages }, (_, index) => (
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
        )}
      </div>
    </div>
  );
};

const MarketplaceModelTab: FC<{ details: MarketplaceAgentDetails }> = ({ details }) => {
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedModel, setSelectedModel] = useState('');

  const providerOptions: DropdownOption[] = [
    { id: 'google', label: 'Google', value: 'Google' },
    { id: 'openai', label: 'OpenAI', value: 'OpenAI' },
    { id: 'anthropic', label: 'Anthropic', value: 'Anthropic' },
    { id: 'aws', label: 'AWS', value: 'AWS' },
    { id: 'microsoft', label: 'Microsoft', value: 'Microsoft' },
    { id: 'accenture', label: 'Accenture', value: 'Accenture' },
  ];

  const modelsByProvider: Record<string, DropdownOption[]> = {
    Google: [
      { id: 'gemini', label: 'Gemini', value: 'Gemini' },
      { id: 'gemini-pro', label: 'Gemini Pro', value: 'Gemini Pro' },
      { id: 'gemini-ultra', label: 'Gemini Ultra', value: 'Gemini Ultra' },
    ],
    OpenAI: [
      { id: 'gpt-4', label: 'GPT-4', value: 'GPT-4' },
      { id: 'gpt-4-turbo', label: 'GPT-4 Turbo', value: 'GPT-4 Turbo' },
      { id: 'gpt-3.5', label: 'GPT-3.5', value: 'GPT-3.5' },
      { id: 'llama-3', label: 'Llama 3', value: 'Llama 3' },
    ],
    Anthropic: [
      { id: 'claude-opus', label: 'Claude 3 Opus', value: 'Claude 3 Opus' },
      { id: 'claude-sonnet', label: 'Claude 3 Sonnet', value: 'Claude 3 Sonnet' },
      { id: 'claude-haiku', label: 'Claude 3 Haiku', value: 'Claude 3 Haiku' },
      { id: 'mistral', label: 'Mistral', value: 'Mistral' },
    ],
    AWS: [{ id: 'claude-3.5', label: 'Claude 3.5', value: 'Claude 3.5' }],
    Microsoft: [{ id: 'gpt-4o', label: 'GPT-4o', value: 'GPT-4o' }],
    Accenture: [{ id: 'bedrock', label: 'Bedrock', value: 'Bedrock' }],
  };

  useEffect(() => {
    if (!details.provider) {
      return;
    }

    setSelectedProvider(details.provider);
    setSelectedModel(details.model);
  }, [details.provider, details.model]);

  const selectedProviderOption =
    providerOptions.find((option) => option.value === selectedProvider) ??
    (selectedProvider
      ? ({
          id: slugify(selectedProvider),
          label: selectedProvider,
          value: selectedProvider,
        } as const)
      : null);

  const providerOptionsWithSelected = selectedProviderOption
    ? [
        selectedProviderOption,
        ...providerOptions.filter((option) => option.value !== selectedProvider),
      ]
    : providerOptions;

  const baseModelOptions = modelsByProvider[selectedProvider] || [];
  const availableModelOptions =
    selectedModel && !baseModelOptions.some((option) => option.value === selectedModel)
      ? [
          {
            id: slugify(selectedModel),
            label: selectedModel,
            value: selectedModel,
          },
          ...baseModelOptions,
        ]
      : baseModelOptions;

  const handleProviderChange = (value: string, _: DropdownOption) => {
    setSelectedProvider(value);
    const defaultModel = modelsByProvider[value]?.[0];
    setSelectedModel(defaultModel?.value ?? details.model);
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
            options={providerOptionsWithSelected}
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
  similarAgents: MarketplaceAgent[];
  activeTab: MarketplaceDetailsTab;
  onTabChange: (tab: MarketplaceDetailsTab) => void;
  onClose?: () => void;
  onInstall?: () => void;
  onUninstall?: () => void;
  isLoading?: boolean;
}> = ({
  agent,
  details,
  similarAgents,
  activeTab,
  onTabChange,
  onInstall,
  onUninstall,
  isLoading = false,
}) => {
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
    <div
      id={MARKETPLACE_AGENT_DETAILS_PANEL_ID}
      className="flex h-full flex-col bg-bg-default relative"
    >
      {isLoading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-bg-default/50 backdrop-blur-sm">
          <div className="text-center">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-border-default border-t-accent-teal"></div>
            <p className="mt-spacing-md text-body-sm text-text-secondary">Refreshing data...</p>
          </div>
        </div>
      )}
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
                <span className="text-body-sm">{agent.userCount.toLocaleString()}</span>
              </div>
              {details.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="text-body-sm text-text-secondary border border-border-default px-spacing-sm py-spacing-xs rounded-full"
                >
                  {tag}
                </span>
              ))}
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
              <MarketplaceProfileTab details={details} similarAgents={similarAgents} />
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
  const getMarketplaceAgents = useGetMarketplaceAgents();
  const marketplaceAgentsData = useMarketplaceAgentsStore((state) => state.records);
  const agentsLoading = useMarketplaceAgentsStore((state) => state.loading);
  const agentsError = useMarketplaceAgentsStore((state) => state.error);
  const fetchMarketplaceAgents = useMarketplaceAgentsStore((state) => state.fetchAgents);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<MarketplaceDetailsTab>('profile');
  const [installedAgentIds, setInstalledAgentIds] = useState<Set<string>>(new Set());

  const marketplaceAgents = useMemo(
    () => toMarketplaceAgents(marketplaceAgentsData),
    [marketplaceAgentsData]
  );

  useEffect(() => {
    const loadMarketplaceAgents = async () => {
      await fetchMarketplaceAgents(async () => {
        const response = await getMarketplaceAgents();
        return { result: (response.result ?? []) as MarketplaceAgentRecord[] };
      });
    };

    void loadMarketplaceAgents();
  }, [getMarketplaceAgents, fetchMarketplaceAgents]);

  useEffect(() => {
    setInstalledAgentIds(
      new Set(marketplaceAgents.filter((agent) => agent.isInstalled).map((agent) => agent.id))
    );
  }, [marketplaceAgents]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Update agents with dynamic installation status
  const agentsWithInstallStatus = useMemo(
    () =>
      marketplaceAgents.map((agent) => ({
        ...agent,
        isInstalled: installedAgentIds.has(agent.id),
      })),
    [installedAgentIds, marketplaceAgents]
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

  const selectedDetails = useMemo(() => selectedAgent?.details ?? null, [selectedAgent]);

  const selectedSimilarAgents = useMemo(() => {
    if (!selectedAgent) {
      return [];
    }

    const sourceAgentRecord = marketplaceAgentsData.find(
      (agent) => agent.serialNumber === selectedAgent.serialNumber
    );
    const sourceSimilarSerials = Array.isArray(sourceAgentRecord?.similarAgents)
      ? sourceAgentRecord.similarAgents
      : [];

    const bySerial = new Map(marketplaceAgents.map((agent) => [agent.serialNumber, agent]));
    const seenSerials = new Set<number>();

    const mappedSimilarAgents = sourceSimilarSerials.reduce<MarketplaceAgent[]>(
      (acc, serialNumber) => {
        if (seenSerials.has(serialNumber) || serialNumber === selectedAgent.serialNumber) {
          return acc;
        }

        seenSerials.add(serialNumber);
        const candidate = bySerial.get(serialNumber);
        if (!candidate) {
          return acc;
        }

        acc.push(candidate);
        return acc;
      },
      []
    );

    if (mappedSimilarAgents.length > 0) {
      return mappedSimilarAgents;
    }

    return DUMMY_SIMILAR_AGENTS.filter((agent) => agent.id !== selectedAgent.id);
  }, [selectedAgent, marketplaceAgentsData, marketplaceAgents]);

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
      className={`h-full w-full min-h-0 flex flex-col overflow-hidden bg-bg-default font-sans p-[32px] ${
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

      <div className={`flex flex-1 min-h-0 overflow-hidden ${showHeader ? 'pt-[16px]' : ''}`}>
        {/* Left Panel - Agent List */}
        <div className="flex w-[380px] shrink-0 min-h-0 flex-col border-r border-border-muted bg-bg-muted/30">
          {/* Search and Filter Bar */}
          <div className="border-b border-border-muted pl-0 pr-spacing-md py-spacing-sm bg-bg-default">
            <div className="flex items-center gap-spacing-sm">
              <div className="flex-1">
                <Input
                  type="text"
                  placeholder="Search"
                  value={searchQuery}
                  startIcon={<IoSearchOutline className="text-text-secondary" aria-hidden="true" />}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    setSearchQuery(event.target.value)
                  }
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

          <div className="flex-1 min-h-0 overflow-y-auto">
            {/* Installed Agents Section */}
            <div className="pl-0 pr-spacing-md py-spacing-md">
              <h3 className="text-body-sm text-text-primary mb-spacing-sm">Installed Agent</h3>
              <div className="space-y-spacing-sm">
                {agentsLoading ? (
                  <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
                    Loading marketplace agents...
                  </div>
                ) : agentsError ? (
                  <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
                    {agentsError}
                  </div>
                ) : installedAgents.length === 0 ? (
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
                {agentsLoading ? (
                  <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
                    Loading marketplace agents...
                  </div>
                ) : agentsError ? (
                  <div className="rounded-md border border-border-default bg-bg-elevated p-spacing-md text-body-sm text-text-secondary">
                    {agentsError}
                  </div>
                ) : recommendedAgents.length === 0 ? (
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
        <div className="flex-1 min-h-0 overflow-hidden">
          {selectedAgent && selectedDetails ? (
            <MarketplaceDetailsPanel
              agent={selectedAgent}
              details={selectedDetails}
              similarAgents={selectedSimilarAgents}
              activeTab={activeDetailTab}
              onTabChange={setActiveDetailTab}
              onInstall={() => handleInstall(selectedAgent.id)}
              onUninstall={() => handleUninstall(selectedAgent.id)}
              isLoading={agentsLoading}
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
