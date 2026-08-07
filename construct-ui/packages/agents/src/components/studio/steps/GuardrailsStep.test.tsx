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
  Select: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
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
  type StudioFormState,
} from '../../../types/studio';

describe('GuardrailsStep', () => {
  it('defaults category filter to Security with all Saraswati policies checked', () => {
    const onStateChange = vi.fn();
    render(
      <GuardrailsStep state={INITIAL_STUDIO_FORM_STATE} onStateChange={onStateChange} />,
    );

    expect(screen.getByText('Prompt Classifier')).toBeInTheDocument();
    expect(screen.getByText('Prompt Safety')).toBeInTheDocument();
    expect(screen.getByText('Document supporting policies')).toBeInTheDocument();
    expect(screen.queryByText(/HIPAA Compliance/i)).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /select Prompt Classifier/i })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /select Document supporting policies/i })).toBeChecked();
    expect(screen.getByText(/6 of 6 selected/i)).toBeInTheDocument();
    expect(screen.getByTestId('studio-guardrail-select-all')).toBeChecked();
  });

  it('shows empty-state copy when search matches no policies', async () => {
    const user = userEvent.setup();
    const onStateChange = vi.fn();
    const state: StudioFormState = {
      ...INITIAL_STUDIO_FORM_STATE,
      selectedGuardrailPolicyIds: ['prompt-classifier'],
    };

    render(<GuardrailsStep state={state} onStateChange={onStateChange} />);

    await user.type(screen.getByLabelText('Search policies'), 'zzzz-no-match');

    expect(screen.getByTestId('studio-guardrail-policies-empty')).toHaveTextContent(
      'The searched policy is not available, please try search with other keyword',
    );
  });

  it('clears all selected policies via Clear', async () => {
    const user = userEvent.setup();
    let state: StudioFormState = {
      ...INITIAL_STUDIO_FORM_STATE,
      selectedGuardrailPolicyIds: [
        'document-policies-classifier-injection',
        'document-supporting-policies',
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

    expect(state.selectedGuardrailPolicyIds).toEqual([]);
    expect(screen.getByTestId('studio-guardrail-clear')).toBeDisabled();
  });

  it('opens policy details modal from View details', async () => {
    const user = userEvent.setup();
    const onStateChange = vi.fn();

    render(
      <GuardrailsStep state={INITIAL_STUDIO_FORM_STATE} onStateChange={onStateChange} />,
    );

    await user.click(screen.getByTestId('studio-guardrail-details-prompt-classifier'));

    const modal = screen.getByTestId('studio-guardrail-details-modal');
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByText('Prompt Classifier')).toBeInTheDocument();
    expect(within(modal).getByText('Policy ID · P-001 · Security')).toBeInTheDocument();
  });
});
