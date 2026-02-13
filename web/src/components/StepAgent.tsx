import { Button, IconButton } from '@reinvention-ai/canvas-core';
import { useEffect, useMemo, useState, type FC, type KeyboardEvent } from 'react';
import { HiOutlineChartBar } from 'react-icons/hi';
import { IoArrowBackOutline, IoCheckmarkCircle, IoEyeOutline, IoStar } from 'react-icons/io5';

import type { StrategyFlowStep } from '../utils/journeyFlowTypes';

interface StepAgentProps {
  /** Step data from strategy flow (contains agent when assigned). */
  step?: StrategyFlowStep | null;
}

type AgentTab = 'profile' | 'configure';
type PerformanceStat = {
  label: string;
  value: string;
};
type ConfigureItem = {
  title: string;
  description: string;
  options: string[];
};
type AgentViewModel = {
  name: string;
  description: string;
  badge: string;
  ratingDisplay: number;
  about: string;
  capabilities: string[];
  price?: string;
  useCases: string[];
  performanceStats: PerformanceStat[];
  integrations: string[];
  configureInputs: ConfigureItem[];
  configureOutputs: ConfigureItem[];
};

const getString = (value: unknown) =>
  typeof value === 'string' && value.trim().length > 0 ? value : undefined;
const getStringArray = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
const getPerformanceStats = (value: unknown): PerformanceStat[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return undefined;
      const record = entry as Record<string, unknown>;
      const label = getString(record.label);
      const data = getString(record.value);
      if (!label || !data) return undefined;
      return { label, value: data };
    })
    .filter((entry): entry is PerformanceStat => Boolean(entry));
};
const getConfigureItems = (value: unknown): ConfigureItem[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return undefined;
      const record = entry as Record<string, unknown>;
      const title = getString(record.title) ?? getString(record.label);
      const description = getString(record.description) ?? getString(record.subtitle);
      const options = getStringArray(record.options ?? record.values);
      if (!title || !description || options.length === 0) return undefined;
      return { title, description, options };
    })
    .filter((entry): entry is ConfigureItem => Boolean(entry));
};

