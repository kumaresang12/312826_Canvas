import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@riai/canvas-ui', () => ({
  Input: ({
    label,
    value,
    onChange,
    placeholder,
    hint,
    'aria-label': ariaLabel,
  }: {
    label?: string;
    value?: string;
    onChange?: (v: string) => void;
    placeholder?: string;
    hint?: string;
    'aria-label'?: string;
  }) => (
    <label>
      {label}
      <input
        aria-label={ariaLabel ?? label}
        placeholder={placeholder}
        value={value ?? ''}
        onChange={(e) => onChange?.(e.target.value)}
      />
      {hint ? <span>{hint}</span> : null}
    </label>
  ),
  TextField: ({
    children,
    'aria-label': ariaLabel,
    id,
  }: {
    children?: React.ReactNode;
    'aria-label'?: string;
    id?: string;
  }) => (
    <div aria-label={ariaLabel} id={id}>
      {children}
    </div>
  ),
  Select: ({
    label,
    placeholder,
    selectedKey,
    onSelectionChange,
    hint,
    'aria-label': ariaLabel,
    items,
    children,
  }: {
    label?: string;
    placeholder?: string;
    selectedKey?: string | number | null;
    onSelectionChange?: (key: string | number | null) => void;
    hint?: string;
    'aria-label'?: string;
    items?: { id: string | number; label?: string }[];
    children?: (item: { id: string | number; label?: string }) => React.ReactNode;
  }) => (
    <label>
      {label}
      <select
        aria-label={ariaLabel ?? label}
        value={selectedKey == null ? '' : String(selectedKey)}
        onChange={(e) => onSelectionChange?.(e.target.value === '' ? null : e.target.value)}
      >
        <option value="">{placeholder}</option>
        {(items ?? []).map((item) => (
          <React.Fragment key={String(item.id)}>{children?.(item)}</React.Fragment>
        ))}
      </select>
      {hint ? <span>{hint}</span> : null}
    </label>
  ),
  SelectItem: ({ id, label }: { id: string | number; label?: string }) => (
    <option value={String(id)}>{label}</option>
  ),
  Button: ({
    children,
    onPress,
    isDisabled,
    'aria-label': ariaLabel,
    'data-testid': testId,
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
    isDisabled?: boolean;
    'aria-label'?: string;
    'data-testid'?: string;
  }) => (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onPress}
      aria-label={ariaLabel}
      data-testid={testId}
    >
      {children}
    </button>
  ),
  Badge: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
  ModalOverlay: ({
    children,
    isOpen,
    'data-testid': testId,
  }: {
    children?: React.ReactNode;
    isOpen?: boolean;
    'data-testid'?: string;
  }) => (isOpen ? <div data-testid={testId}>{children}</div> : null),
  Modal: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  ModalContent: ({
    title,
    description,
    children,
  }: {
    title?: string;
    description?: string;
    children?: React.ReactNode;
  }) => (
    <div>
      {title ? <h2>{title}</h2> : null}
      {description ? <p>{description}</p> : null}
      {children}
    </div>
  ),
  Toggle: ({
    label,
    hint,
    isSelected,
    onChange,
    'aria-label': ariaLabel,
  }: {
    label?: string;
    hint?: React.ReactNode;
    isSelected?: boolean;
    onChange?: (v: boolean) => void;
    'aria-label'?: string;
  }) => (
    <label>
      {label}
      <input
        type="checkbox"
        aria-label={ariaLabel ?? label}
        checked={Boolean(isSelected)}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      {hint ? <span>{hint}</span> : null}
    </label>
  ),
  HeroBackground: () => <div data-testid="hero-background" />,
  resolveIcon: (name: string) => <span data-testid={`icon-${name}`} />,
  img: (filename: string) => `/images/${filename}`,
}));

vi.mock('../api/promptHealth', () => ({
  fetchPromptHealth: vi.fn(async () => ({
    score: 8,
    score_label: '8/10',
    rating: 'Strong',
    flags: {
      clarity: true,
      boundaries: true,
      escalation: true,
      tone: true,
      audience: true,
    },
    effective_instructions: 'mocked',
  })),
}));

