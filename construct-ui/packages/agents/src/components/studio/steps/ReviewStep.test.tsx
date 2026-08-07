import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@riai/canvas-ui', () => ({
  Input: () => null,
  TextField: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Select: () => null,
  SelectItem: () => null,
  Button: ({
    children,
    onPress,
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
  }) => (
    <button type="button" onClick={onPress}>
      {children}
    </button>
  ),
}));

import { ReviewStep } from './ReviewStep';
import {
  INITIAL_STUDIO_FORM_STATE,
  type StudioFormState,
} from '../../../types/studio';
import {
  buildCompiledSystemPrompt,
  getReviewReadinessItems,
  identityReviewRows,
} from '../review/reviewModel';

describe('reviewModel', () => {
  it('lists Lovable deployment readiness blockers for empty form', () => {
    const items = getReviewReadinessItems(INITIAL_STUDIO_FORM_STATE);
    expect(items.map((i) => i.id)).toEqual([
      'purpose.goal',
      'identity.name',
      'identity.owner',
      'instructions.systemPrompt',
    ]);
  });

  it('clears identity/instructions blockers when filled', () => {
    const state: StudioFormState = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentName: 'Support Copilot',
      businessGoal: 'Reduce ticket volume',
      users: [{ name: 'Alex', role: 'admin' }],
      systemPrompt: 'You are helpful.',
      selectedGuardrailPolicyIds: [],
    };
    const ids = getReviewReadinessItems(state).map((i) => i.id);
    expect(ids).toEqual(['guardrails.policies']);
  });

  it('clears guardrails blocker when a policy is selected', () => {
    const state: StudioFormState = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentName: 'Support Copilot',
      businessGoal: 'Reduce ticket volume',
      users: [{ name: 'Alex', role: 'admin' }],
      systemPrompt: 'You are helpful.',
      selectedGuardrailPolicyIds: ['hipaa-compliance'],
    };
    expect(getReviewReadinessItems(state).map((i) => i.id)).toEqual([]);
  });

  it('builds identity rows and compiled prompt', () => {
    const state: StudioFormState = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentName: 'Support Copilot',
      agentPattern: 'assistant',
      systemPrompt: 'Be helpful.',
    };
    expect(identityReviewRows(state).find((r) => r.label === 'Name')?.value).toBe(
      'Support Copilot',
    );
    expect(identityReviewRows(state).find((r) => r.label === 'Pattern')?.value).toBe(
      'Assistant',
    );
    expect(buildCompiledSystemPrompt(state)).toContain('# Support Copilot');
    expect(buildCompiledSystemPrompt(state)).toContain('Be helpful.');
  });
});

describe('ReviewStep', () => {
  it('renders readiness, section cards, and Save & Finish sections', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onStateChange = vi.fn();

    render(
      <ReviewStep
        state={INITIAL_STUDIO_FORM_STATE}
        onStateChange={onStateChange}
        onEdit={onEdit}
      />,
    );

    expect(screen.getByRole('heading', { name: /review & handoff/i })).toBeInTheDocument();
    expect(screen.getByText(/verify everything and generate the handoff/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-readiness')).toBeInTheDocument();
    expect(screen.getByText(/describe the business goal/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-identity')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-instruction')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-model')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-connectors')).toHaveTextContent(
      /no connectors configured/i,
    );
    expect(screen.getByTestId('studio-review-knowledge')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-tools')).toHaveTextContent(/no tools configured/i);
    expect(screen.getByTestId('studio-review-skills')).toHaveTextContent(/no skills configured/i);
    expect(screen.getByTestId('studio-review-guardrails')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-evaluation')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-hosting')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-versioning')).toBeInTheDocument();
    expect(screen.getByTestId('studio-review-compiled-prompt')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /describe the business goal/i }));
    expect(onEdit).toHaveBeenCalledWith('identity');

    const identityCard = screen.getByTestId('studio-review-identity');
    await user.click(within(identityCard).getByRole('button', { name: /^edit$/i }));
    expect(onEdit).toHaveBeenCalledWith('identity');

    await user.click(screen.getByRole('button', { name: /^system prompt$/i }));
    expect(screen.getByTestId('studio-review-system-prompt')).toBeInTheDocument();
  });
});