const buildAgentViewModel = (agentMeta: Record<string, unknown>): AgentViewModel => {
  const name = getString(agentMeta.name) ?? 'Agent';
  const description =
    getString(agentMeta.description) ??
    'Market Intelligence Agent provides comprehensive market analysis and insights to help you make informed decisions.';
  const badge = getString(agentMeta.category) ?? getString(agentMeta.type) ?? 'Strategy';
  const ratingValue =
    typeof agentMeta.rating === 'number'
      ? agentMeta.rating
      : typeof agentMeta.score === 'number'
        ? agentMeta.score
        : undefined;
  const ratingDisplay = ratingValue ?? 4.9;
  const about =
    getString(agentMeta.about) ??
    'The Market Intelligence Agent continuously analyzes market data to uncover trends, competitor movements, and customer signals. It helps teams make data-backed strategic decisions faster by turning raw market information into clear, actionable insights.';
  const capabilities = getStringArray(agentMeta.capabilities);
  const useCases = getStringArray(agentMeta.useCases);
  const integrations = getStringArray(agentMeta.integrations);
  const performanceStats = getPerformanceStats(agentMeta.performanceStats);
  const configureInputs = getConfigureItems(agentMeta.configureInputs ?? agentMeta.inputs);
  const configureOutputs = getConfigureItems(agentMeta.configureOutputs ?? agentMeta.outputs);
  const price = getString(agentMeta.price) ?? getString(agentMeta.cost) ?? '$29';

  return {
    name,
    description,
    badge,
    ratingDisplay,
    about,
    capabilities: capabilities.length > 0 ? capabilities : ['Market Analysis', 'Trend Detection'],
    price,
    useCases:
      useCases.length > 0
        ? useCases
        : [
            'Strategic market entry analysis',
            'Competitor monitoring',
            'Industry trend identification',
          ],
    performanceStats:
      performanceStats.length > 0
        ? performanceStats
        : [
            { label: 'Accuracy', value: '94%' },
            { label: 'Speed', value: '2s' },
            { label: 'Reliability', value: '99.5%' },
          ],
    integrations: integrations.length > 0 ? integrations : ['Bloomberg', 'Reuters', 'LinkedIn'],
    configureInputs:
      configureInputs.length > 0
        ? configureInputs
        : [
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
    configureOutputs:
      configureOutputs.length > 0
        ? configureOutputs
        : [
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
  };
};

const EmptyState: FC<{ message: string }> = ({ message }) => (
  <div className="text-text-secondary text-body-sm">{message}</div>
);

const AgentChip: FC<{ label: string }> = ({ label }) => (
  <span className="rounded-full border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper text-text-secondary">
    {label}
  </span>
);

const AgentRating: FC<{ value: number }> = ({ value }) => (
  <span className="flex items-center gap-spacing-xs text-helper text-text-secondary">
    <IoStar className="h-spacing-md w-spacing-md text-accent-gold" aria-hidden="true" />
    {value.toFixed(1)}
  </span>
);

const AgentIcon: FC = () => (
  <div className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-md border border-border-default bg-bg-muted text-text-secondary sm:h-spacing-xxl sm:w-spacing-xxl">
    <HiOutlineChartBar className="h-spacing-lg w-spacing-lg" aria-hidden="true" />
  </div>
);

const AgentCard: FC<{ model: AgentViewModel; onOpen: () => void; isSelected: boolean }> = ({
  model,
  onOpen,
  isSelected,
}) => {
  const handleCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <div
      className={`relative rounded-md border bg-bg-elevated px-spacing-md py-spacing-md shadow-sm sm:px-spacing-md ${
        isSelected ? 'border-border-focus' : 'border-border-default'
      }`}
      role="button"
      tabIndex={0}
      aria-label={`Open ${model.name} details`}
      onClick={onOpen}
      onKeyDown={handleCardKeyDown}
    >
      {isSelected && (
        <div className="pointer-events-none absolute right-0 top-0 flex h-spacing-xl w-spacing-xl items-center justify-center text-text-primary">
          <IoCheckmarkCircle
            className="h-spacing-lg w-spacing-lg text-accent-teal"
            aria-hidden="true"
          />
        </div>
      )}
      <div className="flex flex-col gap-spacing-md sm:flex-row sm:items-start">
        <AgentIcon />
        <div className="min-w-0 w-full flex-1 text-left">
          <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-start sm:justify-between sm:gap-spacing-md">
            <div className="min-w-0 text-left">
              <p className="text-body-md font-semibold text-text-primary">{model.name}</p>
              <p className="mt-spacing-xs truncate text-body-sm text-text-secondary">
                {model.description}
              </p>
            </div>
            <div className="flex h-spacing-xl w-spacing-xl items-center justify-center self-center rounded-md border border-border-default bg-bg-muted text-text-secondary sm:h-spacing-xxl sm:w-spacing-xxl">
              <IconButton
                icon={IoEyeOutline}
                aria-label="Open details"
                size="sm"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen();
                }}
                className="flex h-spacing-md w-spacing-md items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
              />
            </div>
          </div>
          <div className="mt-spacing-md flex flex-wrap items-center gap-spacing-sm">
            <AgentChip label={model.badge} />
            <AgentRating value={model.ratingDisplay} />
          </div>
        </div>
      </div>
    </div>
  );
};

const AgentDetailsHeader: FC<{ onClose: () => void; onUse: () => void }> = ({ onClose, onUse }) => (
  <div className="border-b border-border-muted px-spacing-md py-spacing-md sm:px-spacing-md">
    <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-spacing-sm">
        <IconButton
          icon={IoArrowBackOutline}
          aria-label="Back to agent card"
          size="sm"
          onClick={onClose}
          className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
        />
        <div>
          <p className="text-h3 font-semibold text-text-primary text-left">Mapped Agent Details</p>
          <p className="text-body-sm text-text-secondary text-left">Define the next action</p>
        </div>
      </div>
      <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center">
        <Button variant="outlined" size="sm" className="w-full sm:w-auto" disabled>
          Explore Agentspace
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="w-full sm:w-auto !rounded-sm"
          onClick={onUse}
        >
          Use This Agent
        </Button>
      </div>
    </div>
  </div>
);