vi.mock('../api/ihModels', () => ({
  fetchIhModels: vi.fn(async () => [
    { id: 'bedrock-claude-haiku-4-5', label: 'Claude Haiku 4.5' },
    { id: 'bedrock-claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
  ]),
}));

vi.mock('../api/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/users')>();
  return {
    ...actual,
    fetchTenantUsers: vi.fn(async () => [
      {
        user_id: 'uid-maya',
        tenant_id: 'ten-1',
        given_name: 'Maya',
        family_name: 'Chen',
        email: 'maya@example.com',
      },
    ]),
  };
});

vi.mock('../api/knowledgeCollection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/knowledgeCollection')>();
  return {
    ...actual,
    uploadKnowledgeFiles: vi.fn(async ({ files }: { files: File[] }) => ({
      collection_id: 'EM-DS-1',
      upload_id: 'EM-KN-1',
      agent_id: 'agent-1',
      collection_status: 'Completed',
      bucket: 'riai-artifacts',
      files: files.map((file, index) => ({
        file_name: file.name,
        object_path: `agents/x/${file.name}`,
        size: file.size,
        content_type: file.type || 'application/octet-stream',
        file_id: `EM-KF-${index + 1}`,
        status: 'Draft',
        failure_reason: null,
      })),
      supportsCollectionApis: true,
      polled_status: {
        agent_id: 'agent-1',
        collection_id: 'EM-DS-1',
        collection_status: 'Completed',
        files: files.map((file, index) => ({
          file_id: `EM-KF-${index + 1}`,
          upload_id: 'EM-KN-1',
          file_name: file.name,
          status: 'completed',
          failure_reason: null,
        })),
      },
      status_error: null,
    })),
    getCollectionStatus: vi.fn(async () => ({
      agent_id: 'agent-1',
      collection_id: 'EM-DS-1',
      collection_status: 'Completed',
      files: [],
    })),
    deleteCollectionFile: vi.fn(async () => undefined),
  };
});

vi.mock('../api/createAgent', () => ({
  createAgent: vi.fn(async () => ({
    agent_id: 'server-agent-id',
    name: 'Support Copilot',
    status: 'NOT_PREPARED',
  })),
}));

vi.mock('../api/agentBuild', () => ({
  getEmConfig: vi.fn(async () => ({
    base_url: 'https://em',
    tenant_id: 't',
    classification_context: 'sop',
    language: 'en',
    similarity_percentage: 60,
    chunk_limit: 10,
    em_token_audience: 'em',
  })),
  buildAgent: vi.fn(async (payload: { agent_id?: string; name?: string }) => ({
    agent_id: payload.agent_id?.trim() || 'built-agent-id',
    status: 'CREATING',
  })),
  rebuildAgent: vi.fn(async () => ({ agent_id: 'server-agent-id' })),
  updateAgent: vi.fn(async () => ({ agent_id: 'server-agent-id', status: 'UPDATING' })),
  publishAgent: vi.fn(async () => ({ agent_id: 'server-agent-id', status: 'PUBLISHED' })),
  getAgentStatus: vi.fn(async () => ({
    agent_id: 'server-agent-id',
    status: 'PREPARED',
    deploy_url: 'https://example.test',
  })),
  pingAgentWarmup: vi.fn(async () => ({ ready: true })),
  streamBuildStatus: vi.fn(
    (
      _id: string,
      onEvent: (e: { type: string; deploy_url?: string }) => void,
      onDone: () => void,
    ) => {
      queueMicrotask(() => {
        onEvent({ type: 'ready', deploy_url: 'https://example.test' });
        onDone();
      });
      return { abort: vi.fn() };
    },
  ),
}));

import { AgentStudioPage } from './AgentStudioPage';
import { createAgent } from '../api/createAgent';
import { uploadKnowledgeFiles } from '../api/knowledgeCollection';
import {
  buildAgent,
  rebuildAgent,
  streamBuildStatus,
  updateAgent,
  pingAgentWarmup,
  publishAgent,
  getAgentStatus,
} from '../api/agentBuild';

function renderStudio(
  initialEntry:
    | string
    | { pathname: string; state?: { editAgentId?: string } } = '/home/agents/studio',
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AgentStudioPage />
    </MemoryRouter>,
  );
}

