import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

vi.mock('@riai/canvas-ui', () => ({
  Input: ({
    value,
    onChange,
    'aria-label': ariaLabel,
    placeholder,
  }: {
    value?: string;
    onChange?: (value: string) => void;
    'aria-label'?: string;
    placeholder?: string;
  }) => (
    <input
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
  Select: ({
    children,
    'aria-label': ariaLabel,
    selectedKey,
    onSelectionChange,
    items,
  }: {
    children?: ReactNode | ((item: { id: string; label: string }) => ReactNode);
    'aria-label'?: string;
    selectedKey?: string | null;
    onSelectionChange?: (key: string | null) => void;
    items?: { id: string; label: string }[];
  }) => (
    <select
      aria-label={ariaLabel}
      value={selectedKey ?? ''}
      onChange={(e) => onSelectionChange?.(e.target.value || null)}
    >
      {(items ?? []).map((item) => (
        <option key={item.id} value={item.id}>
          {item.label}
        </option>
      ))}
      {typeof children === 'function' ? null : children}
    </select>
  ),
  SelectItem: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Badge: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  Button: ({
    children,
    onPress,
    isDisabled,
    'data-testid': testId,
  }: {
    children?: ReactNode;
    onPress?: () => void;
    isDisabled?: boolean;
    'data-testid'?: string;
  }) => (
    <button type="button" data-testid={testId} disabled={isDisabled} onClick={onPress}>
      {children}
    </button>
  ),
  ModalOverlay: ({
    children,
    isOpen,
    'data-testid': testId,
  }: {
    children?: ReactNode;
    isOpen?: boolean;
    'data-testid'?: string;
  }) => (isOpen ? <div data-testid={testId}>{children}</div> : null),
  Modal: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  ModalContent: ({
    title,
    description,
    children,
  }: {
    title?: string;
    description?: string;
    children?: ReactNode;
  }) => (
    <div>
      {title ? <h2>{title}</h2> : null}
      {description ? <p>{description}</p> : null}
      {children}
    </div>
  ),
}));

import { GuardrailsStep } from './GuardrailsStep';
import {
  INITIAL_STUDIO_FORM_STATE,
  LOCKED_GUARDRAIL_POLICY_IDS,
  type StudioFormState,
} from '../../../types/studio';

describe('GuardrailsStep', () => {
  it('defaults category filter to All Policies with locked Security policies checked+disabled', () => {
    const onStateChange = vi.fn();
    render(
      <GuardrailsStep state={INITIAL_STUDIO_FORM_STATE} onStateChange={onStateChange} />,
    );

    expect(screen.getByLabelText(/filter policies by category/i)).toHaveValue('all');
    expect(screen.getByText('HIPAA Compliance — Veeva & Workday')).toBeInTheDocument();
    expect(screen.getByText('Prompt Classifier')).toBeInTheDocument();
    expect(screen.getByText('PII detection at upload')).toBeInTheDocument();
    expect(screen.getByText('File size limit')).toBeInTheDocument();
    expect(screen.getByText(/6 of 15 selected/i)).toBeInTheDocument();

    const promptClassifier = screen.getByRole('checkbox', { name: /select Prompt Classifier/i });
    expect(promptClassifier).toBeChecked();
    expect(promptClassifier).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /select Prompt Safety/i })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /select Prompt Safety/i })).toBeDisabled();
    expect(
      screen.getByRole('checkbox', {
        name: /select Document Policies - Classifier and Injection/i,
      }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', {
        name: /select Document Policies - Classifier and Injection/i,
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole('checkbox', { name: /select HIPAA Compliance/i }),
    ).not.toBeDisabled();
    expect(
      screen.getByRole('checkbox', { name: /select PII detection at upload/i }),
    ).not.toBeDisabled();
  });

  it('counts locked Security policies when filtering Security', async () => {
    const user = userEvent.setup();
    const onStateChange = vi.fn();
    render(
      <GuardrailsStep state={INITIAL_STUDIO_FORM_STATE} onStateChange={onStateChange} />,
    );

    await user.selectOptions(screen.getByLabelText(/filter policies by category/i), 'security');

    expect(screen.getByText('Prompt Classifier')).toBeInTheDocument();
    expect(screen.getByText('Domain Isolation — GxP vs ITSM')).toBeInTheDocument();
    expect(screen.queryByText('HIPAA Compliance — Veeva & Workday')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /select Prompt Classifier/i })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /select Prompt Classifier/i })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /select Document supporting policies/i })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /select Document supporting policies/i })).toBeDisabled();
    expect(
      screen.getByRole('checkbox', { name: /select Domain Isolation/i }),
    ).not.toBeDisabled();
    expect(
      screen.getByRole('checkbox', { name: /select Prompt-Injection Shield/i }),
    ).not.toBeDisabled();
    expect(screen.getByText(/6 of 8 selected/i)).toBeInTheDocument();
  });

  it('shows empty-state copy when search matches no policies', async () => {
    const user = userEvent.setup();
    const onStateChange = vi.fn();
    const state: StudioFormState = {
      ...INITIAL_STUDIO_FORM_STATE,
      selectedGuardrailPolicyIds: ['hipaa-compliance', ...LOCKED_GUARDRAIL_POLICY_IDS],
    };

    render(<GuardrailsStep state={state} onStateChange={onStateChange} />);

    await user.type(screen.getByLabelText('Search policies'), 'zzzz-no-match');

    expect(screen.getByTestId('studio-guardrail-policies-empty')).toHaveTextContent(
      'The searched policy is not available, please try search with other keyword',
    );
  });

  it('clears selectable policies via Clear but keeps locked Security policies', async () => {
    const user = userEvent.setup();
    let state: StudioFormState = {
      ...INITIAL_STUDIO_FORM_STATE,
      selectedGuardrailPolicyIds: [
        'hipaa-compliance',
        'pii-detection-at-upload',
        ...LOCKED_GUARDRAIL_POLICY_IDS,
      ],
    };
    const onStateChange = vi.fn((updater) => {
      state =
        typeof updater === 'function'
          ? (updater as (prev: StudioFormState) => StudioFormState)(state)
          : updater;
    });

    const { rerender } = render(
      <GuardrailsStep state={state} onStateChange={onStateChange} />,
    );

    await user.click(screen.getByTestId('studio-guardrail-clear'));
    rerender(<GuardrailsStep state={state} onStateChange={onStateChange} />);

    expect(state.selectedGuardrailPolicyIds).toEqual([...LOCKED_GUARDRAIL_POLICY_IDS]);
    expect(screen.getByTestId('studio-guardrail-clear')).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /select Prompt Classifier/i })).toBeChecked();
  });

  it('opens policy details modal from View details', async () => {
    const user = userEvent.setup();
    const onStateChange = vi.fn();

    render(
      <GuardrailsStep state={INITIAL_STUDIO_FORM_STATE} onStateChange={onStateChange} />,
    );

    await user.click(screen.getByTestId('studio-guardrail-details-hipaa-compliance'));

    const modal = screen.getByTestId('studio-guardrail-details-modal');
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByText('HIPAA Compliance — Veeva & Workday')).toBeInTheDocument();
    expect(within(modal).getByText('Policy ID · P-001 · Privacy')).toBeInTheDocument();
    expect(within(modal).getByText('When pii >= 1 → redact')).toBeInTheDocument();
  });
});