const AgentSummaryCard: FC<{ model: AgentViewModel }> = ({ model }) => (
  <div className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-md">
    <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-spacing-sm">
        <AgentIcon />
        <div className="min-w-0">
          <p className="text-body-md font-semibold text-text-primary">{model.name}</p>
          <div className="mt-spacing-xs flex flex-wrap items-center gap-spacing-sm">
            <AgentChip label={model.badge} />
            <AgentRating value={model.ratingDisplay} />
          </div>
        </div>
      </div>
      {model.price && (
        <div className="text-center rounded-md border border-border-default p-spacing-sm">
          <p className="text-body-md font-semibold text-text-primary">{model.price}</p>
          <p className="text-body-sm text-text-secondary">Per Month</p>
        </div>
      )}
    </div>
  </div>
);

const AgentTabs: FC<{ activeTab: AgentTab; onChange: (tab: AgentTab) => void }> = ({
  activeTab,
  onChange,
}) => (
  <div
    className="flex gap-spacing-md border-b border-border-muted"
    role="tablist"
    aria-label="Agent details tabs"
  >
    <button
      type="button"
      onClick={() => onChange('profile')}
      id={AGENT_PROFILE_TAB_ID}
      role="tab"
      aria-selected={activeTab === 'profile'}
      aria-controls={AGENT_PROFILE_PANEL_ID}
      tabIndex={activeTab === 'profile' ? 0 : -1}
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === 'profile'
          ? 'border-b border-border-focus text-text-primary'
          : 'text-text-secondary'
      }`}
    >
      Profile
    </button>
    <button
      type="button"
      onClick={() => onChange('configure')}
      id={AGENT_CONFIGURE_TAB_ID}
      role="tab"
      aria-selected={activeTab === 'configure'}
      aria-controls={AGENT_CONFIGURE_PANEL_ID}
      tabIndex={activeTab === 'configure' ? 0 : -1}
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === 'configure'
          ? 'border-b border-border-focus text-text-primary'
          : 'text-text-secondary'
      }`}
    >
      Configure
    </button>
  </div>
);

const AGENT_PROFILE_TAB_ID = 'agent-tab-profile';
const AGENT_CONFIGURE_TAB_ID = 'agent-tab-configure';
const AGENT_PROFILE_PANEL_ID = 'agent-panel-profile';
const AGENT_CONFIGURE_PANEL_ID = 'agent-panel-configure';

const AgentProfileTab: FC<{ model: AgentViewModel }> = ({ model }) => (
  <div className="mt-spacing-md space-y-spacing-md text-left">
    <div>
      <p className="text-body-sm text-text-caption">About</p>
      <p className="mt-spacing-xs text-text-primary text-body-sm">{model.about}</p>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Capabilities</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {model.capabilities.map((capability) => (
          <AgentChip key={capability} label={capability} />
        ))}
      </div>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Use Cases</p>
      <ul className="mt-spacing-xs list-disc pl-spacing-md text-body-sm text-text-secondary">
        {model.useCases.map((useCase) => (
          <li key={useCase}>{useCase}</li>
        ))}
      </ul>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Performance</p>
      <div className="mt-spacing-xs grid gap-spacing-sm sm:grid-cols-5">
        {model.performanceStats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-sm text-center"
          >
            <p className="text-body-md font-medium text-text-primary">{stat.value}</p>
            <p className="text-helper text-text-secondary">{stat.label}</p>
          </div>
        ))}
      </div>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Integrations</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {model.integrations.map((integration) => (
          <AgentChip key={integration} label={integration} />
        ))}
      </div>
    </div>
  </div>
);