describe('AgentStudioPage', () => {
  it('renders two-column studio shell without a chat region', () => {
    renderStudio();
    expect(screen.getByTestId('agent-studio-shell')).toBeInTheDocument();
    expect(screen.getByTestId('agent-studio-body')).toBeInTheDocument();
    expect(screen.getByTestId('agent-studio-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('agent-studio-footer')).toBeInTheDocument();
    expect(screen.getByText(/agent configuration/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /connectors/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /agent settings/i })).toBeInTheDocument();
    expect(screen.getAllByTestId('studio-extend-badge')).toHaveLength(3);
    expect(screen.getAllByText(/^extend$/i).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/profile strength/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^previous$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^save draft$/i })).toBeInTheDocument();
    expect(screen.queryByTestId('agent-studio-chat')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^identity$/i })).toBeInTheDocument();
    expect(screen.getByText(/untitled agent/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-general-badge')).toBeInTheDocument();
    expect(screen.getByText(/^general$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^publish$/i })).toBeInTheDocument();
    expect(screen.getByText(/success metrics/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add metric/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add user/i })).toBeInTheDocument();
    expect(screen.getByText(/^agent pattern$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^test$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^publish$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^save draft$/i })).toBeDisabled();
    expect(screen.getByTestId('studio-header-save')).toBeDisabled();
  });

  it(
    'enables Continue after name and category are set, then advances',
    async () => {
    const user = userEvent.setup({ delay: null });
    renderStudio();

    const continueBtn = screen.getByRole('button', { name: /^continue$/i });
    expect(continueBtn).toBeDisabled();

    await user.type(screen.getByLabelText(/agent name/i), 'Support Copilot');
    await user.selectOptions(screen.getByLabelText(/categories/i), 'ams');

    expect(continueBtn).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /^save draft$/i })).not.toBeDisabled();
    await user.click(continueBtn);

    expect(screen.getByRole('heading', { name: /instructions/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/completed/i)).toBeInTheDocument();
    expect(screen.getByText(/10% complete/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/system prompt/i)).toBeInTheDocument();

    const continueOnInstructions = screen.getByRole('button', { name: /^continue$/i });
    expect(continueOnInstructions).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /use template/i }));
    await user.click(screen.getByRole('button', { name: /support agent/i }));

    expect(continueOnInstructions).not.toBeDisabled();
    await waitFor(() => {
      expect(screen.getByTestId('studio-prompt-health')).toBeInTheDocument();
    });
    expect(screen.getByText(/8\/10/i)).toBeInTheDocument();
    expect(screen.getByText(/^strong$/i)).toBeInTheDocument();
    await user.click(continueOnInstructions);

    expect(screen.getByRole('heading', { name: /^model$/i })).toBeInTheDocument();
    expect(screen.getByText(/20% complete/i)).toBeInTheDocument();
    expect(screen.getByText(/pick the brain/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/primary model/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/fallback model/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/context window/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/temperature/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/max tokens/i)).toBeInTheDocument();
    expect(screen.getByText(/0-0\.3 = precise/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/similarity threshold/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-similarity-value')).toHaveTextContent('0.55');
    expect(screen.getByLabelText(/retry policy/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/max attempts/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByLabelText(/primary model/i)).toHaveValue('bedrock-claude-haiku-4-5');
    });
    expect(screen.getByLabelText(/fallback model/i)).toHaveValue('bedrock-claude-sonnet-4-6');

    await user.selectOptions(screen.getByLabelText(/retry policy/i), 'custom');
    expect(screen.getByLabelText(/max attempts/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/max attempts/i)).toHaveValue('5');

    expect(screen.getByRole('button', { name: /^continue$/i })).not.toBeDisabled();
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    expect(screen.getByRole('heading', { name: /^connectors$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    expect(screen.getByRole('heading', { name: /^guardrails$/i })).toBeInTheDocument();
    expect(screen.getByText(/policies, approvals and escalation/i)).toBeInTheDocument();
    expect(screen.getByText(/^policies$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/search policies/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/filter policies by category/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-guardrail-policies')).toBeInTheDocument();
    expect(screen.getByTestId('studio-guardrail-select-all')).toBeInTheDocument();
    // Default category = Security → all Saraswati policies checked
    expect(screen.getByText(/Prompt Classifier/i)).toBeInTheDocument();
    expect(screen.getByText(/Document Policies - Classifier and Injection/i)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /select Prompt Classifier/i })).toBeChecked();
    expect(screen.getByText(/6 of 6 selected/i)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /select Prompt Classifier/i }));
    expect(screen.getByRole('checkbox', { name: /select Prompt Classifier/i })).not.toBeChecked();
    expect(screen.getByText(/5 of 6 selected/i)).toBeInTheDocument();

    await user.click(screen.getByTestId('studio-guardrail-details-prompt-classifier'));
    const modal = screen.getByTestId('studio-guardrail-details-modal');
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByText(/Policy ID · P-001 · Security/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/filter policies by category/i), 'privacy');
    expect(screen.getByTestId('studio-guardrail-policies-empty')).toBeInTheDocument();
    expect(screen.getByText(/0 of 0 selected/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/filter policies by category/i), 'security');
    expect(screen.getByText(/Prompt Classifier/i)).toBeInTheDocument();
    expect(screen.getByText(/5 of 6 selected/i)).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /^save draft$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^continue$/i })).toBeDisabled();
    const saveAgentBtn = screen.getByTestId('studio-save-agent');
    expect(saveAgentBtn).not.toBeDisabled();
    await user.click(saveAgentBtn);
    await waitFor(() => {
      expect(createAgent).toHaveBeenCalled();
    });
    expect(createAgent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Support Copilot',
        desc: expect.any(String),
        icon: expect.any(String),
        instruction: expect.any(String),
        instruction_template: expect.any(String),
        protocol: 'a2a',
        model: expect.any(String),
        kf_count: 0,
        tools: [],
        environment: 'dev',
      }),
    );
    const createPayload = vi.mocked(createAgent).mock.calls.at(-1)?.[0];
    expect(createPayload?.tone).toBeUndefined();
    expect(createPayload?.style).toBeUndefined();
    expect(createPayload?.catalog_config).toBeUndefined();
    expect(createPayload?.instruction).not.toContain('Response Style');
    expect(screen.getByRole('button', { name: /^continue$/i })).not.toBeDisabled();
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    expect(screen.getByRole('heading', { name: /^knowledge$/i })).toBeInTheDocument();
    expect(screen.getByText(/upload the documents/i)).toBeInTheDocument();
    expect(screen.getByText(/add knowledge from/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-skip-step')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^skip$/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /^continue$/i })).not.toBeDisabled();
    expect(screen.getByRole('tab', { name: /upload file/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByTestId('studio-knowledge-dropzone')).toBeInTheDocument();
    expect(screen.getByText(/^web search$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/web search/i)).toBeChecked();
    expect(screen.getByLabelText(/internet access/i)).toBeInTheDocument();
    expect(screen.getByText(/prioritizes trusted enterprise knowledge/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /^links$/i }));
    expect(screen.getByTestId('studio-knowledge-links')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-knowledge-dropzone')).not.toBeInTheDocument();
    expect(screen.getByText(/url configuration/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/website url/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /test url/i })).toBeInTheDocument();
    expect(screen.getByText(/crawl settings/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /single page/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText(/content selection/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/text content/i)).toBeChecked();
    expect(screen.getByText(/refresh & sync/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add knowledge source/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /advanced options/i }));
    expect(screen.getByLabelText(/chunk size/i)).toHaveValue('1000');
    expect(screen.getByLabelText(/chunk overlap/i)).toHaveValue('100');
    expect(screen.getByLabelText(/embedding model/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/language detection/i)).toBeChecked();
    expect(screen.getByLabelText(/ignore navigation/i)).toBeChecked();
    expect(screen.getByLabelText(/remove duplicate content/i)).toBeChecked();

    await user.click(screen.getByRole('tab', { name: /connectors & apis/i }));
    expect(screen.getByTestId('studio-knowledge-connectors')).toBeInTheDocument();
    expect(screen.getByLabelText(/connector category/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^connector$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/custom api endpoint/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add source/i })).toBeInTheDocument();
    expect(screen.queryByText(/^web search$/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^skip$/i }));
    expect(screen.getByRole('heading', { name: /^tools$/i })).toBeInTheDocument();
    expect(screen.queryByTestId('studio-skip-step')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    expect(screen.getByRole('heading', { name: /^skills$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    expect(screen.getByRole('heading', { name: /^agent settings$/i })).toBeInTheDocument();
    expect(
      screen.getByText(/configure operational settings that control how your agent/i),
    ).toBeInTheDocument();
    expect(screen.getByTestId('studio-agent-settings')).toBeInTheDocument();
    expect(screen.getByText(/reinvention\.ai marketplace/i)).toBeInTheDocument();
    expect(screen.getByText(/marketplace listing/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/listing name/i)).toHaveValue('Support Copilot');
    expect(screen.getByLabelText(/short tagline/i)).toBeInTheDocument();
    expect(screen.getByText(/^ai$/i)).toBeInTheDocument();
    expect(screen.getByText(/version & release/i)).toBeInTheDocument();
    expect(screen.getByText(/runtime configuration/i)).toBeInTheDocument();
    expect(screen.getByText(/reinvention\.ai \(managed\)/i)).toBeInTheDocument();
    expect(screen.getByText(/access & entitlements/i)).toBeInTheDocument();
    expect(screen.getByText(/memory & context/i)).toBeInTheDocument();
    expect(screen.getByText(/^telemetry$/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /version & release/i }));
    expect(screen.getByLabelText(/^version$/i)).toHaveValue('0.1.0');
    expect(screen.getByLabelText(/version control/i)).not.toBeChecked();
    await user.click(screen.getByLabelText(/version control/i));
    expect(screen.getByTestId('studio-version-history')).toBeInTheDocument();
    expect(screen.getByText(/^active$/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /runtime configuration/i }));
    expect(screen.getByLabelText(/request timeout/i)).toHaveValue('60');
    expect(screen.getByLabelText(/max session/i)).toHaveValue('30');

    await user.click(screen.getByRole('button', { name: /access & entitlements/i }));
    expect(screen.getByRole('button', { name: /anyone in marketplace/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: /specific users/i }));
    expect(screen.getByLabelText(/specific users/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /memory & context/i }));
    expect(screen.getByRole('radio', { name: /full context/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByLabelText(/max conversation turns/i)).toHaveValue('20');

    await user.click(screen.getByRole('button', { name: /^telemetry$/i }));
    expect(screen.getByLabelText(/enable agent telemetry/i)).not.toBeChecked();
    await user.click(screen.getByLabelText(/enable agent telemetry/i));
    expect(screen.getByLabelText(/invocation logs/i)).toBeChecked();
    expect(screen.getByLabelText(/telemetry routing destination/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-telemetry-payload')).toBeInTheDocument();
  },
    60_000,
  );

  it('disables Continue on Knowledge when upload fails; Skip still advances', async () => {
    vi.mocked(uploadKnowledgeFiles).mockRejectedValueOnce(new Error('Upload denied'));
    const user = userEvent.setup({ delay: null });
    renderStudio();

    await user.type(screen.getByLabelText(/agent name/i), 'Support Copilot');
    await user.selectOptions(screen.getByLabelText(/categories/i), 'ams');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    await user.click(screen.getByRole('button', { name: /use template/i }));
    await user.click(screen.getByRole('button', { name: /support agent/i }));
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/primary model/i)).toHaveValue('bedrock-claude-haiku-4-5');
    });
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // connectors
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // guardrails

    await user.click(screen.getByTestId('studio-save-agent'));
    await waitFor(() => {
      expect(createAgent).toHaveBeenCalled();
    });
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    expect(screen.getByRole('heading', { name: /^knowledge$/i })).toBeInTheDocument();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(['x'], 'bad.pdf', { type: 'application/pdf' }));

    expect(await screen.findByTestId('studio-knowledge-file-error')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^continue$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^skip$/i })).not.toBeDisabled();

    await user.click(screen.getByRole('button', { name: /^skip$/i }));
    expect(screen.getByRole('heading', { name: /^tools$/i })).toBeInTheDocument();
  }, 60_000);

  it('Save & Finish POSTs /build with agent_id then streams + warmup', async () => {
    const user = userEvent.setup({ delay: null });
    renderStudio();

    await user.type(screen.getByLabelText(/agent name/i), 'Support Copilot');
    await user.selectOptions(screen.getByLabelText(/categories/i), 'ams');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    await user.click(screen.getByRole('button', { name: /use template/i }));
    await user.click(screen.getByRole('button', { name: /support agent/i }));
    await user.click(screen.getByRole('button', { name: /^continue$/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/primary model/i)).toHaveValue('bedrock-claude-haiku-4-5');
    });
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // connectors
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // guardrails
    await user.click(screen.getByTestId('studio-save-agent'));
    await waitFor(() => expect(createAgent).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // knowledge
    await user.click(screen.getByRole('button', { name: /^skip$/i }));
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // tools
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // skills
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // agent settings

    expect(screen.getByRole('heading', { name: /review & handoff/i })).toBeInTheDocument();
    const finishBtn = screen.getByRole('button', { name: /save & finish/i });
    expect(finishBtn).not.toBeDisabled();
    await user.click(finishBtn);

    await waitFor(() => {
      expect(updateAgent).toHaveBeenCalled();
      expect(buildAgent).toHaveBeenCalledWith(
        expect.objectContaining({
          agent_id: 'server-agent-id',
          name: 'Support Copilot',
        }),
      );
      expect(streamBuildStatus).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(pingAgentWarmup).toHaveBeenCalled();
    });

    expect(await screen.findByTestId('studio-try-agent')).toBeInTheDocument();
    expect(screen.getByText(/try this agent/i)).toBeInTheDocument();
    expect(rebuildAgent).not.toHaveBeenCalled();

    // Header stays visible after Save & Finish (name + GENERAL + Test/Save/Publish)
    expect(screen.getByTestId('agent-studio-header')).toBeInTheDocument();
    expect(screen.getByTestId('studio-header-agent-title')).toHaveTextContent('Support Copilot');
    expect(screen.getByTestId('studio-general-badge')).toBeInTheDocument();
    expect(screen.getByTestId('studio-header-test')).not.toBeDisabled();
    expect(screen.getByTestId('studio-header-publish')).not.toBeDisabled();
    expect(screen.queryByTestId('agent-studio-footer')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /back to builder/i }));
    expect(screen.getByRole('heading', { name: /review & handoff/i })).toBeInTheDocument();
    expect(screen.getByTestId('studio-header-test')).not.toBeDisabled();
    expect(screen.getByTestId('studio-header-publish')).not.toBeDisabled();

    await user.click(screen.getByTestId('studio-header-test'));
    expect(await screen.findByTestId('studio-try-agent')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /back to builder/i }));

    await user.click(screen.getByTestId('studio-header-save'));
    await waitFor(() => {
      expect(updateAgent).toHaveBeenCalled();
    });

    await user.click(screen.getByTestId('studio-header-publish'));
    await waitFor(() => {
      expect(publishAgent).toHaveBeenCalledWith('server-agent-id');
    });
    expect(await screen.findByTestId('studio-try-agent')).toBeInTheDocument();
    expect(screen.getByText(/published/i)).toBeInTheDocument();
    expect(screen.getByTestId('agent-studio-header')).toBeInTheDocument();
  }, 60_000);

  it('hydrates existing agent from ?agentId= query param', async () => {
    vi.mocked(getAgentStatus).mockResolvedValueOnce({
      agent_id: 'edit-agent-1',
      status: 'PREPARED',
      name: 'Existing Agent',
      description: 'Loaded from list',
      model: 'bedrock-claude-sonnet-4-5',
      instructions: 'Be helpful',
      domain: 'Operations',
      deploy_url: 'https://example.test/agent/',
    });

    renderStudio('/home/agents/studio?agentId=edit-agent-1');

    expect(await screen.findByRole('heading', { name: /review & handoff/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(getAgentStatus).toHaveBeenCalledWith('edit-agent-1');
    });
    expect(screen.getByTestId('studio-header-test')).not.toBeDisabled();
    // Hydrate should land on Review, not auto-open Test chat.
    expect(screen.queryByTestId('studio-try-agent')).not.toBeInTheDocument();
  });

  it('hydrates existing agent from location state editAgentId (fallback)', async () => {
    vi.mocked(getAgentStatus).mockResolvedValueOnce({
      agent_id: 'edit-agent-1',
      status: 'PREPARED',
      name: 'Existing Agent',
      description: 'Loaded from list',
      model: 'bedrock-claude-sonnet-4-5',
      instructions: 'Be helpful',
      domain: 'Operations',
      deploy_url: 'https://example.test/agent/',
    });

    renderStudio({
      pathname: '/home/agents/studio',
      state: { editAgentId: 'edit-agent-1' },
    });

    expect(await screen.findByRole('heading', { name: /review & handoff/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(getAgentStatus).toHaveBeenCalledWith('edit-agent-1');
    });
    expect(screen.getByTestId('studio-header-test')).not.toBeDisabled();
    expect(screen.queryByTestId('studio-try-agent')).not.toBeInTheDocument();
  });
});