const AgentConfigureTab: FC<{ model: AgentViewModel }> = ({ model }) => {
  const [activeSection, setActiveSection] = useState<'inputs' | 'outputs'>('inputs');
  const items = activeSection === 'inputs' ? model.configureInputs : model.configureOutputs;

  return (
    <div className="mt-spacing-md space-y-spacing-md text-left">
      <div className="inline-flex rounded-md border border-border-default bg-bg-elevated p-spacing-xs">
        <button
          type="button"
          onClick={() => setActiveSection('inputs')}
          className={`px-spacing-sm py-spacing-xs text-body-sm font-medium ${
            activeSection === 'inputs'
              ? 'rounded-sm bg-text-primary text-text-inverse'
              : 'text-text-secondary'
          }`}
        >
          Inputs
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('outputs')}
          className={`px-spacing-sm py-spacing-xs text-body-sm font-medium ${
            activeSection === 'outputs'
              ? 'rounded-sm bg-text-primary text-text-inverse'
              : 'text-text-secondary'
          }`}
        >
          Outputs
        </button>
      </div>
      <div className="rounded-md border border-border-muted">
        {items.map((item, index) => (
          <div
            key={`${item.title}-${index}`}
            className={`flex flex-col gap-spacing-sm border-b border-border-muted px-spacing-md py-spacing-sm sm:flex-row sm:items-center sm:justify-between ${
              index === items.length - 1 ? 'border-b-0' : ''
            }`}
          >
            <div>
              <p className="text-body-sm font-semibold text-text-primary">{item.title}</p>
              <p className="text-helper text-text-secondary">{item.description}</p>
            </div>
            <div className="flex flex-wrap gap-spacing-sm">
              {item.options.map((option, optionIndex) => (
                <AgentChip key={`${item.title}-${option}-${optionIndex}`} label={option} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const AgentDetails: FC<{
  model: AgentViewModel;
  activeTab: AgentTab;
  onClose: () => void;
  onTabChange: (tab: AgentTab) => void;
  onUse: () => void;
}> = ({ model, activeTab, onClose, onTabChange, onUse }) => (
  <div className="rounded-md border border-border-default bg-bg-elevated shadow-sm">
    <AgentDetailsHeader onClose={onClose} onUse={onUse} />
    <div className="px-spacing-md py-spacing-md sm:px-spacing-md">
      <AgentSummaryCard model={model} />
      <div className="mt-spacing-md">
        <AgentTabs activeTab={activeTab} onChange={onTabChange} />
        {activeTab === 'profile' ? (
          <div role="tabpanel" id={AGENT_PROFILE_PANEL_ID} aria-labelledby={AGENT_PROFILE_TAB_ID}>
            <AgentProfileTab model={model} />
          </div>
        ) : (
          <div
            role="tabpanel"
            id={AGENT_CONFIGURE_PANEL_ID}
            aria-labelledby={AGENT_CONFIGURE_TAB_ID}
          >
            <AgentConfigureTab model={model} />
          </div>
        )}
      </div>
    </div>
  </div>
);

type AgentTab = 'profile' | 'configure';
type PerformanceStat = {
  label: string;
  value: string;
};
type ConfigureItem = {
  title: string;
  description: string;
  options: string[];
};
type AgentViewModel = {
  name: string;
  description: string;
  badge: string;
  ratingDisplay: number;
  about: string;
  capabilities: string[];
  price?: string;
  useCases: string[];
  performanceStats: PerformanceStat[];
  integrations: string[];
  configureInputs: ConfigureItem[];
  configureOutputs: ConfigureItem[];
};

const getString = (value: unknown) =>
  typeof value === 'string' && value.trim().length > 0 ? value : undefined;
const getStringArray = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
const getPerformanceStats = (value: unknown): PerformanceStat[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return undefined;
      const record = entry as Record<string, unknown>;
      const label = getString(record.label);
      const data = getString(record.value);
      if (!label || !data) return undefined;
      return { label, value: data };
    })
    .filter((entry): entry is PerformanceStat => Boolean(entry));
};
const getConfigureItems = (value: unknown): ConfigureItem[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return undefined;
      const record = entry as Record<string, unknown>;
      const title = getString(record.title) ?? getString(record.label);
      const description = getString(record.description) ?? getString(record.subtitle);
      const options = getStringArray(record.options ?? record.values);
      if (!title || !description || options.length === 0) return undefined;
      return { title, description, options };
    })
    .filter((entry): entry is ConfigureItem => Boolean(entry));
};

const buildAgentViewModel = (agentMeta: Record<string, unknown>): AgentViewModel => {
  const name = getString(agentMeta.name) ?? 'Agent';
  const description =
    getString(agentMeta.description) ??
    'Market Intelligence Agent provides comprehensive market analysis and insights to help you make informed decisions.';
  const badge = getString(agentMeta.category) ?? getString(agentMeta.type) ?? 'Strategy';
  const ratingValue =
    typeof agentMeta.rating === 'number'
      ? agentMeta.rating
      : typeof agentMeta.score === 'number'
        ? agentMeta.score
        : undefined;
  const ratingDisplay = ratingValue ?? 4.9;
  const about =
    getString(agentMeta.about) ??
    'The Market Intelligence Agent continuously analyzes market data to uncover trends, competitor movements, and customer signals. It helps teams make data-backed strategic decisions faster by turning raw market information into clear, actionable insights.';
  const capabilities = getStringArray(agentMeta.capabilities);
  const useCases = getStringArray(agentMeta.useCases);
  const integrations = getStringArray(agentMeta.integrations);
  const performanceStats = getPerformanceStats(agentMeta.performanceStats);
  const configureInputs = getConfigureItems(agentMeta.configureInputs ?? agentMeta.inputs);
  const configureOutputs = getConfigureItems(agentMeta.configureOutputs ?? agentMeta.outputs);
  const price = getString(agentMeta.price) ?? getString(agentMeta.cost) ?? '$29';

  return {
    name,
    description,
    badge,
    ratingDisplay,
    about,
    capabilities: capabilities.length > 0 ? capabilities : ['Market Analysis', 'Trend Detection'],
    price,
    useCases:
      useCases.length > 0
        ? useCases
        : [
            'Strategic market entry analysis',
            'Competitor monitoring',
            'Industry trend identification',
          ],
    performanceStats:
      performanceStats.length > 0
        ? performanceStats
        : [
            { label: 'Accuracy', value: '94%' },
            { label: 'Speed', value: '2s' },
            { label: 'Reliability', value: '99.5%' },
          ],
    integrations: integrations.length > 0 ? integrations : ['Bloomberg', 'Reuters', 'LinkedIn'],
    configureInputs:
      configureInputs.length > 0
        ? configureInputs
        : [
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
    configureOutputs:
      configureOutputs.length > 0
        ? configureOutputs
        : [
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
  };
};

const EmptyState: FC<{ message: string }> = ({ message }) => (
  <div className="text-text-secondary text-body-sm">{message}</div>
);

const AgentChip: FC<{ label: string }> = ({ label }) => (
  <span className="rounded-full border border-border-default bg-bg-muted px-spacing-sm py-spacing-xs text-helper text-text-secondary">
    {label}
  </span>
);

const AgentRating: FC<{ value: number }> = ({ value }) => (
  <span className="flex items-center gap-spacing-xs text-helper text-text-secondary">
    <IoStar className="h-spacing-md w-spacing-md text-accent-gold" aria-hidden="true" />
    {value.toFixed(1)}
  </span>
);

const AgentIcon: FC = () => (
  <div className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-md border border-border-default bg-bg-muted text-text-secondary sm:h-spacing-xxl sm:w-spacing-xxl">
    <HiOutlineChartBar className="h-spacing-lg w-spacing-lg" aria-hidden="true" />
  </div>
);

const AgentCard: FC<{ model: AgentViewModel; onOpen: () => void; isSelected: boolean }> = ({
  model,
  onOpen,
  isSelected,
}) => {
  const handleCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <div
      className={`relative rounded-md border bg-bg-elevated px-spacing-md py-spacing-md shadow-sm sm:px-spacing-md ${
        isSelected ? 'border-border-focus' : 'border-border-default'
      }`}
      role="button"
      tabIndex={0}
      aria-label={`Open ${model.name} details`}
      onClick={onOpen}
      onKeyDown={handleCardKeyDown}
    >
      {isSelected && (
        <div className="pointer-events-none absolute right-0 top-0 flex h-spacing-xl w-spacing-xl items-center justify-center text-text-primary">
          <IoCheckmarkCircle
            className="h-spacing-lg w-spacing-lg text-accent-teal"
            aria-hidden="true"
          />
        </div>
      )}
      <div className="flex flex-col gap-spacing-md sm:flex-row sm:items-start">
        <AgentIcon />
        <div className="min-w-0 w-full flex-1 text-left">
          <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-start sm:justify-between sm:gap-spacing-md">
            <div className="min-w-0 text-left">
              <p className="text-body-md font-semibold text-text-primary">{model.name}</p>
              <p className="mt-spacing-xs truncate text-body-sm text-text-secondary">
                {model.description}
              </p>
            </div>
            <div className="flex h-spacing-xl w-spacing-xl items-center justify-center self-center rounded-md border border-border-default bg-bg-muted text-text-secondary sm:h-spacing-xxl sm:w-spacing-xxl">
              <IconButton
                icon={IoEyeOutline}
                aria-label="Open details"
                size="sm"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen();
                }}
                className="flex h-spacing-md w-spacing-md items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
              />
            </div>
          </div>
          <div className="mt-spacing-md flex flex-wrap items-center gap-spacing-sm">
            <AgentChip label={model.badge} />
            <AgentRating value={model.ratingDisplay} />
          </div>
        </div>
      </div>
    </div>
  );
};

const AgentDetailsHeader: FC<{ onClose: () => void; onUse: () => void }> = ({ onClose, onUse }) => (
  <div className="border-b border-border-muted px-spacing-md py-spacing-md sm:px-spacing-md">
    <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-spacing-sm">
        <IconButton
          icon={IoArrowBackOutline}
          aria-label="Back to agent card"
          size="sm"
          onClick={onClose}
          className="flex h-spacing-xxl w-spacing-xxl items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-hover"
        />
        <div>
          <p className="text-h3 font-semibold text-text-primary text-left">Mapped Agent Details</p>
          <p className="text-body-sm text-text-secondary text-left">Define the next action</p>
        </div>
      </div>
      <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center">
        <Button variant="outlined" size="sm" className="w-full sm:w-auto" disabled>
          Explore Agentspace
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="w-full sm:w-auto !rounded-sm"
          onClick={onUse}
        >
          Use This Agent
        </Button>
      </div>
    </div>
  </div>
);

const AgentSummaryCard: FC<{ model: AgentViewModel }> = ({ model }) => (
  <div className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-md">
    <div className="flex flex-col gap-spacing-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-spacing-sm">
        <AgentIcon />
        <div className="min-w-0">
          <p className="text-body-md font-semibold text-text-primary">{model.name}</p>
          <div className="mt-spacing-xs flex flex-wrap items-center gap-spacing-sm">
            <AgentChip label={model.badge} />
            <AgentRating value={model.ratingDisplay} />
          </div>
        </div>
      </div>
      {model.price && (
        <div className="text-center rounded-md border border-border-default p-spacing-sm">
          <p className="text-body-md font-semibold text-text-primary">{model.price}</p>
          <p className="text-body-sm text-text-secondary">Per Month</p>
        </div>
      )}
    </div>
  </div>
);

const AgentTabs: FC<{ activeTab: AgentTab; onChange: (tab: AgentTab) => void }> = ({
  activeTab,
  onChange,
}) => (
  <div
    className="flex gap-spacing-md border-b border-border-muted"
    role="tablist"
    aria-label="Agent details tabs"
  >
    <button
      type="button"
      onClick={() => onChange('profile')}
      id={AGENT_PROFILE_TAB_ID}
      role="tab"
      aria-selected={activeTab === 'profile'}
      aria-controls={AGENT_PROFILE_PANEL_ID}
      tabIndex={activeTab === 'profile' ? 0 : -1}
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === 'profile'
          ? 'border-b border-border-focus text-text-primary'
          : 'text-text-secondary'
      }`}
    >
      Profile
    </button>
    <button
      type="button"
      onClick={() => onChange('configure')}
      id={AGENT_CONFIGURE_TAB_ID}
      role="tab"
      aria-selected={activeTab === 'configure'}
      aria-controls={AGENT_CONFIGURE_PANEL_ID}
      tabIndex={activeTab === 'configure' ? 0 : -1}
      className={`pb-spacing-xs text-body-sm font-medium ${
        activeTab === 'configure'
          ? 'border-b border-border-focus text-text-primary'
          : 'text-text-secondary'
      }`}
    >
      Configure
    </button>
  </div>
);

const AGENT_PROFILE_TAB_ID = 'agent-tab-profile';
const AGENT_CONFIGURE_TAB_ID = 'agent-tab-configure';
const AGENT_PROFILE_PANEL_ID = 'agent-panel-profile';
const AGENT_CONFIGURE_PANEL_ID = 'agent-panel-configure';

const AgentProfileTab: FC<{ model: AgentViewModel }> = ({ model }) => (
  <div className="mt-spacing-md space-y-spacing-md text-left">
    <div>
      <p className="text-body-sm text-text-caption">About</p>
      <p className="mt-spacing-xs text-text-primary text-body-sm">{model.about}</p>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Capabilities</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {model.capabilities.map((capability) => (
          <AgentChip key={capability} label={capability} />
        ))}
      </div>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Use Cases</p>
      <ul className="mt-spacing-xs list-disc pl-spacing-md text-body-sm text-text-secondary">
        {model.useCases.map((useCase) => (
          <li key={useCase}>{useCase}</li>
        ))}
      </ul>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Performance</p>
      <div className="mt-spacing-xs grid gap-spacing-sm sm:grid-cols-5">
        {model.performanceStats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-md border border-border-default bg-bg-elevated px-spacing-md py-spacing-sm text-center"
          >
            <p className="text-body-md font-medium text-text-primary">{stat.value}</p>
            <p className="text-helper text-text-secondary">{stat.label}</p>
          </div>
        ))}
      </div>
    </div>
    <div>
      <p className="text-body-sm text-text-caption">Integrations</p>
      <div className="mt-spacing-xs flex flex-wrap gap-spacing-sm">
        {model.integrations.map((integration) => (
          <AgentChip key={integration} label={integration} />
        ))}
      </div>
    </div>
  </div>
);

const AgentConfigureTab: FC<{ model: AgentViewModel }> = ({ model }) => {
  const [activeSection, setActiveSection] = useState<'inputs' | 'outputs'>('inputs');
  const items = activeSection === 'inputs' ? model.configureInputs : model.configureOutputs;

  return (
    <div className="mt-spacing-md space-y-spacing-md text-left">
      <div className="inline-flex rounded-md border border-border-default bg-bg-elevated p-spacing-xs">
        <button
          type="button"
          onClick={() => setActiveSection('inputs')}
          className={`px-spacing-sm py-spacing-xs text-body-sm font-medium ${
            activeSection === 'inputs'
              ? 'rounded-sm bg-text-primary text-text-inverse'
              : 'text-text-secondary'
          }`}
        >
          Inputs
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('outputs')}
          className={`px-spacing-sm py-spacing-xs text-body-sm font-medium ${
            activeSection === 'outputs'
              ? 'rounded-sm bg-text-primary text-text-inverse'
              : 'text-text-secondary'
          }`}
        >
          Outputs
        </button>
      </div>
      <div className="rounded-md border border-border-muted">
        {items.map((item, index) => (
          <div
            key={`${item.title}-${index}`}
            className={`flex flex-col gap-spacing-sm border-b border-border-muted px-spacing-md py-spacing-sm sm:flex-row sm:items-center sm:justify-between ${
              index === items.length - 1 ? 'border-b-0' : ''
            }`}
          >
            <div>
              <p className="text-body-sm font-semibold text-text-primary">{item.title}</p>
              <p className="text-helper text-text-secondary">{item.description}</p>
            </div>
            <div className="flex flex-wrap gap-spacing-sm">
              {item.options.map((option, optionIndex) => (
                <AgentChip key={`${item.title}-${option}-${optionIndex}`} label={option} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const AgentDetails: FC<{
  model: AgentViewModel;
  activeTab: AgentTab;
  onClose: () => void;
  onTabChange: (tab: AgentTab) => void;
  onUse: () => void;
}> = ({ model, activeTab, onClose, onTabChange, onUse }) => (
  <div className="rounded-md border border-border-default bg-bg-elevated shadow-sm">
    <AgentDetailsHeader onClose={onClose} onUse={onUse} />
    <div className="px-spacing-md py-spacing-md sm:px-spacing-md">
      <AgentSummaryCard model={model} />
      <div className="mt-spacing-md">
        <AgentTabs activeTab={activeTab} onChange={onTabChange} />
        {activeTab === 'profile' ? (
          <div role="tabpanel" id={AGENT_PROFILE_PANEL_ID} aria-labelledby={AGENT_PROFILE_TAB_ID}>
            <AgentProfileTab model={model} />
          </div>
        ) : (
          <div
            role="tabpanel"
            id={AGENT_CONFIGURE_PANEL_ID}
            aria-labelledby={AGENT_CONFIGURE_TAB_ID}
          >
            <AgentConfigureTab model={model} />
          </div>
        )}
      </div>
    </div>
  </div>
);

const StepAgent: FC<StepAgentProps> = ({ step }) => {
  const agent = step?.agent;
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AgentTab>('profile');
  const [selectedStepIds, setSelectedStepIds] = useState<Record<string, boolean>>({});
  const stepId = step?.id;
  const isSelected = Boolean(stepId && selectedStepIds[stepId]);

  useEffect(() => {
    setIsDetailOpen(false);
    setActiveTab('profile');
  }, [stepId]);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AgentTab>('profile');
  const [selectedStepIds, setSelectedStepIds] = useState<Record<string, boolean>>({});
  const stepId = step?.id;
  const isSelected = Boolean(stepId && selectedStepIds[stepId]);

  useEffect(() => {
    setIsDetailOpen(false);
    setActiveTab('profile');
  }, [stepId]);

  if (!step) {
    return <EmptyState message="Select a step to view agent details." />;
    return <EmptyState message="Select a step to view agent details." />;
  }

  if (!agent) {
    return <EmptyState message="No agent assigned to this step." />;
    return <EmptyState message="No agent assigned to this step." />;
  }

  const model = useMemo(() => buildAgentViewModel(agent as Record<string, unknown>), [agent]);

  if (isDetailOpen) {
    return (
      <AgentDetails
        model={model}
        activeTab={activeTab}
        onClose={() => setIsDetailOpen(false)}
        onTabChange={setActiveTab}
        onUse={() => {
          if (stepId) {
            setSelectedStepIds((prev) => ({ ...prev, [stepId]: true }));
          }
          setIsDetailOpen(false);
        }}
      />
    );
  }

  return <AgentCard model={model} onOpen={() => setIsDetailOpen(true)} isSelected={isSelected} />;
  const model = useMemo(() => buildAgentViewModel(agent as Record<string, unknown>), [agent]);

  if (isDetailOpen) {
    return (
      <AgentDetails
        model={model}
        activeTab={activeTab}
        onClose={() => setIsDetailOpen(false)}
        onTabChange={setActiveTab}
        onUse={() => {
          if (stepId) {
            setSelectedStepIds((prev) => ({ ...prev, [stepId]: true }));
          }
          setIsDetailOpen(false);
        }}
      />
    );
  }

  return <AgentCard model={model} onOpen={() => setIsDetailOpen(true)} isSelected={isSelected} />;
};

export default StepAgent;